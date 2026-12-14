import { lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { InstallGate, useThisBrowser } from './app/InstallGate'
import './index.css'

const Installed = lazy(() => import('./app/Installed'))

function Gate({ children }: { children: ReactNode }) {
  return (
    <InstallGate browser={useThisBrowser()} movedTo={import.meta.env.VITE_MOVED_TO}>
      {children}
    </InstallGate>
  )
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
