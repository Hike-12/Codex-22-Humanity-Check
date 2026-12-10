import { defineConfig } from '@playwright/test'

const liveURL = process.env.PLAYWRIGHT_BASE_URL
const baseURL = liveURL || 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  timeout: 85000,
  outputDir: process.env.PLAYWRIGHT_SCREENSHOTS ? 'test-results/visual' : 'test-results/playwright',
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: liveURL ? undefined : {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
})
