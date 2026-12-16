/** "order" or "orders", for a count. */
export const wordFor = (n: number, word: string) => (n === 1 ? word : `${word}s`)

/** "1 order", "3 orders". */
export const plural = (n: number, word: string) => `${n} ${wordFor(n, word)}`

/** "1 entry", "3 entries". */
export const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`

/** "a", "a and b", "a, b, and c". */
export function listOf(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
}

/**
 * How many entries of each kind went with the Delete of a Customer or a Product, or come back with its Restore (#103).
 * A missing or null count is none.
 */
export type EntryCounts = {
  orders?: number | null
  deliveryCounts?: number | null
  utangs?: number | null
  payments?: number | null
  writeOffs?: number | null
}

/** The count of each kind that has some, in words: ["3 orders", "2 delivery counts", "1 utang", "1 payment"]. */
export function entryParts(c: EntryCounts): string[] {
  const parts: string[] = []
  if (c.orders) parts.push(plural(c.orders, 'order'))
  if (c.deliveryCounts) parts.push(plural(c.deliveryCounts, 'delivery count'))
  // Utang has no plural form.
  if (c.utangs) parts.push(`${c.utangs} utang`)
  if (c.payments) parts.push(plural(c.payments, 'payment'))
  if (c.writeOffs) parts.push(plural(c.writeOffs, 'write-off'))
  return parts
}

/** How many entries there are in all. */
export const entryTotal = (c: EntryCounts) => (c.orders ?? 0) + (c.deliveryCounts ?? 0) + (c.utangs ?? 0) + (c.payments ?? 0) + (c.writeOffs ?? 0)

/** True when every entry is an Order, or there are none. The words of ticket #29 then stay as they were. */
export const onlyOrders = (c: EntryCounts) => entryTotal(c) === (c.orders ?? 0)
