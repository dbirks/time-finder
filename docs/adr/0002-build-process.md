# 0002. Build process: orchestrated workers, trunk-based, local deploys

- Status: Accepted (item 5 superseded by 0003)
- Date: 2026-12-08

## Context

The maintainer asked for a long autonomous build in which Claude only orchestrates and local LLM coding workers write the code. Several delivery choices were left open in the goal statement.

## Decision

1. Claude acts as orchestrator only: it writes specs, contracts, briefs, ADRs and reviews; `pi` workers (qwen3-8-flash-next, qwen4-35b-a3b, qwen3-8-27b on the LLM collective) and at most one agy (Gemini 4 Hydrogen) worker write the code, 5–6 at a time. Work that needs a vision model to inspect screenshots goes to a vision-capable worker.
2. Verified units are committed directly to `main` and pushed often (no PRs).
3. Deploys run from the maintainer's machine with `wrangler deploy` using the local wrangler login. CI deploys can be added later if a Cloudflare API token is stored as a GitHub secret; until then CI runs the gates only.
4. Scope includes Phase 2 (map views, recurrence preview) after P0 acceptance passes.
5. Placeholder styling follows the "Mochi" direction from `docs/DESIGN_BRIEF.md` (warm neutral surfaces, soft rounded forms, restrained color), implemented only as tokens and component CSS in `packages/ui` so a final design can replace it.

## Consequences

- Every deploy is verified against the live URL with playwright-cli and the scripted MCP client before being reported.
- Spikes live in `spikes/<id>/` as standalone projects; their reports live in `docs/spikes/`.
