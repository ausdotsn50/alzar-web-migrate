import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'

export type StaffSession = { staffId: string }

/** Which Staff member signed in on this phone. It outlives the one-hour sign-in token. */
const KEPT_STAFF_ID = 'alzar.staffId'

/**
 * Tells `onChange` who is signed in on this phone, now and after each change.
 *
 * Offline, Supabase cannot refresh an expired sign-in token, so it reports no session. The
 * phone still holds the session, and the refresh succeeds once the phone is back online. So
 * the app keeps the Staff member signed in until the server refuses the login.
 */
export function watchStaffSession(client: SupabaseClient, onChange: (session: StaffSession | null) => void): () => void {
  let stopped = false
  const publish = (session: StaffSession | null) => {
    if (!stopped) onChange(session)
  }
  const keep = (staffId: string) => {
    localStorage.setItem(KEPT_STAFF_ID, staffId)
    publish({ staffId })
  }
  const forget = () => {
    localStorage.removeItem(KEPT_STAFF_ID)
    publish(null)
  }

  // Show the kept Staff member at once. Offline, Supabase retries the refresh for up to 30 seconds before it answers.
  const kept = localStorage.getItem(KEPT_STAFF_ID)
  if (kept) queueMicrotask(() => publish({ staffId: kept }))

  client.auth.getSession().then(({ data, error }) => {
    if (data.session) return keep(data.session.user.id)
    if (error && isAuthRetryableFetchError(error) && kept) return publish({ staffId: kept })
    forget()
  })

  const { data } = client.auth.onAuthStateChange((event, session) => {
    if (session) keep(session.user.id)
    else if (event === 'SIGNED_OUT') forget()
    // Other events with no session come from a refresh that failed offline. The session stays.
  })

  return () => {
    stopped = true
    data.subscription.unsubscribe()
  }
}
