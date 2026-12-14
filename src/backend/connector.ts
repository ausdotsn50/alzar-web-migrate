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
      if (op.op === UpdateType.PUT && op.table === 'orders') {
        const result = await table.upsert({ ...op.opData, id: op.id }).select('deleted_with')
        if (result.error) throw result.error
        const joined = result.data?.[0]?.deleted_with as string | null | undefined
        if (joined) await noteOrderJoinedDelete(db, op.id, op.opData ?? {}, joined)
        continue
      }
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

/**
 * Keeps a message on this phone: the Order it logged joined the Delete of its Product or Customer on the server, so it
 * left Revenue. PowerSync holds back downloads while uploads wait, so the deleted item's name is still on the phone.
 * A retried upload does not make a second message.
 */
async function noteOrderJoinedDelete(db: CommonPowerSyncDatabase, orderId: string, order: Record<string, unknown>, joinedWith: string) {
  const kind = joinedWith === order.product_id ? 'product' : 'customer'
  const item = await db.getOptional<{ name: string }>(`SELECT name FROM ${kind === 'product' ? 'products' : 'customers'} WHERE id = ?`, [joinedWith])
  const product = await db.getOptional<{ name: string }>('SELECT name FROM products WHERE id = ?', [order.product_id])
  await db.execute(
    `INSERT INTO order_notices (id, headline, total_centavos, logged_at, item_kind, item_name)
     SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM order_notices WHERE id = ?)`,
    [orderId, `${order.quantity} × ${product?.name ?? 'a product'}`, order.total_centavos, order.logged_at, kind, item?.name ?? `the ${kind}`, orderId],
  )
}
