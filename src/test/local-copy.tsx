import { PowerSyncDatabase } from '@powersync/node'
import { PowerSyncContext } from '@powersync/react'
import { cleanup, render } from '@testing-library/react'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ReactNode } from 'react'
import { afterEach } from 'vitest'
import { AppSchema } from '../data/schema'

const open: { db: PowerSyncDatabase; dir: string }[] = []

/**
 * A real PowerSync local database in the test runner, with no sync connection.
 * Rows written here land in the upload queue, the same as on a phone.
 */
export async function openLocalCopy(): Promise<PowerSyncDatabase> {
  const dir = mkdtempSync(join(tmpdir(), 'alzar-test-'))
  const db = new PowerSyncDatabase({ schema: AppSchema, database: { dbFilename: 'alzar.db', dbLocation: dir } })
  await db.init()
  open.push({ db, dir })
  return db
}

/** Empties the upload queue, as if the rows written so far came from the server in a sync. */
export async function markSynced(db: PowerSyncDatabase): Promise<void> {
  for (let tx = await db.getNextCrudTransaction(); tx; tx = await db.getNextCrudTransaction()) await tx.complete()
}

export function renderWithLocalCopy(ui: ReactNode, db: PowerSyncDatabase) {
  return render(<PowerSyncContext.Provider value={db}>{ui}</PowerSyncContext.Provider>)
}

afterEach(async () => {
  cleanup() // Unmount the screens before their database closes.
  for (const { db, dir } of open.splice(0)) {
    await db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
