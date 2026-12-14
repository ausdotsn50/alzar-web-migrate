import { lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { InstallGate, useThisBrowser } from './app/InstallGate'
import './index.css'

// Keeps the app on the phone so it opens offline. Ticket #39 adds the "New version ready" banner.
registerSW({ immediate: true })

const Installed = lazy(() => import('./app/Installed'))

function Gate({ children }: { children: ReactNode }) {
  return <InstallGate browser={useThisBrowser()}>{children}</InstallGate>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Gate>
      <Suspense>
        <Installed />
      </Suspense>
    </Gate>
  </StrictMode>,
)
