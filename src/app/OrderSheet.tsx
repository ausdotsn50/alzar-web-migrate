import { useState } from 'react'
import { peso } from '../data/money'
import type { OrderLine } from '../data/sales'
import { typeLabel, useDeleteOrder } from '../data/station'
import { clockTime, storedTime } from '../data/when'
import { useSave } from '../ui/Form'
import { Icon } from '../ui/Icon'
import { Question } from '../ui/Question'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/** "3 × Round gallon refill", the sale that names an Order. */
export const orderHeadline = (o: OrderLine) => `${o.quantity} × ${o.product_name}`

/**
 * One of today's Orders, with the details its row leaves out, and "Delete order". An Order cannot change, so a
 * mistake is fixed by a Delete, after the app asks first, and a new Order.
 */
export function OrderSheet({ order, staffId, onClose, onDeleted }: { order: OrderLine; staffId: string; onClose: () => void; onDeleted: (headline: string) => void }) {
  const deleteOrder = useDeleteOrder(staffId)
  const [asking, setAsking] = useState(false)
  const headline = orderHeadline(order)
  const { saving, failed, run } = useSave(
    () => deleteOrder(order.id),
    () => onDeleted(headline),
  )

  const fee = order.delivery_fee_centavos > 0 ? ` + ${peso(order.delivery_fee_centavos)} delivery fee` : ''
  const details: [string, string][] = [
    ['Customer', order.customer_name ? `${order.customer_name}, ${order.customer_address}` : 'No customer'],
    ['Type', typeLabel(order.type)],
    ['Price', `${peso(order.unit_price_centavos)} each${fee}`],
    ['Logged', `${clockTime(storedTime(order.logged_at))}${order.logged_by_name ? ` by ${order.logged_by_name}` : ''}`],
  ]

  return (
    <Sheet
      title={headline}
      detail={peso(order.total_centavos)}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <p className="text-sm text-slate-600">An order cannot change. To fix it, delete it and log it again.</p>
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 font-bold text-red-800 active:bg-red-100"
          >
            <Icon name="trash" className="h-5 w-5" />
            Delete order
          </button>
        </div>
      }
    >
      <dl className="divide-y divide-slate-200 border-y border-slate-200">
        {details.map(([term, value]) => (
          <div key={term} className="flex gap-3 py-3">
            <dt className="w-24 shrink-0 text-sm text-slate-600">{term}</dt>
            <dd className="min-w-0 flex-1 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {failed && (
        <div className="mt-4">
          <Notice tone="problem">The order did not delete on this phone. Try again.</Notice>
        </div>
      )}
      {asking && (
        <Question
          title="Delete this order?"
          confirmLabel="Delete order"
          busy={saving}
          onCancel={() => setAsking(false)}
          onConfirm={async () => {
            await run()
            setAsking(false)
          }}
        >
          <p>
            {headline}, {peso(order.total_centavos)}
          </p>
          <p className="text-slate-600">You can restore it for 30 days.</p>
        </Question>
      )}
    </Sheet>
  )
}
