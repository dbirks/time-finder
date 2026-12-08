#!/usr/bin/env node
/**
 * Daily IANA tzdb update check (no dependencies, Node 24+).
 *
 * Compares the IANA tzdb version embedded in the pinned @js-joda/timezone
 * bundle (the same dist file packages/timezones/src/provider.ts imports)
 * against the latest IANA release
 * (https://data.iana.org/time-zones/tzdb/version, fallback
 * https://www.iana.org/time-zones) and reports the installed/latest
 * @js-joda/timezone npm versions.
 *
 * Usage:
 *   node scripts/tzdb/check.mjs                 # print JSON report, exit 0
 *   node scripts/tzdb/check.mjs --github-output # also write keys to $GITHUB_OUTPUT
 *
 * Always exits 0: this is a detection step. On network or parse failures the
 * JSON carries `error` and `outdated: null`, and CI stays green. Opening an
 * issue (see .github/workflows/tzdb-check.yml) happens only when
 * `outdated: true`. Never auto-deploys.
 */
import { createRequire } from 'node:module';
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TIMEZONES_PKG_DIR = path.join(REPO_ROOT, 'packages', 'timezones');
// Must match the bundle imported in packages/timezones/src/provider.ts.
const BUNDLE_DIST_FILE = 'dist/js-joda-timezone-60-year-range.esm.js';
const FETCH_TIMEOUT_MS = 15_000;
const TZ_VERSION_RE = /^(\d{4})([a-z]*)$/;

/**
 * Pure tzdb version comparison (e.g. '2026f', '2027a').
 * Returns -1 if a < b, 0 if equal, 1 if a > b. Year first, then letter.
 * @param {string} a
 * @param {string} b
 */
export function compareTzVersions(a, b) {
  const parse = (v) => {
    if (typeof v !== 'string') {
      throw new TypeError(`invalid tzdb version: ${JSON.stringify(v)}`);
    }
    const m = TZ_VERSION_RE.exec(v);
    if (!m) {
      throw new TypeError(`invalid tzdb version: ${JSON.stringify(v)}`);
    }
    return { year: Number(m[1]), letter: m[2] ?? '' };
  };
  const pa = parse(a);
  const pb = parse(b);
  if (pa.year !== pb.year) return pa.year < pb.year ? -1 : 1;
  if (pa.letter === pb.letter) return 0;
  return pa.letter < pb.letter ? -1 : 1;
}

/** Read the installed @js-joda/timezone version and the embedded tzdb version. */
async function readBundled() {
  const pkgJsonPath = require.resolve('@js-joda/timezone/package.json', {
    paths: [TIMEZONES_PKG_DIR],
  });
  const pkg = JSON.parse(await readFile(pkgJsonPath, 'utf8'));
  const distPath = path.join(path.dirname(pkgJsonPath), BUNDLE_DIST_FILE);
  const dist = await readFile(distPath, 'utf8');
  const m = /version\s*=\s*"(\d{4}[a-z])"/.exec(dist);
  if (!m) {
    throw new Error(`no embedded tzdb version string found in ${distPath}`);
  }
  return { npmVersion: String(pkg.version), tzVersion: m[1] };
}

/** Plain-text GET with a 15 s timeout. */
async function fetchText(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { accept: 'text/plain, */*;q=0.8' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

/** Latest IANA tzdb version, e.g. '2026f'. */
async function latestIanaTzVersion() {
  try {
    // Primary: https://data.iana.org/time-zones/tzdb/version (plain text).
    const text = await fetchText('https://data.iana.org/time-zones/tzdb/version');
    const m = /(\d{4}[a-z]+)/.exec(text.trim());
    if (!m) {
      throw new Error(
        `unexpected tzdb version payload: ${JSON.stringify(text.trim().slice(0, 80))}`,
      );
    }
    return m[1];
  } catch (primaryErr) {
    // Fallback: parse "Latest version" from the IANA time zone page.
    const html = await fetchText('https://www.iana.org/time-zones');
    const m = /Latest version[\s:<]*([0-9]{4}[a-z]+)/i.exec(html);
    if (!m) {
      throw new Error(
        `could not determine latest tzdb version (primary failed: ${primaryErr.message ?? primaryErr})`,
      );
    }
    return m[1];
  }
}

/** Latest published @js-joda/timezone npm version. */
async function latestJsJodaNpmVersion() {
  const json = JSON.parse(await fetchText('https://registry.npmjs.org/@js-joda/timezone/latest'));
  return typeof json.version === 'string' ? json.version : null;
}

async function main() {
  const useGitHubOutput = process.argv.includes('--github-output');
  const report = {
    bundled: null,
    latestIana: null,
    jsJodaInstalled: null,
    jsJodaLatest: null,
    outdated: null,
    error: null,
  };

  try {
    const bundled = await readBundled();
    report.bundled = bundled.tzVersion;
    report.jsJodaInstalled = bundled.npmVersion;
  } catch (err) {
    report.error = err instanceof Error ? err.message : String(err);
  }

  try {
    report.latestIana = await latestIanaTzVersion();
  } catch (err) {
    report.error = err instanceof Error ? err.message : String(err);
  }

  try {
    report.jsJodaLatest = await latestJsJodaNpmVersion();
  } catch (err) {
    report.error = report.error ?? (err instanceof Error ? err.message : String(err));
  }

  if (report.bundled !== null && report.latestIana !== null) {
    report.outdated = compareTzVersions(report.bundled, report.latestIana) < 0;
  }

  console.log(JSON.stringify(report, null, 2));

  if (useGitHubOutput) {
    const outFile = process.env.GITHUB_OUTPUT;
    if (outFile) {
      await appendFile(
        outFile,
        [
          `bundled=${report.bundled ?? ''}`,
          `latestIana=${report.latestIana ?? ''}`,
          `outdated=${report.outdated === true}`,
          '',
        ].join('\n'),
        'utf8',
      );
    } else {
      console.error('warning: --github-output set but $GITHUB_OUTPUT is not set');
    }
  }
}

// Only run as a script; importing (tests) exposes compareTzVersions only.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    // Detection only: never fail the pipeline because of this check.
    process.exitCode = 0;
  });
}
