# 0006. MCP work budget lowered to 6,000 after live measurement

- Status: Accepted
- Date: 2026-12-08
- Supersedes: [0004](0004-mcp-work-budget.md), decision item 1 (the 12,000 value); items 2 and 3 stand

## Context

ADR-0004 set `MCP_LIMITS.maxEvaluations = 12000` before the engine optimisation and before any live measurement. On 2026-12-08 the deployed Worker (build `aca239c`, free plan, `time-finder.pig.workers.dev`) was measured with `wrangler tail`. Each call was `find_meeting_times` with 5 profiles, 7 days, a 5-minute step and a 30-minute duration: 10,080 evaluations, all calls succeeded.

| call | CPU time | wall time |
|---|---:|---:|
| first in the isolate | 25 ms | 26 ms |
| following calls | 6–13 ms | 6–14 ms |

The free plan allows 10 ms of CPU per request. At the old limit, warm requests regularly exceed it and cold requests always do.

## Decision

1. `MCP_LIMITS.maxEvaluations` becomes 6,000 grid candidates × profiles. At the measured rate this is about 3–7 ms warm.
2. The tool error and its message do not change (`work_limit_exceeded`, suggesting a larger step, a shorter range or fewer profiles). Examples that fit: 3 profiles × 7 days × 10 min (3,024), 10 profiles × 2 days × 15 min (1,920), 5 profiles × 7 days × 15 min (3,360).
3. The browser app keeps the contract limits.
4. The limit is measured again after any engine performance change or a plan change; a change gets a new ADR.

## Consequences

- Some MCP requests that 0004 accepted are now rejected with a clear error. Callers can split the range or raise the step.
- Cold-start requests can still exceed 10 ms of CPU. The free plan tolerates occasional overruns; if live errors (1102) appear in `wrangler tail`, lower the limit again or move parse work out of the first request.
