import { defineConfig } from '@playwright/test'

// Phone-size click-through checks (LFT-048). They build the app and drive it in a real browser at the
// size of a phone, so layout bugs (a cut-off form, a button that cannot be reached) fail the build.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    // The browser and the test runner can sit in different time zones; pin one so "today" means the same to both.
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    // Only for machines that already have a browser installed; GitHub's runner downloads its own.
    ...(process.env.LEFTLY_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.LEFTLY_CHROMIUM_PATH } } : {}),
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
