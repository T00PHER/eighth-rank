import { defineConfig } from '@playwright/test'
import { PHONE } from './tests/e2e/states'

/**
 * LIVE_URL=https://… npm run test:live
 *
 * Opens the app where it's published and uses it. The Publish workflow runs this after every publish.
 */
export default defineConfig({
  testDir: 'tests/live',
  timeout: 120_000,
  retries: 2,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: process.env.LIVE_URL,
    viewport: { width: PHONE.width, height: PHONE.height },
    isMobile: true,
    hasTouch: true,
    trace: 'off',
    reducedMotion: 'reduce',
    serviceWorkers: 'allow',
  },
})
