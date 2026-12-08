/**
 * Spike S2 smoke test. Run: node --experimental-strip-types scripts/smoke.ts <baseURL>
 * e.g.  node --experimental-strip-types scripts/smoke.ts http://127.0.0.1:9411
 * Exits non-zero on any failure.
 */
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

declare const process: {
  argv: string[];
  exitCode?: number;
  exit(code: number): never;
};

const base = (process.argv[2] ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const mcpUrl = new URL(`${base}/mcp`);

let failures = 0;
function check(name: string, ok: boolean, detail: string) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}
function jbody(res: Response): Promise<unknown> {
  return res
    .text()
    .then((text) => {
      try {
        return JSON.parse(text);
      } catch {
        return { __notJson: text.slice(0, 200) };
      }
    });
}

/**
 * Parse an MCP POST response body that is either plain JSON or an SSE
 * stream (SDK default). Returns the terminal JSON-RPC object plus the raw
 * content-type.
 */
async function mcpBody(res: Response): Promise<{ value: unknown; ct: string }> {
  const ct = res.headers.get("content-type") ?? "";
  const text = await res.text();
  if (ct.includes("json")) {
    return { value: jbodyFromText(text), ct };
  }
  const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
  return {
    value: dataLine ? jbodyFromText(dataLine.slice(6).trim()) : { __notJson: text.slice(0, 200) },
    ct,
  };
}

function jbodyFromText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { __notJson: text.slice(0, 200) };
  }
}

const EXPECTED = {
  la: { localDate: "2026-12-07", localTime: "07:00", offset: "-08:00" },
  ist: { localDate: "2026-12-07", localTime: "20:30", offset: "+05:30" },
};

async function assertConvert(result: {
  content?: unknown[];
  isError?: boolean;
  structuredContent?: unknown;
}, label: string): Promise<boolean> {
  const sc = result.structuredContent as
    | { instant?: string; zones?: Array<Record<string, string>> }
    | undefined;
  const zones = sc?.zones ?? [];
  const la = zones.find((z) => z.timeZone === "America/Los_Angeles");
  const ist = zones.find((z) => z.timeZone === "Asia/Kolkata");
  const ok =
    result.isError !== true &&
    la?.localDate === EXPECTED.la.localDate &&
    la?.localTime === EXPECTED.la.localTime &&
    la?.offset === EXPECTED.la.offset &&
    ist?.localDate === EXPECTED.ist.localDate &&
    ist?.localTime === EXPECTED.ist.localTime &&
    ist?.offset === EXPECTED.ist.offset;
  check(
    `convert_time ${label}`,
    ok,
    JSON.stringify({ la, ist, isError: result.isError ?? false }),
  );
  return ok;
}

async function main() {
  // ---------- 1. Modern SDK client over Streamable HTTP ----------
  const client = new Client({ name: "s2-smoke", version: "0.0.0" });
  const transport = new StreamableHTTPClientTransport(mcpUrl);
  await client.connect(transport);
  const serverInfo = client.getServerVersion();
  check(
    "client initialize",
    serverInfo?.name === "time-finder-s2",
    JSON.stringify(serverInfo),
  );

  const tools = await client.listTools();
  const names = tools.tools.map((t) => t.name).sort();
  check(
    "listTools returns 2 tools",
    names.length === 2 &&
      names[0] === "convert_time" &&
      names[1] === "get_metadata",
    JSON.stringify(names),
  );
  const readOnly = tools.tools.every(
    (t) =>
      t.annotations?.readOnlyHint === true &&
      t.annotations?.destructiveHint === false &&
      t.annotations?.openWorldHint === false,
  );
  check("tool annotations read-only/non-destructive", readOnly, JSON.stringify(tools.tools.map((t) => t.annotations)));

  const meta = (await client.callTool({
    name: "get_metadata",
    arguments: {},
  })) as {
    content?: Array<{ type?: string }>;
    isError?: boolean;
    structuredContent?: Record<string, string>;
  };
  const metaOk =
    meta.structuredContent?.["engine"] === "spike-0" &&
    meta.structuredContent?.["schema"] === "0" &&
    meta.structuredContent?.["ranking"] === "0" &&
    meta.structuredContent?.["tzdb"] === "host-intl" &&
    Array.isArray(meta.content) &&
    meta.content[0]?.type === "text";
  check(
    "callTool get_metadata",
    metaOk,
    JSON.stringify(meta.structuredContent),
  );

  const conv = await client.callTool({
    name: "convert_time",
    arguments: {
      instant: "2026-12-07T15:00:00Z",
      timeZones: ["America/Los_Angeles", "Asia/Kolkata"],
    },
  });
  await assertConvert(conv as never, "via SDK client");

  const badZone = await client.callTool({
    name: "convert_time",
    arguments: {
      instant: "2026-12-07T15:00:00Z",
      timeZones: ["America/Los_Angeles", "Not/AZone"],
    },
  });
  const badOk =
    badZone.isError === true &&
    (badZone.structuredContent as { code?: string })?.code ===
      "invalid_time_zone";
  check(
    "convert_time invalid zone -> tool error",
    badOk,
    JSON.stringify({
      isError: badZone.isError,
      structuredContent: badZone.structuredContent,
    }),
  );

  await client.close();

  // ---------- 2. Raw fetch checks ----------
  const resBadJson = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: "{not json",
  });
  const badJsonRes = await mcpBody(resBadJson);
  const badJsonBody = badJsonRes.value as Record<string, unknown>;
  const isJsonRpc =
    badJsonBody.jsonrpc === "2.0" && typeof badJsonBody.error === "object";
  check(
    "POST malformed JSON -> JSON-RPC parse error (not HTML)",
    !badJsonRes.ct.includes("html") && isJsonRpc,
    `status=${resBadJson.status} ct=${badJsonRes.ct} body=${JSON.stringify(badJsonBody)}`,
  );

  const big = Buffer.alloc(70_000, 97);
  const resBig = await fetch(mcpUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(big);
        controller.close();
      },
    }),
    duplex: "half",
  } as RequestInit);
  await resBig.arrayBuffer();
  check("POST 70,000-byte chunked body -> 413", resBig.status === 413, `status=${resBig.status}`);

  const resOrigin = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://evil.example",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {},
    }),
  });
  await resOrigin.arrayBuffer();
  check(
    "Origin https://evil.example -> 403",
    resOrigin.status === 403,
    `status=${resOrigin.status}`,
  );

  const resGet = await fetch(mcpUrl, { method: "GET" });
  const getBody = await resGet.text();
  check(
    "GET /mcp -> non-HTML (record behaviour)",
    !getBody.toLowerCase().includes("<html"),
    `status=${resGet.status} ct=${resGet.headers.get("content-type")} body=${getBody.slice(0, 120)}`,
  );

  const resHealth = await fetch(`${base}/healthz`);
  const healthBody = (await jbody(resHealth)) as Record<string, unknown>;
  check(
    "GET /healthz -> 200 JSON",
    resHealth.status === 200 &&
      healthBody.ok === true &&
      healthBody.engine === "spike" &&
      healthBody.tzdb === "n/a" &&
      resHealth.headers.get("cache-control")?.includes("no-store") === true,
    JSON.stringify(healthBody),
  );

  const res404 = await fetch(`${base}/nope`);
  await res404.arrayBuffer();
  check("GET /nope -> 404 JSON", res404.status === 404, `status=${res404.status} ct=${res404.headers.get("content-type")}`);

  // POST with wrong content type
  const resCt = await fetch(mcpUrl, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "hello",
  });
  await resCt.arrayBuffer();
  check("POST text/plain -> 415", resCt.status === 415, `status=${resCt.status}`);

  // ---------- 3. Legacy (2025-03-26) raw requests, no session id ----------
  // 2025-03-26 spec requires the Accept header; without it the SDK answers
  // 406 (recorded below).
  const legacyNoAccept = await fetch(mcpUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: {},
    }),
  });
  const legacyNoAcceptRes = await mcpBody(legacyNoAccept);
  check(
    "legacy POST without Accept header (record behaviour)",
    legacyNoAccept.status === 406,
    `status=${legacyNoAccept.status} body=${JSON.stringify(legacyNoAcceptRes.value).slice(0, 200)}`,
  );

  const legacyInit = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "s2-smoke-legacy", version: "0.0.0" },
      },
    }),
  });
  const legacyInitRes = await mcpBody(legacyInit);
  const legacyInitBody = legacyInitRes.value as Record<string, unknown>;
  const legacyInitOk =
    legacyInit.status === 200 &&
    (legacyInitBody.result as { protocolVersion?: string })
      ?.protocolVersion === "2025-03-26";
  check(
    "legacy initialize 2025-03-26 (record behaviour)",
    legacyInitOk,
    `status=${legacyInit.status} ct=${legacyInitRes.ct} body=${JSON.stringify(legacyInitBody).slice(0, 300)} sessionHeader=${legacyInit.headers.get("mcp-session-id")}`,
  );

  const legacyList = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    }),
  });
  const legacyListRes = await mcpBody(legacyList);
  const legacyListBody = legacyListRes.value as Record<string, unknown>;
  const legacyToolNames =
    (legacyListBody.result as { tools?: Array<{ name: string }> })?.tools
      ?.map((t) => t.name)
      .sort() ?? null;
  check(
    "legacy tools/list without session id (record behaviour)",
    legacyList.status === 200 &&
      JSON.stringify(legacyToolNames) ===
        JSON.stringify(["convert_time", "get_metadata"]),
    `status=${legacyList.status} ct=${legacyListRes.ct} body=${JSON.stringify(legacyListBody).slice(0, 400)}`,
  );

  // ---------- 4. 20 concurrent convert_time calls (independent clients) ----------
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      (async () => {
        const c = new Client({ name: `s2-smoke-conc-${i}`, version: "0.0.0" });
        const t = new StreamableHTTPClientTransport(mcpUrl);
        await c.connect(t);
        const r = (await c.callTool({
          name: "convert_time",
          arguments: {
            instant: "2026-12-07T15:00:00Z",
            timeZones: ["America/Los_Angeles", "Asia/Kolkata"],
          },
        })) as {
          content?: unknown[];
          isError?: boolean;
          structuredContent?: unknown;
        };
        await c.close();
        return r;
      })(),
    ),
  );
  const allOk = await Promise.all(
    results.map((r) => assertConvert(r as never, "concurrent")),
  );
  check(
    "20 concurrent convert_time calls all correct",
    allOk.every(Boolean),
    `${allOk.filter(Boolean).length}/20`,
  );
}

main()
  .catch((err) => {
    console.log(`FAIL unhandled — ${String(err)}`);
    failures++;
  })
  .finally(() => {
    console.log(failures === 0 ? "SMOKE OK" : `SMOKE FAILED (${failures} failures)`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
