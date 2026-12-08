/**
 * Standalone vitest config for the perf bench script (kept out of the root
 * `vitest run` include patterns on purpose). Run with:
 *
 *   pnpm exec vitest run --config packages/core/test/perf.config.ts
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/core/test/perf.bench.ts'],
  },
});
