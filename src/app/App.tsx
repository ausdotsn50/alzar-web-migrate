import { useStatus } from '@powersync/react'
import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { signInWith } from '../backend/auth'
import { connector, db, supabase } from '../backend/client'
import { Shell } from './Shell'
import { useOnline } from './useOnline'

/** Connects the shell to Supabase sign-in and PowerSync sync. The screens themselves live in Shell. */
export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [dbReady, setDbReady] = useState(false)
  const online = useOnline()
  const status = useStatus()
  const signIn = useMemo(() => signInWith(supabase), [])

  useEffect(() => {
    // Offline, this still finds the session kept on the phone.
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    // The first-download state is read from the local copy, so wait for it before choosing a screen.
    db.waitForReady().then(() => setDbReady(true))
  }, [])

  const staffId = session?.user.id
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
    <Shell
      state={{
        session: staffId ? { staffId } : null,
        online,
        sync: { hasSynced: status.hasSynced === true, downloadedFraction: status.downloadProgress?.downloadedFraction ?? null },
      }}
      signIn={signIn}
    />
  )
}
