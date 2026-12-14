import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector } from '@powersync/common'
import { isAuthApiError, isAuthRetryableFetchError, isAuthWeakPasswordError, type SupabaseClient } from '@supabase/supabase-js'
import { LAST_USE, PASSWORD_NOT_CHANGED, type Account } from '../data/account'

/** Signs in with email and password. Resolves to null on success, or to the words to show the Staff member. */
export type SignIn = (email: string, password: string) => Promise<string | null>

export function signInWith(client: SupabaseClient): SignIn {
  return async (email, password) => {
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return null
    if (isAuthApiError(error) && error.code === 'invalid_credentials') return 'The email or the password is wrong.'
    if (isAuthApiError(error)) return 'Sign-in did not work. Ask the owner to check your login.'
    return 'Could not reach the server. Try again.'
  }
}

/** Changes the signed-in Staff member's password. Supabase sends no email for it. */
export function changePasswordWith(client: SupabaseClient): Account['changePassword'] {
  return async (password) => {
    const { error } = await client.auth.updateUser({ password })
    if (!error) return null
    if (isAuthApiError(error) && error.code === 'same_password') return 'Use a password that is not your old one.'
    if (isAuthWeakPasswordError(error)) return 'This password is too easy to guess. Choose another.'
    return PASSWORD_NOT_CHANGED
  }
}

/**
 * Signs out on this phone, only with an empty upload queue: the server records the signed-in login as the writer of
 * each change, so another Staff member must never upload this one's changes. In order:
 * 1. Stop syncing, and check the queue. A change waits: sync again and refuse.
 * 2. Sign out of Supabase on this phone. It removes the session before it asks the server, so it works offline. The
 *    app leaves the tabs, so nothing more can be logged.
 * 3. Clear the local copy for the next Staff member, only if the queue is still empty. A change logged in between
 *    stays and uploads at the next sign-in. The queue is never cleared.
 */
export function signOutWith(client: SupabaseClient, db: AbstractPowerSyncDatabase, connector: PowerSyncBackendConnector): Account['signOut'] {
  const waiting = async () => (await db.getUploadQueueStats()).count
  return async () => {
    if ((await waiting()) > 0) throw new Error('Changes wait to sync.')
    await db.disconnect()
    if ((await waiting()) > 0) {
      db.connect(connector)
      throw new Error('Changes wait to sync.')
    }
    const { error } = await client.auth.signOut({ scope: 'local' })
    // Offline, the server does not hear of it, but this phone is signed out.
    if (error && !isAuthRetryableFetchError(error)) throw error
    localStorage.removeItem(LAST_USE)
    if ((await waiting()) === 0) await db.disconnectAndClear()
  }
}
