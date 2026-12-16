import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CrudEntry } from '@powersync/common'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { MARA, UUID } from '../test/screens'
import { OrderSheet } from './OrderSheet'
import { Tabs } from './Tabs'

// Ticket #96: a Customer with no address, and a new Customer added from the customer search of the Log order sheet.

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const CARLO = '1c2d3e4f-0000-4000-8000-000000000002'

/** A Station with one Product at ₱28.00 and the given Customers. */
async function station(customers: { id: string; name: string; address: string }[]) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', [ROUND, 'Round gallon refill', 2800])
  for (const c of customers) await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?)', [c.id, c.name, c.address])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

/** Opens the Log order sheet with no internet, and opens its customer search. */
async function openSearch(db: Station) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
  await userEvent.click(await screen.findByRole('button', { name: /Round gallon refill/ }))
  const sheet = screen.getByRole('dialog', { name: 'Round gallon refill' })
  await userEvent.click(within(sheet).getByRole('button', { name: 'Choose customer' }))
  return sheet
}

const search = (sheet: HTMLElement) => within(sheet).getByRole('searchbox', { name: 'Search name or address' })

/** Every change in the upload queue, oldest first. */
async function queued(db: Station): Promise<CrudEntry[]> {
  const all: CrudEntry[] = []
  for (let tx = await db.getNextCrudTransaction(); tx; tx = await db.getNextCrudTransaction()) {
    all.push(...tx.crud)
    await tx.complete()
  }
  return all
}

describe('Customer search on the Log order sheet', () => {
  it('shows "No address" for a Customer with no address', async () => {
    const sheet = await openSearch(await station([{ id: ANA, name: 'Ana Reyes', address: '' }]))

    const ana = within(sheet).getByRole('button', { name: /^Ana Reyes/ })
    expect(within(ana).getByText('No address')).toBeInTheDocument()
  })

  it('offers to add the typed name as a new customer when no saved name matches it', async () => {
    const sheet = await openSearch(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }]))

    await userEvent.type(search(sheet), '  Zeny Cruz ')

    expect(within(sheet).getByRole('button', { name: 'Add “Zeny Cruz” as a new customer' })).toBeInTheDocument()
  })

  it('does not offer to add a name that is saved already, whatever its capital letters', async () => {
    const sheet = await openSearch(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }]))

    await userEvent.type(search(sheet), 'ana REYES')

    expect(within(sheet).getByRole('button', { name: /^Ana Reyes/ })).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /as a new customer$/ })).not.toBeInTheDocument()
  })

  it('still offers to add a name when the search matches only part of a saved name or an address', async () => {
    const sheet = await openSearch(
      await station([
        { id: ANA, name: 'Ana Reyes', address: 'Purok 4' },
        { id: CARLO, name: 'Carlo Mendoza', address: 'Purok 2, near Ana store' },
      ]),
    )

    await userEvent.type(search(sheet), 'Ana')

    expect(within(sheet).getByRole('button', { name: /^Ana Reyes/ })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: /^Carlo Mendoza/ })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Add “Ana” as a new customer' })).toBeInTheDocument()
  })

  it('says how to add the first customer when none is saved yet', async () => {
    const sheet = await openSearch(await station([]))

    expect(within(sheet).getByText('No customers yet. Type a name to add one.')).toBeInTheDocument()
  })

  it('adds the new customer offline with no address, chooses it, and logs the order with it', async () => {
    const db = await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }])
    const sheet = await openSearch(db)

    await userEvent.type(search(sheet), 'Zeny Cruz')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add “Zeny Cruz” as a new customer' }))

    expect(await within(sheet).findByRole('button', { name: 'Change customer' })).toBeInTheDocument()
    expect(within(sheet).queryByRole('searchbox')).not.toBeInTheDocument()
    expect(await within(sheet).findByText('Zeny Cruz')).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: /^Log .*₱28\.00$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const [customer, order] = await queued(db)
    expect(customer.table).toBe('customers')
    expect(customer.id).toMatch(UUID)
    expect(customer.opData).toMatchObject({ name: 'Zeny Cruz', address: '', created_by: MARA, last_changed_by: MARA })
    expect(order.table).toBe('orders')
    expect(order.opData).toMatchObject({ customer_id: customer.id, product_id: ROUND, total_centavos: 2800 })
  })

  it('chooses the new customer in place of one that was chosen before', async () => {
    const db = await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }])
    const sheet = await openSearch(db)
    await userEvent.click(within(sheet).getByRole('button', { name: /^Ana Reyes/ }))

    await userEvent.click(within(sheet).getByRole('button', { name: 'Change customer' }))
    await userEvent.type(search(sheet), 'Zeny Cruz')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add “Zeny Cruz” as a new customer' }))

    expect(await within(sheet).findByText('Zeny Cruz')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: /^Log .*₱28\.00$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [customer, order] = await queued(db)
    expect(order.opData).toMatchObject({ customer_id: customer.id })
  })

  it('lists the new customer in the search the next time', async () => {
    const db = await station([])
    const sheet = await openSearch(db)
    await userEvent.type(search(sheet), 'Zeny Cruz')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add “Zeny Cruz” as a new customer' }))

    await userEvent.click(await within(sheet).findByRole('button', { name: 'Change customer' }))

    const zeny = await within(sheet).findByRole('button', { name: /^Zeny Cruz/ })
    expect(within(zeny).getByText('No address')).toBeInTheDocument()
  })
})

describe('Order sheet', () => {
  it('shows only the name of a Customer with no address', async () => {
    const db = await station([])
    renderWithLocalCopy(
      <OrderSheet
        order={{
          id: '2a000000-0000-4000-8000-000000000001',
          type: 'walk-in',
          quantity: 1,
          unit_price_centavos: 2800,
          delivery_fee_centavos: 0,
          total_centavos: 2800,
          logged_at: '2026-12-14T02:00:00.000Z',
          product_id: ROUND,
          product_name: 'Round gallon refill',
          customer_id: '1c2d3e4f-0000-4000-8000-000000000001',
          customer_name: 'Ana Reyes',
          customer_address: '',
          logged_by_name: 'Mara',
          is_utang: 0,
        }}
        staffId={MARA}
        onClose={() => {}}
        onDeleted={() => {}}
      />,
      db,
    )

    const sheet = screen.getByRole('dialog', { name: '1 × Round gallon refill' })
    expect(within(sheet).getByText('Ana Reyes')).toBeInTheDocument()
    expect(within(sheet).queryByText(/Ana Reyes,/)).not.toBeInTheDocument()
    expect(within(sheet).queryByText(/No address/)).not.toBeInTheDocument()
  })
})
