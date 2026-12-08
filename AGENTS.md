# Agent instructions — Time Finder

Read README and all docs before changing code. Existing repo conventions take priority unless explicitly incompatible with confirmed decisions. Never silently change confirmed product scope; record proposals and decisions in docs. Apache-2.0 project code; preserve dependency and data licenses. No external user-data storage or calendar writes. No WebMCP or stdio. Do not build a fairness enforcement/rotation engine.

## Coding agent handoff

Phase 0: inspect repository and reconcile specs, scaffold pnpm workspace if needed, execute S1–S4 first. Deliver runnable spike scripts, actual logs, exact versions, measured bundle sizes/CPU, and architecture decisions. Use stable compatible dependencies rather than unverified latest. Never claim a deployed result without deployment verification. Production deployment to Cloudflare Workers (`*.workers.dev`, free plan) is pre-approved: deploy as soon as CI gates pass, then verify the live URL (ADR-0001). Keep the workerd adapter separate from the core so other runtimes stay possible. Build minimal end-to-end slice: profiles -> find/evaluate -> ring/timeline -> MCP parity. Then harden and extend. Add tests before/alongside each scheduling feature. Avoid speculative frameworks and services. Prefer minimal dependencies and pure modules; no direct Intl offset arithmetic or hidden current time. Do not duplicate contracts in UI and MCP.

Phase 1: complete P0 product features and test gates, integrate design assets, prepare static + MCP deployment, verify data update workflow. Phase 2: geographic projections and recurrence preview; defer optional features until core acceptance passes. Preserve a working local-first experience.

## Design agent handoff

Read PRODUCT_SPEC, SCHEDULER_SPEC, DESIGN_BRIEF and TEST_PLAN. Produce two visual directions and recommend one, then responsive screens, icons, tokens, interaction notes and state variants. Do not make geography mandatory for scheduling. Preserve semantics of preferred/stretch/rest/blocked and show local dates. All controls must work with keyboard and touch. Prioritize rings and precise timeline. Do not introduce features requiring accounts or server persistence. Hand off SVG source and editable tokens.

## Shared definition of done

Both agents use identical contracts, view state and terminology. Design includes empty/error/DST states; engine tests assert actual times, not snapshots alone. `pnpm install --frozen-lockfile`, lint, typecheck, test, build and browser smoke pass in CI. Report exact commands, results and open blockers. Make small reviewable changes, document ADRs and limitations, no unrequested external actions beyond the approved Cloudflare deploy.

## ADRs

Decisions live in `docs/adr/NNNN-title.md`. ADRs are append-only: never rewrite an accepted ADR; when a decision changes, add a new ADR that supersedes it and note the link in both.
