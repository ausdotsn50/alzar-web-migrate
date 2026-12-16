// The figures of one Business day (#95), worked out from the phone's copy, so they show offline and change at once
// after a Delete. The Log book, the strip on the Walk-in tab, the Sales report, and its Excel file use this module (#104).
import { type DeliveryCountLine, useDeliveryCountsOfDay } from './deliveries'
import { type ExpenseLine, useExpensesOfDay } from './expenses'
import { type OrderLine, useOrdersOfDay } from './sales'
import { addDays } from './when'

/** The entries of one part of the figures: how many, their units, and their total. */
export type PartTotal = { count: number; units: number; centavos: number }

export type DayFigures = {
  /** Revenue: the total of the Orders of the day, Walk-in and Delivery, and of its Delivery counts (#98). */
  revenueCentavos: number
  expensesCentavos: number
  /** Revenue minus Expenses. It can be below zero. */
  netCentavos: number
  /** How many Orders the day has, Walk-in and Delivery. */
  orderCount: number
  walkIn: PartTotal
  /** The Delivered part: the Delivery counts of the day and its late Delivery orders, how many and their total. */
  delivered: PartTotal
}

/**
 * The figures of the Orders, Expenses, and Delivery counts given, of one day or of a whole range. The caller leaves out
 * deleted ones. A walk-in Utang counts as a sale (#99).
 */
export function dayFigures(orders: OrderLine[], expenses: ExpenseLine[], counts: DeliveryCountLine[]): DayFigures {
  const total = (list: { units: number; total_centavos: number }[]): PartTotal => ({
    count: list.length,
    units: list.reduce((sum, o) => sum + o.units, 0),
    centavos: list.reduce((sum, o) => sum + o.total_centavos, 0),
  })
  const asUnits = (list: OrderLine[]) => list.map((o) => ({ units: o.quantity, total_centavos: o.total_centavos }))
  const walkIn = total(asUnits(orders.filter((o) => o.type === 'walk-in')))
  const delivered = total([...asUnits(orders.filter((o) => o.type === 'delivery')), ...counts])
  const revenueCentavos = walkIn.centavos + delivered.centavos
  const expensesCentavos = expenses.reduce((sum, e) => sum + e.amount_centavos, 0)
  return { revenueCentavos, expensesCentavos, netCentavos: revenueCentavos - expensesCentavos, orderCount: orders.length, walkIn, delivered }
}

export type Day = {
  figures: DayFigures
  /** Walk-in orders, newest first. */
  walkIns: OrderLine[]
  /** Late Delivery orders, newest first. Staff no longer log them, but an old phone can still send one. */
  deliveries: OrderLine[]
  /** Delivery counts, newest first (#98). */
  deliveryCounts: DeliveryCountLine[]
  /** Expenses, newest first. */
  expenses: ExpenseLine[]
}

/**
 * The entries and the figures of one Business day, as "2026-12-14". An Order belongs to the day when staff logged it,
 * by Philippine time. An Expense (#97) and a Delivery count (#98) belong to their Business day.
 */
export function useDay(day: string): Day {
  const orders = useOrdersOfDay(day)
  const expenses = useExpensesOfDay(day)
  const deliveryCounts = useDeliveryCountsOfDay(day)
  return {
    figures: dayFigures(orders, expenses, deliveryCounts),
    walkIns: orders.filter((o) => o.type === 'walk-in'),
    deliveries: orders.filter((o) => o.type === 'delivery'),
    deliveryCounts,
    expenses,
  }
}

const monthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const weekdayMonthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })

/** The name of a day in the Log book: "Today, Dec 14", "Yesterday, Dec 13", else "Sat, Dec 12". */
export function dayName(day: string, today: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  if (day === today) return `Today, ${monthDay.format(date)}`
  if (day === addDays(today, -1)) return `Yesterday, ${monthDay.format(date)}`
  return dayLabel(day)
}

/** A day as "Sat, Dec 12", whatever day today is, as in the lists of utang. */
export function dayLabel(day: string): string {
  return weekdayMonthDay.format(new Date(`${day}T00:00:00Z`))
}
