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
  projects: [
    { name: 'app', testIgnore: /cloud-layout\.spec\.ts/ },
    // The Account and Cloud snapshot cards only exist in a build with the cloud flag on, so that one spec runs against its own build.
    { name: 'cloud', testMatch: /cloud-layout\.spec\.ts/, use: { baseURL: 'http://localhost:4174' } },
  ],
  webServer: [
    {
      command: 'npm run build && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // Fake, unreachable Supabase values: nobody is signed in, so the cards show their signed-out state.
      command: 'npx vite build --outDir dist-cloud --emptyOutDir && npx vite preview --outDir dist-cloud --port 4174 --strictPort',
      env: { VITE_LEFTLY_CLOUD_ENABLED: 'true', VITE_SUPABASE_URL: 'http://127.0.0.1:9', VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key' },
      url: 'http://localhost:4174',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
})
