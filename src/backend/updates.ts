import { useEffect, useMemo, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { APP_VERSION, type Update } from '../data/update'

/** How often the app looks for a new version while it is open. */
const CHECK_EVERY_MS = 60 * 60 * 1000

/**
 * The service worker in prompt mode (ticket #15): a new version downloads by itself and waits for Reload. The app
 * looks for one at opening, at each return to the front, and every hour while open.
 */
export function useServiceWorkerUpdate(): Update {
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const {
    needRefresh: [ready],
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      registration.current = reg
    },
  })

  useEffect(() => {
    const check = () => registration.current?.update().catch(() => {})
    const onShow = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onShow)
    const hourly = setInterval(check, CHECK_EVERY_MS)
    return () => {
      document.removeEventListener('visibilitychange', onShow)
      clearInterval(hourly)
    }
  }, [])

  return useMemo(
    () => ({
      version: APP_VERSION,
      ready,
      reload: async () => {
        const reg = registration.current
        let worker = reg?.waiting ?? null
        if (!worker && reg) {
          // Nothing waits: a failed download, or "Update needed" before the new version arrived. Look again, offline too.
          await reg.update().catch(() => {})
          worker = reg.waiting ?? (await installedWithin(reg.installing, INSTALL_WAIT_MS))
        }
        // On the first open after an install, no service worker controls the page. A new version then takes over without
        // waiting, and this page gets no controllerchange. Only a page reload shows that version.
        const tookOver = reg?.active != null && reg.active !== navigator.serviceWorker.controller
        if (!worker && tookOver) return location.reload()
        if (!worker) throw new Error('No new version yet.')
        // The page reloads when the new version takes over. A late takeover after a failed try is not waited for.
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
        if (!navigator.serviceWorker.controller) {
          const next = worker
          const onActive = () => next.state === 'activated' && location.reload()
          next.addEventListener('statechange', onActive)
          onActive()
        }
        worker.postMessage({ type: 'SKIP_WAITING' })
      },
    }),
    [ready],
  )
}

/** How long Reload waits for a new version to download, so a late one cannot reload the page in the middle of a task. */
const INSTALL_WAIT_MS = 10_000

/** The worker once it has installed, or null if it fails, takes too long, or there is none. */
function installedWithin(worker: ServiceWorker | null, ms: number): Promise<ServiceWorker | null> {
  if (!worker) return Promise.resolve(null)
  return new Promise((resolve) => {
    const done = (result: ServiceWorker | null) => {
      clearTimeout(timer)
      worker.removeEventListener('statechange', onChange)
      resolve(result)
    }
    const onChange = () => {
      if (worker.state === 'installed') done(worker)
      if (worker.state === 'redundant') done(null)
    }
    const timer = setTimeout(() => done(null), ms)
    worker.addEventListener('statechange', onChange)
    onChange()
  })
}
