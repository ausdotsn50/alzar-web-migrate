import { dayName } from '../data/day'
import { peso } from '../data/money'
import { useToday } from '../data/sales'
import { useDeleteRecord } from '../data/station'
import { useDeliveryUtang } from '../data/utang'
import { loggedForDayText } from '../data/when'
import { FixedRecordSheet } from './FixedRecordSheet'

/** "5 × Round gallon refill", the units and the Product that name a delivery Utang. */
export const deliveryUtangHeadline = (u: { units: number; product_name: string }) => `${u.units} × ${u.product_name}`

/**
 * One delivery Utang (#100), once it loads: its Customer, day, price, and who logged it, with "Delete utang". The
 * question says what happens to the Balance. Staff can Delete it on any day.
 */
export function DeliveryUtangSheet({ id, staffId, onClose, onDeleted }: { id: string; staffId: string; onClose: () => void; onDeleted: (headline: string) => void }) {
  const utang = useDeliveryUtang(id)
  const today = useToday()
  const deleteUtang = useDeleteRecord('utangs', staffId)
  if (!utang) return null
  const headline = deliveryUtangHeadline(utang)
  return (
    <FixedRecordSheet
      kind="utang"
      title={headline}
      amountCentavos={utang.total_centavos}
      details={[
        ['Customer', utang.customer_name],
        ['Type', 'Delivery utang'],
        ['Day', dayName(utang.business_day, today)],
        ['Price', `${peso(utang.unit_price_centavos)} each + ${peso(utang.delivery_fee_centavos)} delivery fee`],
        ['Logged', loggedForDayText(utang.logged_at, utang.logged_by_name, utang.business_day)],
      ]}
      effect="The balance goes down. Revenue stays the same."
      onDelete={() => deleteUtang(utang.id)}
      onClose={onClose}
      onDeleted={() => onDeleted(headline)}
    />
  )
}
