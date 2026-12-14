import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, listedNames, MARA, NOW, UUID } from '../test/screens'
import { Tabs } from './Tabs'

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'



type SavedProduct = { id: string; name: string; centavos: number; changedBy?: string; changedAt?: string }

async function station(products: SavedProduct[] = []) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  for (const p of products) {
    const by = p.changedBy ?? BEN
    const at = p.changedAt ?? '2026-12-11T03:00:00.000Z'
    await db.execute(
      'INSERT INTO products (id, name, base_price_centavos, created_by, created_at, last_changed_by, last_changed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [p.id, p.name, p.centavos, by, at, by, at],
    )
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function openTab(db: Station, tab: 'Products' | 'Register') {
  renderWithLocalCopy(<Tabs staffId={MARA} online />, db)
  await userEvent.click(screen.getByRole('button', { name: tab }))
}

async function openEdit(db: Station, name: string) {
  await openTab(db, 'Products')
  await userEvent.click(await screen.findByRole('button', { name: `Edit ${name}` }))
  return screen.getByRole('dialog', { name: 'Edit product' })
}

async function openNew(db: Station) {
  await openTab(db, 'Products')
  await userEvent.click(screen.getByRole('button', { name: 'New product' }))
  return screen.getByRole('dialog', { name: 'New product' })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Products tab', () => {
  it('lists the Products A to Z, each with its price and the last change', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await openTab(
      await station([
        { id: SLIM, name: 'Slim gallon refill', centavos: 2500, changedBy: MARA, changedAt: '2026-12-14T00:30:00.000Z' },
        { id: ROUND, name: 'Round gallon refill', centavos: 2800, changedBy: BEN, changedAt: '2026-12-11T03:00:00.000Z' },
      ]),
      'Products',
    )

    await screen.findByText('Round gallon refill')
    expect(listedNames()).toEqual(['Round gallon refill', 'Slim gallon refill'])
    const list = screen.getByRole('list', { name: 'Products' })
    expect(within(list).getByText('₱28.00, last changed by Ben on Friday')).toBeInTheDocument()
    expect(within(list).getByText('₱25.00, last changed by Mara today at 8:30 AM')).toBeInTheDocument()
  })

  it('finds Products by a part of the name, in any case', async () => {
    await openTab(
      await station([
        { id: ROUND, name: 'Round gallon refill', centavos: 2800 },
        { id: SLIM, name: 'Slim gallon refill', centavos: 2500 },
      ]),
      'Products',
    )
    await screen.findByText('Round gallon refill')

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search products' }), 'SLIM')

    expect(listedNames()).toEqual(['Slim gallon refill'])
  })

  it('says so when no Product matches the search', async () => {
    await openTab(await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800 }]), 'Products')
    await screen.findByText('Round gallon refill')

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search products' }), 'ice')

    expect(screen.getByText('No product matches “ice”.')).toBeInTheDocument()
  })

  it('says so when no Product is saved yet', async () => {
    await openTab(await station(), 'Products')

    expect(await screen.findByText('No products yet. Add one with New product.')).toBeInTheDocument()
  })
})

describe('New product', () => {
  it('asks for a name, then a price above ₱0, before it can add the Product', async () => {
    const sheet = await openNew(await station())

    expect(within(sheet).getByRole('button', { name: 'Enter a name' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Round gallon refill')
    expect(within(sheet).getByRole('button', { name: 'Enter a price' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Price'), '0')
    expect(within(sheet).getByRole('button', { name: 'Enter a price' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Price'), '.505')
    expect(within(sheet).getByLabelText('Price')).toHaveValue('0.505')
    expect(within(sheet).getByRole('button', { name: 'Enter a price' })).toBeDisabled()
    await userEvent.clear(within(sheet).getByLabelText('Price'))
    await userEvent.type(within(sheet).getByLabelText('Price'), '28.5')
    expect(within(sheet).getByRole('button', { name: 'Add product' })).toBeEnabled()
  })

  it('takes a price up to ₱99,999.99, so an Order total always fits on the server', async () => {
    const sheet = await openNew(await station())
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Water dispenser')

    await userEvent.type(within(sheet).getByLabelText('Price'), '99999.99')
    expect(within(sheet).getByRole('button', { name: 'Add product' })).toBeEnabled()

    await userEvent.clear(within(sheet).getByLabelText('Price'))
    await userEvent.type(within(sheet).getByLabelText('Price'), '100000')
    expect(within(sheet).getByRole('button', { name: 'Enter a price' })).toBeDisabled()
  })

  it('saves the Product on the phone in centavos, with a phone-made ID, the Staff member, and the phone time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const db = await station()
    const sheet = await openNew(db)

    await userEvent.type(within(sheet).getByLabelText('Name'), ' Round gallon refill ')
    await userEvent.type(within(sheet).getByLabelText('Price'), '28.50')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add product' }))
    await screen.findByText('Added Round gallon refill | ₱28.50')

    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    const [op] = queued!.crud
    expect(op.table).toBe('products')
    expect(op.id).toMatch(UUID)
    expect(op.opData).toEqual({
      name: 'Round gallon refill',
      base_price_centavos: 2850,
      created_by: MARA,
      created_at: NOW.toISOString(),
      last_changed_by: MARA,
      last_changed_at: NOW.toISOString(),
      name_changed_at: NOW.toISOString(),
      base_price_centavos_changed_at: NOW.toISOString(),
    })
  })

  it('puts the new Product on Register at once', async () => {
    const db = await station()
    const sheet = await openNew(db)
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Round gallon refill')
    await userEvent.type(within(sheet).getByLabelText('Price'), '28')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add product' }))
    await screen.findByText('Added Round gallon refill | ₱28.00')

    await userEvent.click(screen.getByRole('button', { name: 'Register' }))

    const tile = await screen.findByRole('button', { name: /Round gallon refill/ })
    expect(within(tile).getByText('₱28.00')).toBeInTheDocument()
  })
})

describe('Edit product', () => {
  it('opens with the name, the price, and the last change, and has no Delete', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const sheet = await openEdit(await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800, changedBy: BEN }]), 'Round gallon refill')

    expect(within(sheet).getByLabelText('Name')).toHaveValue('Round gallon refill')
    expect(within(sheet).getByLabelText('Price')).toHaveValue('28.00')
    expect(within(sheet).getByText('Last changed by Ben on Friday')).toBeInTheDocument()
    expect(within(sheet).getByText('Each order keeps the price it had when staff logged it.')).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
  })

  it('says that a new price applies only to Orders logged from now on', async () => {
    const sheet = await openEdit(await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800 }]), 'Round gallon refill')

    await userEvent.clear(within(sheet).getByLabelText('Price'))
    await userEvent.type(within(sheet).getByLabelText('Price'), '30')

    expect(within(sheet).getByText('Orders logged before now keep ₱28.00. New orders use ₱30.00.')).toBeInTheDocument()
  })

  it('keeps Save changes off when nothing changed', async () => {
    const sheet = await openEdit(await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800 }]), 'Round gallon refill')

    await userEvent.clear(within(sheet).getByLabelText('Price'))
    await userEvent.type(within(sheet).getByLabelText('Price'), '28')

    expect(within(sheet).getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it('saves a new price on the phone and queues only what changed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const db = await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800 }])
    const sheet = await openEdit(db, 'Round gallon refill')

    await userEvent.clear(within(sheet).getByLabelText('Price'))
    await userEvent.type(within(sheet).getByLabelText('Price'), '30')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Saved Round gallon refill | ₱30.00')

    const [op] = (await db.getNextCrudTransaction())!.crud
    expect(op.id).toBe(ROUND)
    expect(op.opData).toEqual({ base_price_centavos: 3000, base_price_centavos_changed_at: NOW.toISOString(), last_changed_by: MARA, last_changed_at: NOW.toISOString() })
    const list = screen.getByRole('list', { name: 'Products' })
    expect(await within(list).findByText('₱30.00, last changed by Mara today at 10:00 AM')).toBeInTheDocument()
  })

  it('shows the new name and price on Register at once', async () => {
    const db = await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800 }])
    const sheet = await openEdit(db, 'Round gallon refill')

    await userEvent.clear(within(sheet).getByLabelText('Name'))
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Round gallon')
    await userEvent.clear(within(sheet).getByLabelText('Price'))
    await userEvent.type(within(sheet).getByLabelText('Price'), '30')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Saved Round gallon | ₱30.00')
    await userEvent.click(screen.getByRole('button', { name: 'Register' }))

    const tile = await screen.findByRole('button', { name: /Round gallon/ })
    expect(within(tile).getByText('Round gallon')).toBeInTheDocument()
    expect(within(tile).getByText('₱30.00')).toBeInTheDocument()
  })

  it('keeps the saved unit price of an Order logged before the change, and logs the next Order at the new price', async () => {
    const db = await station([{ id: ROUND, name: 'Round gallon refill', centavos: 2800 }])
    await openTab(db, 'Register')
    await userEvent.click(await screen.findByRole('button', { name: /Round gallon refill/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Log order ₱28.00' }))
    await screen.findByText('Order logged | ₱28.00')

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Round gallon refill' }))
    await userEvent.clear(screen.getByLabelText('Price'))
    await userEvent.type(screen.getByLabelText('Price'), '30')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Saved Round gallon refill | ₱30.00')

    await userEvent.click(screen.getByRole('button', { name: 'Register' }))
    await waitFor(() => expect(within(screen.getByRole('button', { name: /Round gallon refill/ })).getByText('₱30.00')).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: /Round gallon refill/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Log order ₱30.00' }))
    await screen.findByText('Order logged | ₱30.00')

    const orders = await db.getAll<{ unit_price_centavos: number; total_centavos: number }>('SELECT unit_price_centavos, total_centavos FROM orders ORDER BY unit_price_centavos')
    expect(orders).toEqual([
      { unit_price_centavos: 2800, total_centavos: 2800 },
      { unit_price_centavos: 3000, total_centavos: 3000 },
    ])
  })
})
