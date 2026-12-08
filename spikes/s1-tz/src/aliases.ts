/**
 * IANA backward-link subset used by the spike to exercise canonicalId().
 *
 * Finding (see report): neither candidate exposes the full IANA link table at
 * runtime in a usable way — @js-joda/timezone keeps `links` private to its
 * bundle, and moment-timezone's `tz._links` map is stale for Kyiv/Kiev. The
 * engine therefore needs its own versioned alias table (or the tzdb `backward`
 * file at build time). This small table is enough for the P0 fixtures.
 */
export const ALIASES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Europe/Kiev': 'Europe/Kyiv',
  'Europe/Uzhgorod': 'Europe/Kyiv',
  'Europe/Zaporozhye': 'Europe/Kyiv',
  'America/Argentina/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Etc/Greenwich': 'Etc/UTC',
  'GMT+0': 'Etc/UTC',
  'Etc/Zulu': 'Etc/UTC',
  'Etc/Greenwich Mean Time': 'Etc/UTC',
};

/** Resolve an id through the alias table. Idempotent, never throws. */
export function canonicalize(id: string): string {
  let current = id;
  const seen = new Set<string>([current]);
  for (let hop = 0; hop < 4; hop += 1) {
    const next = ALIASES[current];
    if (next === undefined || seen.has(next)) break;
    seen.add(next);
    current = next;
  }
  return current;
}