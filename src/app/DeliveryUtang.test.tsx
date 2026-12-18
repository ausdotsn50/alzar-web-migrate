import type { CrudEntry } from '@powersync/common'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, UUID } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #100: the delivery Utang. The owners copy the customers who did not pay for a delivery. It adds to the
// Balance and nothing to Revenue, because its units are already in the Delivery count.
// NOW is Monday 14 December 2026, 9:00 PM in Manila (UTC+8). The Delivery fee is ₱5.00. The names are made up.

const NOW = new Date('2026-12-14T13:00:00.000Z')

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const CARLO = '1c2d3e4f-0000-4000-8000-000000000002'

type Utang = { customer: string; product: string; units: number; unit: number; day: string; at: string; deleted?: boolean }

let n = 0
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

/**
 * Two Products: Round gallon refill ₱28, and Slim gallon refill ₱15, which is ₱20 delivered. Slim is the most delivered
 * of the last 30 days: today has a Delivery count of 10 Slim, ₱200.00. Ana owes ₱28.00 for a walk-in Utang of Dec 11.
 */
async function station({ fee = 500, utang = [] }: { fee?: number | null; utang?: Utang[] } = {}) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?), (?, ?, ?)', [ROUND, 'Round gallon refill', 2800, SLIM, 'Slim gallon refill', 1500])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?), (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4', CARLO, 'Carlo Mendoza', ''])
  if (fee !== null) await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', ?)", [fee])
  await db.execute(
    `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
     VALUES (?, '2026-12-14', ?, 10, 1500, 500, 20000, ?, '2026-12-14T10:00:00.000Z')`,
    [nextId(), SLIM, BEN],
  )
  await db.execute(
    `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, is_utang, logged_by, logged_at)
     VALUES (?, ?, ?, 'walk-in', 1, 2800, 0, 2800, 1, ?, '2026-12-11T02:00:00.000Z')`,
    [nextId(), ROUND, ANA, BEN],
  )
  for (const u of utang) {
    await db.execute(
      `INSERT INTO utangs (id, business_day, customer_id, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, 500, ?, ?, ?, ?)`,
      [nextId(), u.day, u.customer, u.product, u.units, u.unit, (u.unit + 500) * u.units, BEN, u.at, u.deleted ? u.at : null],
    )
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

/** Every change waiting to upload, in order. */
async function queued(db: Station): Promise<CrudEntry[]> {
  const all: CrudEntry[] = []
  for (let tx = await db.getNextCrudTransaction(); tx; tx = await db.getNextCrudTransaction()) {
    all.push(...tx.crud)
    await tx.complete()
  }
  return all
}

async function openLogBook(db: Station) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
  await screen.findByRole('heading', { level: 2, name: /^Today, / })
}

const part = (name: string) => screen.getByRole('region', { name })
const rows = (list: HTMLElement) => within(list).getAllByRole('listitem').map((r) => r.textContent)
const netIncome = () => screen.getByRole('region', { name: /^Net income/ })

async function expectFigures(text: string) {
  await waitFor(() => expect(netIncome().textContent!.replace(/^Net income (today|of the day)/, '')).toBe(text))
}

async function openSheet() {
  await userEvent.click(within(part('New utang')).getByRole('button', { name: 'Add utang' }))
  return screen.findByRole('dialog', { name: 'Delivery utang' })
}

/** Opens the Customer choice of the sheet, searches, and picks the Customer. */
async function chooseCustomer(sheet: HTMLElement, search: string, name: string) {
  await userEvent.click(await within(sheet).findByRole('button', { name: /^(Choose|Change) customer$/ }))
  await userEvent.type(within(sheet).getByRole('searchbox', { name: 'Search name or address' }), search)
  await userEvent.click(within(sheet).getByRole('button', { name: new RegExp(`^${name}`) }))
}

async function openWhoOwes() {
  await userEvent.click(screen.getByRole('button', { name: 'Customers' }))
  return screen.findByRole('list', { name: 'Who owes' })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('The Delivery utang sheet in the Log book', () => {
  it('asks who did not pay, then the units not paid, with the most delivered Product chosen already, and says the units are already delivered', async () => {
    await openLogBook(await station())

    const sheet = await openSheet()
    expect(within(sheet).getByText('For Today, Dec 14 | already in the delivered units')).toBeInTheDocument()
    expect(await within(sheet).findByText('Who did not pay?')).toBeInTheDocument()
    expect(within(sheet).queryByText('Optional')).not.toBeInTheDocument()
    expect(within(sheet).getByLabelText('Units not paid')).toBeInTheDocument()
    const products = within(sheet).getByRole('radiogroup', { name: 'Product' })
    await waitFor(() => expect(within(products).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Slim gallon refill ₱20.00', 'Round gallon refill ₱33.00']))
    expect(within(products).getByRole('radio', { name: /^Slim gallon refill/ })).toBeChecked()
    expect(within(sheet).getByRole('button', { name: 'Choose a customer' })).toBeDisabled()

    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    expect(within(sheet).getByRole('button', { name: 'Enter the units' })).toBeDisabled()
    // A required Customer has no "No customer" in the search.
    await userEvent.click(within(sheet).getByRole('button', { name: 'Change customer' }))
    expect(within(sheet).queryByRole('button', { name: 'No customer' })).not.toBeInTheDocument()
  })

  it('logs 5 units at ₱20.00 offline under the day of the page: the Balance goes up ₱100.00, and Revenue and Net income stay the same', async () => {
    const db = await station()
    await openLogBook(db)
    await expectFigures('₱200.00Revenue₱200.00Expenses₱0.00')

    const sheet = await openSheet()
    await chooseCustomer(sheet, 'ana', 'Ana Reyes')
    await userEvent.type(within(sheet).getByLabelText('Units not paid'), '5')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log utang | ₱100.00' }))

    expect(await screen.findByText('Utang logged | ₱100.00')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Delivery utang' })).not.toBeInTheDocument()
    expect(rows(await within(part('New utang')).findByRole('list'))).toEqual(['Ana Reyes 5 × Slim gallon refill ₱100.00'])
    await expectFigures('₱200.00Revenue₱200.00Expenses₱0.00')
    expect(await queued(db)).toEqual([
      expect.objectContaining({
        op: 'PUT',
        table: 'utangs',
        id: expect.stringMatching(UUID),
        opData: {
          business_day: '2026-12-14',
          customer_id: ANA,
          product_id: SLIM,
          units: 5,
          unit_price_centavos: 1500,
          delivery_fee_centavos: 500,
          total_centavos: 10000,
          logged_by: MARA,
          logged_at: NOW.toISOString(),
        },
      }),
    ])

    // Ana owed ₱28.00 before.
    expect(rows(await openWhoOwes())).toEqual(['Ana Reyes Last utang: Mon, Dec 14 ₱128.00'])
  })

  it('logs under an earlier day from the page of that day, at the Product that staff choose', async () => {
    const db = await station()
    await openLogBook(db)
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 13' })

    const sheet = await openSheet()
    expect(within(sheet).getByText('For Yesterday, Dec 13 | already in the delivered units')).toBeInTheDocument()
    await chooseCustomer(sheet, 'carlo', 'Carlo Mendoza')
    await userEvent.type(within(sheet).getByLabelText('Units not paid'), '2')
    await userEvent.click(within(sheet).getByRole('radio', { name: /^Round gallon refill/ }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log utang | ₱66.00' }))

    expect(await within(part('New utang')).findByText('Carlo Mendoza')).toBeInTheDocument()
    await expectFigures('₱0.00Revenue₱0.00Expenses₱0.00')
    const [entry] = await queued(db)
    expect(entry.opData).toMatchObject({ business_day: '2026-12-13', customer_id: CARLO, product_id: ROUND, units: 2, total_centavos: 6600 })

    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    expect(await within(part('New utang')).findByText('No new utang.')).toBeInTheDocument()
  })

  it('adds a new Customer from the search and logs the Utang with it', async () => {
    const db = await station()
    await openLogBook(db)

    const sheet = await openSheet()
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Choose customer' }))
    await userEvent.type(within(sheet).getByRole('searchbox', { name: 'Search name or address' }), 'Lito Bautista')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add “Lito Bautista” as a new customer' }))
    expect(await within(sheet).findByText('Lito Bautista')).toBeInTheDocument()
    await userEvent.type(within(sheet).getByLabelText('Units not paid'), '3')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log utang | ₱60.00' }))

    expect(await within(part('New utang')).findByText('Lito Bautista')).toBeInTheDocument()
    const [customer, entry] = await queued(db)
    expect(customer).toMatchObject({ table: 'customers', opData: { name: 'Lito Bautista', address: '' } })
    expect(entry).toMatchObject({ table: 'utangs', opData: { customer_id: customer.id, units: 3, total_centavos: 6000 } })
  })

  it('stays off until the Delivery fee is on the phone, and never uses ₱0 for it', async () => {
    const db = await station({ fee: null })
    await openLogBook(db)

    const sheet = await openSheet()
    expect(within(sheet).getByText('The delivery fee is not on this phone yet. Connect to the internet, and wait for it to sync.')).toBeInTheDocument()
    expect(within(sheet).queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(within(sheet).queryByLabelText('Units not paid')).not.toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Waiting for the delivery fee' })).toBeDisabled()

    // The fee syncs while the sheet is open.
    await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 700)")
    expect(await within(sheet).findByRole('radio', { name: 'Slim gallon refill ₱22.00' })).toBeChecked()
  })
})

describe('New delivery utang on the page of a Customer', () => {
  it('has the Customer fixed, logs under today, and the Balance goes up at once', async () => {
    const db = await station()
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await openWhoOwes()
    await userEvent.click(screen.getByRole('button', { name: /^Ana Reyes Last utang/ }))
    const page = screen.getByRole('dialog', { name: 'Ana Reyes' })

    await userEvent.click(within(page).getByRole('button', { name: 'New delivery utang' }))
    const sheet = await screen.findByRole('dialog', { name: /^Delivery utang/ })
    expect(within(sheet).getByText('Ana Reyes')).toBeInTheDocument()
    expect(within(sheet).getByText('For Today, Dec 14 | already in the delivered units')).toBeInTheDocument()
    await userEvent.type(await within(sheet).findByLabelText('Units not paid'), '5')
    expect(within(sheet).queryByRole('region', { name: 'Customer' })).not.toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log utang | ₱100.00' }))

    expect(await screen.findByText('Utang logged | ₱100.00')).toBeInTheDocument()
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱128.00'))
    expect(rows(within(page).getByRole('list', { name: 'Utang and payments' }))).toEqual([
      '5 × Slim gallon refill Mon, Dec 14 +₱100.00 ₱128.00 left',
      '1 × Round gallon refill Walk-in | Fri, Dec 11 +₱28.00 ₱28.00 left',
    ])
    const [entry] = await queued(db)
    expect(entry.opData).toMatchObject({ business_day: '2026-12-14', customer_id: ANA, product_id: SLIM, total_centavos: 10000 })
  })
})

describe('One delivery Utang', () => {
  const OLD: Utang[] = [{ customer: CARLO, product: SLIM, units: 5, unit: 1500, day: '2026-12-10', at: '2026-12-14T01:30:00.000Z' }]

  it('opens in the Log book with its Customer, day, price, and who logged it, and deletes offline after a question about the Balance', async () => {
    const db = await station({ utang: OLD })
    await openLogBook(db)
    for (let i = 0; i < 4; i++) await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await screen.findByRole('heading', { level: 2, name: 'Thu, Dec 10' })

    await userEvent.click(await within(part('New utang')).findByRole('button', { name: /^Carlo Mendoza/ }))
    const sheet = await screen.findByRole('dialog', { name: '5 × Slim gallon refill' })
    expect(within(sheet).getByText('₱100.00')).toBeInTheDocument()
    for (const text of ['Carlo Mendoza', 'Delivery utang', 'Thu, Dec 10', '₱15.00 each + ₱5.00 delivery fee', 'Dec 14, 9:30 AM by Ben']) {
      expect(within(sheet).getByText(text)).toBeInTheDocument()
    }
    expect(within(sheet).getByText('An utang cannot change. To fix it, delete it and log it again.')).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete utang' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this utang?' })
    expect(within(question).getByText('5 × Slim gallon refill, ₱100.00. The balance goes down. Revenue stays the same.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete utang' }))

    expect(await screen.findByText('Deleted 5 × Slim gallon refill')).toBeInTheDocument()
    expect(await within(part('New utang')).findByText('No new utang.')).toBeInTheDocument()
    const [entry] = await queued(db)
    expect(entry).toMatchObject({ op: 'PATCH', table: 'utangs', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
    expect(rows(await openWhoOwes())).toEqual(['Ana Reyes Last utang: Fri, Dec 11 ₱28.00'])
  })

  it('deletes from the page of a Customer, and the Balance goes down at once', async () => {
    const db = await station({ utang: OLD })
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await openWhoOwes()
    await userEvent.click(screen.getByRole('button', { name: /^Carlo Mendoza Last utang/ }))
    const page = screen.getByRole('dialog', { name: 'Carlo Mendoza' })
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱100.00'))

    await userEvent.click(await within(page).findByRole('button', { name: /^5 × Slim gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '5 × Slim gallon refill' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete utang' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete utang' }))

    expect(await screen.findByText('Deleted 5 × Slim gallon refill')).toBeInTheDocument()
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱0.00'))
    expect(within(page).getByText('No utang yet.')).toBeInTheDocument()
  })

  it('leaves the Balance at once, offline, when its Product is deleted on this phone, and a deleted one never counts', async () => {
    const db = await station({ utang: [...OLD, { customer: CARLO, product: ROUND, units: 1, unit: 2800, day: '2026-12-12', at: '2026-12-12T01:00:00.000Z', deleted: true }] })
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    const owing = await openWhoOwes()
    expect(rows(owing)).toEqual(['Carlo Mendoza Last utang: Thu, Dec 10 ₱100.00', 'Ana Reyes Last utang: Fri, Dec 11 ₱28.00'])

    await db.execute("UPDATE products SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [SLIM])

    await waitFor(() => expect(rows(screen.getByRole('list', { name: 'Who owes' }))).toEqual(['Ana Reyes Last utang: Fri, Dec 11 ₱28.00']))
  })
})
