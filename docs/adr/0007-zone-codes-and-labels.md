# 0007. Zone codes: tzdb letter codes, then common codes, then a short offset

- Status: Accepted
- Date: 2026-12-08

## Context

The handoff prototype labels every map slice and chip with a letter code from a hand-made table (`design/handoff/prototype/src.html`, the zone table around lines 145–165). The pinned tzdb has numeric abbreviations ("-03", "+04", "+07") for many zones, so production rendered `UTC−3`, `UTC+4`, `UTC+7` there, which differs from the handoff screenshots. The maintainer decided on 2026-12-08:

- show letter codes, including common ones that tzdb does not carry;
- where no common letter code exists, show a short offset such as `+7`;
- in search, keep the exemplar city names for a country's zones (Sydney, Brisbane, Darwin), not hand-made region names.

## Decision

1. A zone's display code is, in order:
   1. the tzdb abbreviation when it is alphabetic (EST, CET, AEDT);
   2. otherwise a common English code from a small curated table, seeded from the prototype's table (for example BRT for São Paulo, ART for Buenos Aires, GST for Dubai, ICT for Bangkok, TRT for Istanbul, FJT for Fiji, AZOT for the Azores, FNT for Fernando de Noronha), with standard and summer variants;
   3. otherwise a short offset: `+7`, `−3`, `+5:45`.
2. The curated table lives in `packages/geo` as a data file. It records its source and that the codes are conventional, not official tzdb data. Its entries are keyed by IANA zone id.
3. The same display code is used everywhere a code is shown: map slices, chips, day-bar rows, badges, best times and search. Search also matches the curated codes (for example "brt" finds São Paulo).
4. Search keeps exemplar city names for the zones of a multi-zone country.

## Consequences

- The map matches the handoff screenshots where the prototype had a code.
- Curated codes are not authoritative. The table is small, documented, and reviewed when tzdb or CLDR change (`docs/data-update.md`).
- MCP output is unchanged: it reports IANA ids and numeric offsets, not display codes.
