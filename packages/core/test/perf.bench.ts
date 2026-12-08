/**
 * Perf bench (NOT part of `vitest run`): cells 32x7d x5m, 10x7d x5m and
 * 3x1d x15m, 60-minute meetings, anchored so the 2027-03-14 US spring-forward
 * falls inside every horizon (same reference as spike S4). Run with:
 *
 *   pnpm exec vitest run --config packages/core/test/perf.config.ts
 *
 * Prints cold and warm-median WALL and CPU (process.cpuUsage) times in ms.
 * With PERF_CPU_PROF=1 it also collects an inspector CPU profile of the warm
 * loop for the first cell and prints the top self-time functions.
 */

import { type Profile, msToIso } from '@time-finder/contracts';
import { describe, expect, it } from 'vitest';
import { findMeetingTimes } from '../src/index';
import { createJodaProvider } from './joda-provider';

const tz = createJodaProvider();
const utc = (y: number, mo: number, d: number, h = 0): number => Date.UTC(y, mo, d, h);

/** 32 deterministic profiles across DST-heavy zones with daily schedules
 *  (preferred 09-17, acceptable 07-21). No blocked windows: as in S4, the
 *  bench measures sweep work, not eligibility filtering. */
function benchProfiles(count: number): Profile[] {
  const zones = [
    'America/Los_Angeles',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/St_Johns',
    'Australia/Lord_Howe',
    'Pacific/Chatham',
    'Australia/Sydney',
    'Australia/Adelaide',
    'Asia/Kathmandu',
    'Asia/Kolkata',
    'Asia/Tokyo',
    'Europe/London',
    'Europe/Berlin',
    'Europe/Kyiv',
    'America/Santiago',
  ];
  const weekdays = [1, 2, 3, 4, 5, 6, 7];
  return Array.from({ length: count }, (_, i): Profile => {
    const zone = zones[i % zones.length]!;
    const w = (startMinute: number, endMinute: number, endDayOffset: 0 | 1 = 0) => ({
      startMinute,
      endMinute,
      endDayOffset,
    });
    return {
      id: `p${String(i).padStart(2, '0')}`,
      timeZone: zone,
      weekly: weekdays.map((weekday) => ({
        weekday,
        preferred: [w(540, 1020)],
        acceptable: [w(420, 1260)],
      })),
    };
  });
}

interface Cell {
  name: string;
  req: Parameters<typeof findMeetingTimes>[0];
  evaluatedCount: number;
}

const REF_START = utc(2027, 2, 13, 12); // 2027-03-13T12:00Z (S4 reference)

const CELLS: Cell[] = [
  {
    name: '32p x 7d x 5m',
    req: {
      profiles: benchProfiles(32),
      searchStart: msToIso(REF_START),
      searchEnd: msToIso(REF_START + 7 * 86_400_000),
      durationMinutes: 60,
      stepMinutes: 5,
      // Zones this wide have no common rest-free instant; the bench measures
      // the sweep, so rest is permitted (work is identical).
      includeRest: true,
      limit: 10,
    },
    evaluatedCount: 2005,
  },
  {
    name: '10p x 7d x 5m',
    req: {
      profiles: benchProfiles(10),
      searchStart: msToIso(REF_START),
      searchEnd: msToIso(REF_START + 7 * 86_400_000),
      durationMinutes: 60,
      stepMinutes: 5,
      includeRest: true,
      limit: 10,
    },
    evaluatedCount: 2005,
  },
  {
    name: '3p x 1d x 15m',
    req: {
      profiles: benchProfiles(3),
      searchStart: msToIso(REF_START),
      searchEnd: msToIso(REF_START + 86_400_000),
      durationMinutes: 60,
      stepMinutes: 15,
      includeRest: true,
      limit: 10,
    },
    evaluatedCount: 93,
  },
];

function runOnce(req: Cell['req'], evaluatedCount: number): void {
  const res = findMeetingTimes(req, tz);
  expect(res.status).toBe('ok');
  expect(res.evaluatedCount).toBe(evaluatedCount);
}

/** Wall + CPU (user+system) ms of one fn call. */
function timed(fn: () => void): { wall: number; cpu: number } {
  const cpu0 = process.cpuUsage();
  const wall0 = process.hrtime.bigint();
  fn();
  const wall = Number(process.hrtime.bigint() - wall0) / 1e6;
  const cpu = process.cpuUsage(cpu0);
  return { wall, cpu: (cpu.user + cpu.system) / 1000 };
}

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

describe('perf bench', () => {
  for (const cell of CELLS) {
    it(`prints cold and warm-median times: ${cell.name}`, () => {
      const cold = timed(() => runOnce(cell.req, cell.evaluatedCount));

      const warmWall: number[] = [];
      const warmCpu: number[] = [];
      for (let i = 0; i < 20; i++) {
        const t = timed(() => runOnce(cell.req, cell.evaluatedCount));
        warmWall.push(t.wall);
        warmCpu.push(t.cpu);
      }
      console.log(
        `perf ${cell.name}: cold wall ${cold.wall.toFixed(2)} cpu ${cold.cpu.toFixed(2)} ms | ` +
          `warm wall med ${median(warmWall).toFixed(2)} cpu med ${median(warmCpu).toFixed(2)} ms ` +
          `(cpu min ${Math.min(...warmCpu).toFixed(2)}, max ${Math.max(...warmCpu).toFixed(2)})`,
      );
      expect(median(warmCpu)).toBeGreaterThan(0);
    }, 60_000);
  }
});

if (process.env.PERF_CPU_PROF === '1') {
  const { Session } = await import('node:inspector');
  const session = new Session();
  session.connect();
  const post = (method: string, params?: object): Promise<Record<string, unknown>> =>
    new Promise((resolve, reject) =>
      session.post(method, params, (err, res) => (err ? reject(err) : resolve(res ?? {}))),
    );
  await post('Profiler.enable');
  await post('Profiler.start');
  for (let i = 0; i < 200; i++) runOnce(CELLS[0]!.req, CELLS[0]!.evaluatedCount);
  const { profile } = (await post('Profiler.stop')) as { profile: Record<string, unknown> };
  session.disconnect();

  const nodes = profile.nodes as Array<{
    id: number;
    children?: number[];
    callFrame: { functionName: string; url: string; lineNumber: number };
    hitCount?: number;
  }>;
  const keyOf = (n: {
    callFrame: { functionName: string; url: string; lineNumber: number };
  }): string =>
    `${n.callFrame.functionName || '(anonymous)'}  ${n.callFrame.url
      .replace(/^file:\/\//, '')
      .split('/packages/')
      .pop()}:${n.callFrame.lineNumber + 1}`;
  const self = new Map<string, number>();
  let total = 0;
  for (const node of nodes) {
    const hits = node.hitCount ?? 0;
    if (hits > 0) {
      total += hits;
      self.set(keyOf(node), (self.get(keyOf(node)) ?? 0) + hits);
    }
  }
  // Subtree totals via children (post-order): totals[key(F)] = summed self
  // hits of every node in F's invocation subtrees.
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const subtree = new Map<number, number>();
  const computeSubtree = (id: number): number => {
    const cached = subtree.get(id);
    if (cached !== undefined) return cached;
    const node = byId.get(id);
    let sum = node?.hitCount ?? 0;
    for (const child of node?.children ?? []) sum += computeSubtree(child);
    subtree.set(id, sum);
    return sum;
  };
  const totals = new Map<string, number>();
  if (nodes.length > 0) computeSubtree(nodes[0]!.id);
  for (const node of nodes) {
    const hits = subtree.get(node.id) ?? 0;
    if (hits <= 0) continue;
    const key = keyOf(node);
    totals.set(key, (totals.get(key) ?? 0) + hits);
  }
  const top = (map: Map<string, number>, label: string): void => {
    console.log(`top ${label}:`);
    for (const [fn, hits] of [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
      console.log(`  ${((hits / total) * 100).toFixed(1).padStart(5)}%  ${fn}`);
    }
  };
  console.log(`cpu profile: ${total} samples over 200 warm runs of ${CELLS[0]!.name}`);
  top(self, 'self time');
  top(totals, 'total time (subtree)');
}
