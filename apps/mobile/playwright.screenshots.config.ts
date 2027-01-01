import { defineConfig, devices } from '@playwright/test';

import baseConfig from './playwright.config';

/**
 * Captures the README screenshots of the web build in dark mode (not a test suite).
 * Run from apps/mobile: `npx playwright test -c playwright.screenshots.config.ts`.
 * Images are written to screenshots/out/web/ at the repo root.
 */
export default defineConfig({
  ...baseConfig,
  testDir: './screenshots',
  testMatch: '*.screenshots.ts',
  fullyParallel: false,
  retries: 0,
  use: {
    ...baseConfig.use,
    trace: 'off',
    colorScheme: 'dark',
    locale: 'en-US',
    timezoneId: 'UTC',
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', deviceScaleFactor: 2, viewport: { width: 390, height: 844 } },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
});
