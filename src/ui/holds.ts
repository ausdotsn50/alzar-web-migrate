import { useEffect, useSyncExternalStore } from 'react'

// How many sheets, questions, and pages are open. The "New version ready" banner waits while any is, so it never
// covers a half-entered Order.
let open = 0
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())

/** Holds the update banner back while the calling sheet, question, or page is open. */
export function useHoldsUpdateBanner() {
  useEffect(() => {
    open++
    tell()
    return () => {
      open--
      tell()
    }
  }, [])
}

/** Whether a sheet, question, or page is open. */
export function useSomethingOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => open > 0,
  )
}
