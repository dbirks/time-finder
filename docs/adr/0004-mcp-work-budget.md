# 0004. MCP work budget for the free Workers plan

- Status: Item 1 superseded by [0006](0006-mcp-work-budget-measured.md)
- Date: 2026-12-08

## Context

The free Workers plan allows 10 ms CPU per invocation (ADR-0001). Spike S4 measured 32 profiles × 7 days × 5-minute steps at 6.5–12 ms warm CPU in Node; the production engine (`packages/core`, first version) measured 22 ms warm median for the same cell. The contracts' `LIMITS.maxEvaluations` (65,000 candidate × profile evaluations) is effectively unreachable by schema-valid input and does not keep MCP requests inside the budget.

## Decision

1. The MCP adapter (`packages/mcp`) enforces its own `MCP_LIMITS.maxEvaluations = 12000` (grid candidates × profiles) and returns a tool error `work_limit_exceeded` with a message suggesting a larger step, a shorter range or fewer profiles. Example sizes that fit: 3 profiles × 7 days × 5 min (6,048), 10 × 2 days × 15 min (1,920), 32 × 1 day × 15 min (3,072).
2. The browser app keeps the contract limits; local computation has no shared budget.
3. The limit is revisited after measuring real per-request CPU on the deployed Worker (`wrangler tail` cpuTime) and after engine optimisation; a change gets a new ADR.

## Consequences

- Some valid FindRequests are accepted by the web app but rejected by MCP; the tool description states the budget.
