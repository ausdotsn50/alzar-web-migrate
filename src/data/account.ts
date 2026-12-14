import { createContext, useContext } from 'react'

/** A new password has 8 characters or more. */
export const MIN_PASSWORD_LETTERS = 8

/** A phone signs out after this many days without use (ticket #5, point 8). */
export const SIGN_OUT_AFTER_DAYS = 30

/** Where the phone keeps the time of its last use, as an ISO time. */
export const LAST_USE = 'alzar.lastUse'

/** The Staff member's login on this phone. Both calls need the server. */
export type Account = {
  /** Changes the password. Resolves to null on success, or to the words to show. Sends no email. */
  changePassword: (password: string) => Promise<string | null>
  /** Signs out on this phone and clears its local copy. It rejects while a change waits in the upload queue. */
  signOut: () => Promise<void>
}

const noServer = () => Promise.reject(new Error('The app gave no server.'))

/** The account. The app gives the Supabase one, and screen tests give their own. */
export const AccountContext = createContext<Account>({ changePassword: noServer, signOut: noServer })

export const useAccount = () => useContext(AccountContext)

/** The length of a password as a person counts it: an emoji is one character. */
export const passwordLength = (password: string) => [...password].length

/** Whether the last use, an ISO time or null, lies more than 30 days before `now`. */
export function unusedTooLong(lastUse: string | null, now: Date): boolean {
  const last = lastUse ? Date.parse(lastUse) : NaN
  return Number.isFinite(last) && now.getTime() - last > SIGN_OUT_AFTER_DAYS * 24 * 60 * 60 * 1000
}
