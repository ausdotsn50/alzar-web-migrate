import { createContext, useContext } from 'react'
import type { ChangeLogReader } from './changeLog'
import type { DeletedItem } from './deleted'

/**
 * What the app asks Supabase directly, online only, outside the synced local copy: the Change log, the deleted items,
 * and a Restore (ADR 0002). Each call rejects when the server cannot be reached. A Restore that the server refuses
 * rejects with RestoreRefused and the server's reason.
 */
export type Server = {
  readChangeLog: ChangeLogReader
  readDeleted: () => Promise<DeletedItem[]>
  /** Restores the item, and resolves with how many Orders came back with a Product or Customer. */
  restore: (item: Pick<DeletedItem, 'kind' | 'id'>) => Promise<number>
}

const offline = () => Promise.reject(new Error('The app gave no server.'))

/** The server. The app gives the Supabase one, and screen tests give their own. */
export const ServerContext = createContext<Server>({ readChangeLog: offline, readDeleted: offline, restore: offline })

export const useServer = () => useContext(ServerContext)
