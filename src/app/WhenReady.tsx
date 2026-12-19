import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react'
import { LoadingContext } from '../data/query'

/**
 * Calls `onReady(true)` once, when every query under it answered for the first time (#122), and `onReady(false)` when it
 * leaves the screen. A query that starts later, such as one of a sheet, changes nothing.
 */
export function WhenReady({ onReady, children }: { onReady: (ready: boolean) => void; children: ReactNode }) {
  const loading = useRef(new Set<string>())
  const waiting = useRef(false)
  const latest = useRef(onReady)
  latest.current = onReady

  const check = useCallback(() => {
    if (!waiting.current || loading.current.size > 0) return
    waiting.current = false
    latest.current(true)
  }, [])
  const report = useCallback(
    (id: string, isLoading: boolean) => {
      if (isLoading) {
        loading.current.add(id)
        return
      }
      loading.current.delete(id)
      // The rows of one query can show a part with queries of its own, which report later in the same step.
      queueMicrotask(check)
    },
    [check],
  )

  // This runs after the queries under it reported, so an empty set means that nothing loads.
  useLayoutEffect(() => {
    waiting.current = true
    check()
    return () => {
      waiting.current = false
      latest.current(false)
    }
  }, [check])

  return <LoadingContext.Provider value={report}>{children}</LoadingContext.Provider>
}
