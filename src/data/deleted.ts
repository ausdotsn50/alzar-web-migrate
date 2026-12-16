import { peso } from './money'
import { storedTime, whenText } from './when'
import { plural } from './words'

/** How many days a deleted item can still be restored, before the Wipe. */
export const KEPT_DAYS = 30

const DAY_MS = 86_400_000

/**
 * A deleted item of the last 30 days, as the server lists it. For a Product or Customer, the Orders and their total are
 * those that its Restore brings back. For an Order or an Expense, the amount is its own.
 */
export type DeletedItem = {
  kind: 'product' | 'customer' | 'order' | 'expense'
  id: string
  name: string
  amount_centavos: number
  orders_count: number | null
  deleted_at: string
  deleted_by_name: string | null
}

/** The server would not restore the item, and says why, for example "Restore the product Round first. …". */
export class RestoreRefused extends Error {}

/** Days left to restore an item: 30 on the day of its Delete, and never below 1 while it is still listed. */
export function daysLeft(deletedAt: Date, now: Date = new Date()): number {
  return Math.max(1, KEPT_DAYS - Math.floor((now.getTime() - deletedAt.getTime()) / DAY_MS))
}

const KIND_WORD = { product: 'Product', customer: 'Customer', order: 'Order' } as const

/** "Customer and 3 orders | 12 days left", "₱150.00 expense | 30 days left": the gray line of a deleted item. */
export function deletedDetail(item: DeletedItem, now: Date = new Date()): string {
  const what = item.kind === 'expense' ? `${peso(item.amount_centavos)} expense` : `${KIND_WORD[item.kind]}${item.orders_count ? ` and ${plural(item.orders_count, 'order')}` : ''}`
  return `${what} | ${plural(daysLeft(storedTime(item.deleted_at), now), 'day')} left`
}

/** The words of the question before a Restore: what comes back, who deleted it and when, and the button. */
export function restoreWords(item: DeletedItem, now: Date = new Date()): { body: string; note: string; confirmLabel: string } {
  const orders = item.orders_count ?? 0
  const body =
    item.kind === 'expense'
      ? `This ${peso(item.amount_centavos)} expense counts in Net income again on its day in the Log book.`
      : item.kind === 'order'
        ? 'This order counts in Revenue again on the day it was logged.'
        : orders
          ? `This also brings back the ${plural(orders, 'order')} that went with it, worth ${peso(item.amount_centavos)}. ${orders === 1 ? 'It counts' : 'They count'} in Revenue again.`
          : `No orders went with this ${item.kind}.`
  const who = item.deleted_by_name ? ` by ${item.deleted_by_name}` : ''
  return {
    body,
    note: `Deleted${who} ${whenText(storedTime(item.deleted_at), now)}.`,
    confirmLabel: (item.kind === 'product' || item.kind === 'customer') && orders ? `Restore ${item.kind} and ${plural(orders, 'order')}` : `Restore ${item.kind}`,
  }
}
