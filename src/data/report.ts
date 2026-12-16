import type { DeliveryCountLine } from './deliveries'
import type { ExpenseLine } from './expenses'
import { summarize, type OrderLine, type TypeTotal } from './sales'
import { businessDay, storedTime } from './when'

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

const DAY_MS = 86_400_000
const asDate = (day: string) => new Date(`${day}T00:00:00Z`)

/** The Business day `n` days after `day` (before, for a negative n). */
export function addDays(day: string, n: number): string {
  return new Date(asDate(day).getTime() + n * DAY_MS).toISOString().slice(0, 10)
}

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

export type DayTotals = { day: string; revenueCentavos: number; expensesCentavos: number; netCentavos: number }

export type SalesReport = {
  revenueCentavos: number
  expensesCentavos: number
  netCentavos: number
  walkIn: TypeTotal
  /** The Delivery counts of the range and its late Delivery orders (#98). */
  delivery: TypeTotal
  /** Units and pesos of each Product sold, both sources added up, most pesos first. */
  byProduct: { productId: string; name: string; units: number; centavos: number }[]
  /** One row for each Business day of the range, newest first, days with nothing sold included. */
  byDay: DayTotals[]
}

/**
 * The report of a range. Orders, Delivery counts, and Expenses outside it are left out; the caller leaves out deleted
 * ones. An Order counts on the day when staff logged it, and an Expense (#97) and a Delivery count (#98) on their
 * Business day.
 */
export function salesReport(range: DayRange, orders: OrderLine[], expenses: ExpenseLine[], counts: DeliveryCountLine[]): SalesReport {
  const inRange = (loggedAt: string) => {
    const day = businessDay(storedTime(loggedAt))
    return day >= range.from && day <= range.to ? day : null
  }
  const revenueByDay = new Map<string, number>()
  const expensesByDay = new Map<string, number>()
  const counted: OrderLine[] = []
  for (const o of orders) {
    const day = inRange(o.logged_at)
    if (!day) continue
    counted.push(o)
    revenueByDay.set(day, (revenueByDay.get(day) ?? 0) + o.total_centavos)
  }
  let expensesCentavos = 0
  for (const e of expenses) {
    const day = e.business_day
    if (day < range.from || day > range.to) continue
    expensesCentavos += e.amount_centavos
    expensesByDay.set(day, (expensesByDay.get(day) ?? 0) + e.amount_centavos)
  }
  const sales = summarize(counted)
  const delivery = { ...sales.delivery }
  const byProduct = new Map(sales.byProduct.map((r) => [r.productId, { ...r }]))
  let revenueCentavos = sales.revenueCentavos
  for (const c of counts) {
    if (c.business_day < range.from || c.business_day > range.to) continue
    revenueCentavos += c.total_centavos
    revenueByDay.set(c.business_day, (revenueByDay.get(c.business_day) ?? 0) + c.total_centavos)
    delivery.count += 1
    delivery.units += c.units
    delivery.centavos += c.total_centavos
    const row = byProduct.get(c.product_id) ?? { productId: c.product_id, name: c.product_name, units: 0, centavos: 0 }
    row.units += c.units
    row.centavos += c.total_centavos
    byProduct.set(c.product_id, row)
  }
  const byDay: DayTotals[] = []
  for (let day = range.to; day >= range.from; day = addDays(day, -1)) {
    const revenue = revenueByDay.get(day) ?? 0
    const spent = expensesByDay.get(day) ?? 0
    byDay.push({ day, revenueCentavos: revenue, expensesCentavos: spent, netCentavos: revenue - spent })
  }
  return {
    revenueCentavos,
    expensesCentavos,
    netCentavos: revenueCentavos - expensesCentavos,
    walkIn: sales.walkIn,
    delivery,
    byProduct: [...byProduct.values()].sort((a, b) => b.centavos - a.centavos || a.name.localeCompare(b.name)),
    byDay,
  }
}
