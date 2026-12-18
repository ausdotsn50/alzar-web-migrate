import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #95: the Log book, one page for each day. NOW is Monday 14 December 2026, 9:00 PM in Manila (UTC+8).

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'

const NOW = new Date('2026-12-14T13:00:00.000Z')

type LoggedOrder = { product: string; customer?: string; type?: 'walk-in' | 'delivery'; quantity: number; unit: number; fee?: number; by?: string; at: string; deleted?: boolean }
type LoggedExpense = { title: string; centavos: number; at: string; by?: string; deleted?: boolean }

let n = 0
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

async function station(orders: LoggedOrder[], expenses: LoggedExpense[] = []) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?), (?, ?, ?)', [ROUND, 'Round gallon refill', 2800, SLIM, 'Slim gallon refill', 2500])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4'])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
  for (const o of orders) {
    const fee = o.fee ?? 0
    await db.execute(
      `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nextId(), o.product, o.customer ?? null, o.type ?? 'walk-in', o.quantity, o.unit, fee, (o.unit + fee) * o.quantity, o.by ?? MARA, o.at, o.deleted ? o.at : null],
    )
  }
  for (const e of expenses) {
    await db.execute('INSERT INTO expenses (id, title, amount_centavos, logged_by, logged_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)', [
      nextId(),
      e.title,
      e.centavos,
      e.by ?? MARA,
      e.at,
      e.deleted ? e.at : null,
    ])
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

/**
 * A typical day: 3 Walk-in orders and 1 Delivery order today, one deleted Order, and one Order from yesterday.
 * Today: 2 × ₱28 + 1 × ₱25 + 3 × (₱28 + ₱5) + 1 × ₱28 = ₱56 + ₱25 + ₱99 + ₱28 = ₱208. Walk-in ₱109, Delivered ₱99.
 */
const ORDERS: LoggedOrder[] = [
  { product: ROUND, quantity: 2, unit: 2800, at: '2026-12-14T01:05:00.000Z', by: BEN }, // 9:05 AM
  { product: SLIM, quantity: 1, unit: 2500, at: '2026-12-14T01:40:00.000Z' }, // 9:40 AM
  { product: ROUND, customer: ANA, type: 'delivery', quantity: 3, unit: 2800, fee: 500, at: '2026-12-14 11:18:00.000Z', by: BEN }, // 7:18 PM, in the text form that comes from the server
  { product: ROUND, quantity: 1, unit: 2800, at: '2026-12-14T11:30:00.000Z' }, // 7:30 PM
  { product: SLIM, quantity: 4, unit: 2500, at: '2026-12-14T11:45:00.000Z', deleted: true },
  { product: ROUND, quantity: 9, unit: 2800, at: '2026-12-13T12:00:00.000Z' }, // yesterday 8:00 PM, ₱252
]

/** Today: Electricity ₱150.00 by Ben and Gasoline ₱80.00 by Mara. Yesterday: Water bill ₱300.00. Deleted: Snacks. */
const EXPENSES: LoggedExpense[] = [
  { title: 'Gasoline', centavos: 8000, at: '2026-12-14T00:15:00.000Z' }, // 8:15 AM
  { title: 'Electricity', centavos: 15000, at: '2026-12-14T01:30:00.000Z', by: BEN }, // 9:30 AM
  { title: 'Water bill', centavos: 30000, at: '2026-12-13T03:00:00.000Z' }, // yesterday 11:00 AM
  { title: 'Snacks', centavos: 5000, at: '2026-12-14T01:00:00.000Z', deleted: true },
]

async function openLogBook(db: Station, { online = true } = {}) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={online} />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
  return screen.findByRole('heading', { level: 2, name: /^Today, / })
}

const netIncome = () => screen.getByRole('region', { name: /^Net income/ })
const part = (name: string) => screen.getByRole('region', { name })

/** The Net income card shows the figures given, once the entries load. */
async function expectFigures({ net, revenue, expenses }: { net: string; revenue: string; expenses: string }) {
  await waitFor(() => expect(netIncome().textContent!.replace(/^Net income (today|of the day)/, '')).toBe(`${net}Revenue${revenue}Expenses${expenses}`))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Walk-in strip', () => {
  it('shows today’s Revenue and order count, and opens the Log book at today', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await station(ORDERS, EXPENSES))

    const strip = await screen.findByRole('button', { name: /^Today ₱/ })
    expect(await within(strip).findByText('₱208.00')).toBeInTheDocument()
    expect(within(strip).getByText('4 orders')).toBeInTheDocument()

    await userEvent.click(strip)
    expect(screen.getByRole('button', { name: 'Log book' })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByRole('heading', { level: 2, name: 'Today, Dec 14' })).toBeInTheDocument()
  })
})

describe('The day of the page', () => {
  it('opens on today, names its day, and turns off the arrow to the day after', async () => {
    await openLogBook(await station(ORDERS))

    expect(await screen.findByRole('heading', { level: 2, name: 'Today, Dec 14' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Day after' })).toBeDisabled()
  })

  it('goes to the days before and comes back with the arrows', async () => {
    await openLogBook(await station(ORDERS))

    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 13' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Day after' })).toBeEnabled()

    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Sat, Dec 12' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Today, Dec 14' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Day after' })).toBeDisabled()
  })

  it('opens at today again when staff come back to the tab', async () => {
    await openLogBook(await station(ORDERS))
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))
    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Today, Dec 14' })).toBeInTheDocument()
  })
})

/** The name of the day in the day bar: the level 2 heading that names a day. */
const shownDayName = () => screen.queryAllByRole('heading', { level: 2 }).find((h) => /^(Today|Yesterday|[A-Z][a-z]{2}), [A-Z][a-z]{2} \d+$/.test(h.textContent!))?.textContent

/**
 * Records what the page shows at every change of the screen, as "day name | Net income | first expense", until stop.
 * A part that shows rows of another day than the day name shows up as a mixed line.
 */
function recordPage() {
  const seen = new Set<string>()
  const note = () => {
    const name = shownDayName()
    const net = screen.queryByRole('region', { name: /^Net income/ })?.textContent?.match(/^Net income(?: today| of the day)(.*?)Revenue/)?.[1]
    const expenses = screen.queryByRole('region', { name: 'Expenses' })
    const first = expenses && (within(expenses).queryAllByRole('listitem')[0]?.textContent ?? 'none')
    seen.add(`${name} | ${net} | ${first?.match(/^[A-Za-z ]+?(?=by |₱|$)/)?.[0].trim() ?? first}`)
  }
  const watch = new MutationObserver(note)
  watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  note()
  return {
    stop: () => {
      watch.disconnect()
      return [...seen]
    },
  }
}

describe('A change of day in one step (#120)', () => {
  it('shows the day name, Net income, and the parts of one day at all times', async () => {
    await openLogBook(await station(ORDERS, EXPENSES))
    await expectFigures({ net: '−₱22.00', revenue: '₱208.00', expenses: '₱230.00' })

    const page = recordPage()
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await expectFigures({ net: '−₱48.00', revenue: '₱252.00', expenses: '₱300.00' })
    await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 13' })

    expect(page.stop()).toEqual(['Today, Dec 14 | −₱22.00 | Electricity', 'Yesterday, Dec 13 | −₱48.00 | Water bill'])
  })
  describe('with the slow switch of the preview on', () => {
    afterEach(() => localStorage.clear())

    async function openSlow() {
      await openLogBook(await station(ORDERS, EXPENSES))
      await expectFigures({ net: '−₱22.00', revenue: '₱208.00', expenses: '₱230.00' })
      await userEvent.click(screen.getByRole('button', { name: 'Slow switch (3 s): Off' }))
      expect(screen.getByRole('button', { name: 'Slow switch (3 s): On' })).toBeInTheDocument()
    }
    const dayName = shownDayName
    const busy = (el: HTMLElement) => el.closest('[aria-busy]')!.getAttribute('aria-busy')

    /** Taps Add expense and expects its sheet for the day that the day bar names at the tap. */
    async function addExpenseForNamedDay() {
      const named = dayName()
      await userEvent.click(within(part('Expenses')).getByRole('button', { name: 'Add expense' }))
      expect(within(await screen.findByRole('dialog', { name: 'Log expense' })).getByText(`For ${named}`)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    }

    it('goes straight to the last day of fast taps, with no stop on the days between', { timeout: 15000 }, async () => {
      await openSlow()

      const page = recordPage()
      for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
      expect(await screen.findByRole('heading', { level: 2, name: 'Fri, Dec 11' }, { timeout: 5000 })).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('status', { name: 'Loading the day' })).not.toBeInTheDocument(), { timeout: 5000 })
      await expectFigures({ net: '₱0.00', revenue: '₱0.00', expenses: '₱0.00' })

      expect(new Set(page.stop().map((line) => line.split(' | ')[0]))).toEqual(new Set(['Today, Dec 14', 'Fri, Dec 11']))
    })

    it('keeps the old day for up to 1 second, then names the new day with a spinner and fades the figures until its rows arrive', { timeout: 15000 }, async () => {
      await openSlow()

      await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
      expect(dayName()).toBe('Today, Dec 14')
      expect(screen.queryByRole('status', { name: 'Loading the day' })).not.toBeInTheDocument()
      expect(busy(netIncome())).toBe('false')
      // Add opens for the day on the screen, before and after the spinner shows.
      await addExpenseForNamedDay()

      expect(await screen.findByRole('status', { name: 'Loading the day' }, { timeout: 2500 })).toBeInTheDocument()
      expect(dayName()).toBe('Yesterday, Dec 13')
      expect(busy(netIncome())).toBe('true')
      expect(busy(part('Walk-in orders'))).toBe('true')
      expect(netIncome()).toHaveTextContent('−₱22.00')
      await addExpenseForNamedDay()

      await waitFor(() => expect(screen.queryByRole('status', { name: 'Loading the day' })).not.toBeInTheDocument(), { timeout: 5000 })
      expect(busy(netIncome())).toBe('false')
      expect(busy(part('Walk-in orders'))).toBe('false')
      await expectFigures({ net: '−₱48.00', revenue: '₱252.00', expenses: '₱300.00' })
      expect(screen.getByText(/^Preview only \| Last switch: \d+ ms$/)).toBeInTheDocument()
    })
  })
})

describe('Net income', () => {
  it('shows Net income of today as the main number, with Revenue and Expenses under it, offline too', async () => {
    await openLogBook(await station(ORDERS, EXPENSES), { online: false })

    expect(screen.getByRole('region', { name: 'Net income today' })).toBeInTheDocument()
    await expectFigures({ net: '−₱22.00', revenue: '₱208.00', expenses: '₱230.00' })
  })

  it('shows the figures of an earlier day', async () => {
    await openLogBook(await station(ORDERS, EXPENSES))

    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    expect(await screen.findByRole('region', { name: 'Net income of the day' })).toBeInTheDocument()
    await expectFigures({ net: '−₱48.00', revenue: '₱252.00', expenses: '₱300.00' })
  })

  it('shows the example day of the spec: 110 delivered at ₱20.00, Expenses of ₱700.00, and Utang that leaves Net income as it is (#105)', async () => {
    const db = await station([])
    // Logged late, at 9:00 PM: one Delivery count, one Expense, 10 units of new Utang, and ₱100.00 of old utang paid.
    const at = NOW.toISOString()
    await db.execute(
      `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
       VALUES (?, '2026-12-14', ?, 110, 1500, 500, 220000, ?, ?)`,
      [nextId(), ROUND, MARA, at],
    )
    await db.execute("INSERT INTO expenses (id, title, amount_centavos, business_day, logged_by, logged_at) VALUES (?, 'Pay', 70000, '2026-12-14', ?, ?)", [nextId(), MARA, at])
    await db.execute(
      `INSERT INTO utangs (id, business_day, customer_id, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
       VALUES (?, '2026-12-14', ?, ?, 10, 1500, 500, 20000, ?, ?)`,
      [nextId(), ANA, ROUND, MARA, at],
    )
    await db.execute("INSERT INTO utang_payments (id, business_day, customer_id, amount_centavos, logged_by, logged_at) VALUES (?, '2026-12-14', ?, 10000, ?, ?)", [
      nextId(),
      ANA,
      MARA,
      at,
    ])
    await markSynced(db)
    await openLogBook(db)

    await expectFigures({ net: '₱1,500.00', revenue: '₱2,200.00', expenses: '₱700.00' })
    await waitFor(() => expect(within(part('New utang')).getByText('Ana Reyes')).toBeInTheDocument())
    expect(within(part('Old utang paid')).getByText('Ana Reyes')).toBeInTheDocument()
  })

  it('shows ₱0.00 on a day with nothing logged', async () => {
    await openLogBook(await station([]))

    await expectFigures({ net: '₱0.00', revenue: '₱0.00', expenses: '₱0.00' })
  })

  it('runs a day from midnight to midnight Philippine time, by the logged phone time', async () => {
    vi.setSystemTime(new Date('2026-12-14T00:30:00.000Z')) // 8:30 AM in Manila
    await openLogBook(
      await station([
        { product: ROUND, quantity: 1, unit: 2800, at: '2026-12-13T15:59:59.000Z' }, // 11:59:59 PM yesterday
        { product: ROUND, quantity: 2, unit: 2800, at: '2026-12-13T16:00:00.000Z' }, // 12:00 AM today
        { product: ROUND, quantity: 4, unit: 2800, at: '2026-12-13T23:59:00.000Z' }, // 7:59 AM today
      ]),
    )

    await expectFigures({ net: '₱168.00', revenue: '₱168.00', expenses: '₱0.00' })
    expect(within(part('Walk-in orders')).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7 AM', '12 AM'])
  })

  it('leaves out at once the Orders of a Product or a Customer deleted on this phone', async () => {
    const db = await station(ORDERS)
    await db.execute("UPDATE products SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [SLIM])
    await db.execute("UPDATE customers SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [ANA])
    await openLogBook(db)

    await expectFigures({ net: '₱84.00', revenue: '₱84.00', expenses: '₱0.00' })
  })

  it('also leaves out the Orders of a Customer whose Delete has synced, so that the Customer is gone from the phone', async () => {
    const db = await station(ORDERS)
    await db.execute('DELETE FROM customers WHERE id = ?', [ANA])
    await openLogBook(db)

    await expectFigures({ net: '₱109.00', revenue: '₱109.00', expenses: '₱0.00' })
  })
})

describe('The parts of the page', () => {
  it('has Delivered, Expenses, New utang, Old utang paid, and Walk-in orders, in the order of the paper, and none of the old Today tab', async () => {
    await openLogBook(await station(ORDERS, EXPENSES))

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['Today, Dec 14', 'Delivered', 'Expenses', 'New utang', 'Old utang paid', 'Walk-in orders'])
    expect(screen.queryByRole('button', { name: 'Sales' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Expenses/ })).not.toBeInTheDocument()
    expect(screen.queryByText('By product')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'All' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delivery' })).not.toBeInTheDocument()
  })

  it('shows a Delivery order in Delivered, with its Customer, and the total of the part', async () => {
    await openLogBook(await station(ORDERS))

    const delivered = part('Delivered')
    await within(delivered).findByText('₱99.00', { selector: 'li *' })
    const rows = within(within(delivered).getByRole('list')).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['3 × Round gallon refill Ana Reyes ₱99.00 7:18 PM'])
    expect(within(delivered).getAllByText('₱99.00')).toHaveLength(2)
  })

  it('lists today’s Expenses, newest first, with who logged each one, and the total of the part', async () => {
    await openLogBook(await station(ORDERS, EXPENSES))

    const expenses = part('Expenses')
    const list = await within(expenses).findByRole('list')
    expect(within(list).getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Electricity by Ben ₱150.00 9:30 AM', 'Gasoline by Mara ₱80.00 8:15 AM'])
    expect(within(expenses).getByText('₱230.00')).toBeInTheDocument()
  })

  it('groups the Walk-in orders by hour, newest first, with the total of the part', async () => {
    await openLogBook(await station(ORDERS))

    const walkIns = part('Walk-in orders')
    await within(walkIns).findByText('₱109.00')
    expect(within(walkIns).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7 PM', '9 AM'])
    expect(within(within(walkIns).getByRole('list', { name: '7 PM' })).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      '1 × Round gallon refill No customer ₱28.00 7:30 PM',
    ])
    expect(within(within(walkIns).getByRole('list', { name: '9 AM' })).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      '1 × Slim gallon refill No customer ₱25.00 9:40 AM',
      '2 × Round gallon refill No customer ₱56.00 9:05 AM',
    ])
  })

  it('shows the current name of the Product and the Customer on past Orders', async () => {
    const db = await station(ORDERS)
    await db.execute("UPDATE products SET name = 'Round gallon' WHERE id = ?", [ROUND])
    await db.execute("UPDATE customers SET name = 'Ana R. Reyes' WHERE id = ?", [ANA])
    await openLogBook(db)

    expect(await within(part('Delivered')).findByText('3 × Round gallon')).toBeInTheDocument()
    expect(within(part('Delivered')).getByText('Ana R. Reyes')).toBeInTheDocument()
  })

  it('has a plain line in each part that is empty', async () => {
    await openLogBook(await station([]))

    expect(within(part('Delivered')).getByText('No deliveries typed yet.')).toBeInTheDocument()
    expect(within(part('Expenses')).getByText('No expenses typed yet.')).toBeInTheDocument()
    expect(within(part('New utang')).getByText('No new utang.')).toBeInTheDocument()
    expect(within(part('Walk-in orders')).getByText('No walk-in orders.')).toBeInTheDocument()
  })

  it('offers Add in Expenses on every day (#97)', async () => {
    await openLogBook(await station(ORDERS, EXPENSES))
    expect(within(part('Expenses')).getByRole('button', { name: 'Add expense' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    expect(await within(part('Expenses')).findByText('Water bill')).toBeInTheDocument()
    expect(within(part('Expenses')).getByRole('button', { name: 'Add expense' })).toBeInTheDocument()
  })
})

describe('Delete on any day', () => {
  async function openYesterday(db: Station) {
    await openLogBook(db, { online: false })
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await expectFigures({ net: '−₱48.00', revenue: '₱252.00', expenses: '₱300.00' })
  }

  it('opens a tapped Delivery order in its sheet, with its customer, type, price, and who logged it', async () => {
    await openLogBook(await station(ORDERS))

    await userEvent.click(await screen.findByRole('button', { name: /^3 × Round gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '3 × Round gallon refill' })
    expect(within(sheet).getByText('Ana Reyes, Purok 4')).toBeInTheDocument()
    expect(within(sheet).getByText('Delivery')).toBeInTheDocument()
    expect(within(sheet).getByText('₱28.00 each + ₱5.00 delivery fee')).toBeInTheDocument()
    expect(within(sheet).getByText('7:18 PM by Ben')).toBeInTheDocument()
  })

  it('asks first, and keeps the Order on Cancel', async () => {
    const db = await station(ORDERS)
    await openLogBook(db)

    await userEvent.click(await screen.findByRole('button', { name: /^3 × Round gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '3 × Round gallon refill' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this order?' })
    expect(within(question).getByText('3 × Round gallon refill, ₱99.00. It stops counting in Revenue.')).toBeInTheDocument()

    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })

  it('deletes an Order of an earlier day offline, after a question, and the figures of that day change at once', async () => {
    const db = await station(ORDERS, EXPENSES)
    await openYesterday(db)

    await userEvent.click(screen.getByRole('button', { name: /^9 × Round gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '9 × Round gallon refill' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this order?' })
    await userEvent.click(within(question).getByRole('button', { name: 'Delete order' }))

    expect(await screen.findByText('Deleted 9 × Round gallon refill')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 13' })).toBeInTheDocument()
    await expectFigures({ net: '−₱300.00', revenue: '₱0.00', expenses: '₱300.00' })
    expect(within(part('Walk-in orders')).getByText('No walk-in orders.')).toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud).toHaveLength(1)
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'orders', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
  })

  it('deletes an Expense of an earlier day offline, after a question, and the figures of that day change at once', async () => {
    const db = await station(ORDERS, EXPENSES)
    await openYesterday(db)

    await userEvent.click(screen.getByRole('button', { name: /^Water bill/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Water bill' })
    expect(within(sheet).getByText('11:00 AM by Mara')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete expense' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this expense?' })
    expect(within(question).getByText('Water bill, ₱300.00.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete expense' }))

    expect(await screen.findByText('Deleted Water bill')).toBeInTheDocument()
    await expectFigures({ net: '₱252.00', revenue: '₱252.00', expenses: '₱0.00' })
    expect(within(part('Expenses')).getByText('No expenses typed yet.')).toBeInTheDocument()
    expect(within(part('New utang')).getByText('No new utang.')).toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'expenses', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
  })
})

describe('Midnight', () => {
  it('keeps the day of an open page when midnight passes, and only its name changes', async () => {
    vi.setSystemTime(new Date('2026-12-14T15:59:00.000Z')) // 11:59 PM in Manila
    await openLogBook(await station(ORDERS, EXPENSES))
    await expectFigures({ net: '−₱22.00', revenue: '₱208.00', expenses: '₱230.00' })
    expect(within(part('Expenses')).getByRole('button', { name: 'Add expense' })).toBeInTheDocument()

    vi.setSystemTime(new Date('2026-12-14T16:01:00.000Z')) // 12:01 AM on Tuesday 15 December
    fireEvent.focus(window)

    expect(await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 14' })).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Net income of the day' })).toBeInTheDocument()
    await expectFigures({ net: '−₱22.00', revenue: '₱208.00', expenses: '₱230.00' })
    expect(screen.getByRole('button', { name: 'Day after' })).toBeEnabled()

    // An Expense typed now still goes under the day of the page.
    await userEvent.click(within(part('Expenses')).getByRole('button', { name: 'Add expense' }))
    expect(within(await screen.findByRole('dialog', { name: 'Log expense' })).getByText('For Yesterday, Dec 14')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Today, Dec 15' })).toBeInTheDocument()
    await expectFigures({ net: '₱0.00', revenue: '₱0.00', expenses: '₱0.00' })
  })
})
