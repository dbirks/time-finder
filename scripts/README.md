Helper scripts go here (one concern per script).

## mcp-smoke.ts

MCP smoke test per docs/MCP_SPEC.md "Smoke test", run against a local server
that serves the worker (e.g. `cd apps/web && pnpm build && pnpm preview --port 9411`
— or `pnpm --filter @time-finder/web exec wrangler dev --local --port 9411 --ip 127.0.0.1`,
which needs no Cloudflare login):

```sh
node --experimental-strip-types scripts/mcp-smoke.ts http://127.0.0.1:9411
```

In CI this runs unattended via `.github/workflows/mcp-smoke.yml` (job `local`
builds apps/web, serves the Worker with `wrangler dev --local` on port 8787 and
runs this script; job `live` runs it against a `workflow_dispatch` `url`
input). Because the Worker rate-limits MCP requests (60/min/IP) and the
concurrency check makes ~80 requests, the script retries 429 responses until
the rate-limit window rolls over; a full local run takes ~1.5 minutes.

Checks (prints a `PASS`/`FAIL` line per check, exits non-zero on any failure):

- Modern MCP SDK client (`@modelcontextprotocol/client` 2.4.0) connects over
  Streamable HTTP; `listTools` returns the 6 tools.
- Each tool is called once with the docs/SCHEDULER_SPEC.md example inputs;
  `find_meeting_times` for the LA/NY/Kolkata 2026-12-07 15-minute grid must
  return `2026-12-07T15:00:00Z` as its first candidate.
- MCP work-budget rejection: an over-budget grid returns the
  `work_limit_exceeded` tool error (ADR-0006).
- Raw HTTP: malformed JSON → JSON-RPC parse error (never HTML); 70,000-byte
  chunked body → 413; disallowed `Origin` → 403; `GET /mcp` → non-HTML;
  `/healthz` → 200 with `tzdb` `2026f`; `/mcp/x` → 404 JSON.
- 20 concurrent `convert_time` calls all return the correct per-zone values
  (statelessness sanity check).
