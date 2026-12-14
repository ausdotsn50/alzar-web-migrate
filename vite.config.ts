import { execSync } from 'node:child_process'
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

const manilaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' })

/**
 * The version, from the date and a counter, for example "2026.12.13-2" (ticket #15): the Manila date of the commit
 * being built, and how many commits on its first-parent line (each push to main) fall on that date, this one
 * included. Nobody types it, and on main it always goes up. Without git history it falls back to the build time.
 */
function appVersion(): string {
  const git = (args: string) => execSync(`git ${args}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    // A shallow clone holds too few commits to count. Fetch the recent history; a failure leaves the count lower.
    if (git('rev-parse --is-shallow-repository') === 'true') {
      try {
        git('fetch --quiet --deepen=500')
      } catch {
        /* count what there is */
      }
    }
    const days = git('log --first-parent --format=%ct HEAD -n 500')
      .split('\n')
      .map((seconds) => manilaDay.format(new Date(Number(seconds) * 1000)))
    const count = days.filter((day) => day === days[0]).length
    return `${days[0].replaceAll('-', '.')}-${count}`
  } catch {
    return `${manilaDay.format(new Date()).replaceAll('-', '.')}-0`
  }
}

export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion()),
  },
  plugins: [
    requireBuildValues(),
    react(),
    tailwindcss(),
    VitePWA({
      // Prompt mode: a new version waits for Reload on the "New version ready" banner (ticket #15).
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
