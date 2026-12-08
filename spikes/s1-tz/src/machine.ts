/**
 * Shared machine-readable result shape for the parity checks (Node, workerd,
 * browser). The provider is injected so each entry point controls which data
 * bundle it imports.
 */
import { rangeProbes, runFixtures, type Row } from './range-probes.ts';
import type { TzProvider } from './types.ts';

export interface MachineResult {
  provider: string;
  tzdbVersion: string;
  zoneCount: number;
  runtime: string;
  rows: Row[];
  probes: { id: string; detail: string }[];
}

export function runtimeLabel(): string {
  const g = globalThis as Record<string, any>;
  if (typeof g.WorkerGlobalScope !== 'undefined') return 'workerd';
  if (typeof g.navigator !== 'undefined' && g.navigator && g.navigator.userAgent) {
    return `browser:${String(g.navigator.userAgent).slice(0, 80)}`;
  }
  return `node:${g.process?.versions?.node ?? '?'}`;
}

export function buildMachineResult(p: TzProvider): MachineResult {
  return {
    provider: p.name,
    tzdbVersion: p.tzdbVersion,
    zoneCount: p.zoneIds().length,
    runtime: runtimeLabel(),
    rows: runFixtures(p),
    probes: rangeProbes(p, Date.UTC(1800, 0, 1), Date.UTC(2500, 0, 1)),
  };
}

/** Canonical JSON used for the byte-identical parity diff. */
export function canonicalJson(result: MachineResult): string {
  return JSON.stringify({
    provider: result.provider,
    tzdbVersion: result.tzdbVersion,
    zoneCount: result.zoneCount,
    rows: result.rows.map((r) => [r.id, r.expect, r.actual, r.pass]),
    probes: result.probes.map((p) => [p.id, p.detail]),
  });
}