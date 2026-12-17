import { peso } from './money'
import { dayLabel, storedTime, whenText } from './when'
import { entries, entryParts, listOf, onlyOrders, entryTotal, plural, type EntryCounts } from './words'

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
  /**
   * For a Product or Customer, how many of each new kind of entry its Restore brings back (#103). Null for a kind that
   * cannot belong to it, and for every other item.
   */
  delivery_counts_count?: number | null
  utangs_count?: number | null
  utang_payments_count?: number | null
  write_offs_count?: number | null
}

/** What a Restore of a Product or Customer brings back, by kind. */
function countsOf(item: DeletedItem): EntryCounts {
  return {
    orders: item.orders_count,
    deliveryCounts: item.delivery_counts_count,
    utangs: item.utangs_count,
    payments: item.utang_payments_count,
    writeOffs: item.write_offs_count,
  }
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
 * "Customer and 3 orders | 12 days left", "Customer, 3 orders, and 1 utang | 12 days left", "₱150.00 expense | 30 days
 * left", "₱60.00 payment of Ana Reyes | 30 days left": the gray line of a deleted item.
 */
export function deletedDetail(item: DeletedItem, now: Date = new Date()): string {
  const kind = item.kind
  const what =
    kind === 'product' || kind === 'customer'
      ? listOf([KIND_WORD[kind], ...entryParts(countsOf(item))])
      : kind === 'order'
        ? KIND_WORD[kind]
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
    default: {
      // A Product or Customer. Orders keep the words of ticket #33. The other kinds that went with it follow (#103).
      const others = entryParts({ ...countsOf(item), orders: 0 })
      if (!orders) return others.length ? `This also brings back the ${listOf(others)} that went with it.` : `No orders went with this ${item.kind}.`
      const back = `This also brings back the ${plural(orders, 'order')} that went with it, worth ${amount}. ${orders === 1 ? 'It counts' : 'They count'} in Revenue again.`
      return others.length ? `${back} It also brings back ${listOf(others)}.` : back
    }
  }
}

/** "Restore customer and 3 orders", "Restore customer and 5 entries", "Restore customer". */
function itemRestoreLabel(item: DeletedItem): string {
  const counts = countsOf(item)
  const total = entryTotal(counts)
  if (!total) return `Restore ${item.kind}`
  return `Restore ${item.kind} and ${onlyOrders(counts) ? plural(total, 'order') : entries(total)}`
}

/** The words of the question before a Restore: what comes back, who deleted it and when, and the button. */
export function restoreWords(item: DeletedItem, now: Date = new Date()): { body: string; note: string; confirmLabel: string } {
  const who = item.deleted_by_name ? ` by ${item.deleted_by_name}` : ''
  return {
    body: restoreBody(item),
    note: `Deleted${who} ${whenText(storedTime(item.deleted_at), now)}.`,
    confirmLabel: item.kind === 'product' || item.kind === 'customer' ? itemRestoreLabel(item) : `Restore ${WORD[item.kind]}`,
  }
}
