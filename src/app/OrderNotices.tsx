import { usePowerSync, useQuery } from '@powersync/react'
import { peso } from '../data/money'
import { storedTime, whenText } from '../data/when'

type OrderNotice = { id: string; headline: string; total_centavos: number; logged_at: string; item_kind: 'product' | 'customer'; item_name: string }

/**
 * The message for an Order that this phone logged offline and that left Revenue on upload, because another phone had
 * deleted its Product or Customer (#30). It shows above every tab, one at a time, oldest first, until the Staff member
 * taps OK. The messages stay on this phone only.
 */
export function OrderNotices() {
  const db = usePowerSync()
  const { data } = useQuery<OrderNotice>('SELECT * FROM order_notices ORDER BY logged_at')
  const notice = data[0]
  if (!notice) return null
  return (
    <div role="alert" className="mb-4 flex flex-col gap-2 rounded-2xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200">
      <p className="font-bold">An order left Revenue</p>
      <p>
        {notice.headline}, {peso(notice.total_centavos)}, logged {whenText(storedTime(notice.logged_at))}. Another phone deleted the {notice.item_kind}{' '}
        {notice.item_name} before this order synced, so the order went with it.
      </p>
      <p className="text-sm">To bring it back, restore {notice.item_name} from More, then Deleted items.</p>
      <button
        type="button"
        onClick={() => db.execute('DELETE FROM order_notices WHERE id = ?', [notice.id])}
        className="min-h-12 w-full rounded-xl bg-white px-4 font-bold text-amber-950 ring-1 ring-amber-300 active:bg-amber-100"
      >
        OK
      </button>
    </div>
  )
}
