import { useStatus } from '@powersync/react'
import { useEffect, useMemo, useState } from 'react'
import { changePasswordWith, signInWith, signOutWith } from '../backend/auth'
import { AccountContext } from '../data/account'
import { UpdateContext } from '../data/update'
import { useServiceWorkerUpdate } from '../backend/updates'
import { serverWith } from '../backend/server'
import { ServerContext } from '../data/server'
import { connector, db, supabase } from '../backend/client'
import { watchStaffSession, type StaffSession } from '../backend/session'
import { Shell } from './Shell'
import { useOnline } from './useOnline'

/** Connects the shell to Supabase sign-in and PowerSync sync. The screens themselves live in Shell. */
export function App() {
  const [session, setSession] = useState<StaffSession | null | undefined>(undefined)
  const [dbReady, setDbReady] = useState(false)
  const online = useOnline()
  const status = useStatus()
  const signIn = useMemo(() => signInWith(supabase), [])
  const server = useMemo(() => serverWith(supabase), [])
  // Keeps the app on the phone so it opens offline, and offers each new version.
  const update = useServiceWorkerUpdate()
  const account = useMemo(() => ({ changePassword: changePasswordWith(supabase), signOut: signOutWith(supabase, db, connector) }), [])

  useEffect(() => watchStaffSession(supabase, setSession), [])

  useEffect(() => {
    // The first-download state is read from the local copy, so wait for it before choosing a screen.
    db.waitForReady().then(() => setDbReady(true))
  }, [])

  const staffId = session?.staffId
  useEffect(() => {
    if (!staffId) return
    // PowerSync keeps trying by itself while offline, and continues a dropped download.
    db.connect(connector)
    return () => {
      db.disconnect()
    }
  }, [staffId])

  if (session === undefined || !dbReady) return null

  return (
    <ServerContext.Provider value={server}>
      <AccountContext.Provider value={account}>
        <UpdateContext.Provider value={update}>
          <Shell
            state={{
              session,
              online,
              sync: {
                hasSynced: status.hasSynced === true,
                downloadedFraction: status.downloadProgress?.downloadedFraction ?? null,
                cannotReachServer: status.dataFlowStatus.downloadError !== undefined,
              },
              movedTo: import.meta.env.VITE_MOVED_TO ?? 'https://app.ausdotsn50.workers.dev', // PREVIEW ONLY, never merge
            }}
            signIn={signIn}
          />
        </UpdateContext.Provider>
      </AccountContext.Provider>
    </ServerContext.Provider>
  )
}
