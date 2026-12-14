import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { Tabs } from './Tabs'

const MARA = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a10'
const BEN = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a11'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const CARLO = '1c2d3e4f-0000-4000-8000-000000000002'

// Monday 14 December 2026, 10:00 AM in Manila.
const NOW = new Date('2026-12-14T02:00:00.000Z')

type SavedCustomer = { id: string; name: string; address: string; changedBy?: string; changedAt?: string }

async function station(customers: SavedCustomer[] = []) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  for (const c of customers) {
    const by = c.changedBy ?? BEN
    const at = c.changedAt ?? '2026-12-11T03:00:00.000Z'
    await db.execute(
      'INSERT INTO customers (id, name, address, created_by, created_at, last_changed_by, last_changed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [c.id, c.name, c.address, by, at, by, at],
    )
  }
  await markSynced(db)
  return db
}

/** Opens the Customers tab. */
async function openCustomers(db: Awaited<ReturnType<typeof station>>) {
  renderWithLocalCopy(<Tabs staffId={MARA} online />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Customers' }))
}

function rows() {
  return within(screen.getByRole('list', { name: 'Customers' })).getAllByRole('listitem')
}

/** The names in the list, in order, read from each row's edit button. */
function listedNames() {
  return screen.getAllByRole('button', { name: /^Edit / }).map((b) => b.getAttribute('aria-label')!.replace(/^Edit /, ''))
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Customers tab', () => {
  it('lists the saved Customers A to Z, each with the address and the last change', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await openCustomers(
      await station([
        { id: CARLO, name: 'carlo Mendoza', address: 'Purok 2, near the chapel', changedBy: MARA, changedAt: '2026-12-14T00:30:00.000Z' },
        { id: ANA, name: 'Ana Reyes', address: 'Purok 4, house with the blue gate', changedBy: BEN, changedAt: '2026-12-11T03:00:00.000Z' },
      ]),
    )

    await screen.findByText('Ana Reyes')
    const [ana, carlo] = rows()
    expect(within(ana).getByText('Ana Reyes')).toBeInTheDocument()
    expect(within(ana).getByText('Purok 4, house with the blue gate')).toBeInTheDocument()
    expect(within(ana).getByText('last changed by Ben on Friday')).toBeInTheDocument()
    expect(within(carlo).getByText('carlo Mendoza')).toBeInTheDocument()
    expect(within(carlo).getByText('last changed by Mara today at 8:30 AM')).toBeInTheDocument()
  })

  it('finds Customers by a part of the name or the address, in any case', async () => {
    await openCustomers(
      await station([
        { id: ANA, name: 'Ana Reyes', address: 'Purok 4, house with the blue gate' },
        { id: CARLO, name: 'Carlo Mendoza', address: 'Purok 2, near the chapel' },
      ]),
    )
    await screen.findByText('Ana Reyes')

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or address' }), 'CHAPEL')
    expect(listedNames()).toEqual(['Carlo Mendoza'])

    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search name or address' }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or address' }), 'reyes')
    expect(listedNames()).toEqual(['Ana Reyes'])
  })

  it('says so when no Customer matches the search', async () => {
    await openCustomers(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }]))
    await screen.findByText('Ana Reyes')

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or address' }), 'Zeny')

    expect(screen.getByText('No customer matches “Zeny”.')).toBeInTheDocument()
  })

  it('says so when no Customer is saved yet', async () => {
    await openCustomers(await station())

    expect(await screen.findByText('No customers yet. Add one with New customer.')).toBeInTheDocument()
  })
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** Opens the New customer sheet from the Customers tab. */
async function openNewCustomer(db: Awaited<ReturnType<typeof station>>) {
  await openCustomers(db)
  await userEvent.click(screen.getByRole('button', { name: 'New customer' }))
  return screen.getByRole('dialog', { name: 'New customer' })
}

describe('New customer', () => {
  it('asks for a name, then an address, before it can add the Customer', async () => {
    const sheet = await openNewCustomer(await station())

    expect(within(sheet).getByRole('button', { name: 'Enter a name' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Ana Reyes')
    expect(within(sheet).getByRole('button', { name: 'Enter an address' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Address'), '   ')
    expect(within(sheet).getByRole('button', { name: 'Enter an address' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Address'), 'Purok 4')
    expect(within(sheet).getByRole('button', { name: 'Add customer' })).toBeEnabled()
  })

  it('saves the Customer on the phone with a phone-made ID, the Staff member, and the phone time, and queues it for upload', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const db = await station()
    const sheet = await openNewCustomer(db)

    await userEvent.type(within(sheet).getByLabelText('Name'), '  Ana Reyes ')
    await userEvent.type(within(sheet).getByLabelText('Address'), 'Purok 4, house with the blue gate')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add customer' }))
    await screen.findByText('Added Ana Reyes')

    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    const [op] = queued!.crud
    expect(op.table).toBe('customers')
    expect(op.id).toMatch(UUID)
    expect(op.opData).toEqual({
      name: 'Ana Reyes',
      address: 'Purok 4, house with the blue gate',
      created_by: MARA,
      created_at: NOW.toISOString(),
      last_changed_by: MARA,
      last_changed_at: NOW.toISOString(),
    })
  })

  it('closes, says the Customer is added, and lists the new Customer with its last change', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const sheet = await openNewCustomer(await station())

    await userEvent.type(within(sheet).getByLabelText('Name'), 'Ana Reyes')
    await userEvent.type(within(sheet).getByLabelText('Address'), 'Purok 4')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add customer' }))

    expect(await screen.findByText('Added Ana Reyes')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Customers' })
    expect(within(list).getByText('last changed by Mara today at 10:00 AM')).toBeInTheDocument()
  })

  it('lets two Customers share a name, and points at the address to tell them apart', async () => {
    const db = await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }])
    const sheet = await openNewCustomer(db)

    await userEvent.type(within(sheet).getByLabelText('Name'), 'ana reyes')
    expect(within(sheet).getByText('Another customer has this name (Purok 4). The address tells them apart.')).toBeInTheDocument()
    await userEvent.type(within(sheet).getByLabelText('Address'), 'Purok 9')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add customer' }))

    await screen.findByText('Added ana reyes')
    await waitFor(() => expect(listedNames()).toEqual(['Ana Reyes', 'ana reyes']))
  })

  it('adds nothing when the Staff member closes the sheet', async () => {
    const db = await station()
    const sheet = await openNewCustomer(db)

    await userEvent.type(within(sheet).getByLabelText('Name'), 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })
})


describe('Edit customer', () => {
  it('opens from the edit icon with the name, the address, and the last change', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await openCustomers(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4', changedBy: BEN, changedAt: '2026-12-11T03:00:00.000Z' }]))

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Ana Reyes' }))

    const sheet = screen.getByRole('dialog', { name: 'Edit customer' })
    expect(within(sheet).getByLabelText('Name')).toHaveValue('Ana Reyes')
    expect(within(sheet).getByLabelText('Address')).toHaveValue('Purok 4')
    expect(within(sheet).getByText('Last changed by Ben on Friday')).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
  })

  it('also opens from a tap on the name', async () => {
    await openCustomers(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }]))

    await userEvent.click(await screen.findByText('Ana Reyes'))

    expect(screen.getByRole('dialog', { name: 'Edit customer' })).toBeInTheDocument()
  })

  it('saves a new address on the phone with the Staff member and the phone time, and queues only what changed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const db = await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4', changedBy: BEN }])
    await openCustomers(db)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Ana Reyes' }))
    const sheet = screen.getByRole('dialog', { name: 'Edit customer' })

    await userEvent.clear(within(sheet).getByLabelText('Address'))
    await userEvent.type(within(sheet).getByLabelText('Address'), 'Purok 5, near the school')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Saved Ana Reyes')).toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    const [op] = queued!.crud
    expect(op.table).toBe('customers')
    expect(op.id).toBe(ANA)
    expect(op.opData).toEqual({ address: 'Purok 5, near the school', last_changed_by: MARA, last_changed_at: NOW.toISOString() })
    const list = await screen.findByRole('list', { name: 'Customers' })
    expect(await within(list).findByText('Purok 5, near the school')).toBeInTheDocument()
    expect(within(list).getByText('last changed by Mara today at 10:00 AM')).toBeInTheDocument()
  })

  it('asks for a name when the Staff member clears it', async () => {
    await openCustomers(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }]))
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Ana Reyes' }))
    const sheet = screen.getByRole('dialog', { name: 'Edit customer' })

    await userEvent.clear(within(sheet).getByLabelText('Name'))

    expect(within(sheet).getByRole('button', { name: 'Enter a name' })).toBeDisabled()
  })

  it('does not point at the Customer itself as one with the same name', async () => {
    await openCustomers(await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }]))
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Ana Reyes' }))

    expect(screen.queryByText(/Another customer has this name/)).not.toBeInTheDocument()
  })
})

describe('Edit customer with nothing changed', () => {
  it('keeps Save changes off, so no false last change is written', async () => {
    const db = await station([{ id: ANA, name: 'Ana Reyes', address: 'Purok 4' }])
    await openCustomers(db)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Ana Reyes' }))
    const sheet = screen.getByRole('dialog', { name: 'Edit customer' })

    await userEvent.type(within(sheet).getByLabelText('Address'), ' ')

    expect(within(sheet).getByRole('button', { name: 'Save changes' })).toBeDisabled()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })
})
