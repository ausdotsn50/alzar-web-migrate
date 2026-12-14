import { PowerSyncContext } from '@powersync/react'
import { db } from '../backend/client'
import { App } from './App'

/**
 * The app behind "Install Alzar". It loads only after the gate passes, because loading it opens the phone's local copy
 * and the Supabase client. A browser tab on Android or a computer shares the installed app's storage.
 */
export default function Installed() {
  return (
    <PowerSyncContext.Provider value={db}>
      <App />
    </PowerSyncContext.Provider>
  )
}
