# 0023: timezone pie (rounds 21–22: name, logo, domain, installable app, final touches)

Status: Accepted (2026-12-17).

Supersedes the logo and copy parts of ADR-0022 (its items 6–9 where they name "Time Finder" or "When it works"), and the single-origin part of ADR-0001 (the app moves to its own domain). Unchanged: the engine, the MCP tools, the share-link format (ADR-0011), the repo name, the package names and the MCP server id.

## Context

David finished the design in round 22. The spec is `design/handoff/README.md` (e86b000), section "What changed since ADR-0022", items 1–12. On 2026-12-17 `timezonepie.com` did not resolve and the registry had no record of it, so the domain move cannot happen yet.

## Decision

Implement items 1–12 as written. The choices the README leaves open, or where it contradicts itself:

1. **Two stages.** Everything ships to `time-finder.pig.workers.dev` first, with the domain parts built, tested and switched off.
   - `CANONICAL_HOST` (a Worker variable) is the switch. Unset: no redirect. Set to `timezonepie.com`: the `workers.dev` and `www` hosts answer 301 to it, except `/mcp`, `/mcp/*` and `/healthz`.
   - The custom-domain routes, the variable and the `og:url` / `og:image` tags land together in one commit once the domain is on Cloudflare.
2. **No installs from the old address.** On a `workers.dev` host the Worker answers 404 for `/manifest.webmanifest` and `/sw.js`, and the page registers the service worker only on `timezonepie.com` and on localhost (tests).
3. **Service worker, different from the reference file:**
   - Navigations do not overwrite the cached shell. The shell and the hashed files it needs come from the same build, so an offline start never mixes two builds. (The reference would also cache any navigated file, such as an image, as the shell.)
   - When the waiting worker belongs to the build the page already runs, which is normal because navigations are network-first, it takes over quietly. "A new version is ready" shows only when the page really is older.
4. **The update notice is in the status line.** One line of the README's service worker section still says "toast"; items 11 and "Update notice" win.
5. **Boot theme.** The CSP forbids inline scripts, so the stored theme is applied by a small blocking `/boot.js`, before the first paint.

## Consequences

- A service worker keeps the app's own files on the device. No user data is added to storage and nothing new leaves the device (docs/privacy.md).
- The name in calendar text, the `.ics` PRODID and UID domain changes; events already created are not affected.
- Acceptance: the README's two check lists, plus the element comparison with the prototype's `#demo` state at 390 × 844 and 1440 × 900. Checks that need the domain (1, and installing for real) wait for stage two.
