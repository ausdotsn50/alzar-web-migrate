import { dayFigures, type DayFigures } from './day'
import type { DeliveryCountLine } from './deliveries'
import type { ExpenseLine } from './expenses'
import type { OrderLine } from './sales'
import { addDays, businessDay, storedTime } from './when'

// The Sales report (tickets #14 and #18, item 14): Net income, Revenue, and Expenses for a range of Business days, from the Orders,
// Delivery counts, and Expenses on the phone.

/** A range of Business days, both ends included, as "2026-12-01". */
export type DayRange = { from: string; to: string }

export const RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'lastweek', label: 'Last week' },
  { key: 'month', label: 'This month' },
  { key: 'lastmonth', label: 'Last month' },
  { key: 'custom', label: 'Custom' },
] as const

export type RangeKey = (typeof RANGES)[number]['key']

const asDate = (day: string) => new Date(`${day}T00:00:00Z`)

/** The longest Custom range, in days: a year, leap day included. A longer one would make the phone slow. */
export const LONGEST_RANGE_DAYS = 366

/**
 * The days of a range chip, with `today` the Business day now. A week runs Monday to Sunday, so This week and This
 * month end today. A Custom range keeps its order, ends today at the latest, and spans 366 days at most.
 */
export function rangeOf(key: RangeKey, today: string, custom: DayRange): DayRange {
  const monday = addDays(today, -((asDate(today).getUTCDay() + 6) % 7))
  const monthStart = `${today.slice(0, 8)}01`
  const lastMonthEnd = addDays(monthStart, -1)
  switch (key) {
    case 'today':
      return { from: today, to: today }
    case 'yesterday':
      return { from: addDays(today, -1), to: addDays(today, -1) }
    case 'week':
      return { from: monday, to: today }
    case 'lastweek':
      return { from: addDays(monday, -7), to: addDays(monday, -1) }
    case 'month':
      return { from: monthStart, to: today }
    case 'lastmonth':
      return { from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd }
    case 'custom': {
      const a = custom.from > today ? today : custom.from
      const b = custom.to > today ? today : custom.to
      const [from, to] = a <= b ? [a, b] : [b, a]
      const earliest = addDays(to, -(LONGEST_RANGE_DAYS - 1))
      return { from: from < earliest ? earliest : from, to }
    }
  }
}

const shortFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const yearFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
const rowFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })

/** "Dec 1 to Dec 14, 2026", "Dec 28, 2026 to Jan 3, 2027" across a year end, or "Dec 14, 2026" for one day. */
export function rangeText({ from, to }: DayRange): string {
  if (from === to) return yearFormat.format(asDate(from))
  const start = from.slice(0, 4) === to.slice(0, 4) ? shortFormat : yearFormat
  return `${start.format(asDate(from))} to ${yearFormat.format(asDate(to))}`
}

/** "Mon, Dec 14", the date of a By day row. */
export const dayText = (day: string) => rowFormat.format(asDate(day))

/** The figures of one Business day of the range. */
export type DayTotals = DayFigures & { day: string }

/** The figures of the whole range, with By product and By day. */
export type SalesReport = DayFigures & {
  /** Units and pesos of each Product sold, both sources added up, most pesos first. */
  byProduct: { productId: string; name: string; units: number; centavos: number }[]
  /** One row for each Business day of the range, newest first, days with nothing sold included. */
  byDay: DayTotals[]
}

/**
 * The report of a range. Orders, Delivery counts, and Expenses outside it are left out; the caller leaves out deleted
 * ones. An Order counts on the day when staff logged it, and an Expense (#97) and a Delivery count (#98) on their
 * Business day. The figures of each day and of the range come from dayFigures, as on the Log book (#104).
 */
export function salesReport(range: DayRange, orders: OrderLine[], expenses: ExpenseLine[], counts: DeliveryCountLine[]): SalesReport {
  const inRange = (day: string) => day >= range.from && day <= range.to
  const days = new Map<string, { orders: OrderLine[]; expenses: ExpenseLine[]; counts: DeliveryCountLine[] }>()
  const entriesOf = (day: string) => {
    const entries = days.get(day) ?? { orders: [], expenses: [], counts: [] }
    days.set(day, entries)
    return entries
  }
  const counted = { orders: [] as OrderLine[], expenses: [] as ExpenseLine[], counts: [] as DeliveryCountLine[] }
  for (const o of orders) {
    const day = businessDay(storedTime(o.logged_at))
    if (!inRange(day)) continue
    entriesOf(day).orders.push(o)
    counted.orders.push(o)
  }
  for (const e of expenses) {
    if (!inRange(e.business_day)) continue
    entriesOf(e.business_day).expenses.push(e)
    counted.expenses.push(e)
  }
  for (const c of counts) {
    if (!inRange(c.business_day)) continue
    entriesOf(c.business_day).counts.push(c)
    counted.counts.push(c)
  }

  const byProduct = new Map<string, SalesReport['byProduct'][number]>()
  const sold = (productId: string, name: string, units: number, centavos: number) => {
    const row = byProduct.get(productId) ?? { productId, name, units: 0, centavos: 0 }
    row.units += units
    row.centavos += centavos
    byProduct.set(productId, row)
  }
  for (const o of counted.orders) sold(o.product_id, o.product_name, o.quantity, o.total_centavos)
  for (const c of counted.counts) sold(c.product_id, c.product_name, c.units, c.total_centavos)

  const byDay: DayTotals[] = []
  for (let day = range.to; day >= range.from; day = addDays(day, -1)) {
    const entries = days.get(day) ?? { orders: [], expenses: [], counts: [] }
    byDay.push({ day, ...dayFigures(entries.orders, entries.expenses, entries.counts) })
  }
  return {
    ...dayFigures(counted.orders, counted.expenses, counted.counts),
    byProduct: [...byProduct.values()].sort((a, b) => b.centavos - a.centavos || a.name.localeCompare(b.name)),
    byDay,
  }
}
