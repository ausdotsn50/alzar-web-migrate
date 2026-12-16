import { peso } from '../data/money'
import type { OrderLine } from '../data/sales'
import { typeLabel, useDeleteRecord } from '../data/station'
import { loggedText } from '../data/when'
import { FixedRecordSheet } from './FixedRecordSheet'

/** "3 × Round gallon refill", the sale that names an Order. */
export const orderHeadline = (o: OrderLine) => `${o.quantity} × ${o.product_name}`

/** One of today's Orders, with the details its row leaves out, and "Delete order". */
export function OrderSheet({ order, staffId, onClose, onDeleted }: { order: OrderLine; staffId: string; onClose: () => void; onDeleted: (headline: string) => void }) {
  const deleteOrder = useDeleteRecord('orders', staffId)
  const headline = orderHeadline(order)
  const fee = order.delivery_fee_centavos > 0 ? ` + ${peso(order.delivery_fee_centavos)} delivery fee` : ''
  return (
    <FixedRecordSheet
      kind="order"
      title={headline}
      amountCentavos={order.total_centavos}
      details={[
        // A Customer with no address shows only the name (#96).
        ['Customer', order.customer_name ? [order.customer_name, order.customer_address].filter(Boolean).join(', ') : 'No customer'],
        ['Type', typeLabel(order.type)],
        ['Price', `${peso(order.unit_price_centavos)} each${fee}`],
        ['Logged', loggedText(order.logged_at, order.logged_by_name)],
      ]}
      effect="It stops counting in Revenue."
      onDelete={() => deleteOrder(order.id)}
      onClose={onClose}
      onDeleted={() => onDeleted(headline)}
    />
  )
}
