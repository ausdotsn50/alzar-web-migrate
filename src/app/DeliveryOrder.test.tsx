import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { MARA } from '../test/screens'
import { Tabs } from './Tabs'

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const CARLO = '1c2d3e4f-0000-4000-8000-000000000002'

/** A Station with one Product at ₱28.00, two Customers, and a Delivery fee of ₱5.00. */
async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', [ROUND, 'Round gallon refill', 2800])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?), (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4', CARLO, 'Carlo Mendoza', 'Purok 2, near the chapel'])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function openLogOrder(db: Station) {
  renderWithLocalCopy(<Tabs staffId={MARA} online />, db)
  await userEvent.click(await screen.findByRole('button', { name: /Round gallon refill/ }))
  const sheet = screen.getByRole('dialog', { name: 'Round gallon refill' })
  // Delivery turns on once the Delivery fee has loaded from the phone's copy.
  await waitFor(() => expect(within(sheet).getByRole('radio', { name: 'Delivery' })).toBeEnabled())
  return sheet
}

/** Opens the Customer choice, searches, and picks the Customer. */
async function chooseCustomer(sheet: HTMLElement, search: string, name: string) {
  await userEvent.click(within(sheet).getByRole('button', { name: /^(Choose|Change) customer$/ }))
  await userEvent.type(within(sheet).getByRole('searchbox', { name: 'Search name or address' }), search)
  await userEvent.click(within(sheet).getByRole('button', { name: new RegExp(`^${name}`) }))
}

async function queuedOrder(db: Station) {
  const tx = await db.getNextCrudTransaction()
  expect(tx?.crud).toHaveLength(1)
  return tx!.crud[0].opData
}

describe('Log order sheet: Walk-in or Delivery', () => {
  it('starts as a Walk-in order with no customer', async () => {
    const sheet = await openLogOrder(await station())

    expect(within(sheet).getByRole('radio', { name: 'Walk-in' })).toBeChecked()
    expect(within(sheet).getByText('No customer')).toBeInTheDocument()
    expect(within(sheet).queryByText(/delivery fee/)).not.toBeInTheDocument()
  })

  it('needs a saved Customer for a Delivery order', async () => {
    const sheet = await openLogOrder(await station())

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))

    expect(within(sheet).getByRole('button', { name: 'Choose a customer' })).toBeDisabled()
  })

  it('shows the Delivery fee on its own line and adds it to each unit of the total', async () => {
    const sheet = await openLogOrder(await station())

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('button', { name: '2' }))

    expect(within(sheet).getByText('+ ₱5.00 delivery fee')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Log order ₱66.00' })).toBeEnabled()
  })

  it('finds a Customer by the address too', async () => {
    const sheet = await openLogOrder(await station())

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'chapel', 'Carlo Mendoza')

    expect(within(sheet).getByText('Carlo Mendoza')).toBeInTheDocument()
    expect(within(sheet).getByText('Purok 2, near the chapel')).toBeInTheDocument()
  })

  it('saves a Delivery order with its Customer and the current Delivery fee per unit', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('button', { name: '3' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log order ₱99.00' }))
    await screen.findByText('Order logged | ₱99.00')

    expect(await queuedOrder(db)).toMatchObject({
      product_id: ROUND,
      customer_id: ANA,
      type: 'delivery',
      quantity: 3,
      unit_price_centavos: 2800,
      delivery_fee_centavos: 500,
      total_centavos: 9900,
    })
  })

  it('lets a Walk-in order have a Customer if the Staff member chooses one, with no Delivery fee', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)

    await chooseCustomer(sheet, 'carlo', 'Carlo Mendoza')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log order ₱28.00' }))
    await screen.findByText('Order logged | ₱28.00')

    expect(await queuedOrder(db)).toMatchObject({ customer_id: CARLO, type: 'walk-in', delivery_fee_centavos: 0, total_centavos: 2800 })
  })

  it('keeps the chosen Customer when the Staff member switches back to Walk-in', async () => {
    const sheet = await openLogOrder(await station())

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Walk-in' }))

    expect(within(sheet).getByText('Ana Reyes')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Log order ₱28.00' })).toBeEnabled()
  })

  it('logs a Delivery order at a new Delivery fee once the fee changes', async () => {
    const db = await station()
    await db.execute("UPDATE station_settings SET delivery_fee_centavos = 700 WHERE id = 'station'")
    const sheet = await openLogOrder(db)

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')

    expect(within(sheet).getByText('+ ₱7.00 delivery fee')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Log order ₱35.00' })).toBeEnabled()
  })

  it('keeps the Delivery fee that an earlier Order saved after the fee changes', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log order ₱33.00' }))
    await screen.findByText('Order logged | ₱33.00')

    await db.execute("UPDATE station_settings SET delivery_fee_centavos = 700 WHERE id = 'station'")

    expect(await db.getAll('SELECT delivery_fee_centavos, total_centavos FROM orders')).toEqual([{ delivery_fee_centavos: 500, total_centavos: 3300 }])
  })

  it('drops the chosen Customer when it is deleted on this phone while the sheet is open', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Delivery' }))
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')

    await db.execute("UPDATE customers SET deleted_at = '2026-12-14T02:00:00.000Z' WHERE id = ?", [ANA])

    expect(await within(sheet).findByRole('button', { name: 'Choose a customer' })).toBeDisabled()
    expect(within(sheet).getByText('Needed for a delivery')).toBeInTheDocument()
  })
})

