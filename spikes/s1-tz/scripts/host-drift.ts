/**
 * Quantify host-Intl vs pinned-bundle drift: compare offsets for every zone id
 * both sides know about, at a spread of instants across the support horizon.
 *
 * This is the evidence for "do not use host Intl for authoritative offsets".
 *
 * Run: node scripts/host-drift.mjs
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostIntlProvider, jodaProvider } from '../src/providers/index.ts';

const here = dirname(fileURLToPath(import.meta.url));

const bundle = await jodaProvider('full');
const host = hostIntlProvider();

const YEARS = [2020, 2024, 2026, 2027, 2030, 2035, 2040];
const MONTHS = [0, 6];
const instants = [];
for (const y of YEARS) {
  for (const mo of MONTHS) instants.push(Date.UTC(y, mo, 15, 12));
}

const shared = bundle.zoneIds().filter((z) => host.isValidZone(z));
const hostOnly = host.zoneIds().filter((z) => !bundle.isValidZone(z));

const diffs = [];
let compared = 0;
for (const zone of shared) {
  for (const ms of instants) {
    compared += 1;
    const a = bundle.offsetMinutesAt(zone, ms);
    const h = host.offsetMinutesAt(zone, ms);
    if (a !== h) {
      diffs.push({
        zone,
        instant: new Date(ms).toISOString(),
        bundle: a,
        host: h,
      });
    }
  }
}

/** Ask the independent Python baseline which side is right, for each divergent zone. */
function tiebreak(pairs: { zone: string; instant: string }[]): Map<string, number> {
  const input = pairs.map((p) => `${p.zone} ${p.instant}`).join('\n') + '\n';
  const out = execFileSync('python3', [join(here, 'tiebreak_offset.py')], {
    input,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map(Number);
  return new Map(pairs.map((p, i) => [p.zone, out[i]!]));
}

const byZone = new Map<string, { zone: string; instant: string }[]>();
for (const d of diffs) {
  const list = byZone.get(d.zone) ?? [];
  list.push({ zone: d.zone, instant: d.instant });
  byZone.set(d.zone, list);
}
const verdicts = new Map<string, number>();
for (const list of byZone.values()) {
  // One sample per zone is enough to identify whose data is stale.
  const answers = tiebreak([list[0]!]);
  verdicts.set(list[0]!.zone, answers.get(list[0]!.zone)!);
}

const zonesAffected = new Set(diffs.map((d) => d.zone));
console.log(`bundle tzdb ${bundle.tzdbVersion} (${bundle.zoneIds().length} ids) vs host ${host.tzdbVersion} (${host.zoneIds().length} ids)`);
console.log(`compared ${compared} zone x instant offset pairs over ${shared.length} shared zone ids`);
console.log(`divergent pairs: ${diffs.length} across ${zonesAffected.size} zone ids`);
console.log(`host-only zone ids (not in the bundle): ${hostOnly.length}`);
if (hostOnly.length) console.log(`  e.g. ${hostOnly.slice(0, 8).join(', ')}`);
console.log('');
console.log(
  '| zone | instant | bundle offset (min) | host offset (min) | system tzdata says | stale side |',
);
console.log('|---|---|---:|---:|---:|---|');
const seen = new Set<string>();
for (const d of diffs) {
  if (seen.has(d.zone)) continue;
  seen.add(d.zone);
  const ref = verdicts.get(d.zone);
  const stale = ref === d.bundle ? 'host' : ref === d.host ? 'bundle' : 'undecided';
  console.log(
    `| ${d.zone} | ${d.instant} | ${d.bundle} | ${d.host} | ${ref} | ${stale} |`,
  );
}
if (diffs.length > 25) console.log(`\n... ${diffs.length - 25} more divergent pairs`);