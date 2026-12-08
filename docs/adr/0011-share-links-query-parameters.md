# 0011. Share links use readable query parameters

- Status: Accepted
- Date: 2026-12-08
- Supersedes: the "share link via URL fragment" clause in `docs/TECHNICAL_SPEC.md` (persistence and privacy paragraph); ADR-0003 item 6 for Q6 ("no share link")
- Changes: the "ISO-8601 with `Z`" rule for share links in `docs/ARCHITECTURE.md` (Conventions), for the `at` parameter only

## Context

ADR-0003 adopted the round-7 handoff answer for Q6: no share link, only Copy summary and `.ics`. In round 8 (2026-12-08) the maintainer reversed that. He asked for a share link that works before a time is picked, whose parameters read plainly and can be edited by hand, with the button in the header.

TECHNICAL_SPEC asks for a URL fragment "where feasible", so the link never reaches the server in a normal request. The round-8 prototype used a fragment. On review the maintainer preferred query parameters as the more familiar form for this kind of link, and explicitly allowed departing from the spec with an ADR.

## Decision

1. **Header button.** A Share button (link icon, "Share" label; icon only on phones) sits in the header whenever at least one zone is added, whether or not a time is picked. It opens a small popover showing the full address and a Copy link button.
2. **Format.** Query parameters on the app route:

   ```
   https://time-finder.pig.workers.dev/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30&at=10:00
   ```

   - `zones`: IANA ids, comma-separated, in list order. The first one is the reference zone. `/` and `,` are written unescaped so the link stays readable.
   - `date`: `YYYY-MM-DD`, the reference zone's civil date.
   - `len`: meeting length in minutes.
   - `at` (optional): `HH:MM` start time in the reference zone, present only once a time is picked. Without it, the app opens the results on the best time.
3. **Reading.** Readers also accept the same parameters after `#`, and accept `at` as an ISO-8601 instant with `Z`. Unknown zone ids, bad dates and out-of-range values are dropped or fall back to defaults. Nothing is fetched because of a link.
4. **Content limits.** Links carry zones, date, length and time only. No names, labels, schedules or calendar data.
5. **Recipient notice.** Opening a link shows a dismissible note that it came from a shared link and that changes stay on the recipient's screen.

## Consequences

- Zones, date and time are sent to the Worker in the request line, and may appear in Cloudflare request logs and referrer headers. They hold no personal data, but the privacy notes and the documented logging settings must say so. The Worker must not log or store query strings itself.
- Static asset serving ignores the query string, so caching and the SPA route are unaffected.
- Wall-clock `at` is resolved against the reference zone and date with the pinned tzdb provider. A time that does not exist on a DST-change day follows the scheduler's gap rules.
- The handoff README (round 8 onward) and the prototype use this format. The round-8 canvas board shows `?` too; the handoff's earlier fragment examples are history.
