import { useDeliveryCountsWith, type DeliveryCountsWith } from '../data/deliveries'
import { peso } from '../data/money'
import { useOrdersWith, type ItemKind, type OrdersWith } from '../data/sales'
import { useDeleteRecord } from '../data/station'
import { useUtangWith, type UtangWith } from '../data/utang'
import { entries, entryParts, entryTotal, listOf, onlyOrders, plural, type EntryCounts } from '../data/words'
import { useSave } from '../ui/Form'
import { Question } from '../ui/Question'
import { Notice } from '../ui/Screen'

/** Everything that the Delete of a Product or Customer takes with it (#29, #103). */
type Taken = { orders: OrdersWith; deliveryCounts: DeliveryCountsWith; utang: UtangWith }

/** How many of each kind go. A Product has no payments or Write-offs of its own, and a Customer no Delivery counts. */
function countsOf(kind: ItemKind, t: Taken): EntryCounts {
  return kind === 'product'
    ? { orders: t.orders.count, deliveryCounts: t.deliveryCounts.count, utangs: t.utang.utangs }
    : { orders: t.orders.count, utangs: t.utang.utangs, payments: t.utang.payments, writeOffs: t.utang.writeOffs }
}

/** What a Delete does to the Orders of the item, in prototype D's words. */
function ordersEffect(kind: ItemKind, o: OrdersWith): string {
  const stop = `${o.count === 1 ? 'It stops' : 'They stop'} counting in Revenue.`
  if (kind === 'product') return `This also deletes its ${plural(o.count, 'order')}, worth ${peso(o.centavos)}. ${stop}`
  const today =
    o.today === 0
      ? ''
      : o.count === 1
        ? ' It is from today.'
        : o.today === o.count
          ? ' All of them are from today.'
          : ` ${o.today} of them ${o.today === 1 ? 'is' : 'are'} from today.`
  return `This also deletes this customer’s ${plural(o.count, 'order')}, worth ${peso(o.centavos)}. ${stop}${today}`
}

/**
 * What a Delete does, one paragraph each: to Revenue, then to what customers owe. The Orders keep the words of ticket
 * #29. A Product also names its Delivery counts and how much Utang goes. A Customer also names their other entries and
 * the Balance (#103).
 */
function effects(kind: ItemKind, t: Taken): string[] {
  const { orders: o, deliveryCounts: d, utang: u } = t
  if (entryTotal(countsOf(kind, t)) === 0) return [kind === 'product' ? 'It has no orders.' : 'This customer has no orders.']
  const lines: string[] = []
  if (kind === 'product') {
    if (o.count && d.count) {
      lines.push(
        `This also deletes its ${plural(o.count, 'order')} and ${plural(d.count, 'delivery count')}, worth ${peso(o.centavos + d.centavos)}. They stop counting in Revenue.`,
      )
    } else if (o.count) {
      lines.push(ordersEffect(kind, o))
    } else if (d.count) {
      lines.push(
        `This also deletes its ${plural(d.count, 'delivery count')}, worth ${peso(d.centavos)}. ${d.count === 1 ? 'It stops' : 'They stop'} counting in Revenue.`,
      )
    }
    if (u.utangCentavos > 0) {
      const also = u.utangs ? `${lines.length ? 'It also deletes' : 'This also deletes'} ${u.utangs} utang. ` : ''
      lines.push(`${also}Customers owe ${peso(u.utangCentavos)} less. Payments and write-offs stay.`)
    }
    return lines
  }
  if (o.count) lines.push(ordersEffect(kind, o))
  const others = entryParts({ utangs: u.utangs, payments: u.payments, writeOffs: u.writeOffs })
  if (others.length) lines.push(`${lines.length ? 'It also deletes' : 'This also deletes'} their ${listOf(others)}.`)
  if (u.balanceCentavos > 0) lines.push(`This customer still owes ${peso(u.balanceCentavos)}.`)
  if (u.balanceCentavos < 0) lines.push(`This customer paid ${peso(-u.balanceCentavos)} too much.`)
  return lines
}

/** "orders" while every entry is an Order, as before #103, else "entries". */
const entriesWord = (c: EntryCounts) => (onlyOrders(c) ? 'orders' : 'entries')

function note(kind: ItemKind, c: EntryCounts): string {
  const some = entryTotal(c) > 0
  const what = kind === 'product' ? `it${some ? ` and its ${entriesWord(c)}` : ''}` : `the customer${some ? ` and the ${entriesWord(c)}` : ''}`
  return `You can restore ${what} for 30 days, from More, then Deleted items.`
}

function confirmLabel(kind: ItemKind, c: EntryCounts): string {
  const total = entryTotal(c)
  if (!total) return `Delete ${kind}`
  return `Delete ${kind} and ${onlyOrders(c) ? plural(total, 'order') : entries(total)}`
}

/**
 * Asks before the Delete of a Product or Customer, and names what goes with it: its Orders, Delivery counts, Utang,
 * payments, and Write-offs, how much Utang goes, and the Balance. It shows once all of it has loaded from the phone's
 * copy, so the words never change under the Staff member's thumb.
 */
export function DeleteItemQuestion({
  kind,
  item,
  staffId,
  onCancel,
  onDeleted,
}: {
  kind: ItemKind
  item: { id: string; name: string }
  staffId: string
  onCancel: () => void
  onDeleted: (name: string) => void
}) {
  const orders = useOrdersWith(kind, item.id)
  const deliveryCounts = useDeliveryCountsWith(kind === 'product' ? item.id : '')
  const utang = useUtangWith(kind, item.id)
  const deleteRecord = useDeleteRecord(kind === 'product' ? 'products' : 'customers', staffId)
  const { saving, failed, run } = useSave(
    () => deleteRecord(item.id),
    () => onDeleted(item.name),
  )
  if (!orders || !deliveryCounts || !utang) return null
  const taken = { orders, deliveryCounts, utang }
  const counts = countsOf(kind, taken)
  return (
    <Question
      title={`Delete ${item.name}?`}
      note={note(kind, counts)}
      confirmLabel={confirmLabel(kind, counts)}
      busy={saving}
      onConfirm={run}
      onCancel={onCancel}
    >
      {effects(kind, taken).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {failed && <Notice tone="problem">The {kind} did not delete on this phone. Try again.</Notice>}
    </Question>
  )
}
