import { defineConfig } from '@playwright/test'
import { MAC, PHONE } from './tests/e2e/states'

/**
 * npm run build && npm run test:e2e
 *
 * The tests run against the built app, the same files that go on the iPhone. Each test starts from
 * a saved state written into the browser's database, and drives the app with taps and addresses.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 6_000 },
  reporter: [['list']],
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4180 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4180/',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://127.0.0.1:4180/',
    trace: 'off',
    reducedMotion: 'reduce',
    // Only the offline test needs it. Without it, every test sees the files just built.
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'iphone',
      use: { viewport: { width: PHONE.width, height: PHONE.height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
    },
    {
      name: 'mac',
      // The Mac shows the same screens in a different layout, so it only repeats the tests that look at them.
      grep: /@mac/,
      use: { viewport: MAC },
    },
  ],
})
