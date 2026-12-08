// @ts-check
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Global ignores (flat config): build output, tooling artifacts, and the
    // standalone spike projects (they are not part of the root workspace).
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      'playwright-report/**',
      'test-results/**',
      'spikes/**',
      '*.log',
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
