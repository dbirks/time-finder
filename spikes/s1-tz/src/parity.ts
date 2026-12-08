/**
 * Parity entry: imports the full @js-joda/timezone bundle (candidate A) and
 * produces the machine-readable fixture result. Used by Node, the workerd
 * worker and the browser page so all three run literally the same code.
 */
import '@js-joda/timezone';
import { createJodaProvider } from './providers/js-joda.ts';
import { JODA_BUNDLES } from './labels.ts';
import { buildMachineResult, canonicalJson, type MachineResult } from './machine.ts';

export function parityResult(): MachineResult {
  const meta = JODA_BUNDLES.full;
  return buildMachineResult(createJodaProvider(meta.label, meta.tzdb));
}

export { canonicalJson };
export type { MachineResult };