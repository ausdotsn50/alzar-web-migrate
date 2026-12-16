// The figures of one Business day (#95), worked out from the phone's copy, so they show offline and change at once
// after a Delete. The Log book and the strip on the Walk-in tab use this module.
import { type ExpenseLine, useExpensesOfDay } from './expenses'
import { addDays } from './report'
import { type OrderLine, useOrdersOfDay } from './sales'

export type PartTotal = { count: number; centavos: number }

export type DayFigures = {
  /** Revenue: the total of the Orders of the day, Walk-in and Delivery. */
  revenueCentavos: number
  expensesCentavos: number
  /** Revenue minus Expenses. It can be below zero. */
  netCentavos: number
  /** How many Orders the day has, Walk-in and Delivery. */
  orderCount: number
  walkIn: PartTotal
  /** The Delivery orders of the day. */
  delivered: PartTotal
}

/** The figures of the Orders and Expenses of one day. The caller leaves out deleted ones. */
export function dayFigures(orders: OrderLine[], expenses: ExpenseLine[]): DayFigures {
  const total = (list: OrderLine[]): PartTotal => ({ count: list.length, centavos: list.reduce((sum, o) => sum + o.total_centavos, 0) })
  const walkIn = total(orders.filter((o) => o.type === 'walk-in'))
  const delivered = total(orders.filter((o) => o.type === 'delivery'))
  const revenueCentavos = walkIn.centavos + delivered.centavos
  const expensesCentavos = expenses.reduce((sum, e) => sum + e.amount_centavos, 0)
  return { revenueCentavos, expensesCentavos, netCentavos: revenueCentavos - expensesCentavos, orderCount: orders.length, walkIn, delivered }
}

export type Day = {
  figures: DayFigures
  /** Walk-in orders, newest first. */
  walkIns: OrderLine[]
  /** Delivery orders, newest first. */
  deliveries: OrderLine[]
  /** Expenses, newest first. */
  expenses: ExpenseLine[]
}

/**
 * The entries and the figures of one Business day, as "2026-12-14". An Order belongs to the day when staff logged it,
 * by Philippine time. An Expense belongs to its Business day (#97).
 */
export function useDay(day: string): Day {
  const orders = useOrdersOfDay(day)
  const expenses = useExpensesOfDay(day)
  return {
    figures: dayFigures(orders, expenses),
    walkIns: orders.filter((o) => o.type === 'walk-in'),
    deliveries: orders.filter((o) => o.type === 'delivery'),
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
