import { peso } from './money'
import { entryParts, listOf } from './words'

/** One line of the Change log, as the server keeps it. Times are ISO text. Values are text, money in centavos. */
export type ChangeLine = {
  id: number
  changed_at: string
  staff_name: string | null
  record_kind: 'product' | 'customer' | 'order' | 'expense' | 'fee' | 'delivery_count' | 'utang' | 'utang_payment' | 'write_off'
  record_name: string
  action: 'create' | 'edit' | 'delete' | 'restore'
  field: string | null
  old_value: string | null
  new_value: string | null
  orders_count: number | null
  /** The Business day of the entry, as "2026-12-12", only when it is not the day of the change (#97). */
  business_day: string | null
  /**
   * The name of the Customer of an Order, an Utang, an Utang payment, or a Write-off, as it was when the line was
   * written, if it had one (#99, #100, #101).
   */
  customer_name?: string | null
  /** True for a line about a walk-in Utang (#99). */
  is_utang?: boolean
  /**
   * How many of each new kind of entry went with the Delete of a Product or Customer, or came back with its Restore
   * (#103). Null on every other line.
   */
  delivery_counts_count?: number | null
  utangs_count?: number | null
  utang_payments_count?: number | null
  write_offs_count?: number | null
}

/** The filters of the Change log page, in order, with the words for "No changes to …". */
export const CHANGE_FILTERS = [
  { kind: 'all', label: 'All', empty: 'No changes yet.' },
  { kind: 'product', label: 'Products', empty: 'No changes to products.' },
  { kind: 'customer', label: 'Customers', empty: 'No changes to customers.' },
  { kind: 'order', label: 'Orders', empty: 'No changes to orders.' },
  { kind: 'delivery_count', label: 'Deliveries', empty: 'No changes to deliveries.' },
  { kind: 'utang', label: 'Utang', empty: 'No changes to utang.' },
  { kind: 'expense', label: 'Expenses', empty: 'No changes to expenses.' },
  { kind: 'fee', label: 'Fee', empty: 'No changes to fee.' },
] as const

export type ChangeFilter = (typeof CHANGE_FILTERS)[number]['kind']

/**
 * The record kinds that a filter finds, or null for all of them. Utang payments and Write-offs show under Utang
 * (spec #93). Every other filter finds its own kind.
 */
export function kindsOf(filter: ChangeFilter): ChangeLine['record_kind'][] | null {
  if (filter === 'all') return null
  if (filter === 'utang') return ['utang', 'utang_payment', 'write_off']
  return [filter]
}

/**
 * One page of the Change log from the server: the newest lines by phone time, of one kind or all, after a line already
 * shown. It rejects when the server cannot be reached.
 */
export type ChangeLogReader = (page: { kind: ChangeFilter; after?: Pick<ChangeLine, 'changed_at' | 'id'>; limit: number }) => Promise<ChangeLine[]>

const KIND_WORD = { product: 'Product', customer: 'Customer', order: 'Order', expense: 'Expense', fee: 'Fee', delivery_count: 'Delivery count', utang: 'Utang', utang_payment: 'Utang payment', write_off: 'Write-off' } as const
const DONE_WORD = { create: 'logged', edit: 'changed', delete: 'deleted', restore: 'restored' } as const

const money = (centavos: string | null) => (centavos === null ? '' : peso(Number(centavos)))
const monthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
/** " for Dec 12" when the line names a Business day, else nothing. */
const forDay = (day: string | null) => (day ? ` for ${monthDay.format(new Date(`${day}T00:00:00Z`))}` : '')

/** What changed, in a few words, then who changed it: "Price ₱22.00 to ₱25.00 | Ben". The headline names the record. */
export function changeText(line: ChangeLine): string {
  const what = changeWords(line)
  return line.staff_name ? `${what} | ${line.staff_name}` : what
}

function changeWords(line: ChangeLine): string {
  const { record_kind: kind, action, field, old_value: from, new_value: to, business_day: day, customer_name: customer, is_utang: utang } = line
  if (kind === 'fee') return `${money(from)} to ${money(to)}`
  // A walk-in Utang stays a line about an Order. It names the Customer and says that it is Utang.
  if (kind === 'order' && utang) return `Utang${customer ? ` of ${customer}` : ''} ${DONE_WORD[action]}`
  if (kind === 'expense') return `${money(to)} expense${forDay(day)} ${DONE_WORD[action]}`
  // A Delivery count (#98): "₱2,200.00 delivery count for Dec 12 logged". Its headline names the units and the Product.
  if (kind === 'delivery_count') return `${money(to)} delivery count${forDay(day)} ${DONE_WORD[action]}`
  // A delivery Utang (#100): "₱100.00 utang of Ana Reyes for Dec 12 logged". Its headline names the units and the Product.
  if (kind === 'utang') return `${money(to)} utang${customer ? ` of ${customer}` : ''}${forDay(day)} ${DONE_WORD[action]}`
  // An Utang payment and a Write-off (#101): "₱60.00 payment of Ana Reyes for Dec 12 logged". The headline is "Utang
  // payment" or "Write-off".
  if (kind === 'utang_payment') return `${money(to)} payment${customer ? ` of ${customer}` : ''}${forDay(day)} ${DONE_WORD[action]}`
  if (kind === 'write_off') return `${money(to)} write-off${customer ? ` of ${customer}` : ''}${forDay(day)} ${DONE_WORD[action]}`
  if (action === 'create') return kind === 'order' ? 'Order logged' : `New ${kind}`
  if (action === 'edit') {
    if (field === 'name') return `Name was ${from}`
    // A Customer saved with no address has empty text there (#96).
    if (field === 'address') return from ? `Address was ${from}` : 'No address before'
    return `Price ${money(from)} to ${money(to)}`
  }
  // The Delete or the Restore of a Product or Customer stays one line, with what went with it (#103): "Customer deleted
  // with 3 orders, 1 utang, and 2 payments".
  const went = entryParts({
    orders: line.orders_count,
    deliveryCounts: line.delivery_counts_count,
    utangs: line.utangs_count,
    payments: line.utang_payments_count,
    writeOffs: line.write_offs_count,
  })
  return `${KIND_WORD[kind]} ${DONE_WORD[action]}${went.length ? ` with ${listOf(went)}` : ''}`
}
