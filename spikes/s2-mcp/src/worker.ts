/**
 * Spike S2 — minimal stateless MCP server on Cloudflare Workers.
 *
 * Serves the official MCP TypeScript SDK v2 (`createMcpHandler`) at /mcp.
 * Stateless: the factory creates a fresh McpServer per request; the SDK's
 * built-in legacy stateless fallback serves 2025-era traffic (default).
 *
 * Core rule compliance: no Date.now()/new Date() without explicit input
 * (convert_time operates only on the explicit `instant` argument).
 * Intl.DateTimeFormat is used for zone conversion here INTENTIONALLY as a
 * spike-only shortcut; production will use a pinned versioned tzdb
 * (see docs/RESEARCH.md: "Do not rely on host Intl for canonical results").
 */
import {
  createMcpHandler,
  isJsonContentType,
  type McpHttpHandler,
  McpServer,
} from "@modelcontextprotocol/server";
import { z } from "zod";

/** Request body limit in bytes (spec proposes 64 KiB). */
const MAX_BODY_BYTES = 65_536;

/**
 * Origin allowlist. Entries are matched with prefix semantics unless they
 * contain the `<anything>` placeholder, which becomes a [a-z0-9-]+ wildcard
 * (the Cloudflare account-name segment).
 */
const ORIGIN_ALLOWLIST = [
  "http://localhost",
  "https://time-finder.<anything>.workers.dev",
] as const;

function originAllowed(origin: string): boolean {
  for (const entry of ORIGIN_ALLOWLIST) {
    if (entry.includes("<anything>")) {
      const pattern = entry
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/<anything>/, "[a-z0-9-]+");
      if (new RegExp(`^${pattern}$`, "i").test(origin)) return true;
    } else if (origin.startsWith(entry)) {
      return true;
    }
  }
  return false;
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

/**
 * Read a request body stream, counting bytes as they arrive. Returns
 * oversize=true as soon as the total exceeds `limit` (never trusting
 * Content-Length).
 */
async function readWithLimit(
  stream: ReadableStream<Uint8Array>,
  limit: number,
): Promise<{ data: Uint8Array; oversize: boolean }> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > limit) return { data: new Uint8Array(), oversize: true };
        chunks.push(value);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { data, oversize: false };
}

/** Format the offset of an IANA zone for an instant as "+HH:MM" / "-HH:MM". */
function formatOffset(timeZone: string, instantMs: number): string {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  });
  const name = dtf
    .formatToParts(new Date(instantMs))
    .find((part) => part.type === "timeZoneName")?.value;
  const match = name?.match(/^GMT(?:([+-])(\d{1,2}):(\d{2}))?$/);
  if (!match) throw new RangeError(`unparseable offset for ${timeZone}`);
  if (!match[1]) return "+00:00";
  return `${match[1]}${match[2].padStart(2, "0")}:${match[3]}`;
}

/** Convert an explicit instant to local date/time/offset in one zone. */
function convertOne(timeZone: string, instantMs: number) {
  // Throws RangeError for unknown/invalid IANA zone identifiers.
  const dateFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const timeFmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const localDate = dateFmt.format(new Date(instantMs));
  const hour = timeFmt
    .formatToParts(new Date(instantMs))
    .find((part) => part.type === "hour")?.value ?? "00";
  const minute = timeFmt
    .formatToParts(new Date(instantMs))
    .find((part) => part.type === "minute")?.value ?? "00";
  return {
    timeZone,
    localDate,
    localTime: `${hour}:${minute}`,
    offset: formatOffset(timeZone, instantMs),
  };
}

const TOOLS_DESCRIPTION_NOTE =
  "Time Finder spike tool. Converts instants; says nothing about " +
  "calendar free/busy or schedule preferences.";

/** Factory: fresh, isolated server instance per request (stateless). */
function createServer(): McpServer {
  const server = new McpServer({
    name: "time-finder-s2",
    version: "0.0.0",
  });
  const annotations = {
    readOnlyHint: true,
    destructiveHint: false,
    openWorldHint: false,
  } as const;

  server.registerTool(
    "get_metadata",
    {
      title: "Get metadata",
      description:
        "Return engine, schema, ranking and tzdb versions for this Time Finder endpoint.",
      annotations,
    },
    async () => {
      const structured = {
        engine: "spike-0",
        schema: "0",
        ranking: "0",
        tzdb: "host-intl",
      };
      return {
        content: [{ type: "text", text: JSON.stringify(structured) }],
        structuredContent: structured,
      };
    },
  );

  server.registerTool(
    "convert_time",
    {
      title: "Convert time",
      description:
        "Convert one UTC instant (ISO 8601, Z suffix) to local date, time and " +
        "offset for up to 20 IANA time zones. " + TOOLS_DESCRIPTION_NOTE,
      annotations,
      inputSchema: {
        instant: z
          .string()
          .describe("UTC instant as ISO 8601 with Z suffix, e.g. 2026-12-07T15:00:00Z"),
        timeZones: z
          .array(z.string())
          .min(1)
          .max(20)
          .describe("1..20 IANA time zone IDs, e.g. America/Los_Angeles"),
      },
      outputSchema: {
        instant: z.string(),
        zones: z.array(
          z.object({
            timeZone: z.string(),
            localDate: z.string(),
            localTime: z.string(),
            offset: z.string(),
          }),
        ),
      },
    },
    async ({ instant, timeZones }) => {
      const instantMs = Date.parse(instant);
      if (!instant.endsWith("Z") || Number.isNaN(instantMs)) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `invalid_instant: expected ISO 8601 UTC instant with Z suffix, got ${JSON.stringify(instant)}`,
            },
          ],
          structuredContent: { code: "invalid_instant", instant },
        };
      }
      const zones = [];
      for (const timeZone of timeZones) {
        try {
          zones.push(convertOne(timeZone, instantMs));
        } catch {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `invalid_time_zone: unknown IANA time zone ${JSON.stringify(timeZone)}`,
              },
            ],
            structuredContent: {
              code: "invalid_time_zone",
              timeZone,
              instant,
            },
          };
        }
      }
      return {
        content: [
          { type: "text", text: JSON.stringify({ instant, zones }) },
        ],
        structuredContent: { instant, zones },
      };
    },
  );

  return server;
}

const mcp: McpHttpHandler = createMcpHandler(createServer, {
  // Serve 2025-era traffic through the SDK's built-in stateless fallback.
  legacy: "stateless",
  // Belt-and-braces: the worker pre-counts the stream below; the SDK reads
  // the replayed body under the same bound.
  maxRequestBodySize: MAX_BODY_BYTES,
});

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/healthz") {
      return jsonResponse(200, { ok: true, engine: "spike", tzdb: "n/a" });
    }

    if (url.pathname !== "/mcp") {
      return jsonResponse(404, { error: "not_found", path: url.pathname });
    }

    // Validate Origin when present (CLI clients commonly omit it).
    const origin = request.headers.get("origin");
    if (origin !== null && !originAllowed(origin)) {
      return jsonResponse(403, { error: "origin_not_allowed" });
    }

    if (request.method === "POST") {
      if (!isJsonContentType(request.headers.get("content-type"))) {
        return jsonResponse(415, {
          error: "unsupported_media_type",
          detail: "Content-Type must be application/json",
        });
      }
      if (request.body) {
        const { data, oversize } = await readWithLimit(
          request.body,
          MAX_BODY_BYTES,
        );
        if (oversize) {
          return jsonResponse(413, {
            error: "payload_too_large",
            limit: MAX_BODY_BYTES,
          });
        }
        // Replay the counted body so the SDK never sees a pre-validated
        // stream it would re-read; drop the original Content-Length.
        const headers = new Headers(request.headers);
        headers.delete("content-length");
        const replay = new Request(request.url, {
          method: "POST",
          headers,
          body: data.length > 0 ? new TextDecoder().decode(data) : undefined,
        });
        return mcp.fetch(replay);
      }
    }

    return mcp.fetch(request);
  },
};
