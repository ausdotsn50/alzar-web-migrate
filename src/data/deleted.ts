import { peso } from './money'
import { dayLabel, storedTime, whenText } from './when'
import { plural } from './words'

/** How many days a deleted item can still be restored, before the Wipe. */
export const KEPT_DAYS = 30

const DAY_MS = 86_400_000

/**
 * A deleted item of the last 30 days, as the server lists it. For a Product or Customer, the Orders and their total are
 * those that its Restore brings back. For an Order, an Expense, or an entry of the Log book (#102), the amount is its
 * own. The name of a Delivery count or an Utang is its units and Product, "110 × Round gallon refill".
 */
export type DeletedItem = {
  kind: 'product' | 'customer' | 'order' | 'expense' | 'delivery_count' | 'utang' | 'utang_payment' | 'write_off'
  id: string
  name: string
  amount_centavos: number
  orders_count: number | null
  deleted_at: string
  deleted_by_name: string | null
  /** The Customer of an Utang, an Utang payment, or a Write-off, else null. */
  customer_name: string | null
  /** The Business day of an entry of the Log book, as "2026-12-12", else null. */
  business_day: string | null
}

/** The server would not restore the item, and says why, for example "Restore the product Round first. …". */
export class RestoreRefused extends Error {}

/** Days left to restore an item: 30 on the day of its Delete, and never below 1 while it is still listed. */
export function daysLeft(deletedAt: Date, now: Date = new Date()): number {
  return Math.max(1, KEPT_DAYS - Math.floor((now.getTime() - deletedAt.getTime()) / DAY_MS))
}

const KIND_WORD = { product: 'Product', customer: 'Customer', order: 'Order' } as const

/**
 * The word for each kind on the Restore button, and in the gray line of an entry with an amount of its own. A payment
 * and a write-off use the words of their Delete button.
 */
const WORD: Record<DeletedItem['kind'], string> = {
  product: 'product',
  customer: 'customer',
  order: 'order',
  expense: 'expense',
  delivery_count: 'delivery count',
  utang: 'utang',
  utang_payment: 'payment',
  write_off: 'write-off',
}

/**
 * "Customer and 3 orders | 12 days left", "₱150.00 expense | 30 days left", "₱60.00 payment of Ana Reyes | 30 days
 * left": the gray line of a deleted item.
 */
export function deletedDetail(item: DeletedItem, now: Date = new Date()): string {
  const kind = item.kind
  const what =
    kind === 'product' || kind === 'customer' || kind === 'order'
      ? `${KIND_WORD[kind]}${item.orders_count ? ` and ${plural(item.orders_count, 'order')}` : ''}`
      : `${peso(item.amount_centavos)} ${WORD[kind]}${item.customer_name ? ` of ${item.customer_name}` : ''}`
  return `${what} | ${plural(daysLeft(storedTime(item.deleted_at), now), 'day')} left`
}

/** What comes back with a Restore, and what it does to Revenue, Net income, or the balance. */
function restoreBody(item: DeletedItem): string {
  const amount = peso(item.amount_centavos)
  const balance = `the balance${item.customer_name ? ` of ${item.customer_name}` : ''}`
  const day = item.business_day ? ` on ${dayLabel(item.business_day)}` : ''
  const orders = item.orders_count ?? 0
  switch (item.kind) {
    case 'expense':
      return `This ${amount} expense counts in Net income again on its day in the Log book.`
    case 'order':
      return 'This order counts in Revenue again on the day it was logged.'
    // The entries of the Log book (#102).
    case 'delivery_count':
      return `This ${amount} delivery count adds to Revenue again${day}.`
    case 'utang':
      return `This ${amount} utang adds to ${balance} again. Revenue stays the same.`
    case 'utang_payment':
    case 'write_off':
      return `This ${amount} ${WORD[item.kind]} lowers ${balance} again. Revenue stays the same.`
    default:
      return orders
        ? `This also brings back the ${plural(orders, 'order')} that went with it, worth ${amount}. ${orders === 1 ? 'It counts' : 'They count'} in Revenue again.`
        : `No orders went with this ${item.kind}.`
  }
}

/** The words of the question before a Restore: what comes back, who deleted it and when, and the button. */
export function restoreWords(item: DeletedItem, now: Date = new Date()): { body: string; note: string; confirmLabel: string } {
  const orders = item.orders_count ?? 0
  const who = item.deleted_by_name ? ` by ${item.deleted_by_name}` : ''
  return {
    body: restoreBody(item),
    note: `Deleted${who} ${whenText(storedTime(item.deleted_at), now)}.`,
    confirmLabel:
      (item.kind === 'product' || item.kind === 'customer') && orders
        ? `Restore ${item.kind} and ${plural(orders, 'order')}`
        : `Restore ${WORD[item.kind]}`,
  }
}
