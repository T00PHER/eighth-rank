import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { COLORS } from './src/config.ts'

export default defineConfig({
  // Relative addresses, so the app runs from any folder on a static host, such as GitHub Pages.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Eighth Rank',
        short_name: 'Eighth Rank',
        description: 'A chess trainer that climbs from Pawn to King.',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        background_color: COLORS.forest,
        theme_color: COLORS.forest,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything the app needs is kept, so it works offline after the first load.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,json,wasm,txt}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  // GitHub names the repository while it publishes, so Settings can say where the code is.
  define: { __REPOSITORY__: JSON.stringify(process.env.GITHUB_REPOSITORY ?? '') },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Some tests go through every position the app ships, and a busy computer needs time for that.
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
})
