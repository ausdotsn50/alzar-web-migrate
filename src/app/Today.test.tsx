import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA } from '../test/screens'
import { Tabs } from './Tabs'

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'

// Monday 14 December 2026, 9:00 PM in Manila (UTC+8).
const NOW = new Date('2026-12-14T13:00:00.000Z')

type LoggedOrder = { product: string; customer?: string; type?: 'walk-in' | 'delivery'; quantity: number; unit: number; fee?: number; by?: string; at: string; deleted?: boolean }

let n = 0
async function station(orders: LoggedOrder[]) {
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
      [`00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, o.product, o.customer ?? null, o.type ?? 'walk-in', o.quantity, o.unit, fee, (o.unit + fee) * o.quantity, o.by ?? MARA, o.at, o.deleted ? o.at : null],
    )
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function openToday(db: Station, { online = true } = {}) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={online} />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Today' }))
  // The figures fill in once the Orders load from the phone's copy. A day with Orders shows at least one row.
  const count = (await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM orders')).n
  if (count > 0) await screen.findAllByText(/ × /)
}

/**
 * A typical day: 3 Walk-in orders and 1 Delivery order today, one deleted Order, and one from yesterday.
 * Today: 2 × ₱28 + 1 × ₱25 + 3 × (₱28 + ₱5) + 1 × ₱28 = ₱56 + ₱25 + ₱99 + ₱28 = ₱208, in 7 units.
 */
const DAY: LoggedOrder[] = [
  { product: ROUND, quantity: 2, unit: 2800, at: '2026-12-14T01:05:00.000Z', by: BEN }, // 9:05 AM
  { product: SLIM, quantity: 1, unit: 2500, at: '2026-12-14T01:40:00.000Z' }, // 9:40 AM
  { product: ROUND, customer: ANA, type: 'delivery', quantity: 3, unit: 2800, fee: 500, at: '2026-12-14 11:18:00.000Z', by: BEN }, // 7:18 PM, in the text form that comes from the server
  { product: ROUND, quantity: 1, unit: 2800, at: '2026-12-14T11:30:00.000Z' }, // 7:30 PM
  { product: SLIM, quantity: 4, unit: 2500, at: '2026-12-14T11:45:00.000Z', deleted: true },
  { product: ROUND, quantity: 9, unit: 2800, at: '2026-12-13T12:00:00.000Z' }, // yesterday 8:00 PM
]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Today tab: Sales', () => {
  it('shows today’s Revenue with the order and unit counts', async () => {
    await openToday(await station(DAY))

    const card = await screen.findByRole('region', { name: 'Revenue today' })
    expect(within(card).getByText('₱208.00')).toBeInTheDocument()
    expect(within(card).getByText('4')).toBeInTheDocument()
    expect(within(card).getByText('orders')).toBeInTheDocument()
    expect(within(card).getByText('7')).toBeInTheDocument()
    expect(within(card).getByText('units')).toBeInTheDocument()
  })

  it('splits today into Walk-in and Delivery totals', async () => {
    await openToday(await station(DAY))

    const walkIn = await screen.findByRole('region', { name: 'Walk-in' })
    expect(within(walkIn).getByText('₱109.00')).toBeInTheDocument()
    expect(within(walkIn).getByText('3 orders')).toBeInTheDocument()
    const delivery = screen.getByRole('region', { name: 'Delivery' })
    expect(within(delivery).getByText('₱99.00')).toBeInTheDocument()
    expect(within(delivery).getByText('1 order')).toBeInTheDocument()
  })

  it('lists units sold and the total for each Product, most sold first', async () => {
    await openToday(await station(DAY))

    const list = await screen.findByRole('list', { name: 'By product' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['Round gallon refill 6 sold ₱183.00', 'Slim gallon refill 1 sold ₱25.00'])
  })

  it('groups today’s Orders by hour, newest first, each with the sale, the customer, the type, who logged it, the amount, and the time', async () => {
    await openToday(await station(DAY))

    const orders = await screen.findByRole('region', { name: 'Orders' })
    expect(within(orders).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7 PM', '9 AM'])
    const sevenPm = within(within(orders).getByRole('list', { name: '7 PM' })).getAllByRole('listitem')
    expect(sevenPm).toHaveLength(2)
    expect(within(sevenPm[1]).getByText('3 × Round gallon refill')).toBeInTheDocument()
    expect(within(sevenPm[1]).getByText('Ana Reyes | Delivery | by Ben')).toBeInTheDocument()
    expect(within(sevenPm[1]).getByText('₱99.00')).toBeInTheDocument()
    expect(within(sevenPm[1]).getByText('7:18 PM')).toBeInTheDocument()
    expect(within(sevenPm[0]).getByText('Walk-in | by Mara')).toBeInTheDocument()
  })

  it('filters the Orders by Walk-in and Delivery', async () => {
    await openToday(await station(DAY))
    const orders = await screen.findByRole('region', { name: 'Orders' })

    await userEvent.click(within(orders).getByRole('button', { name: 'Delivery' }))
    expect(within(orders).getAllByText(/ × /).map((e) => e.textContent)).toEqual(['3 × Round gallon refill'])
    expect(within(orders).getByRole('button', { name: 'Delivery' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(within(orders).getByRole('button', { name: 'Walk-in' }))
    expect(within(orders).getAllByText(/ × /)).toHaveLength(3)

    await userEvent.click(within(orders).getByRole('button', { name: 'All' }))
    expect(within(orders).getAllByText(/ × /)).toHaveLength(4)
  })

  it('shows the current name of the Product and the Customer on past Orders', async () => {
    const db = await station(DAY)
    await db.execute("UPDATE products SET name = 'Round gallon' WHERE id = ?", [ROUND])
    await db.execute("UPDATE customers SET name = 'Ana R. Reyes' WHERE id = ?", [ANA])
    await openToday(db)

    const orders = await screen.findByRole('region', { name: 'Orders' })
    expect(within(orders).getByText('3 × Round gallon')).toBeInTheDocument()
    expect(within(orders).getByText('Ana R. Reyes | Delivery | by Ben')).toBeInTheDocument()
  })

  it('says so when no Order is logged yet today', async () => {
    await openToday(await station([]))

    expect(await screen.findByText('Nothing sold yet today.')).toBeInTheDocument()
    expect(screen.getByText('No orders here yet today.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Revenue today' })).getByText('₱0.00')).toBeInTheDocument()
  })
})

describe('Business day', () => {
  it('runs from midnight to midnight Philippine time, by the logged phone time', async () => {
    vi.setSystemTime(new Date('2026-12-14T00:30:00.000Z')) // 8:30 AM in Manila
    await openToday(
      await station([
        { product: ROUND, quantity: 1, unit: 2800, at: '2026-12-13T15:59:59.000Z' }, // 11:59:59 PM yesterday
        { product: ROUND, quantity: 2, unit: 2800, at: '2026-12-13T16:00:00.000Z' }, // 12:00 AM today
        { product: ROUND, quantity: 4, unit: 2800, at: '2026-12-13T23:59:00.000Z' }, // 7:59 AM today
      ]),
    )

    const card = await screen.findByRole('region', { name: 'Revenue today' })
    expect(within(card).getByText('₱168.00')).toBeInTheDocument()
    const orders = screen.getByRole('region', { name: 'Orders' })
    expect(within(orders).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['7 AM', '12 AM'])
  })

  it('counts an Order at 11:59 PM today, and none from after the next midnight', async () => {
    vi.setSystemTime(new Date('2026-12-14T15:59:30.000Z')) // 11:59:30 PM in Manila
    await openToday(
      await station([
        { product: ROUND, quantity: 1, unit: 2800, at: '2026-12-14T15:59:00.000Z' }, // 11:59 PM today
        { product: ROUND, quantity: 2, unit: 2800, at: '2026-12-14T16:00:00.000Z' }, // 12:00 AM tomorrow, from a phone clock ahead
      ]),
    )

    const card = await screen.findByRole('region', { name: 'Revenue today' })
    expect(within(card).getByText('₱28.00')).toBeInTheDocument()
  })
})

describe('Deletes on this phone', () => {
  it('leaves out at once the Orders of a Product or a Customer deleted on this phone', async () => {
    const db = await station(DAY)
    await db.execute("UPDATE products SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [SLIM])
    await db.execute("UPDATE customers SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [ANA])
    await openToday(db)

    const card = await screen.findByRole('region', { name: 'Revenue today' })
    expect(await within(card).findByText('₱84.00')).toBeInTheDocument()
  })

  it('also leaves out the Orders of a Customer whose Delete has synced, so that the Customer is gone from the phone', async () => {
    const db = await station(DAY)
    await db.execute('DELETE FROM customers WHERE id = ?', [ANA])
    await openToday(db)

    const card = await screen.findByRole('region', { name: 'Revenue today' })
    expect(await within(card).findByText('₱109.00')).toBeInTheDocument()
  })
})

describe('Delete an Order', () => {
  async function openDeliveryOrder(db: Station, options?: { online: boolean }) {
    await openToday(db, options)
    await userEvent.click(screen.getByRole('button', { name: /^3 × Round gallon refill/ }))
    return screen.findByRole('dialog', { name: '3 × Round gallon refill' })
  }

  it('opens a tapped Order in a sheet with its customer, type, price, and who logged it', async () => {
    const sheet = await openDeliveryOrder(await station(DAY))

    expect(within(sheet).getByText('₱99.00')).toBeInTheDocument()
    expect(within(sheet).getByText('Ana Reyes, Purok 4')).toBeInTheDocument()
    expect(within(sheet).getByText('Delivery')).toBeInTheDocument()
    expect(within(sheet).getByText('₱28.00 each + ₱5.00 delivery fee')).toBeInTheDocument()
    expect(within(sheet).getByText('7:18 PM by Ben')).toBeInTheDocument()
  })

  it('asks first, naming the Order and its amount, and keeps the Order on Cancel', async () => {
    const db = await station(DAY)
    const sheet = await openDeliveryOrder(db)

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this order?' })
    expect(within(question).getByText('3 × Round gallon refill, ₱99.00. It stops counting in Revenue.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore it for 30 days, from More, then Deleted items.')).toBeInTheDocument()

    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Revenue today' })).getByText('₱208.00')).toBeInTheDocument()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })

  it('deletes it offline: the Order leaves Revenue, the counts, and the lists at once, and the Delete waits to upload', async () => {
    const db = await station(DAY)
    const sheet = await openDeliveryOrder(db, { online: false })

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this order?' })
    await userEvent.dblClick(within(question).getByRole('button', { name: 'Delete order' }))

    expect(await screen.findByText('Deleted 3 × Round gallon refill')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'Revenue today' })
    expect(await within(card).findByText('₱109.00')).toBeInTheDocument()
    expect(within(card).getByText('3')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Delivery' })).getByText('0 orders')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Walk-in' })).getByText('3 orders')).toBeInTheDocument()
    expect(screen.queryByText('3 × Round gallon refill')).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'By product' })).getByText('3 sold')).toBeInTheDocument()

    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    expect(queued!.crud[0].op).toBe('PATCH')
    expect(queued!.crud[0].opData).toEqual({ deleted_at: NOW.toISOString(), deleted_by: MARA })
  })
})

describe('Register strip', () => {
  it('shows today’s Revenue and order count, and opens the Today tab', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await station(DAY))

    const strip = await screen.findByRole('button', { name: /^Today ₱/ })
    expect(await within(strip).findByText('₱208.00')).toBeInTheDocument()
    expect(within(strip).getByText('4 orders')).toBeInTheDocument()

    await userEvent.click(strip)
    expect(await screen.findByRole('region', { name: 'Revenue today' })).toBeInTheDocument()
  })
})
