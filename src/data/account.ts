import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useWaitingChangesOrLoading } from './station'

/** A new password has 8 characters or more. */
export const MIN_PASSWORD_CHARACTERS = 8

/** The words when a password change fails for a reason the Staff member cannot fix. */
export const PASSWORD_NOT_CHANGED = 'The password did not change. Try again.'

/** A phone signs out after this many days without use (ticket #5, point 8). */
export const SIGN_OUT_AFTER_DAYS = 30

/** Where the phone keeps the time of its last use, as an ISO time. */
export const LAST_USE = 'alzar.lastUse'

/** The Staff member's login on this phone. Both calls need the server. */
export type Account = {
  /** Changes the password. Resolves to null on success, or to the words to show. Sends no email. */
  changePassword: (password: string) => Promise<string | null>
  /**
   * Signs out on this phone and clears its local copy. It rejects while a change waits in the upload queue, and it
   * never clears a waiting change.
   */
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

/**
 * The 30-day sign-out (ticket #5, point 8): Supabase session limits are a paid feature, so the app applies the rule.
 * Each opening and each return to the app counts as use, offline too, until the 30 days pass. Then the last use stays
 * as it is, and the phone signs out at its next online moment, once the upload queue is empty: the queue stays, and no
 * other Staff member uploads this one's changes.
 */
export function useSignOutWhenUnused(online: boolean) {
  const { signOut } = useAccount()
  const waiting = useWaitingChangesOrLoading()
  const [returns, setReturns] = useState(0)
  const leaving = useRef(false)
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && setReturns((n) => n + 1)
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])
  useEffect(() => {
    if (leaving.current) return
    if (!unusedTooLong(localStorage.getItem(LAST_USE), new Date())) {
      localStorage.setItem(LAST_USE, new Date().toISOString())
      return
    }
    if (!online || waiting !== 0) return
    leaving.current = true
    signOut().catch(() => (leaving.current = false))
  }, [online, waiting, returns, signOut])
}
