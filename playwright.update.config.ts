import { defineConfig } from '@playwright/test'

/**
 * npm run build && OLD=https://… npm run test:update
 *
 * Rehearses the update of an app with progress in it. OLD is where the published app is: its
 * address, or a folder with its build. The Publish workflow runs this before it publishes, and
 * publishes nothing if any progress gets lost.
 */
export default defineConfig({
  testDir: 'tests/update',
  fullyParallel: true,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
})
