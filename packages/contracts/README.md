# @time-finder/contracts

The single validated data contract shared by `core`, `mcp`, `geo`, `ui` and
`apps/web`. Zod 4 schemas + inferred types, shared limits, stable error
codes, and share-link encoding. The only runtime dependency is `zod`.

## What's here

| Module        | Contents                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `limits.ts`   | `LIMITS` — every numeric bound (MCP-facing, tuned by S4)                                                                   |
| `errors.ts`   | `ERROR_CODES` / `ErrorCode` union, `ContractError`                                                                         |
| `time.ts`     | `IsoInstant` / `LocalDate` / `TimeZoneId` schemas, `isoToMs`, `msToIso`                                                    |
| `schedule.ts` | `Window`, `DaySchedule`, `DateOverride`, `Location`, `Profile`                                                             |
| `requests.ts` | `FindRequest`, `EvaluateRequest`, `ConvertRequest`, `ListTimezonesRequest`, `TransitionsRequest`                           |
| `results.ts`  | `Candidate`, `ProfileImpact`, `FindResult`, `EvaluateResult`, `ConvertResult`, `Versions`, `Metadata`, `EXPLANATION_CODES` |
| `share.ts`    | versioned `ShareConfig`, `encodeShare` / `decodeShare` (total, never throws)                                               |
| `index.ts`    | re-exports everything + `SCHEMA_VERSION = '1'`                                                                             |

Conventions:

- Schemas are PascalCase with a `Schema` suffix (`FindRequestSchema`); types
  are `z.infer` of the schema (`type FindRequest`). For requests with
  defaults, `z.input` is exported as `<Name>Input` (e.g. `FindRequestInput`),
  so callers can omit `includeRest`/`limit`.
- Instants are ISO-8601 UTC strings (`...Z`); the package never accepts
  unzoned strings and never reads the host clock. `msToIso` always emits
  seconds and appends `.SSS` only when milliseconds are non-zero.
- `Window` semantics: `endDayOffset: 1` means the end is on the following
  day. `start == end` is rejected as `"empty window"`, except the explicit
  all-day form `{startMinute: 0, endMinute: 0, endDayOffset: 1}`.
- Share links: JSON → UTF-8 → base64url (no padding), max 16384 characters.
  `decodeShare` returns `{ok:false, code, message}` for oversize, bad
  base64/JSON/UTF-8, future schema versions (`unsupported_schema_version`)
  and validation failures (`invalid_input`); it never throws. Labels are
  stored as plain strings — no HTML escaping or interpretation.

## Not enforced here (by design)

- Preferred ⊆ acceptable, zone existence/canonicalisation, and supported-range
  checks belong to `core` / the `TzProvider` (they need timezone data).
- `LIMITS` values are the contract; benchmark tuning (S4) may change numbers
  here and everywhere else updates automatically.
