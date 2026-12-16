import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #29: delete a Customer or a Product, with its Orders.

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const JOSE = '1c2d3e4f-0000-4000-8000-000000000002'

/**
 * Round gallon refill has 3 Orders: a Walk-in today (2 × ₱28), a Delivery today for Ana (1 × ₱28 + ₱5), and a Walk-in
 * yesterday (1 × ₱28). Slim gallon refill and Jose have none. One more Order of Round, deleted on its own, does not count.
 */
async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?), (?, ?, ?)', [ROUND, 'Round gallon refill', 2800, SLIM, 'Slim gallon refill', 2500])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?), (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4', JOSE, 'Jose Cruz', 'Purok 2'])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
  const orders: [string, string | null, string, number, number, number, string, string | null][] = [
    [ROUND, null, 'walk-in', 2, 2800, 0, '2026-12-14T01:00:00.000Z', null],
    [ROUND, ANA, 'delivery', 1, 2800, 500, '2026-12-14T01:30:00.000Z', null],
    [ROUND, null, 'walk-in', 1, 2800, 0, '2026-12-13T05:00:00.000Z', null],
    [ROUND, null, 'walk-in', 5, 2800, 0, '2026-12-14T01:40:00.000Z', '2026-12-14T01:45:00.000Z'],
  ]
  let n = 0
  for (const [product, customer, type, quantity, unit, fee, at, deleted] of orders) {
    await db.execute(
      `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [`00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, product, customer, type, quantity, unit, fee, (unit + fee) * quantity, MARA, at, deleted],
    )
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function openTab(db: Station, tab: 'Products' | 'Customers', { online = true } = {}) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={online} />, db)
  await userEvent.click(screen.getByRole('button', { name: tab }))
}

async function askToDelete(name: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Delete ${name}` }))
  return screen.findByRole('alertdialog', { name: `Delete ${name}?` })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Delete a Product', () => {
  it('asks first, naming how many Orders go with it and what they are worth, and keeps it on Cancel', async () => {
    const db = await station()
    await openTab(db, 'Products')

    const question = await askToDelete('Round gallon refill')
    expect(within(question).getByText('This also deletes its 3 orders, worth ₱117.00. They stop counting in Revenue.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore it and its orders for 30 days, from More, then Deleted items.')).toBeInTheDocument()

    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Round gallon refill' })).toBeInTheDocument()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })

  it('says so when the Product has no Orders', async () => {
    await openTab(await station(), 'Products')

    const question = await askToDelete('Slim gallon refill')
    expect(within(question).getByText('It has no orders.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Delete product' })).toBeInTheDocument()
  })

  it('has no Delete in the edit sheet', async () => {
    await openTab(await station(), 'Products')

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Round gallon refill' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
  })

  it('deletes it offline: it leaves the list and Walk-in, its Orders leave the Log book at once, and only the Product’s Delete waits to upload', async () => {
    const db = await station()
    await openTab(db, 'Products', { online: false })

    const question = await askToDelete('Round gallon refill')
    await userEvent.click(within(question).getByRole('button', { name: 'Delete product and 3 orders' }))

    expect(await screen.findByText('Deleted Round gallon refill')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Round gallon refill' })).not.toBeInTheDocument())
    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'products', id: ROUND, opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })

    await userEvent.click(screen.getByRole('button', { name: 'Walk-in' }))
    expect(screen.queryByRole('button', { name: /Round gallon refill/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
    expect(await screen.findByText('No walk-in orders.')).toBeInTheDocument()
    expect(screen.getByText('No deliveries typed yet.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Net income today' })).getAllByText('₱0.00')).toHaveLength(3)
  })
})

describe('Two Deletes offline', () => {
  it('does not count an Order that already left Revenue with a deleted Customer', async () => {
    const db = await station()
    await openTab(db, 'Customers', { online: false })
    await userEvent.click(within(await askToDelete('Ana Reyes')).getByRole('button', { name: 'Delete customer and 1 order' }))
    await screen.findByText('Deleted Ana Reyes')

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))
    const question = await askToDelete('Round gallon refill')
    expect(within(question).getByText('This also deletes its 2 orders, worth ₱84.00. They stop counting in Revenue.')).toBeInTheDocument()
  })
})

describe('Delete a Customer', () => {
  it('asks first, naming how many Orders go with the Customer, what they are worth, and how many are from today', async () => {
    await openTab(await station(), 'Customers')

    const question = await askToDelete('Ana Reyes')
    expect(within(question).getByText('This also deletes this customer’s 1 order, worth ₱33.00. It stops counting in Revenue. It is from today.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore the customer and the orders for 30 days, from More, then Deleted items.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Delete customer and 1 order' })).toBeInTheDocument()
  })

  it('says so when the Customer has no Orders', async () => {
    await openTab(await station(), 'Customers')

    const question = await askToDelete('Jose Cruz')
    expect(within(question).getByText('This customer has no orders.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore the customer for 30 days, from More, then Deleted items.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Delete customer' })).toBeInTheDocument()
  })

  it('deletes the Customer offline, and the Customer’s Orders leave the Log book at once', async () => {
    const db = await station()
    await openTab(db, 'Customers', { online: false })

    const question = await askToDelete('Ana Reyes')
    await userEvent.click(within(question).getByRole('button', { name: 'Delete customer and 1 order' }))

    expect(await screen.findByText('Deleted Ana Reyes')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Ana Reyes' })).not.toBeInTheDocument())
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud).toHaveLength(1)
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'customers', id: ANA, opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })

    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
    const card = await screen.findByRole('region', { name: 'Net income today' })
    expect(await within(card).findAllByText('₱56.00')).toHaveLength(2)
  })
})

// Ticket #103: the Delete of a Customer or a Product takes all of its entries. The question names the money, so that
// nobody loses utang by accident.

/**
 * The station above, plus entries of the Log book: a Delivery count of 2 Round (₱66.00), a delivery Utang of Ana for
 * 4 Round (₱100.00), and an Utang payment of Ana (₱40.00). Ana owes ₱60.00. Jose paid ₱40.00 and owes nothing.
 */
async function stationWithEntries() {
  const db = await station()
  await db.execute(
    `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
     VALUES ('00000000-0000-4000-8000-000000000101', '2026-12-14', ?, 2, 2800, 500, 6600, ?, '2026-12-14T01:00:00.000Z')`,
    [ROUND, MARA],
  )
  await db.execute(
    `INSERT INTO utangs (id, business_day, customer_id, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
     VALUES ('00000000-0000-4000-8000-000000000102', '2026-12-13', ?, ?, 4, 2000, 500, 10000, ?, '2026-12-13T01:00:00.000Z')`,
    [ANA, ROUND, MARA],
  )
  await db.execute(
    `INSERT INTO utang_payments (id, business_day, customer_id, amount_centavos, logged_by, logged_at)
     VALUES ('00000000-0000-4000-8000-000000000103', '2026-12-14', ?, 4000, ?, '2026-12-14T01:10:00.000Z'),
            ('00000000-0000-4000-8000-000000000104', '2026-12-14', ?, 4000, ?, '2026-12-14T01:20:00.000Z')`,
    [ANA, MARA, JOSE, MARA],
  )
  await markSynced(db)
  return db
}

describe('Delete a Customer with utang', () => {
  it('names the Balance and every kind of entry that goes', async () => {
    await openTab(await stationWithEntries(), 'Customers')

    const question = await askToDelete('Ana Reyes')
    expect(within(question).getByText('This also deletes this customer’s 1 order, worth ₱33.00. It stops counting in Revenue. It is from today.')).toBeInTheDocument()
    expect(within(question).getByText('It also deletes their 1 utang and 1 payment.')).toBeInTheDocument()
    expect(within(question).getByText('This customer still owes ₱60.00.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore the customer and the entries for 30 days, from More, then Deleted items.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Delete customer and 3 entries' })).toBeInTheDocument()
  })

  it('says when the Customer paid too much', async () => {
    await openTab(await stationWithEntries(), 'Customers')

    const question = await askToDelete('Jose Cruz')
    expect(within(question).getByText('This also deletes their 1 payment.')).toBeInTheDocument()
    expect(within(question).getByText('This customer paid ₱40.00 too much.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Delete customer and 1 entry' })).toBeInTheDocument()
  })
})

describe('Delete a Product with utang', () => {
  it('names its Delivery counts, and how much Utang goes', async () => {
    await openTab(await stationWithEntries(), 'Products')

    const question = await askToDelete('Round gallon refill')
    expect(within(question).getByText('This also deletes its 3 orders and 1 delivery count, worth ₱183.00. They stop counting in Revenue.')).toBeInTheDocument()
    expect(within(question).getByText('It also deletes 1 utang. Customers owe ₱100.00 less. Payments and write-offs stay.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore it and its entries for 30 days, from More, then Deleted items.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Delete product and 5 entries' })).toBeInTheDocument()
  })

  it('deletes it offline, and the Customer who paid ₱40.00 of ₱100.00 shows as overpaid by ₱40.00 at once', async () => {
    const db = await stationWithEntries()
    await openTab(db, 'Products', { online: false })

    await userEvent.click(within(await askToDelete('Round gallon refill')).getByRole('button', { name: 'Delete product and 5 entries' }))
    await screen.findByText('Deleted Round gallon refill')

    await userEvent.click(screen.getByRole('button', { name: 'Customers' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Ana Reyes Last/ }))
    const page = screen.getByRole('dialog', { name: 'Ana Reyes' })
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Overpaid₱40.00'))
  })
})
