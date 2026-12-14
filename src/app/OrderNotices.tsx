import { usePowerSync, useQuery } from '@powersync/react'
import type { ItemKind } from '../data/sales'
import { peso } from '../data/money'
import { storedTime, whenText } from '../data/when'

type OrderNotice = { id: string; headline: string; total_centavos: number; logged_at: string; item_kind: ItemKind; item_name: string }

/**
 * The message for an Order that this Staff member logged offline and that left Revenue when it arrived, because
 * another phone had deleted its Product or Customer (#30). The server keeps it, and it syncs only to this Staff member.
 * It shows above every tab, one at a time, oldest first, until they tap OK on any of their phones.
 */
export function OrderNotices({ staffId }: { staffId: string }) {
  const db = usePowerSync()
  const { data } = useQuery<OrderNotice>('SELECT * FROM order_notices WHERE staff_id = ? AND dismissed_at IS NULL ORDER BY logged_at, id', [staffId])
  const notice = data[0]
  if (!notice) return null
  return (
    <div role="status" aria-labelledby="order-notice-title" className="mb-4 flex flex-col gap-2 rounded-xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200">
      <p id="order-notice-title" className="font-bold">
        An order left Revenue
      </p>
      <p>
        {notice.headline}, {peso(notice.total_centavos)}, logged {whenText(storedTime(notice.logged_at))}. Another phone deleted the {notice.item_kind}{' '}
        {notice.item_name} before this order synced, so the order went with it.
      </p>
      <p>To bring it back, restore {notice.item_name} from More, then Deleted items.</p>
      <button
        type="button"
        onClick={() => db.execute('UPDATE order_notices SET dismissed_at = ? WHERE id = ?', [new Date().toISOString(), notice.id])}
        className="min-h-12 w-full rounded-xl bg-white px-4 font-bold text-amber-950 ring-1 ring-amber-300 active:bg-amber-100"
      >
        OK
      </button>
    </div>
  )
}
