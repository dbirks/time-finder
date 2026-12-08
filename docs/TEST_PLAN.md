# Acceptance tests and technical spikes

## P0 correctness gates

- Absolute/local conversion fixtures: Pacific/Eastern/India in winter/summer; Nepal +05:45; Newfoundland half-hour; Chatham +12:45/+13:45; Phoenix vs Denver; Lord Howe 30-min DST; cross-date Pacific/Kiritimati vs Honolulu; Samoa skipped 2011-12-30 if supported.
- US spring gap (2027-03-14 02:30 LA nonexistent), autumn fold (2027-11-07 01:30 LA occurs twice); reference day length 23/25 hours. Europe and US DST mismatch in March; southern-hemisphere offsets. Historical fixtures only within declared support. Expected values cross-check independent provider of known tzdb version, not same library under test.
- Candidate duration crossing preference boundary or midnight; start at interval end is outside that interval; meeting ending at boundary permitted; blocked middle of meeting invalidates candidate; multiple daily windows; overnight Friday/Saturday and local overrides; missing common preferred slots and missing acceptable slots; 100% availability; no profiles validation; duplicates; invalid zone/date; exact ties; same-zone different schedules.
- Every candidate impact sums to elapsed duration; no candidate beyond search end; no blocked eligible candidate; includeRest false means no rest eligible; compare exact scoring order; deterministic tie-breaking; equivalent input order gives same ranking (profile order may affect display order only); compare optimized implementation against simple slow oracle via fast-check.
- Local dates and offsets correct on every view; switching preserves state; rotation independent; drag/select equivalent; keyboard alternatives; responsive and color-independent design; 20+ rings; malicious labels rendered as text; invalid import handled safely. No network calls during local calculations after initial assets loaded.
- One-off ICS validate UTC DTSTART/DTEND, escaping, line folding and timezone display in common clients. Recurring ICS later cross-check DST transitions in real clients.
- MCP parity, transport/security and limits as in MCP spec; integration tests against actual workerd and Node. Browser uses pinned data and shares metadata version; stale browser release warns about version if comparing to MCP.

## Technical spikes (implementation agent, before full feature work)

| ID | Deliverable | Pass criterion |
|---|---|---|
| S1 | Provider comparison in runnable scripts | Bundled version, gap/fold, offsets, aliases, range, licenses verified; browser/Node/workerd fixtures identical; report artifact sizes and latency |
| S2 | Minimal MCP `/mcp` with `convert_time` and `get_metadata` | Clean install; modern/legacy Inspector and actual VS Code tools/call; concurrent requests; no state/DB; local and deployed Workers if credentials available |
| S3 | Vite React SPA + Worker | One dev command, HMR, build/preview, `/mcp` never HTML, static assets bypass Worker; portable Node image from same engine |
| S4 | Interval-based scheduler benchmark | 3/10/32 profiles; 1/7 days; 5/15-min steps; worst-case transitions/windows; cold and warm CPU and size; justify free/paid limits. Do not confuse wall and CPU time |
| S5 | Visualization proof | Rings + timeline alignment, duration wedge, gap/fold fallback, camera independence; mobile touch and keyboard; D3 polar/globe/flat projections share data |
| S6 | Data maintenance | Reproducible IANA update check and metadata generation, known old/new tzdb fixture differences, city/land data licensing/attribution |
| S7 | Privacy and abuse | Oversized/chunked body, malformed schema, Origin/Host, untrusted proxy headers, rate limit, work budget, no body logging, XSS/import tests |

Record exact dependency versions, commands, output and limitations in `docs/spikes/` for each. If no deployment credentials, run local workerd and document deployment as not tested. Do not declare a spike passed based only on docs. Update architecture decision records if results contradict proposals.

## Independent reference fixture

`spikes/reference_timezones.py` is an executable independent Python baseline, not the application. It verifies several example offsets and civil-day edge cases using whatever system tzdb is installed and prints its version; it cannot prove JS bundle parity or current database freshness. Extend after provider selection.
