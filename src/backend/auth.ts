import type { AbstractPowerSyncDatabase } from '@powersync/common'
import { isAuthApiError, isAuthWeakPasswordError, type SupabaseClient } from '@supabase/supabase-js'
import { LAST_USE, type Account } from '../data/account'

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
    if (isAuthApiError(error) && error.code === 'reauthentication_needed') return 'The password did not change. Ask the owner to change it.'
    return 'The password did not change. Try again.'
  }
}

/**
 * Signs out on this phone, only with an empty upload queue: the server records the signed-in login as the writer of
 * each change, so another Staff member must never upload this one's changes. It clears the local copy for the next
 * Staff member, and the time of last use, so the 30-day rule starts again at the next sign-in.
 */
export function signOutWith(client: SupabaseClient, db: AbstractPowerSyncDatabase): Account['signOut'] {
  return async () => {
    const { count } = await db.getUploadQueueStats()
    if (count > 0) throw new Error(`${count} changes wait to sync.`)
    await db.disconnectAndClear()
    localStorage.removeItem(LAST_USE)
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) throw error
  }
}
