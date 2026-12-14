import { peso } from '../data/money'
import { useOrdersWith, type OrdersWith } from '../data/sales'
import { useDeleteRecord } from '../data/station'
import { plural } from '../data/words'
import { useSave } from '../ui/Form'
import { Question } from '../ui/Question'
import { Notice } from '../ui/Screen'

type Kind = 'product' | 'customer'

/** What a Delete does to the Orders of the item, in prototype D's words. */
function effect(kind: Kind, o: OrdersWith): string {
  if (o.count === 0) return kind === 'product' ? 'It has no orders.' : 'This customer has no orders.'
  const stop = `${o.count === 1 ? 'It stops' : 'They stop'} counting in Revenue.`
  if (kind === 'product') return `This also deletes its ${plural(o.count, 'order')}, worth ${peso(o.centavos)}. ${stop}`
  const today =
    o.today === 0 ? '' : o.count === 1 ? ' It is from today.' : o.today === o.count ? ' All of them are from today.' : ` ${o.today} of them ${o.today === 1 ? 'is' : 'are'} from today.`
  return `This also deletes this customer’s ${plural(o.count, 'order')}, worth ${peso(o.centavos)}. ${stop}${today}`
}

function note(kind: Kind, o: OrdersWith): string {
  const what = kind === 'product' ? `it${o.count ? ' and its orders' : ''}` : `the customer${o.count ? ' and the orders' : ''}`
  return `You can restore ${what} for 30 days, from More, then Deleted items.`
}

/**
 * Asks before the Delete of a Product or Customer, and names how many Orders go with it. It shows once the count has
 * loaded from the phone's copy, so the words never change under the Staff member's thumb.
 */
export function DeleteItemQuestion({
  kind,
  item,
  staffId,
  onCancel,
  onDeleted,
}: {
  kind: Kind
  item: { id: string; name: string }
  staffId: string
  onCancel: () => void
  onDeleted: (name: string) => void
}) {
  const orders = useOrdersWith(kind, item.id)
  const deleteRecord = useDeleteRecord(kind === 'product' ? 'products' : 'customers', staffId)
  const { saving, failed, run } = useSave(
    () => deleteRecord(item.id),
    () => onDeleted(item.name),
  )
  if (!orders) return null
  return (
    <Question
      title={`Delete ${item.name}?`}
      note={note(kind, orders)}
      confirmLabel={orders.count ? `Delete ${kind} and ${plural(orders.count, 'order')}` : `Delete ${kind}`}
      busy={saving}
      onConfirm={run}
      onCancel={onCancel}
    >
      <p>{effect(kind, orders)}</p>
      {failed && <Notice tone="problem">The {kind} did not delete on this phone. Try again.</Notice>}
    </Question>
  )
}
