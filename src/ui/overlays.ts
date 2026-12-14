import { useEffect, useSyncExternalStore } from 'react'

// How many sheets, questions, and pages are open. The "New version ready" banner waits while any is, so it never
// covers a half-entered Order.
let openCount = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/** Counts the calling sheet, question, or page as open while it is mounted. */
export function useOverlay() {
  useEffect(() => {
    openCount++
    notify()
    return () => {
      openCount--
      notify()
    }
  }, [])
}

/** Whether a sheet, question, or page is open. */
export function useOverlayOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => openCount > 0,
  )
}
