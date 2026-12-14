import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Stops `vite build` when a build value in .env.example is empty. Without them the app stops at
 * start and shows a blank page, so a red build is the place to find out. Dev and tests skip it.
 */
function requireBuildValues(): Plugin {
  const names = [...readFileSync(new URL('.env.example', import.meta.url), 'utf8').matchAll(/^(VITE_\w+)=/gm)].map(
    (match) => match[1],
  )
  return {
    name: 'require-build-values',
    apply: 'build',
    configResolved(config) {
      const missing = names.filter((name) => !config.env[name])
      if (missing.length > 0) {
        throw new Error(
          `These build values are empty: ${missing.join(', ')}. Locally, fill them in .env.local. ` +
            'On Cloudflare, add them to the build variables of this environment: production and previews keep separate sets (see README, Deploy).',
        )
      }
    },
  }
}

export default defineConfig({
  plugins: [
    requireBuildValues(),
    react(),
    tailwindcss(),
    VitePWA({
      // The spec asks for prompt mode with a "New version ready" banner. Ticket #39 adds the banner.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Alzar',
        short_name: 'Alzar',
        description: 'Log orders for the water station.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f1f5f9',
        theme_color: '#ffffff',
        icons: [
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app opens offline: keep the page, its code, and the SQLite engine (wasm) on the phone.
        globPatterns: ['**/*.{js,css,html,svg,png,wasm}'],
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        navigateFallback: '/index.html',
      },
    }),
  ],
  optimizeDeps: {
    // PowerSync loads its SQLite engine and workers itself.
    exclude: ['@journeyapps/wa-sqlite', '@powersync/web'],
  },
  worker: {
    format: 'es',
  },
})
