import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { Tabs } from './Tabs'

const MARA = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a10'
const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'

async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', [ROUND, 'Round gallon refill', 2800])
  await markSynced(db)
  return db
}

/** Opens Walk-in and taps the Round gallon refill tile. */
async function openLogOrder(db?: Awaited<ReturnType<typeof station>>) {
  renderWithLocalCopy(<Tabs staffId={MARA} online />, db ?? (await station()))
  await userEvent.click(await screen.findByRole('button', { name: /Round gallon refill/ }))
  return screen.getByRole('dialog', { name: 'Round gallon refill' })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Log order sheet', () => {
  it('opens from a tap on a Product tile with the name and the price at the top', async () => {
    const sheet = await openLogOrder()

    expect(within(sheet).getByRole('heading', { name: 'Round gallon refill' })).toBeInTheDocument()
    expect(within(sheet).getByText('₱28.00 each')).toBeInTheDocument()
  })

  it('starts at a quantity of 1 with the total on the Log walk-in button', async () => {
    const sheet = await openLogOrder()

    expect(within(sheet).getByLabelText('Quantity')).toHaveValue('1')
    expect(within(sheet).getByRole('button', { name: 'Log walk-in ₱28.00' })).toBeEnabled()
  })

  it('has quick buttons 1, 2, 3, 5, and 10 that set the quantity', async () => {
    const sheet = await openLogOrder()

    const quick = within(within(sheet).getByRole('group', { name: 'Quick quantity' })).getAllByRole('button')
    expect(quick.map((b) => b.textContent)).toEqual(['1', '2', '3', '5', '10'])

    await userEvent.click(within(sheet).getByRole('button', { name: '10' }))
    expect(within(sheet).getByLabelText('Quantity')).toHaveValue('10')
    expect(within(sheet).getByRole('button', { name: 'Log walk-in ₱280.00' })).toBeInTheDocument()
  })

  it('steps the quantity up and down, and never below 1', async () => {
    const sheet = await openLogOrder()

    await userEvent.click(within(sheet).getByRole('button', { name: 'One more' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'One more' }))
    expect(within(sheet).getByRole('button', { name: 'Log walk-in ₱84.00' })).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'One less' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'One less' }))
    expect(within(sheet).getByLabelText('Quantity')).toHaveValue('1')
    expect(within(sheet).getByRole('button', { name: 'One less' })).toBeDisabled()
  })

  it('takes a typed quantity', async () => {
    const sheet = await openLogOrder()

    await userEvent.clear(within(sheet).getByLabelText('Quantity'))
    await userEvent.type(within(sheet).getByLabelText('Quantity'), '12')

    expect(within(sheet).getByRole('button', { name: 'Log walk-in ₱336.00' })).toBeEnabled()
  })

  it('asks for a quantity when the field is empty', async () => {
    const sheet = await openLogOrder()

    await userEvent.clear(within(sheet).getByLabelText('Quantity'))

    expect(within(sheet).getByRole('button', { name: 'Enter a quantity' })).toBeDisabled()
  })

  it('asks for a quantity above 0', async () => {
    const sheet = await openLogOrder()

    await userEvent.clear(within(sheet).getByLabelText('Quantity'))
    await userEvent.type(within(sheet).getByLabelText('Quantity'), '0')

    expect(within(sheet).getByRole('button', { name: 'Enter a quantity' })).toBeDisabled()
  })

  it('takes only the digits of a typed quantity, so it stays a whole number', async () => {
    const sheet = await openLogOrder()

    await userEvent.clear(within(sheet).getByLabelText('Quantity'))
    await userEvent.type(within(sheet).getByLabelText('Quantity'), '-3.')

    expect(within(sheet).getByLabelText('Quantity')).toHaveValue('3')
  })

  it('logs only a Walk-in order: no choice of type, no Delivery fee line, and no customer at the start (#99)', async () => {
    const sheet = await openLogOrder()

    expect(within(sheet).getByText('No customer')).toBeInTheDocument()
    expect(within(sheet).queryByRole('radiogroup', { name: 'Type' })).not.toBeInTheDocument()
    expect(within(sheet).queryByText(/delivery/i)).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('radiogroup', { name: 'Paid or utang' })).not.toBeInTheDocument()
  })
})

describe('Logging an Order', () => {
  it('saves the Order on the phone and puts it in the upload queue, with the prices and the phone time of logging', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T01:23:45.678Z'))
    const db = await station()
    const sheet = await openLogOrder(db)

    await userEvent.click(within(sheet).getByRole('button', { name: '2' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log walk-in ₱56.00' }))
    await screen.findByText('Order logged | ₱56.00')

    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    const [op] = queued!.crud
    expect(op.table).toBe('orders')
    expect(op.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(op.opData).toEqual({
      product_id: ROUND,
      type: 'walk-in',
      quantity: 2,
      unit_price_centavos: 2800,
      delivery_fee_centavos: 0,
      total_centavos: 5600,
      is_utang: 0,
      logged_by: MARA,
      logged_at: '2026-12-14T01:23:45.678Z',
    })
  })

  it('closes the sheet and says that the Order is logged, with its total', async () => {
    const sheet = await openLogOrder()

    await userEvent.click(within(sheet).getByRole('button', { name: '3' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log walk-in ₱84.00' }))

    expect(await screen.findByText('Order logged | ₱84.00')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('logs one Order when the Staff member taps Log walk-in twice fast', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)

    await userEvent.dblClick(within(sheet).getByRole('button', { name: 'Log walk-in ₱28.00' }))

    await screen.findByText('Order logged | ₱28.00')
    expect((await db.getNextCrudTransaction())?.crud).toHaveLength(1)
  })

  it('logs nothing when the Staff member closes the sheet', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)

    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })

  it('closes when the Staff member drags the sheet down, and logs nothing', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    const title = within(sheet).getByRole('heading', { name: 'Round gallon refill' })

    fireEvent.pointerDown(title, { clientY: 100, pointerId: 1 })
    fireEvent.pointerMove(title, { clientY: 180, pointerId: 1 })
    fireEvent.pointerMove(title, { clientY: 260, pointerId: 1 })
    fireEvent.pointerUp(title, { clientY: 260, pointerId: 1 })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await db.getNextCrudTransaction()).toBeNull()
  })

  it('stays open after a short drag', async () => {
    const sheet = await openLogOrder()
    const title = within(sheet).getByRole('heading', { name: 'Round gallon refill' })

    fireEvent.pointerDown(title, { clientY: 100, pointerId: 1 })
    fireEvent.pointerMove(title, { clientY: 120, pointerId: 1 })
    fireEvent.pointerUp(title, { clientY: 120, pointerId: 1 })

    expect(screen.getByRole('dialog', { name: 'Round gallon refill' })).toBeInTheDocument()
  })

  it('closes with the Escape key', async () => {
    await openLogOrder()

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
