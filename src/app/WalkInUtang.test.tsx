import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #99: walk-in Utang, "Who owes", and the page of a Customer. NOW is Monday 14 December 2026, 9:00 PM in Manila.

const NOW = new Date('2026-12-14T13:00:00.000Z')
const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const CARLO = '1c2d3e4f-0000-4000-8000-000000000002'
const DINA = '1c2d3e4f-0000-4000-8000-000000000003'

type LoggedOrder = { product: string; customer?: string; utang?: boolean; quantity: number; unit: number; at: string; deleted?: boolean }

let n = 0
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

/** A Station with two Products, three Customers, a Delivery fee of ₱5.00, and the Orders given, all synced. */
async function station(orders: LoggedOrder[] = []) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?), (?, ?, ?)', [ROUND, 'Round gallon refill', 2800, SLIM, 'Slim gallon refill', 2500])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)', [
    ANA,
    'Ana Reyes',
    'Purok 4',
    CARLO,
    'Carlo Mendoza',
    'Purok 2, near the chapel',
    DINA,
    'Dina Cruz',
    '',
  ])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
  for (const o of orders) {
    await db.execute(
      `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, is_utang, logged_by, logged_at, deleted_at)
       VALUES (?, ?, ?, 'walk-in', ?, ?, 0, ?, ?, ?, ?, ?)`,
      [nextId(), o.product, o.customer ?? null, o.quantity, o.unit, o.unit * o.quantity, o.utang ? 1 : 0, MARA, o.at, o.deleted ? o.at : null],
    )
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

/**
 * Ana owes ₱56.00 + ₱28.00 = ₱84.00, Carlo owes ₱100.00, and Dina owes nothing: her only Utang is deleted.
 * A paid Order of Ana and a Walk-in order with no customer do not change any Balance.
 */
const UTANG: LoggedOrder[] = [
  { product: ROUND, customer: ANA, utang: true, quantity: 2, unit: 2800, at: '2026-12-11T02:00:00.000Z' }, // Fri, Dec 11
  { product: SLIM, customer: CARLO, utang: true, quantity: 4, unit: 2500, at: '2026-12-12T03:00:00.000Z' }, // Sat, Dec 12
  { product: ROUND, customer: ANA, utang: true, quantity: 1, unit: 2800, at: '2026-12-13T04:00:00.000Z' }, // Sun, Dec 13
  { product: ROUND, customer: ANA, quantity: 5, unit: 2800, at: '2026-12-13T05:00:00.000Z' },
  { product: ROUND, quantity: 3, unit: 2800, at: '2026-12-13T06:00:00.000Z' },
  { product: ROUND, customer: DINA, utang: true, quantity: 1, unit: 2800, at: '2026-12-13T07:00:00.000Z', deleted: true },
]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

async function openLogOrder(db: Station) {
  renderWithLocalCopy(<Tabs staffId={MARA} online />, db)
  await userEvent.click(await screen.findByRole('button', { name: /Round gallon refill/ }))
  return screen.getByRole('dialog', { name: 'Round gallon refill' })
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

const paidOrUtang = (sheet: HTMLElement) => within(sheet).queryByRole('radiogroup', { name: 'Paid or utang' })

describe('Log order sheet: Paid or Utang', () => {
  it('shows the choice only after staff choose a customer, and starts at Paid', async () => {
    const sheet = await openLogOrder(await station())
    expect(paidOrUtang(sheet)).not.toBeInTheDocument()

    await chooseCustomer(sheet, 'ana', 'Ana Reyes')

    expect(within(paidOrUtang(sheet)!).getByRole('radio', { name: 'Paid' })).toBeChecked()
    expect(within(paidOrUtang(sheet)!).getByRole('radio', { name: 'Utang' })).not.toBeChecked()
    expect(within(sheet).getByRole('button', { name: 'Log walk-in ₱28.00' })).toBeEnabled()
  })

  it('finds a customer by the address too', async () => {
    const sheet = await openLogOrder(await station())

    await chooseCustomer(sheet, 'chapel', 'Carlo Mendoza')

    expect(within(sheet).getByText('Carlo Mendoza')).toBeInTheDocument()
    expect(within(sheet).getByText('Purok 2, near the chapel')).toBeInTheDocument()
  })

  it('says "Log as utang" with the total when staff choose Utang', async () => {
    const sheet = await openLogOrder(await station())
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')

    await userEvent.click(within(sheet).getByRole('button', { name: '3' }))
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))

    expect(within(sheet).getByRole('button', { name: 'Log as utang ₱84.00' })).toBeEnabled()
  })

  it('saves an Utang as a Walk-in order at the base price, with its Customer and the mark, and says so', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('button', { name: '2' }))
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))

    await userEvent.click(within(sheet).getByRole('button', { name: 'Log as utang ₱56.00' }))

    expect(await screen.findByText('Utang logged | ₱56.00')).toBeInTheDocument()
    expect(await queuedOrder(db)).toEqual({
      product_id: ROUND,
      customer_id: ANA,
      type: 'walk-in',
      quantity: 2,
      unit_price_centavos: 2800,
      delivery_fee_centavos: 0,
      total_centavos: 5600,
      is_utang: 1,
      logged_by: MARA,
      logged_at: NOW.toISOString(),
    })
  })

  it('saves a paid Walk-in order with a customer, with no mark of Utang', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await chooseCustomer(sheet, 'carlo', 'Carlo Mendoza')

    await userEvent.click(within(sheet).getByRole('button', { name: 'Log walk-in ₱28.00' }))

    expect(await screen.findByText('Order logged | ₱28.00')).toBeInTheDocument()
    expect(await queuedOrder(db)).toMatchObject({ customer_id: CARLO, type: 'walk-in', delivery_fee_centavos: 0, total_centavos: 2800, is_utang: 0 })
  })

  it('goes back to Paid when staff take the customer off, and logs a paid order', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))

    await userEvent.click(within(sheet).getByRole('button', { name: 'Change customer' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'No customer' }))
    expect(paidOrUtang(sheet)).not.toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log walk-in ₱28.00' }))

    await screen.findByText('Order logged | ₱28.00')
    const order = await queuedOrder(db)
    expect(order).toMatchObject({ is_utang: 0 })
    expect(order?.customer_id ?? null).toBeNull()
  })

  it('starts at Paid again when staff choose a customer after they took one off', async () => {
    const sheet = await openLogOrder(await station())
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Change customer' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'No customer' }))

    await chooseCustomer(sheet, 'carlo', 'Carlo Mendoza')

    expect(within(sheet).getByRole('radio', { name: 'Paid' })).toBeChecked()
  })

  it('keeps Utang when staff change to another customer', async () => {
    const sheet = await openLogOrder(await station())
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))

    await chooseCustomer(sheet, 'carlo', 'Carlo Mendoza')

    expect(within(sheet).getByRole('button', { name: 'Log as utang ₱28.00' })).toBeEnabled()
  })

  it('goes back to Paid when the customer is deleted on this phone while the sheet is open', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))

    await db.execute("UPDATE customers SET deleted_at = '2026-12-14T02:00:00.000Z' WHERE id = ?", [ANA])

    expect(await within(sheet).findByRole('button', { name: 'Log walk-in ₱28.00' })).toBeEnabled()
    expect(within(sheet).getByText('No customer')).toBeInTheDocument()
    expect(paidOrUtang(sheet)).not.toBeInTheDocument()
  })
})

describe('Walk-in utang in the Log book', () => {
  const part = (name: string) => screen.getByRole('region', { name })

  it('counts in Revenue on the day of the sale, and shows in New utang and as "Utang" on the row of the order', async () => {
    const db = await station()
    const sheet = await openLogOrder(db)
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.click(within(sheet).getByRole('button', { name: '2' }))
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Utang' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log as utang ₱56.00' }))
    await screen.findByText('Utang logged | ₱56.00')

    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))

    await waitFor(() => expect(screen.getByRole('region', { name: 'Net income today' })).toHaveTextContent('₱56.00Revenue₱56.00Expenses₱0.00'))
    const newUtang = part('New utang')
    // The entries of utang come from their own query, so they can load after the figures.
    expect(within(await within(newUtang).findByRole('list')).getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Ana Reyes 2 × Round gallon refill | Walk-in ₱56.00'])
    expect(within(newUtang).getByText('These units already count in Revenue. Net income stays the same.')).toBeInTheDocument()
    expect(within(part('Walk-in orders')).getByText('Ana Reyes | Utang')).toBeInTheDocument()
  })

  it('shows only the Utang of the day, and a plain line when there is none', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await station(UTANG))
    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
    expect(await within(part('New utang')).findByText('No new utang.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    const rows = await within(part('New utang')).findAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['Ana Reyes 1 × Round gallon refill | Walk-in ₱28.00'])
    await waitFor(() => expect(screen.getByRole('region', { name: 'Net income of the day' })).toHaveTextContent('₱252.00Revenue₱252.00'))
  })

  it('opens the order of an Utang, and its Delete says that the balance goes down', async () => {
    const db = await station(UTANG)
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    await userEvent.click(await within(part('New utang')).findByRole('button', { name: /^Ana Reyes/ }))
    const sheet = await screen.findByRole('dialog', { name: '1 × Round gallon refill' })
    expect(within(sheet).getByText('Walk-in utang')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this order?' })
    expect(within(question).getByText('1 × Round gallon refill, ₱28.00. It stops counting in Revenue, and the balance goes down.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete order' }))

    expect(await within(part('New utang')).findByText('No new utang.')).toBeInTheDocument()
  })
})

describe('Who owes', () => {
  async function openCustomers(db: Station) {
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await userEvent.click(screen.getByRole('button', { name: 'Customers' }))
  }

  const whoOwes = () => screen.queryByRole('region', { name: 'Who owes' })
  const owingRows = () => within(within(whoOwes()!).getByRole('list', { name: 'Who owes' })).getAllByRole('listitem').map((r) => r.textContent)

  it('is at the top of Customers, offline, with the total and the largest Balance first, and the last entry and its day', async () => {
    await openCustomers(await station(UTANG))

    await waitFor(() => expect(whoOwes()).toBeInTheDocument())
    expect(whoOwes()).toHaveTextContent('Who owesTotal ₱184.00')
    expect(owingRows()).toEqual(['Carlo Mendoza Last utang: Sat, Dec 12 ₱100.00', 'Ana Reyes Last utang: Sun, Dec 13 ₱84.00'])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Who owes', 'All customers'])
  })

  it('is not on the screen when nobody owes', async () => {
    await openCustomers(await station([{ product: ROUND, customer: ANA, quantity: 2, unit: 2800, at: '2026-12-14T02:00:00.000Z' }]))

    expect(await screen.findByText('Ana Reyes')).toBeInTheDocument()
    expect(whoOwes()).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'All customers' })).not.toBeInTheDocument()
  })

  it('leaves the screen while staff search, and comes back after', async () => {
    await openCustomers(await station(UTANG))
    await waitFor(() => expect(whoOwes()).toBeInTheDocument())

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or address' }), 'ana')
    expect(whoOwes()).not.toBeInTheDocument()
    expect(listedCustomers()).toEqual(['Ana Reyes'])

    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search name or address' }))
    expect(whoOwes()).toBeInTheDocument()
  })

  it('leaves out at once a deleted Utang, and the Utang of a Product deleted on this phone', async () => {
    const db = await station(UTANG)
    await openCustomers(db)
    await waitFor(() => expect(whoOwes()).toBeInTheDocument())

    await db.execute("UPDATE products SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [SLIM])
    await waitFor(() => expect(owingRows()).toEqual(['Ana Reyes Last utang: Sun, Dec 13 ₱84.00']))

    await db.execute("UPDATE orders SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE customer_id = ? AND is_utang = 1", [ANA])
    await waitFor(() => expect(whoOwes()).not.toBeInTheDocument())
  })

  it('leaves out at once a Customer deleted on this phone', async () => {
    const db = await station(UTANG)
    await openCustomers(db)
    await waitFor(() => expect(whoOwes()).toBeInTheDocument())

    await db.execute("UPDATE customers SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [CARLO])

    await waitFor(() => expect(owingRows()).toEqual(['Ana Reyes Last utang: Sun, Dec 13 ₱84.00']))
    expect(whoOwes()).toHaveTextContent('Total ₱84.00')
  })
})

/** The names in the A to Z list of Customers, read from each row's edit button. */
const listedCustomers = () => screen.getAllByRole('button', { name: /^Edit / }).map((b) => b.getAttribute('aria-label')!.replace(/^Edit /, ''))

describe('The page of a Customer', () => {
  async function openAna(db: Station) {
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await userEvent.click(screen.getByRole('button', { name: 'Customers' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Ana Reyes Last utang/ }))
    return screen.getByRole('dialog', { name: 'Ana Reyes' })
  }

  it('opens from a tap on a row of Who owes, with the Balance, then the entries, newest first, each with what was left after it', async () => {
    const page = await openAna(await station(UTANG))

    expect(within(page).getByText('Purok 4')).toBeInTheDocument()
    // The Balance loads after the page opens.
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱84.00'))
    expect(within(within(page).getByRole('list', { name: 'Utang and payments' })).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      '1 × Round gallon refill Walk-in | Sun, Dec 13 +₱28.00 ₱84.00 left',
      '2 × Round gallon refill Walk-in | Fri, Dec 11 +₱56.00 ₱56.00 left',
    ])
  })

  it('goes back to Customers', async () => {
    const page = await openAna(await station(UTANG))

    await userEvent.click(within(page).getByRole('button', { name: 'Back' }))

    expect(screen.queryByRole('dialog', { name: 'Ana Reyes' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Who owes' })).toBeInTheDocument()
  })

  it('deletes an entry offline from its sheet, and the Balance changes at once', async () => {
    const db = await station(UTANG)
    const page = await openAna(db)

    await userEvent.click(await within(page).findByRole('button', { name: /^1 × Round gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '1 × Round gallon refill' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete order' }))

    expect(await screen.findByText('Deleted 1 × Round gallon refill')).toBeInTheDocument()
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱56.00'))
    expect(within(page).getAllByRole('listitem').map((r) => r.textContent)).toEqual(['2 × Round gallon refill Walk-in | Fri, Dec 11 +₱56.00 ₱56.00 left'])
  })
})
