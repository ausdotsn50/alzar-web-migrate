import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { read, utils } from 'xlsx'
import { peso, signedPeso } from '../data/money'
import { dayText } from '../data/report'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #35: the Sales report, from the Orders and Expenses on the phone.

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'

// Monday 14 December 2026, 9:00 PM in Manila (UTC+8).
const NOW = new Date('2026-12-14T13:00:00.000Z')

/** An Order with a Customer is a late Delivery order, unless `type` says walk-in, as for a walk-in Utang (#99). */
type Logged = { product: string; quantity: number; unit: number; customer?: string; type?: 'walk-in'; utang?: boolean; fee?: number; at: string; deleted?: boolean }

/**
 * Orders and Expenses around two Business day edges, midnight in Manila (16:00 UTC):
 * - Dec 14: 2 × ₱28 at 9:00 AM, 1 × ₱28 at 12:00 midnight exactly; Snacks ₱15. A deleted 4 × ₱25 and a deleted ₱99.99.
 * - Dec 13: 1 × ₱25 at 11:59:59 PM.
 * - Dec 12: Electricity ₱2,850, no sales: a negative day.
 * - Dec 9: a Delivery order, 3 × (₱28 + ₱5) = ₱99.
 * - Dec 1: 2 × ₱25 at 12:00 midnight exactly.
 * - Nov 30: 1 × ₱25 at 11:59:59 PM. Nov 20: 10 × ₱28.
 */
const ORDERS: Logged[] = [
  { product: ROUND, quantity: 2, unit: 2800, at: '2026-12-14T01:00:00.000Z' },
  { product: ROUND, quantity: 1, unit: 2800, at: '2026-12-13T16:00:00.000Z' },
  { product: SLIM, quantity: 4, unit: 2500, at: '2026-12-14T02:00:00.000Z', deleted: true },
  { product: SLIM, quantity: 1, unit: 2500, at: '2026-12-13T15:59:59.000Z' },
  { product: ROUND, quantity: 3, unit: 2800, customer: ANA, fee: 500, at: '2026-12-09T03:00:00.000Z' },
  { product: SLIM, quantity: 2, unit: 2500, at: '2026-11-30T16:00:00.000Z' },
  { product: SLIM, quantity: 1, unit: 2500, at: '2026-11-30T15:59:59.000Z' },
  { product: ROUND, quantity: 10, unit: 2800, at: '2026-11-20T03:00:00.000Z' },
]

/** `day` is the Business day. Snacks has none, as an Expense from the old version that has not synced yet (#97). */
type Spent = { title: string; amount: number; at: string; day?: string; deleted?: boolean }

const EXPENSES: Spent[] = [
  { title: 'Snacks', amount: 1500, at: '2026-12-14T04:00:00.000Z' },
  { title: 'Gasoline', amount: 9999, at: '2026-12-14T05:00:00.000Z', day: '2026-12-14', deleted: true },
  { title: 'Electricity', amount: 285000, at: '2026-12-12T02:00:00.000Z', day: '2026-12-12' },
]

/** Pay of ₱500.00, logged on Dec 14 at 11:00 AM for the page of Dec 13. */
const LATE_PAY: Spent = { title: 'Pay', amount: 50000, at: '2026-12-14T03:00:00.000Z', day: '2026-12-13' }

let n = 0
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

/** A Delivery count (#98): units of one Product on one Business day, at ₱5.00 per unit more. */
type Count = { product: string; units: number; unit: number; day: string; at: string; deleted?: boolean }

async function station(more: Spent[] = [], counts: Count[] = [], sales: Logged[] = []) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?), (?, ?, ?)', [ROUND, 'Round gallon refill', 2800, SLIM, 'Slim gallon refill', 2500])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4'])
  for (const o of [...ORDERS, ...sales]) {
    const fee = o.fee ?? 0
    await db.execute(
      `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, is_utang, logged_by, logged_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nextId(),
        o.product,
        o.customer ?? null,
        o.type ?? (o.customer ? 'delivery' : 'walk-in'),
        o.quantity,
        o.unit,
        fee,
        (o.unit + fee) * o.quantity,
        o.utang ? 1 : 0,
        MARA,
        o.at,
        o.deleted ? o.at : null,
      ],
    )
  }
  for (const e of [...EXPENSES, ...more]) {
    await db.execute('INSERT INTO expenses (id, title, amount_centavos, business_day, logged_by, logged_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      nextId(),
      e.title,
      e.amount,
      e.day ?? null,
      BEN,
      e.at,
      e.deleted ? e.at : null,
    ])
  }
  for (const c of counts) {
    await db.execute(
      `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, 500, ?, ?, ?, ?)`,
      [nextId(), c.day, c.product, c.units, c.unit, (c.unit + 500) * c.units, BEN, c.at, c.deleted ? c.at : null],
    )
  }
  await markSynced(db)
  return db
}

async function openReport(more: Spent[] = [], counts: Count[] = [], sales: Logged[] = []) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await station(more, counts, sales))
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sales report Revenue, expenses, and net income' }))
  const page = screen.getByRole('dialog', { name: 'Sales report' })
  // The figures fill in once the Orders load from the phone's copy: each check of the card waits for them.
  await within(page).findByRole('heading', { name: 'By product' })
  return page
}

/** Waits for the Net income card to show these figures: a new range loads from the phone's copy. */
const expectCard = (page: HTMLElement, text: string) =>
  vi.waitFor(() => expect(within(page).getByRole('region', { name: 'Net income' })).toHaveTextContent(text))

async function choose(page: HTMLElement, chip: string) {
  await userEvent.click(within(page).getByRole('button', { name: chip }))
  expect(within(page).getByRole('button', { name: chip })).toHaveAttribute('aria-pressed', 'true')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

/**
 * Delivery counts (#98): 10 Round and 4 Slim for Dec 12, typed on Dec 13; 2 Round for Dec 13. A deleted one on Dec 13,
 * and one for Nov 30, typed on Dec 1.
 */
const COUNTS: Count[] = [
  { product: ROUND, units: 10, unit: 2800, day: '2026-12-12', at: '2026-12-13T01:00:00.000Z' },
  { product: SLIM, units: 4, unit: 2500, day: '2026-12-12', at: '2026-12-13T01:05:00.000Z' },
  { product: ROUND, units: 2, unit: 2800, day: '2026-12-13', at: '2026-12-13T10:00:00.000Z' },
  { product: SLIM, units: 50, unit: 2500, day: '2026-12-13', at: '2026-12-13T10:30:00.000Z', deleted: true },
  { product: ROUND, units: 100, unit: 2800, day: '2026-11-30', at: '2026-12-01T01:00:00.000Z' },
]

/** A walk-in Utang (#99): Ana takes 2 × ₱25 on Dec 13 at 1:00 PM and pays later. */
const UTANG_SALE: Logged = { product: SLIM, quantity: 2, unit: 2500, customer: ANA, type: 'walk-in', utang: true, at: '2026-12-13T05:00:00.000Z' }

describe('Sales report', () => {
  it('opens on This month with Net income, Revenue, Expenses, the types, and By product', async () => {
    const page = await openReport()

    expect(within(page).getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true')
    expect(await within(page).findByText('Dec 1 to Dec 14, 2026')).toBeInTheDocument()
    // Revenue ₱56 + ₱28 + ₱25 + ₱99 + ₱50 = ₱258. Expenses ₱15 + ₱2,850 = ₱2,865.
    await expectCard(page, 'Net income−₱2,607.00Revenue₱258.00Expenses₱2,865.00')
    expect(within(page).getByRole('region', { name: 'Walk-in' })).toHaveTextContent('Walk-in₱159.006 units')
    expect(within(page).getByRole('region', { name: 'Delivery' })).toHaveTextContent('Delivery₱99.003 units')
    const byProduct = within(page).getByRole('list', { name: 'By product' })
    expect(within(byProduct).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Round gallon refill 6 sold ₱183.00', 'Slim gallon refill 3 sold ₱75.00'])
  })

  it('counts an Order by its Business day in Manila, on both sides of midnight', async () => {
    const page = await openReport()

    await choose(page, 'Today')
    expect(await within(page).findByText('Dec 14, 2026')).toBeInTheDocument()
    await expectCard(page, 'Net income₱69.00Revenue₱84.00Expenses₱15.00')

    await choose(page, 'Yesterday')
    expect(await within(page).findByText('Dec 13, 2026')).toBeInTheDocument()
    await expectCard(page, 'Net income₱25.00Revenue₱25.00Expenses₱0.00')

    await choose(page, 'Last month')
    expect(await within(page).findByText('Nov 1 to Nov 30, 2026')).toBeInTheDocument()
    await expectCard(page, 'Net income₱305.00Revenue₱305.00Expenses₱0.00')
  })

  it('counts Delivery counts in Revenue, the Delivery tile, and By product, on their Business day (#98)', async () => {
    const page = await openReport([], COUNTS)

    // ₱258 of Orders + ₱330 + ₱120 + ₱66 = ₱774.
    await expectCard(page, 'Net income−₱2,091.00Revenue₱774.00Expenses₱2,865.00')
    expect(within(page).getByRole('region', { name: 'Walk-in' })).toHaveTextContent('Walk-in₱159.006 units')
    expect(within(page).getByRole('region', { name: 'Delivery' })).toHaveTextContent('Delivery₱615.0019 units')
    const byProduct = within(page).getByRole('list', { name: 'By product' })
    expect(within(byProduct).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Round gallon refill 18 sold ₱579.00', 'Slim gallon refill 7 sold ₱195.00'])

    // The one for Nov 30 counts there, though staff typed it on Dec 1.
    await choose(page, 'Last month')
    await expectCard(page, 'Revenue₱3,605.00')
  })

  it('leaves out at once the Delivery counts of a Product deleted on this phone (#98)', async () => {
    const db = await station([], COUNTS)
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sales report Revenue, expenses, and net income' }))
    const page = screen.getByRole('dialog', { name: 'Sales report' })
    await expectCard(page, 'Revenue₱774.00')

    await db.execute("UPDATE products SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [SLIM])

    // Without Slim: ₱183 of Orders, ₱330 and ₱66 of Delivery counts.
    await expectCard(page, 'Revenue₱579.00')
  })

  it('counts a late Delivery order in the Delivery tile, on the day when it was logged (#104)', async () => {
    const page = await openReport()

    // The Delivery order of Dec 9: 3 units, ₱99.00.
    await choose(page, 'Last week')
    await vi.waitFor(() => expect(within(page).getByRole('region', { name: 'Delivery' })).toHaveTextContent('Delivery₱99.003 units'))
    await choose(page, 'Custom')
    fireEvent.change(within(page).getByLabelText('From'), { target: { value: '2026-12-10' } })
    await expectCard(page, 'Revenue₱109.00')
    expect(within(page).getByRole('region', { name: 'Delivery' })).toHaveTextContent('Delivery₱0.000 units')
  })

  it('counts a walk-in Utang as a normal sale (#104)', async () => {
    const page = await openReport([], [], [UTANG_SALE])

    await choose(page, 'Yesterday')
    // ₱25.00 paid and ₱50.00 Utang.
    await expectCard(page, 'Net income₱75.00Revenue₱75.00Expenses₱0.00')
    expect(within(page).getByRole('region', { name: 'Walk-in' })).toHaveTextContent('Walk-in₱75.003 units')
    const byProduct = within(page).getByRole('list', { name: 'By product' })
    expect(within(byProduct).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Slim gallon refill 3 sold ₱75.00'])
    expect(page).not.toHaveTextContent(/utang/i)
  })

  it('shows the same figures as the Log book page of the day (#104)', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await station([LATE_PAY], COUNTS, [UTANG_SALE]))
    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    // Dec 13: ₱25.00 and ₱50.00 of walk-ins, ₱66.00 delivered, and Pay of ₱500.00.
    const logBook = await screen.findByRole('region', { name: 'Net income of the day' })
    await vi.waitFor(() => expect(logBook).toHaveTextContent('Net income of the day−₱359.00Revenue₱141.00Expenses₱500.00'))

    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sales report Revenue, expenses, and net income' }))
    const page = screen.getByRole('dialog', { name: 'Sales report' })
    await choose(page, 'Yesterday')
    await expectCard(page, 'Net income−₱359.00Revenue₱141.00Expenses₱500.00')
  })

  it('counts an Expense on its Business day, not on the day it was logged (#97)', async () => {
    const page = await openReport([LATE_PAY])

    await choose(page, 'Yesterday')
    await expectCard(page, 'Net income−₱475.00Revenue₱25.00Expenses₱500.00')

    await choose(page, 'Today')
    await expectCard(page, 'Net income₱69.00Revenue₱84.00Expenses₱15.00')
  })

  it('runs a week from Monday to Sunday', async () => {
    const page = await openReport()

    await choose(page, 'This week')
    expect(await within(page).findByText('Dec 14, 2026')).toBeInTheDocument()
    await expectCard(page, 'Revenue₱84.00')

    await choose(page, 'Last week')
    expect(await within(page).findByText('Dec 7 to Dec 13, 2026')).toBeInTheDocument()
    await expectCard(page, 'Net income−₱2,726.00Revenue₱124.00Expenses₱2,850.00')
  })

  it('runs This week from Monday on a Sunday, and Last month across a year end', async () => {
    vi.setSystemTime(new Date('2027-01-03T04:00:00.000Z')) // Sunday 3 January 2027, noon in Manila
    const page = await openReport()

    expect(await within(page).findByText('Jan 1 to Jan 3, 2027')).toBeInTheDocument()
    await choose(page, 'This week')
    expect(await within(page).findByText('Dec 28, 2026 to Jan 3, 2027')).toBeInTheDocument()
    await choose(page, 'Last week')
    expect(await within(page).findByText('Dec 21 to Dec 27, 2026')).toBeInTheDocument()
    await choose(page, 'Last month')
    expect(await within(page).findByText('Dec 1 to Dec 31, 2026')).toBeInTheDocument()
    await expectCard(page, 'Net income−₱2,607.00Revenue₱258.00Expenses₱2,865.00')
  })

  it('shows one row a day in By day, and a negative day in red with a minus sign', async () => {
    const page = await openReport()
    await choose(page, 'Last week')
    await expectCard(page, 'Revenue₱124.00')

    const byDay = within(page).getByRole('list', { name: 'By day' })
    const rows = within(byDay).getAllByRole('listitem')
    expect(rows.map((li) => li.textContent)).toEqual([
      'Sun, Dec 13₱25.00Rev: ₱25.00 | Exp: ₱0.00',
      'Sat, Dec 12−₱2,850.00Rev: ₱0.00 | Exp: ₱2,850.00',
      'Fri, Dec 11₱0.00Rev: ₱0.00 | Exp: ₱0.00',
      'Thu, Dec 10₱0.00Rev: ₱0.00 | Exp: ₱0.00',
      'Wed, Dec 9₱99.00Rev: ₱99.00 | Exp: ₱0.00',
      'Tue, Dec 8₱0.00Rev: ₱0.00 | Exp: ₱0.00',
      'Mon, Dec 7₱0.00Rev: ₱0.00 | Exp: ₱0.00',
    ])
    expect(within(rows[1]).getByText('−₱2,850.00')).toHaveClass('text-red-700')
    expect(within(rows[0]).getByText('₱25.00', { selector: 'span.font-bold' })).not.toHaveClass('text-red-700')
  })

  it('takes a Custom range that cannot end after today', async () => {
    const page = await openReport()
    await choose(page, 'Custom')

    const to = within(page).getByLabelText('To')
    expect(to).toHaveAttribute('max', '2026-12-14')
    fireEvent.change(within(page).getByLabelText('From'), { target: { value: '2026-12-12' } })
    fireEvent.change(to, { target: { value: '2026-12-20' } })

    expect(to).toHaveValue('2026-12-14')
    expect(await within(page).findByText('Dec 12 to Dec 14, 2026')).toBeInTheDocument()
    await expectCard(page, 'Net income−₱2,756.00Revenue₱109.00Expenses₱2,865.00')
  })

  it('keeps a Custom range to 366 days, and keeps a date when its field is cleared', async () => {
    const page = await openReport()
    await choose(page, 'Custom')
    fireEvent.change(within(page).getByLabelText('From'), { target: { value: '2020-01-01' } })

    expect(await within(page).findByText('Dec 14, 2025 to Dec 14, 2026')).toBeInTheDocument()
    expect(within(page).getByText('A range covers 366 days at most, so it starts on Dec 14, 2025.')).toBeInTheDocument()
    expect(within(within(page).getByRole('list', { name: 'By day' })).getAllByRole('listitem')).toHaveLength(366)

    fireEvent.change(within(page).getByLabelText('To'), { target: { value: '' } })
    expect(within(page).getByLabelText('To')).toHaveValue('2026-12-14')
  })

  it('says when nothing sold in the range', async () => {
    const page = await openReport()
    await choose(page, 'Custom')
    fireEvent.change(within(page).getByLabelText('From'), { target: { value: '2026-10-01' } })
    fireEvent.change(within(page).getByLabelText('To'), { target: { value: '2026-10-02' } })

    expect(await within(page).findByText('Nothing sold in this range.')).toBeInTheDocument()
    await expectCard(page, 'Net income₱0.00')
  })
})

describe('A change of range in one step (#120)', () => {
  afterEach(() => localStorage.clear())

  /** Records "range name | Net income" at every change of the screen, until stop. */
  function recordRange(page: HTMLElement) {
    const seen = new Set<string>()
    const note = () => {
      const name = within(page).getByRole('heading', { name: 'Sales report' }).nextElementSibling?.textContent
      const net = within(page).getByRole('region', { name: 'Net income' }).textContent?.match(/^Net income(.*?)Revenue/)?.[1]
      seen.add(`${name} | ${net}`)
    }
    const watch = new MutationObserver(note)
    watch.observe(page, { subtree: true, childList: true, characterData: true, attributes: true })
    note()
    return {
      stop: () => {
        watch.disconnect()
        return [...seen]
      },
    }
  }

  it('shows the range name and the figures of one range at all times', async () => {
    const page = await openReport()
    await choose(page, 'Today')
    await expectCard(page, 'Net income₱69.00')
    await within(page).findByText('Dec 14, 2026')

    // The rows of today hold nothing of last week, so a name that comes before the rows shows ₱0.00.
    const shown = recordRange(page)
    await choose(page, 'Last week')
    await expectCard(page, 'Net income−₱2,726.00')
    await within(page).findByText('Dec 7 to Dec 13, 2026')

    expect(shown.stop()).toEqual(['Dec 14, 2026 | ₱69.00', 'Dec 7 to Dec 13, 2026 | −₱2,726.00'])
  })

  it('with the slow switch of the preview on, names the new range with a spinner after 1 second and fades the figures until its rows arrive', { timeout: 15000 }, async () => {
    const page = await openReport()
    await expectCard(page, 'Net income−₱2,607.00')
    await userEvent.click(within(page).getByRole('button', { name: 'Slow switch (3 s): Off' }))
    const name = () => within(page).getByRole('heading', { name: 'Sales report' }).nextElementSibling!.textContent
    const busy = () => within(page).getByRole('region', { name: 'Net income' }).closest('[aria-busy]')!.getAttribute('aria-busy')
    const button = within(page).getByRole('button', { name: 'Export to Excel file' })

    await choose(page, 'Today')
    expect(name()).toBe('Dec 1 to Dec 14, 2026')
    expect(busy()).toBe('false')
    expect(button).toBeDisabled()

    expect(await within(page).findByRole('status', { name: 'Loading the range' }, { timeout: 2500 })).toBeInTheDocument()
    expect(name()).toBe('Dec 14, 2026')
    expect(busy()).toBe('true')
    expect(within(page).getByRole('list', { name: 'By day' }).closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
    expect(button).toBeDisabled()

    await vi.waitFor(() => expect(within(page).queryByRole('status', { name: 'Loading the range' })).not.toBeInTheDocument(), { timeout: 5000 })
    expect(busy()).toBe('false')
    await expectCard(page, 'Net income₱69.00')
    expect(button).toBeEnabled()
  })
})

describe('Export to Excel file', () => {
  /** Catches the file that the page hands to the browser to download, and reads it back with SheetJS. */
  function catchDownload() {
    const files: File[] = []
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = (f: File) => (files.push(f), 'blob:alzar')
        static revokeObjectURL = () => {}
      },
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    return {
      files,
      sheets: async () => {
        const wb = read(await files[0].arrayBuffer())
        return Object.fromEntries(wb.SheetNames.map((name) => [name, utils.sheet_to_json(wb.Sheets[name], { header: 1 })]))
      },
    }
  }

  /** Taps Export once the export code has loaded: it loads in its own file when the page opens. */
  async function exportFile(page: HTMLElement) {
    const button = within(page).getByRole('button', { name: 'Export to Excel file' })
    await vi.waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('saves one file for the range, named by it, with By day, Deliveries, Walk-ins, and Expenses, deleted ones left out', async () => {
    const download = catchDownload()
    const page = await openReport()
    await choose(page, 'Last week')
    await expectCard(page, 'Revenue₱124.00')

    await exportFile(page)

    expect(download.files.map((f) => f.name)).toEqual(['alzar-2026-12-07-to-2026-12-13.xlsx'])
    expect(within(page).getByRole('status')).toHaveTextContent(
      'Saved alzar-2026-12-07-to-2026-12-13.xlsx. On Android, open Downloads. On iPhone, open Files, then Downloads.',
    )
    const sheets = await download.sheets()
    expect(Object.keys(sheets)).toEqual(['By day', 'Deliveries', 'Walk-ins', 'Expenses'])
    expect(sheets).toEqual({
      'By day': [
        ['Date', 'Delivered units', 'Delivery', 'Walk-in', 'Revenue', 'Expenses', 'Net income'],
        ['2026-12-07', 0, 0, 0, 0, 0, 0],
        ['2026-12-08', 0, 0, 0, 0, 0, 0],
        ['2026-12-09', 3, 99, 0, 99, 0, 99],
        ['2026-12-10', 0, 0, 0, 0, 0, 0],
        ['2026-12-11', 0, 0, 0, 0, 0, 0],
        ['2026-12-12', 0, 0, 0, 0, 2850, -2850],
        ['2026-12-13', 0, 0, 25, 25, 0, 25],
        ['Total', 3, 99, 25, 124, 2850, -2726],
      ],
      // The late Delivery order of Dec 9 shows under the day when it was logged.
      Deliveries: [
        ['Date', 'Product', 'Units', 'Unit price', 'Delivery fee per unit', 'Total', 'Logged by'],
        ['2026-12-09', 'Round gallon refill', 3, 28, 5, 99, 'Mara'],
      ],
      'Walk-ins': [
        ['Date and time', 'Product', 'Units', 'Customer', 'Unit price', 'Total', 'Logged by'],
        ['2026-12-13 23:59', 'Slim gallon refill', 1, '', 25, 25, 'Mara'],
      ],
      Expenses: [
        ['Date', 'Title', 'Amount', 'Logged by'],
        ['2026-12-12', 'Electricity', 2850, 'Ben'],
      ],
    })
  })

  it('counts Delivery counts on their Business day in By day, and lists them in Deliveries (#98)', async () => {
    const download = catchDownload()
    const page = await openReport([], COUNTS)
    await choose(page, 'Last week')
    // ₱124.00 of Orders, then 10 × ₱33.00 and 4 × ₱30.00 on Dec 12 and 2 × ₱33.00 on Dec 13.
    await expectCard(page, 'Revenue₱640.00')

    await exportFile(page)

    const sheets = await download.sheets()
    expect(sheets['By day'].slice(-3)).toEqual([
      ['2026-12-12', 14, 450, 0, 450, 2850, -2400],
      ['2026-12-13', 2, 66, 25, 91, 0, 91],
      ['Total', 19, 615, 25, 640, 2850, -2210],
    ])
    expect(sheets.Deliveries).toEqual([
      ['Date', 'Product', 'Units', 'Unit price', 'Delivery fee per unit', 'Total', 'Logged by'],
      ['2026-12-09', 'Round gallon refill', 3, 28, 5, 99, 'Mara'],
      ['2026-12-12', 'Round gallon refill', 10, 28, 5, 330, 'Ben'],
      ['2026-12-12', 'Slim gallon refill', 4, 25, 5, 120, 'Ben'],
      ['2026-12-13', 'Round gallon refill', 2, 28, 5, 66, 'Ben'],
    ])
  })

  it('puts an Expense on its Business day in By day and in Expenses (#97)', async () => {
    const download = catchDownload()
    const page = await openReport([LATE_PAY])
    await choose(page, 'Last week')
    await expectCard(page, 'Expenses₱3,350.00')

    await exportFile(page)

    const sheets = await download.sheets()
    expect(sheets['By day'].slice(-2)).toEqual([
      ['2026-12-13', 0, 0, 25, 25, 500, -475],
      ['Total', 3, 99, 25, 124, 3350, -3226],
    ])
    expect(sheets.Expenses).toEqual([
      ['Date', 'Title', 'Amount', 'Logged by'],
      ['2026-12-12', 'Electricity', 2850, 'Ben'],
      ['2026-12-13', 'Pay', 500, 'Ben'],
    ])
  })

  it('lists a walk-in Utang as a normal sale, and nothing in the file says Utang (#104)', async () => {
    const download = catchDownload()
    const page = await openReport([], [], [UTANG_SALE])
    await choose(page, 'Yesterday')
    await expectCard(page, 'Revenue₱75.00')

    await exportFile(page)

    const sheets = await download.sheets()
    expect(sheets['By day']).toEqual([
      ['Date', 'Delivered units', 'Delivery', 'Walk-in', 'Revenue', 'Expenses', 'Net income'],
      ['2026-12-13', 0, 0, 75, 75, 0, 75],
      ['Total', 0, 0, 75, 75, 0, 75],
    ])
    expect(sheets['Walk-ins']).toEqual([
      ['Date and time', 'Product', 'Units', 'Customer', 'Unit price', 'Total', 'Logged by'],
      ['2026-12-13 13:00', 'Slim gallon refill', 2, 'Ana Reyes', 25, 50, 'Mara'],
      ['2026-12-13 23:59', 'Slim gallon refill', 1, '', 25, 25, 'Mara'],
    ])
    expect(JSON.stringify(sheets)).not.toMatch(/utang/i)
  })

  it('reads back a file that matches the report, sheet by sheet (#104)', async () => {
    const download = catchDownload()
    const page = await openReport([LATE_PAY], COUNTS, [UTANG_SALE])
    // This month: ₱258.00 of Orders, ₱516.00 of Delivery counts, and the Utang of ₱50.00.
    await expectCard(page, 'Net income−₱2,541.00Revenue₱824.00Expenses₱3,365.00')

    await exportFile(page)
    type Row = (string | number)[]
    const sheets = (await download.sheets()) as Record<string, Row[]>

    const centavos = (pesos: string | number) => Math.round(Number(pesos) * 100)
    const sum = (rows: Row[], column: number) => rows.reduce((total, row) => total + centavos(row[column]), 0)
    /** The rows of a sheet under its header, by their date: the Date column, or the day of Date and time. */
    const byDate = (rows: Row[]) => {
      const days = new Map<string, Row[]>()
      for (const row of rows.slice(1)) {
        const day = String(row[0]).slice(0, 10)
        days.set(day, [...(days.get(day) ?? []), row])
      }
      return days
    }
    const [, ...dayRows] = sheets['By day']
    const total = dayRows.pop()!
    const tile = (name: string) => within(page).getByRole('region', { name }).textContent

    // By day: one row for each row of By day on the page, oldest first, and the total row matches the card and the tiles.
    const shown = within(within(page).getByRole('list', { name: 'By day' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(
      dayRows
        .map(([day, , , , revenue, spent, net]) => `${dayText(day as string)}${signedPeso(centavos(net))}Rev: ${peso(centavos(revenue))} | Exp: ${peso(centavos(spent))}`)
        .reverse(),
    ).toEqual(shown)
    for (const [, , delivery, walkIn, revenue, spent, net] of dayRows) {
      expect(centavos(delivery) + centavos(walkIn)).toBe(centavos(revenue))
      expect(centavos(revenue) - centavos(spent)).toBe(centavos(net))
    }
    const [label, units, delivery, walkIn, revenue, spent, net] = total
    expect(label).toBe('Total')
    expect(within(page).getByRole('region', { name: 'Net income' })).toHaveTextContent(
      `Net income${signedPeso(centavos(net))}Revenue${peso(centavos(revenue))}Expenses${peso(centavos(spent))}`,
    )
    expect(tile('Delivery')).toBe(`Delivery${peso(centavos(delivery))}${units} units`)
    for (const column of [1, 2, 3, 4, 5, 6]) expect(sum(dayRows, column)).toBe(centavos(total[column]))

    // Deliveries, Walk-ins, and Expenses: their rows add up to the column of By day for each day, and to the tiles and the card.
    const days = new Map(dayRows.map((row) => [String(row[0]), row]))
    /** The pesos in column `amount` of a sheet add up, day by day, to column `dayAmount` of By day. */
    const addsUpToByDay = (sheet: Row[], amount: number, dayAmount: number) => {
      const rows = byDate(sheet)
      expect([...rows.keys()].every((day) => days.has(day))).toBe(true)
      for (const [day, row] of days) expect(sum(rows.get(day) ?? [], amount)).toBe(centavos(row[dayAmount]))
    }
    addsUpToByDay(sheets.Deliveries, 5, 2)
    addsUpToByDay(sheets['Walk-ins'], 5, 3)
    addsUpToByDay(sheets.Expenses, 2, 5)
    for (const [day, row] of days) expect(sum(byDate(sheets.Deliveries).get(day) ?? [], 2)).toBe(centavos(row[1]))
    const walkInUnits = sheets['Walk-ins'].slice(1).reduce((n, r) => n + Number(r[2]), 0)
    expect(tile('Walk-in')).toBe(`Walk-in${peso(centavos(walkIn))}${walkInUnits} units`)
    expect(sum(sheets['Walk-ins'].slice(1), 5)).toBe(centavos(walkIn))
    expect(sheets.Deliveries.length).toBe(5) // the late Delivery order and the three Delivery counts of the month
    expect(sheets['Walk-ins'].length).toBe(6) // the five walk-ins of the month, the Utang one included
  })

  it('stays off from a range change until the new range loads, so a file never holds the old range', async () => {
    const download = catchDownload()
    const page = await openReport()
    await expectCard(page, 'Revenue₱258.00')
    const button = within(page).getByRole('button', { name: 'Export to Excel file' })
    await vi.waitFor(() => expect(button).toBeEnabled())

    // Both taps land before the phone's copy can answer for the new range.
    fireEvent.click(within(page).getByRole('button', { name: 'Today' }))
    fireEvent.click(button)
    expect(download.files).toEqual([])
    expect(button).toBeDisabled()

    await exportFile(page)
    const sheets = await download.sheets()
    expect(sheets['Walk-ins'].slice(1).map((row) => (row as string[])[0])).toEqual(['2026-12-14 00:00', '2026-12-14 09:00'])
    expect(sheets.Expenses.slice(1).map((row) => (row as string[])[0])).toEqual(['2026-12-14'])
  })

  it('offers the share sheet after a save, and says so when it does not open', async () => {
    const download = catchDownload()
    const share = vi.fn().mockRejectedValueOnce(new DOMException('No', 'NotAllowedError')).mockResolvedValueOnce(undefined)
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { canShare: () => true, share }))
    const page = await openReport()
    await choose(page, 'Today')
    await expectCard(page, 'Revenue₱84.00')
    await exportFile(page)

    await userEvent.click(within(page).getByRole('button', { name: 'Not there? Share the file instead' }))
    expect(await within(page).findByText('The share sheet did not open. Try again.')).toBeInTheDocument()
    expect(within(page).queryByText('The file did not save. Try again.')).toBeNull()

    await userEvent.click(within(page).getByRole('button', { name: 'Not there? Share the file instead' }))
    expect(share).toHaveBeenLastCalledWith({ files: [download.files[0]] })
    await vi.waitFor(() => expect(within(page).queryByText('The share sheet did not open. Try again.')).toBeNull())
  })

  it('leaves out a deleted Order and a deleted Expense, and a new range needs a new export', async () => {
    const download = catchDownload()
    const page = await openReport()
    await choose(page, 'Today')
    await expectCard(page, 'Revenue₱84.00')

    await exportFile(page)
    const sheets = await download.sheets()
    // The deleted 4 × Slim gallon refill at 10:00 is not there.
    expect(sheets['Walk-ins'].slice(1)).toEqual([
      ['2026-12-14 00:00', 'Round gallon refill', 1, '', 28, 28, 'Mara'],
      ['2026-12-14 09:00', 'Round gallon refill', 2, '', 28, 56, 'Mara'],
    ])
    expect(sheets.Expenses).toEqual([
      ['Date', 'Title', 'Amount', 'Logged by'],
      ['2026-12-14', 'Snacks', 15, 'Ben'],
    ])

    await choose(page, 'Yesterday')
    expect(within(page).queryByRole('status')).toBeNull()
  })
})
