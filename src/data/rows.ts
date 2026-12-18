import type { useQuery } from '@powersync/react'

/** The rows of a query on the phone's copy, and whether they answer what the screen asks for now. */
export type Rows<T> = {
  rows: T[]
  ready: boolean
  /** True once the query answered for its values, with rows or with an error. A page can then stop waiting (#120). */
  answered: boolean
}

/**
 * When the values of a query change, such as the dates of a range, PowerSync keeps the old rows until the new ones
 * load. `ready` is false in that time, and after an error. A change to the data itself, such as a sync, keeps it true.
 */
export function rowsOf<T>({ data, isLoading, error, fetchReason }: ReturnType<typeof useQuery<T>>): Rows<T> {
  const answered = !isLoading && fetchReason !== 'settings-changed'
  return { rows: data as T[], ready: answered && !error, answered }
}
