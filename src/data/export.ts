import { utils, write, type WorkBook } from 'xlsx'
import type { DayFigures } from './day'
import type { DeliveryCountLine } from './deliveries'
import type { ExpenseLine } from './expenses'
import type { DayRange, SalesReport } from './report'
import type { OrderLine } from './sales'
import { businessDay, sortableStamp, storedTime } from './when'

// The Excel export of the Sales report (ticket #14, point 4, and #104): one .xlsx file for the range, with the sheets
// By day, Deliveries, Walk-ins, and Expenses. Money is in pesos, as numbers with two decimals, so Excel can add them up.
// A Delivery count (#98) and an Expense (#97) show under their Business day, and a late Delivery order under the day
// when staff logged it. Utang, Utang payments, and Write-offs stay out, and a walk-in Utang shows as a normal sale.

/** "alzar-2026-12-01-to-2026-12-31.xlsx" */
export const exportFileName = ({ from, to }: DayRange) => `alzar-${from}-to-${to}.xlsx`

const PESOS = '#,##0.00'
const pesos = (centavos: number) => centavos / 100
const time = (loggedAt: string) => storedTime(loggedAt).getTime()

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

/** Entries by day, oldest first, then by logged time. */
const byDayThenTime = <T extends { day: string; logged_at: string }>(a: T, b: T) => a.day.localeCompare(b.day) || time(a.logged_at) - time(b.logged_at)

/**
 * The workbook of a range: the report's By day, then the range's deliveries, Walk-in orders, and Expenses, oldest
 * first. The entries are the ones that the report counted.
 */
export function exportWorkbook(report: SalesReport, orders: OrderLine[], expenses: ExpenseLine[], counts: DeliveryCountLine[]): WorkBook {
  const wb = utils.book_new()
  const days = [...report.byDay].reverse()
  const figures = (f: DayFigures) => [f.delivered.units, pesos(f.delivered.centavos), pesos(f.walkIn.centavos), pesos(f.revenueCentavos), pesos(f.expensesCentavos), pesos(f.netCentavos)]
  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date', 'Delivered units', 'Delivery', 'Walk-in', 'Revenue', 'Expenses', 'Net income'],
        ...days.map((d) => [d.day, ...figures(d)]),
        ['Total', ...figures(report)],
      ],
      [2, 3, 4, 5, 6],
    ),
    'By day',
  )

  // A late Delivery order from an old phone sits with the Delivery counts, under the day when staff logged it.
  const deliveries = [
    ...counts.map((c) => ({ ...c, day: c.business_day })),
    ...orders
      .filter((o) => o.type === 'delivery')
      .map((o) => ({ ...o, day: businessDay(storedTime(o.logged_at)), units: o.quantity })),
  ].sort(byDayThenTime)
  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date', 'Product', 'Units', 'Unit price', 'Delivery fee per unit', 'Total', 'Logged by'],
        ...deliveries.map((d) => [
          d.day,
          d.product_name,
          d.units,
          pesos(d.unit_price_centavos),
          pesos(d.delivery_fee_centavos),
          pesos(d.total_centavos),
          d.logged_by_name ?? '',
        ]),
      ],
      [3, 4, 5],
    ),
    'Deliveries',
  )

  const walkIns = orders.filter((o) => o.type === 'walk-in').sort((a, b) => time(a.logged_at) - time(b.logged_at))
  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date and time', 'Product', 'Units', 'Customer', 'Unit price', 'Total', 'Logged by'],
        ...walkIns.map((o) => [
          // "2026-12-14 09:00", so the column sorts in time order in Excel.
          sortableStamp(storedTime(o.logged_at)),
          o.product_name,
          o.quantity,
          o.customer_name ?? '',
          pesos(o.unit_price_centavos),
          pesos(o.total_centavos),
          o.logged_by_name ?? '',
        ]),
      ],
      [4, 5],
    ),
    'Walk-ins',
  )

  utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Date', 'Title', 'Amount', 'Logged by'],
        ...expenses
          .map((e) => ({ ...e, day: e.business_day }))
          .sort(byDayThenTime)
          .map((e) => [e.day, e.title, pesos(e.amount_centavos), e.logged_by_name ?? '']),
      ],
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
