# Scheduling engine specification (proposed semantics)

## Time model

Use UTC instants (ISO 8601 ending in Z externally; integer epoch milliseconds internally) and IANA IDs. Local wall times are schedules, never globally unique instants. Durations are elapsed minutes. Use half-open intervals [start,end). Search range is [start,end), and a meeting must finish no later than search end. Enumerate candidate starts on a grid anchored to the explicitly supplied searchStart; UI derives searchStart from selected reference-zone date, with explicit gap/fold handling. Do not use Date.parse for unzoned input, host local timezone arithmetic, or native Intl for authoritative zone offsets. Format local fields obtained from the pinned provider; avoid formatting an instant via stale host tzdb.

For local day bounds resolve start-of-day and next start-of-day in reference zone, not start + 24h. If an entire civil date is skipped, report it. Use exact zone transitions and local boundaries, not sampled start-only checks. For nonexistent boundary times, proposed rule is first valid instant at/after gap; for repeated hours, classify both physical occurrences by their local wall-time membership. If a user enters an ambiguous meeting time, display both offsets and require choice. For a nonexistent meeting start, reject and offer nearest valid time. A recurrence must specify skip or move-forward for gaps and earlier/later for folds (default proposed: skip and explicit choice at setup). Local dates may differ by more than one calendar day between participants; show full date, offset and zone.

## Availability contract

Each profile has unique id, label, IANA zone, optional coordinates and optional headcount. Weekly recurring local windows have start day 1–7 (ISO weekday), start and end minute-of-day; use explicit end-day offset 0 or 1. Normalize cross-midnight ranges to the correct weekday; start==end is empty unless explicitly represented as all day (00:00 to next-day 00:00). Support multiple windows and local-date overrides. Proposed precedence: explicit blocked > rest outside acceptable union > preferred within acceptable > stretch. Validate preferred subset of acceptable; blocked windows can intersect any other category. Local-date override replaces the normal day schedule, including inherited overnight portions; a date-level block is authoritative. No personal reason required. Profiles in the same zone may differ.

Every elapsed meeting minute (or fractional duration at transitions) has a state per profile: preferred, stretch, rest, blocked. Rest and blocked are distinct. By default rest and blocked make a candidate ineligible; an explicit opt-in may permit rest in a separate comparison mode, never blocked. Never label opt-in rest as an acceptable fit. Empty participants or invalid ranges are errors; no feasible window is a normal result.

## Ranking

This is fit analysis, not fairness enforcement. Default unit is equal per profile; expose headcounts independently. Among eligible windows, sort by descending sum of preferred elapsed minutes; then ascending maximum stretch minutes per profile; then ascending total stretch minutes; then earliest UTC start. The second and third metrics may tie frequently; no arbitrary 0–100 score. If rest opt-in is enabled, rank rest-free windows first, then fewer total rest minutes, then apply ordinary comparator. Any future alternative ranking must be explicit, labeled and versioned. Recommendations may be diversified to avoid presenting only near-identical times (e.g. top 3 non-overlapping windows, clearly label filtering; full ranked results available). Do not call a compromise objectively best; label the criterion. Ties in best/most disrupted use per-profile tuple (blocked, rest, stretch minutes) with ascending/descending comparisons. Show outside-work elapsed minutes separately from local clock distance before/after work. Distance to preferred window is optional contextual information, not the default ranking metric.

Example, 2026-12-07 15:00Z–15:15Z: Los Angeles 07:00–07:15 PST, New York 10:00–10:15 EST, Kolkata 20:30–20:45 IST. With 09–17 preferred and 07–21 acceptable, preferred totals 15, stretch totals 30, worst profile stretch 15, NY best fit, LA/India tie by minutes. The UI can additionally state LA starts 120 minutes before work, India starts 210 minutes after work; these are distinct metrics, not the 15 minutes spent outside work. At 15:00Z on 2027-07-07, Los Angeles is 08:00, New York 11:00, Kolkata 20:30; if anchored at 07:00 Pacific that day, India is 19:30. No common preferred slot exists for these three given schedules.

## Contracts (illustrative JSON shape, to validate with Zod)

```
FindRequest {
  profiles: Profile[];
  searchStart: string; searchEnd: string;
  durationMinutes: number; stepMinutes: number;
  includeRest?: boolean; limit?: number;
}
Profile {
  id: string; label?: string; timeZone: string;
  location?: { latitude: number; longitude: number; city?: string; countryCode?: string };
  headcount?: number;
  weekly: { weekday: number; preferred: Window[]; acceptable: Window[]; blocked?: Window[] }[];
  overrides?: { date: string; preferred: Window[]; acceptable: Window[]; blocked?: Window[] }[];
}
Window { startMinute: number; endMinute: number; endDayOffset: 0|1 }
Candidate {
  start: string; end: string; eligible: boolean;
  metrics: { preferredMinutes: number; stretchMinutes: number; restMinutes: number; blockedMinutes: number; maxStretchMinutes: number };
  impacts: { profileId: string; localStart: string; localEnd: string; timeZone: string; startOffset: string; endOffset: string; preferredMinutes: number; stretchMinutes: number; restMinutes: number; blockedMinutes: number }[];
  bestFitIds: string[]; mostDisruptedIds: string[];
  explanationCodes: string[];
}
Result { status: 'ok'|'no_eligible_slots'; candidates: Candidate[]; versions: { engine: string; tzdb: string; ranking: string; schema: string }; warnings: string[] }
```

Return stable machine codes and display-friendly messages separately. A specific time evaluation returns ineligible impacts without silently changing the time. For no candidates, return a reason summary (hard blocks, rest constraints, range/duration). Limit the number of returned rows separately from the number evaluated. Explicit integer bounds and unique IDs are required.

## Recurring meetings

Preview N occurrences anchored to local wall clock in a selected IANA zone or to UTC; anchor and DST disambiguation policy are explicit. Keep duration as elapsed time. Apply each profile's local weekday/date override; report changed offsets, date rollovers and conflicts. Do not automatically rotate schedules. A future change in tzdb can alter results; show versions and advise review. Prefer explicit UTC events for a one-off/irregular series; anchored recurrence ICS requires DTSTART/TZID and appropriate VTIMEZONE and real client tests. No automatic calendar modification.
