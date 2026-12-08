// Minimal workerd app for spike S4: runs one configurable bench cell per
// request, e.g. /?p=32&days=7&step=5, and returns timing JSON.
//
// NOTE: wall time measured here is NOT CPU time. workerd does not expose a
// per-request CPU clock via standard web APIs; use the Node bench numbers for
// CPU-budget conclusions and treat these wall times as upper-bound noise.

import { find } from '../src/find.ts';
import type { FindRequest } from '../src/find.ts';
import { buildBenchProfiles } from '../src/bench-profiles.ts';

const REFERENCE_START_MS = Date.UTC(2027, 2, 13, 12, 0, 0); // 2027-03-13T12:00Z, before the 2027-03-14 US DST change
const DURATION_MINUTES = 60;

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const p = clampInt(url.searchParams.get('p'), 1, 32, 32);
    const days = clampInt(url.searchParams.get('days'), 1, 7, 7);
    const step = clampInt(url.searchParams.get('step'), 5, 15, 5);
    if (p === null || days === null || step === null) {
      return Response.json({ error: 'invalid p/days/step (p<=32, days<=7, step>=5)' }, { status: 400 });
    }

    const profiles = buildBenchProfiles(p, 16, 42);
    const req: FindRequest = {
      profiles,
      searchStartMs: REFERENCE_START_MS,
      searchEndMs: REFERENCE_START_MS + days * 86_400_000,
      durationMinutes: DURATION_MINUTES,
      stepMinutes: step,
      includeRest: false,
      limit: 25,
    };

    const t0 = performance.now();
    const result = find(req);
    const wallMs = performance.now() - t0;

    return Response.json({
      cell: { profiles: p, horizonDays: days, stepMinutes: step, durationMinutes: DURATION_MINUTES },
      candidatesEvaluated: result.evaluatedCount,
      eligibleReturned: result.candidates.length,
      status: result.status,
      wallMs: Math.round(wallMs * 100) / 100,
      cpuMs: null,
      note: 'wallMs is wall-clock time in workerd, not CPU time; workerd has no standard per-request CPU clock',
    });
  },
};

function clampInt(raw: string | null, min: number, max: number, fallback: number): number | null {
  if (raw === null) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}