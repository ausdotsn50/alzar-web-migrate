// Queries on the phone's copy, for the modules that the tabs read. A tab shows only once all of its queries answered
// (#122), so each query here tells the tab around it whether it still loads.
import { useQuery as usePhoneQuery } from '@powersync/react'
import { createContext, useContext, useId, useLayoutEffect } from 'react'

/** Takes the id of a query and whether it still loads for the first time. Null outside a tab. */
export const LoadingContext = createContext<((id: string, loading: boolean) => void) | null>(null)

/** useQuery of PowerSync, which also reports to the tab around it. An error counts as an answer, so no tab waits without end. */
export function useQuery<T>(sql: string, params: (string | number | null)[] = []) {
  const result = usePhoneQuery<T>(sql, params)
  const report = useContext(LoadingContext)
  const id = useId()
  const { isLoading } = result
  useLayoutEffect(() => {
    if (!report || !isLoading) return
    report(id, true)
    return () => report(id, false)
  }, [report, id, isLoading])
  return result
}
