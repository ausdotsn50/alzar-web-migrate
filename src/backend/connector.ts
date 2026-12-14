import { UpdateType, type CommonPowerSyncDatabase, type PowerSyncBackendConnector } from '@powersync/common'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Connects the phone's local copy to PowerSync for downloads and to Supabase for uploads. */
export class SupabaseConnector implements PowerSyncBackendConnector {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly powerSyncUrl: string,
  ) {}

  async fetchCredentials() {
    const { data, error } = await this.supabase.auth.getSession()
    if (error) throw error
    const session = data.session
    if (!session) return null
    return {
      endpoint: this.powerSyncUrl,
      token: session.access_token,
      expiresAt: session.expires_at ? new Date(session.expires_at * 1000) : undefined,
    }
  }

  /**
   * Sends each queued change to Supabase under the Staff member's own login.
   * A failed upload throws, so PowerSync keeps the change and tries again later. No change is dropped.
   */
  async uploadData(db: CommonPowerSyncDatabase) {
    const transaction = await db.getNextCrudTransaction()
    if (!transaction) return
    for (const op of transaction.crud) {
      const table = this.supabase.from(op.table)
      const result =
        op.op === UpdateType.PUT
          ? await table.upsert({ ...op.opData, id: op.id })
          : op.op === UpdateType.PATCH
            ? await table.update(op.opData ?? {}).eq('id', op.id)
            : await table.delete().eq('id', op.id)
      if (result.error) throw result.error
    }
    await transaction.complete()
  }
}
