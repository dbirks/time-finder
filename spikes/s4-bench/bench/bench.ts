// Spike S4 benchmark: interval-based find() under worst-case-ish inputs.
// Matrix: profiles {3,10,32} x horizon {1,7 days} x step {5,15 min},
// duration 60, 16 windows/day/profile, zones incl. many DST transitions.
// Reference instant 2027-03-13T12:00Z so the 2027-03-14 US spring-forward
// transition falls inside every horizon (worst-case transition handling).
//
// Cold = first run of the cell (includes lazy JIT; tz data load is measured
// separately as the module import cost). Warm = median of 20 runs.
// CPU ms via process.cpuUsage() deltas.

import { buildBenchProfiles } from '../src/bench-profiles.ts';
import type { FindRequest } from '../src/find.ts';

const DURATION = 60;
const RUNS_WARM = 20;
// 2027-03-13T12:00Z; +1 day and +7 days horizons both contain 2027-03-14T10:00Z (US DST).
const SEARCH_START_MS = Date.UTC(2027, 2, 13, 12, 0, 0);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function runCell(req: FindRequest): { wallMs: number; cpuMs: number; candidates: number } {
  const cpu0 = process.cpuUsage();
  const t0 = process.hrtime.bigint();
  const result = findFn(req);
  const wallMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const cpu = process.cpuUsage(cpu0);
  return { wallMs, cpuMs: (cpu.user + cpu.system) / 1000, candidates: result.evaluatedCount };
}

// Dynamic import so the @js-joda/timezone data load is timed as "cold" cost.
const t0 = process.hrtime.bigint();
const mod = await import('../src/find.ts');
const findFn = mod.find;
const tzLoadMs = Number(process.hrtime.bigint() - t0) / 1e6;

console.log(`S4 scheduler benchmark — Node ${process.version}`);
console.log(`tz data + module load (cold, once): ${tzLoadMs.toFixed(1)} ms`);
console.log(`duration ${DURATION} min, reference start ${new Date(SEARCH_START_MS).toISOString()}, 16 windows/day/profile\n`);

const header = ['profiles', 'horizon', 'step', 'candidates', 'cold wall', 'cold CPU', 'warm wall (med)', 'warm CPU (med)'];
const rows: string[][] = [];

for (const p of [3, 10, 32]) {
  const profiles = buildBenchProfiles(p, 16, 42);
  for (const days of [1, 7]) {
    for (const step of [5, 15]) {
      const req: FindRequest = {
        profiles,
        searchStartMs: SEARCH_START_MS,
        searchEndMs: SEARCH_START_MS + days * 86_400_000,
        durationMinutes: DURATION,
        stepMinutes: step,
        includeRest: false,
        limit: 25,
      };
      const cold = runCell(req);
      const warmWalls: number[] = [];
      const warmCpus: number[] = [];
      for (let i = 0; i < RUNS_WARM; i++) {
        const r = runCell(req);
        warmWalls.push(r.wallMs);
        warmCpus.push(r.cpuMs);
      }
      rows.push([
        String(p),
        `${days}d`,
        `${step}m`,
        String(cold.candidates),
        cold.wallMs.toFixed(2),
        cold.cpuMs.toFixed(2),
        median(warmWalls).toFixed(2),
        median(warmCpus).toFixed(2),
      ]);
    }
  }
}

const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ');
console.log(line(header));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of rows) console.log(line(r));
console.log('\nAll times in ms. Wall time on Node includes GC/JIT noise; CPU ms is process CPU usage.');