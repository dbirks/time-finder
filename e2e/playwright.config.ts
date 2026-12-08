import { defineConfig, devices } from '@playwright/test';

/**
 * Local mode (default): builds the web app and serves it with
 * `vite preview` (the Cloudflare Vite plugin boots workerd, so /healthz
 * and /mcp are served too). Live mode: set E2E_BASE_URL to the deployed
 * origin (see `pnpm e2e:live`); no local server is started.
 *
 * Note: `--bypass-lock` is passed to `vite preview` because several
 * workers/CI jobs can build the same project tree in parallel; the lock
 * only prevents two preview servers for one project, which would never
 * happen on the fixed port in CI.
 */
const liveBaseUrl = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }]] : 'list',
  outputDir: './test-results',
  use: {
    baseURL: liveBaseUrl ?? 'http://localhost:4173',
    locale: 'en-US',
    // Device zone is New York (EST in December) so the worked example
    // from docs/SCHEDULER_SPEC / design handoff is reproducible.
    timezoneId: 'America/New_York',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: liveBaseUrl
    ? undefined
    : {
        command:
          'pnpm --filter @time-finder/web build && pnpm --filter @time-finder/web preview --port 4173 --strictPort --bypass-lock',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
      },
});
