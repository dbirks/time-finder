import { defineConfig } from 'vitest/config';

// Single root config: every package's tests live under packages/<name>/src or
// packages/<name>/test and share the same (empty) environment for now, so
// per-project workspace files would be speculative complexity.
export default defineConfig({
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'packages/*/test/**/*.test.ts',
      'apps/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.tsx',
    ],
  },
});
