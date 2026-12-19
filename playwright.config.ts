import { defineConfig, devices } from '@playwright/test'

const PORT = 4174
const isCI = Boolean(process.env.CI)

/**
 * End-to-end tests, in a real browser against the real production build. The
 * "demo" mode keeps the data in memory, so the tests need no keys, never touch
 * the Supabase project, and each one starts from the same clean data.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // A forgotten test.only would quietly skip everything else.
  forbidOnly: isCI,
  // A retry on CI records a trace. A test that only passes then is "flaky" in the report.
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: `npm run build:demo && npx vite preview --outDir dist-demo --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
})
