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
    updateServiceWorker,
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
        // Look again first: a failed download, or "Update needed" before the new version arrived.
        await reg?.update()
        const waiting = reg?.waiting ?? (await installed(reg?.installing ?? null))
        if (!waiting) throw new Error('No new version yet.')
        // Starts the waiting version. The page reloads when it takes over.
        await updateServiceWorker(true)
      },
    }),
    [ready, updateServiceWorker],
  )
}

/** The worker once it has installed, or null if it fails or there is none. */
function installed(worker: ServiceWorker | null): Promise<ServiceWorker | null> {
  if (!worker) return Promise.resolve(null)
  return new Promise((resolve) => {
    const onChange = () => {
      if (worker.state === 'installed') resolve(worker)
      if (worker.state === 'redundant') resolve(null)
    }
    worker.addEventListener('statechange', onChange)
    onChange()
  })
}
