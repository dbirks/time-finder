# Time Finder — agent handoff (v0.1 draft)

Research baseline: 2026-12-07. This is a specification bundle, not an implemented application.

## Read in this order

1. `docs/PRODUCT_SPEC.md` — confirmed direction, scope and acceptance criteria.
2. `docs/SCHEDULER_SPEC.md` — time model, fit ranking, examples and contracts.
3. `docs/TECHNICAL_SPEC.md` — architecture, data, privacy and portability.
4. `docs/MCP_SPEC.md` — public stateless Streamable HTTP tools and protections.
5. `docs/DESIGN_BRIEF.md` — design-agent instructions and visualization requirements.
6. `docs/DEPLOYMENT.md` — Cloudflare Workers deployment (Kubernetes section is an unbuilt alternative).
7. `docs/TEST_PLAN.md` — test gates and technical spikes.
8. `docs/RESEARCH.md` — dated evidence, risks and unresolved choices.
9. `AGENTS.md` — shared instructions and sequencing for agents.
10. `spikes/reference_timezones.py` — independent reference fixture checks using installed Python zoneinfo; not the production engine.

## Status vocabulary

- **Confirmed:** explicitly requested or agreed in the discussion.
- **Proposed:** useful default, can be changed without product approval unless it changes semantics.
- **Spike:** must be demonstrated with executable code before locking implementation.
- **Deferred:** not a launch dependency.

Confirmed: Time Finder; all distributed teams; React, Vite, TypeScript, pnpm, Zustand; Apache-2.0 (supersedes MIT); local-first and no accounts; meeting fit and recommendations rather than enforced fairness; public anonymous rate-limited Streamable HTTP MCP; no WebMCP or stdio; Cloudflare Workers on workers.dev, free plan, deploys pre-approved (ADR-0001; Kubernetes deferred); multiple synchronized views and custom view icons. Final branding is not locked. Decisions after this baseline are recorded in `docs/adr/`. All numerical defaults in these documents are proposals.
