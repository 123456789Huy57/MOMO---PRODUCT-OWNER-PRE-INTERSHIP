import { defineConfig } from '@playwright/test';

// Acceptance tests for US01-US10 (Part 2, Table 7.3). Runs against a production build.
// Uses the Chrome installed on the machine; set CHROME_PATH to point at another binary.
const PORT = process.env.E2E_PORT ?? '3100';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  reporter: [['list'], ['json', { outputFile: 'sim/out/acceptance.json' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  },
  webServer: { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/api/health`, reuseExistingServer: true, env: { DEMO_NEW_SETS_PER_DAY: '100000' }, timeout: 120_000 },
});
