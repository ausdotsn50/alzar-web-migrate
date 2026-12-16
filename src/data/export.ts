import { utils, write, type WorkBook } from 'xlsx'
import type { DeliveryCountLine } from './deliveries'
import type { ExpenseLine } from './expenses'
import type { DayRange, SalesReport } from './report'
import type { OrderLine } from './sales'
import { typeLabel } from './station'
import { sortableStamp, storedTime } from './when'

// The Excel export of the Sales report (ticket #14, point 4): one .xlsx file for the range, with the sheets By day,
// Orders, Deliveries, and Expenses. Money is in pesos, as numbers with two decimals, so Excel can add them up. An
// Expense (#97) and a Delivery count (#98) show under their Business day.

/** "alzar-2026-12-01-to-2026-12-31.xlsx" */
export const exportFileName = ({ from, to }: DayRange) => `alzar-${from}-to-${to}.xlsx`

const PESOS = '#,##0.00'
const pesos = (centavos: number) => centavos / 100
/** "2026-12-14 09:00", so the column sorts in time order in Excel. */
const stamp = (loggedAt: string) => sortableStamp(storedTime(loggedAt))
const oldestFirst = <T extends { logged_at: string }>(list: T[]) => [...list].sort((a, b) => storedTime(a.logged_at).getTime() - storedTime(b.logged_at).getTime())

/** A sheet from rows, with the money columns shown as pesos. */
function sheet(rows: (string | number)[][], moneyColumns: number[]) {
  const ws = utils.aoa_to_sheet(rows)
  for (let r = 1; r < rows.length; r++) {
    for (const c of moneyColumns) {
      const cell = ws[utils.encode_cell({ r, c })]
      if (cell?.t === 'n') cell.z = PESOS
    }
  }
  return ws
}

/** Expenses by Business day, oldest first, then by logged time. */
const byDayThenTime = (a: ExpenseLine, b: ExpenseLine) =>
  a.business_day.localeCompare(b.business_day) || storedTime(a.logged_at).getTime() - storedTime(b.logged_at).getTime()

/** Delivery counts by Business day, oldest first, then by logged time. */
const countsByDay = (a: DeliveryCountLine, b: DeliveryCountLine) =>
  a.business_day.localeCompare(b.business_day) || storedTime(a.logged_at).getTime() - storedTime(b.logged_at).getTime()

/** The workbook of a range: the report's By day, then the range's Orders, Delivery counts, and Expenses, oldest first. */
export function exportWorkbook(report: SalesReport, orders: OrderLine[], expenses: ExpenseLine[], counts: DeliveryCountLine[]): WorkBook {
  const wb = utils.book_new()
  const days = [...report.byDay].reverse()
  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date', 'Revenue', 'Expenses', 'Net income'],
        ...days.map((d) => [d.day, pesos(d.revenueCentavos), pesos(d.expensesCentavos), pesos(d.netCentavos)]),
        ['Total', pesos(report.revenueCentavos), pesos(report.expensesCentavos), pesos(report.netCentavos)],
      ],
      [1, 2, 3],
    ),
    'By day',
  )
  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date and time', 'Product', 'Quantity', 'Type', 'Customer', 'Unit price', 'Delivery fee per unit', 'Total', 'Logged by'],
        ...oldestFirst(orders).map((o) => [
          stamp(o.logged_at),
          o.product_name,
          o.quantity,
          typeLabel(o.type),
          o.customer_name ?? '',
          pesos(o.unit_price_centavos),
          pesos(o.delivery_fee_centavos),
          pesos(o.total_centavos),
          o.logged_by_name ?? '',
        ]),
      ],
      [5, 6, 7],
    ),
    'Orders',
  )
  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date', 'Product', 'Units', 'Unit price', 'Delivery fee per unit', 'Total', 'Logged by'],
        ...[...counts].sort(countsByDay).map((c) => [
          c.business_day,
          c.product_name,
          c.units,
          pesos(c.unit_price_centavos),
          pesos(c.delivery_fee_centavos),
          pesos(c.total_centavos),
          c.logged_by_name ?? '',
        ]),
      ],
      [3, 4, 5],
    ),
    'Deliveries',
  )
  utils.book_append_sheet(
    wb,
    sheet(
      [['Date', 'Title', 'Amount', 'Logged by'], ...[...expenses].sort(byDayThenTime).map((e) => [e.business_day, e.title, pesos(e.amount_centavos), e.logged_by_name ?? ''])],
      [2],
    ),
    'Expenses',
  )
  return wb
}

/** The workbook as an .xlsx file. */
export function workbookFile(wb: WorkBook, name: string): File {
  const bytes: ArrayBuffer = write(wb, { bookType: 'xlsx', type: 'array', compression: true })
  return new File([bytes], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
