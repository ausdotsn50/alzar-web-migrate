import { PowerSyncContext } from '@powersync/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './app/App'
import { db } from './backend/client'
import './index.css'

// Keeps the app on the phone so it opens offline. Ticket #39 adds the "New version ready" banner.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PowerSyncContext.Provider value={db}>
      <App />
    </PowerSyncContext.Provider>
  </StrictMode>,
)
