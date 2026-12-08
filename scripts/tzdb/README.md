# tzdb update check

`check.mjs` detects when IANA publishes a tzdb release newer than the one
bundled in `@js-joda/timezone`. Detection only — it never commits, pushes, or
deploys. The GitHub workflow (`.github/workflows/tzdb-check.yml`, daily 06:17
UTC + manual dispatch) opens or comments on a `tzdb`-labelled issue when the
bundled version is outdated.

## What it checks

- **bundled** — the tzdb version embedded in the exact dist file
  `packages/timezones/src/provider.ts` imports
  (`dist/js-joda-timezone-60-year-range.esm.js`, resolved from the
  `packages/timezones` dependency tree), plus the installed
  `@js-joda/timezone` npm version.
- **latestIana** — `https://data.iana.org/time-zones/tzdb/version`, with
  `https://www.iana.org/time-zones` ("Latest version") as fallback. 15 s
  timeout.
- **jsJodaLatest** — latest `@js-joda/timezone` on npm
  (reported only; whether its dist bundles a newer tzdb is out of scope).

## Usage

```sh
node scripts/tzdb/check.mjs                # JSON report on stdout, exit 0
node scripts/tzdb/check.mjs --github-output  # also appends keys to $GITHUB_OUTPUT
```

JSON shape (always exit 0; on fetch failure `latestIana`/`outdated` are
`null` and `error` is set):

```json
{
  "bundled": "2026f",
  "latestIana": "2026f",
  "jsJodaInstalled": "3.2.1",
  "jsJodaLatest": "3.2.1",
  "outdated": false,
  "error": null
}
```

`--github-output` appends `bundled=…`, `latestIana=…`, `outdated=true|false`
to `$GITHUB_OUTPUT` for the workflow.

## When outdated is true

1. Bump `@js-joda/timezone` in `packages/timezones` (`pnpm update
@js-joda/timezone --filter @time-finder/timezones`).
2. Update `TZDB_VERSION` in `packages/timezones/src/provider.ts` (the bundled
   data version is hard-coded; `provider.test.ts` asserts it matches the
   dist file) and the version strings in `packages/timezones/README.md`.
3. Regenerate reference fixtures: `uv run --no-project --with tzdata python
scripts/reference/gen_fixtures.py`.
4. Run the test suite and parity tests: `pnpm test`.

Tests: `node --test scripts/tzdb/check.test.mjs`.
