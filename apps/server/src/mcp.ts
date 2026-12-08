/**
 * MCP route for the Time Finder worker: wraps the official MCP TypeScript
 * SDK v2 (`createMcpHandler`) around the workspace `@time-finder/mcp`
 * server factory.
 *
 * Statelessness (docs/MCP_SPEC.md "Transport and lifecycle"):
 * - The SDK handler itself is created ONCE (per Worker isolate) but builds
 *   a fresh `McpServer` per request through the factory, so no session or
 *   tool state is shared across requests.
 * - The `tz` provider is immutable and shared; `build` is constant per
 *   deployment. Both are captured with the first request.
 *
 * The guard layer (./guards.ts) has already read and size-checked the body;
 * the SDK's `maxRequestBodySize` is set to the same bound as belt-and-braces
 * on the replayed stream.
 */
import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import { createServer } from '@time-finder/mcp';
import type { TzProvider } from '@time-finder/timezones';

/** Dependencies handed to `createServer` (docs/MCP_SPEC.md; packages/mcp). */
export interface McpRouteDeps {
  /** Immutable, versioned tz provider (created once at module scope). */
  tz: TzProvider;
  /** Deployment build identifier (wrangler `vars.BUILD`). */
  build: string;
}

/** Same 64 KiB bound enforced by guards.ts (docs/MCP_SPEC.md "Proposed limits"). */
export const MCP_MAX_BODY_BYTES = 65_536;

let handler: McpHttpHandler | null = null;

/**
 * Serve one already-guarded, body-replayed request at `/mcp`. The handler
 * is built lazily on first use; its factory creates a fresh McpServer for
 * every request. The response is returned with `cache-control: no-store`
 * (tool responses may contain team data; never cached).
 */
export async function mcpFetch(request: Request, deps: McpRouteDeps): Promise<Response> {
  if (handler === null) {
    handler = createMcpHandler(() => createServer(deps), {
      // Serve 2025-era traffic through the SDK's built-in stateless
      // fallback (spec: "legacy stateless fallback remains enabled").
      legacy: 'stateless',
      maxRequestBodySize: MCP_MAX_BODY_BYTES,
    });
  }
  const response = await handler.fetch(request);
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
