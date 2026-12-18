import type { CrudEntry } from '@powersync/common'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, UUID } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #101: the Utang payment and the Write-off. A Customer pays any part of the Balance, and the owners log it
// under the day on the paper. If a Customer will not pay, the owners write off the whole Balance. Neither one changes
// Revenue or Net income. NOW is Monday 14 December 2026, 9:00 PM in Manila (UTC+8). The names are made up.

const NOW = new Date('2026-12-14T13:00:00.000Z')

const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
const CARLO = '1c2d3e4f-0000-4000-8000-000000000002'
const DINA = '1c2d3e4f-0000-4000-8000-000000000003'

type Money = { table: 'utang_payments' | 'write_offs'; customer: string; centavos: number; day: string; at: string; deleted?: boolean }

let n = 0
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

/**
 * One Product, Slim gallon refill, ₱15 + ₱5 delivered. Today has a Delivery count of 10 Slim, ₱200.00. Ana owes ₱60.00:
 * 3 units of delivery Utang from Dec 11. Dina owes ₱100.00: 5 units from Dec 12. Carlo owes nothing.
 */
async function station({ money = [], newUtang = [] }: { money?: Money[]; newUtang?: { customer: string; units: number; day: string }[] } = {}) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', [SLIM, 'Slim gallon refill', 1500])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4', CARLO, 'Carlo Mendoza', '', DINA, 'Dina Cruz', ''])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
  await db.execute(
    `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
     VALUES (?, '2026-12-14', ?, 10, 1500, 500, 20000, ?, '2026-12-14T10:00:00.000Z')`,
    [nextId(), SLIM, BEN],
  )
  for (const { customer, units, day } of [{ customer: ANA, units: 3, day: '2026-12-11' }, { customer: DINA, units: 5, day: '2026-12-12' }, ...newUtang]) {
    await db.execute(
      `INSERT INTO utangs (id, business_day, customer_id, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
       VALUES (?, ?, ?, ?, ?, 1500, 500, ?, ?, ?)`,
      [nextId(), day, customer, SLIM, units, 2000 * units, BEN, `${day}T03:00:00.000Z`],
    )
  }
  for (const m of money) {
    await db.execute(`INSERT INTO ${m.table} (id, business_day, customer_id, amount_centavos, logged_by, logged_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      nextId(),
      m.day,
      m.customer,
      m.centavos,
      BEN,
      m.at,
      m.deleted ? m.at : null,
    ])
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

async function openPaymentSheet() {
  await userEvent.click(within(part('Old utang paid')).getByRole('button', { name: 'Add payment' }))
  return screen.findByRole('dialog', { name: /^Utang payment/ })
}

async function openWhoOwes() {
  await userEvent.click(screen.getByRole('button', { name: 'Customers' }))
  return screen.findByRole('list', { name: 'Who owes' })
}

/** Opens the page of a Customer from "Who owes", once their Balance shows. */
async function openCustomer(name: string, balance: string) {
  await openWhoOwes()
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${name} (Last|Written)`) }))
  const page = screen.getByRole('dialog', { name })
  await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent(balance))
  return page
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Old utang paid in the Log book', () => {
  it('has an Add button, says that Net income stays the same, and says when there are no payments', async () => {
    await openLogBook(await station())

    const paid = part('Old utang paid')
    expect(within(paid).getByRole('button', { name: 'Add payment' })).toBeInTheDocument()
    expect(within(paid).getByText('Lowers what the customer owes. Net income stays the same.')).toBeInTheDocument()
    expect(await within(paid).findByText('No payments.')).toBeInTheDocument()
    // It comes after New utang and before Walk-in orders, as on the paper.
    const parts = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(parts.slice(parts.indexOf('New utang'), parts.indexOf('Walk-in orders') + 1)).toEqual(['New utang', 'Old utang paid', 'Walk-in orders'])
  })

  it('shows the payments and Write-offs of the day, newest first, with the Customer first', async () => {
    await openLogBook(
      await station({
        money: [
          { table: 'utang_payments', customer: ANA, centavos: 2000, day: '2026-12-14', at: '2026-12-14T05:00:00.000Z' },
          { table: 'write_offs', customer: DINA, centavos: 10000, day: '2026-12-14', at: '2026-12-14T06:00:00.000Z' },
          { table: 'utang_payments', customer: ANA, centavos: 1000, day: '2026-12-13', at: '2026-12-14T07:00:00.000Z' },
          { table: 'utang_payments', customer: ANA, centavos: 500, day: '2026-12-14', at: '2026-12-14T08:00:00.000Z', deleted: true },
        ],
      }),
    )

    expect(rows(await within(part('Old utang paid')).findByRole('list'))).toEqual(['Dina Cruz Write-off ₱100.00', 'Ana Reyes Payment ₱20.00'])
    await expectFigures('₱200.00Revenue₱200.00Expenses₱0.00')
  })
})

describe('The Utang payment sheet in the Log book', () => {
  it('lists only the customers who owe, with what each one owes, and says what is missing', async () => {
    await openLogBook(await station({ money: [{ table: 'utang_payments', customer: DINA, centavos: 12000, day: '2026-12-13', at: '2026-12-13T03:00:00.000Z' }] }))

    const sheet = await openPaymentSheet()
    expect(within(sheet).getByText('For Today, Dec 14')).toBeInTheDocument()
    const who = await within(sheet).findByRole('radiogroup', { name: 'Who paid?' })
    // Carlo owes nothing, and Dina paid too much.
    expect(within(who).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Ana Reyes owes ₱60.00'])
    expect(within(sheet).getByRole('button', { name: 'Choose a customer' })).toBeDisabled()
    expect(within(sheet).queryByLabelText('Amount paid')).not.toBeInTheDocument()

    await userEvent.click(within(who).getByRole('radio', { name: /^Ana Reyes/ }))
    expect(within(sheet).getByText('Ana Reyes owes ₱60.00')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Enter an amount' })).toBeDisabled()
  })

  it('logs part of the Balance offline under the day of the page: the Balance goes down, and Revenue and Net income stay the same', async () => {
    const db = await station()
    await openLogBook(db)
    await expectFigures('₱200.00Revenue₱200.00Expenses₱0.00')

    const sheet = await openPaymentSheet()
    await userEvent.click(await within(sheet).findByRole('radio', { name: /^Ana Reyes/ }))
    await userEvent.type(within(sheet).getByLabelText('Amount paid'), '25')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log payment | ₱25.00' }))

    expect(await screen.findByText('Payment logged | ₱25.00')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /^Utang payment/ })).not.toBeInTheDocument()
    expect(rows(await within(part('Old utang paid')).findByRole('list'))).toEqual(['Ana Reyes Payment ₱25.00'])
    await expectFigures('₱200.00Revenue₱200.00Expenses₱0.00')
    expect(await queued(db)).toEqual([
      expect.objectContaining({
        op: 'PUT',
        table: 'utang_payments',
        id: expect.stringMatching(UUID),
        opData: { business_day: '2026-12-14', customer_id: ANA, amount_centavos: 2500, logged_by: MARA, logged_at: NOW.toISOString() },
      }),
    ])

    expect(rows(await openWhoOwes())).toEqual(['Dina Cruz Last utang: Sat, Dec 12 ₱100.00', 'Ana Reyes Last paid: Mon, Dec 14 ₱35.00'])
  })

  it('fills in the full Balance with one tap, and stays off with "They owe only" above it', async () => {
    const db = await station()
    await openLogBook(db)

    const sheet = await openPaymentSheet()
    await userEvent.click(await within(sheet).findByRole('radio', { name: /^Ana Reyes/ }))
    const amount = within(sheet).getByLabelText('Amount paid')
    await userEvent.type(amount, '60.01')
    expect(within(sheet).getByRole('button', { name: 'They owe only ₱60.00' })).toBeDisabled()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Paid all | ₱60.00' }))
    expect(amount).toHaveValue('60.00')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log payment | ₱60.00' }))

    expect(await screen.findByText('Payment logged | ₱60.00')).toBeInTheDocument()
    const [entry] = await queued(db)
    expect(entry.opData).toMatchObject({ customer_id: ANA, amount_centavos: 6000 })
    // Ana owes nothing now, so she leaves "Who owes".
    expect(rows(await openWhoOwes())).toEqual(['Dina Cruz Last utang: Sat, Dec 12 ₱100.00'])
  })

  it('logs under an earlier day from the page of that day', async () => {
    const db = await station()
    await openLogBook(db)
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 13' })

    const sheet = await openPaymentSheet()
    expect(within(sheet).getByText('For Yesterday, Dec 13')).toBeInTheDocument()
    await userEvent.click(await within(sheet).findByRole('radio', { name: /^Dina Cruz/ }))
    await userEvent.type(within(sheet).getByLabelText('Amount paid'), '40')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log payment | ₱40.00' }))

    expect(await within(part('Old utang paid')).findByText('Dina Cruz')).toBeInTheDocument()
    const [entry] = await queued(db)
    expect(entry.opData).toMatchObject({ business_day: '2026-12-13', customer_id: DINA, amount_centavos: 4000 })

    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    expect(await within(part('Old utang paid')).findByText('No payments.')).toBeInTheDocument()
  })
})

describe('Log payment on the page of a Customer', () => {
  it('has the Customer fixed, logs under today, and the Balance goes down at once', async () => {
    const db = await station()
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    const page = await openCustomer('Ana Reyes', 'Owes₱60.00')

    await userEvent.click(within(page).getByRole('button', { name: 'Log payment' }))
    const sheet = await screen.findByRole('dialog', { name: /^Utang payment/ })
    expect(await within(sheet).findByText('Ana Reyes owes ₱60.00')).toBeInTheDocument()
    expect(within(sheet).getByText('For Today, Dec 14')).toBeInTheDocument()
    expect(within(sheet).queryByRole('radiogroup')).not.toBeInTheDocument()
    await userEvent.type(within(sheet).getByLabelText('Amount paid'), '20')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log payment | ₱20.00' }))

    expect(await screen.findByText('Payment logged | ₱20.00')).toBeInTheDocument()
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱40.00'))
    expect(rows(within(page).getByRole('list', { name: 'Utang and payments' }))).toEqual(['Payment Mon, Dec 14 −₱20.00 ₱40.00 left', '3 × Slim gallon refill Fri, Dec 11 +₱60.00 ₱60.00 left'])
    const [entry] = await queued(db)
    expect(entry).toMatchObject({ table: 'utang_payments', opData: { business_day: '2026-12-14', customer_id: ANA, amount_centavos: 2000 } })
  })
})

describe('A Write-off on the page of a Customer', () => {
  it('asks first with the amount, saves the Balance under today, and leaves Revenue and Net income as they are', async () => {
    const db = await station({ money: [{ table: 'utang_payments', customer: ANA, centavos: 1500, day: '2026-12-12', at: '2026-12-12T03:00:00.000Z' }] })
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    const page = await openCustomer('Ana Reyes', 'Owes₱45.00')

    await userEvent.click(within(page).getByRole('button', { name: 'Will not pay? Write off the balance' }))
    const question = await screen.findByRole('alertdialog', { name: 'Write off ₱45.00?' })
    expect(within(question).getByText('Ana Reyes will owe nothing. Revenue and net income stay the same.')).toBeInTheDocument()
    expect(within(question).getByText('To bring the balance back, delete the write-off from this page.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Write off ₱45.00' }))

    expect(await screen.findByText('Wrote off ₱45.00')).toBeInTheDocument()
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱0.00'))
    expect(within(page).getAllByRole('listitem')[0]).toHaveTextContent('Write-off Mon, Dec 14 −₱45.00 ₱0.00 left')
    // Nothing is owed, so there is no payment and no Write-off to offer.
    expect(within(page).queryByRole('button', { name: 'Log payment' })).not.toBeInTheDocument()
    expect(within(page).queryByRole('button', { name: 'Will not pay? Write off the balance' })).not.toBeInTheDocument()
    expect(await queued(db)).toEqual([
      expect.objectContaining({
        op: 'PUT',
        table: 'write_offs',
        id: expect.stringMatching(UUID),
        opData: { business_day: '2026-12-14', customer_id: ANA, amount_centavos: 4500, logged_by: MARA, logged_at: NOW.toISOString() },
      }),
    ])

    await userEvent.click(within(page).getByRole('button', { name: 'Back' }))
    await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
    expect(rows(await within(part('Old utang paid')).findByRole('list'))).toEqual(['Ana Reyes Write-off ₱45.00'])
    await expectFigures('₱200.00Revenue₱200.00Expenses₱0.00')
  })

  it('logs nothing when staff cancel the question', async () => {
    const db = await station()
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    const page = await openCustomer('Ana Reyes', 'Owes₱60.00')

    await userEvent.click(within(page).getByRole('button', { name: 'Will not pay? Write off the balance' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱60.00')
    expect(await queued(db)).toEqual([])
  })
})

describe('Delete of a payment or a Write-off', () => {
  it('deletes a payment of an earlier day from the Log book, offline, and the Balance goes up again', async () => {
    const db = await station({ money: [{ table: 'utang_payments', customer: ANA, centavos: 2000, day: '2026-12-12', at: '2026-12-14T01:30:00.000Z' }] })
    await openLogBook(db)
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await screen.findByRole('heading', { level: 2, name: 'Sat, Dec 12' })

    await userEvent.click(await within(part('Old utang paid')).findByRole('button', { name: /^Ana Reyes/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Utang payment' })
    expect(within(sheet).getByText('₱20.00')).toBeInTheDocument()
    for (const text of ['Ana Reyes', 'Sat, Dec 12', 'Dec 14, 9:30 AM by Ben', 'A payment cannot change. To fix it, delete it and log it again.']) {
      expect(within(sheet).getByText(text)).toBeInTheDocument()
    }

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete payment' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this payment?' })
    expect(within(question).getByText('Utang payment, ₱20.00. The balance goes up again.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete payment' }))

    expect(await screen.findByText('Deleted payment')).toBeInTheDocument()
    expect(await within(part('Old utang paid')).findByText('No payments.')).toBeInTheDocument()
    const [entry] = await queued(db)
    expect(entry).toMatchObject({ op: 'PATCH', table: 'utang_payments', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
    expect(rows(await openWhoOwes())).toEqual(['Dina Cruz Last utang: Sat, Dec 12 ₱100.00', 'Ana Reyes Last utang: Fri, Dec 11 ₱60.00'])
  })

  it('deletes a Write-off from the page of a Customer, and the Balance comes back at once', async () => {
    // Dina's ₱100.00 was written off on Dec 13. She got 1 more unit of utang today.
    const db = await station({
      money: [{ table: 'write_offs', customer: DINA, centavos: 10000, day: '2026-12-13', at: '2026-12-13T03:00:00.000Z' }],
      newUtang: [{ customer: DINA, units: 1, day: '2026-12-14' }],
    })
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    const page = await openCustomer('Dina Cruz', 'Owes₱20.00')

    await userEvent.click(within(page).getByRole('button', { name: /^Write-off Sun, Dec 13/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Write-off' })
    expect(within(sheet).getByText('A write-off cannot change. To fix it, delete it and log it again.')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete write-off' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this write-off?' })
    expect(within(question).getByText('Write-off, ₱100.00. The balance goes up again.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete write-off' }))

    expect(await screen.findByText('Deleted write-off')).toBeInTheDocument()
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Owes₱120.00'))
    const [entry] = await queued(db)
    expect(entry).toMatchObject({ op: 'PATCH', table: 'write_offs', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
  })
})

describe('A Customer who paid too much', () => {
  it('shows as "Overpaid" on their page, and with a minus sign in "Who owes"', async () => {
    const db = await station({ money: [{ table: 'utang_payments', customer: ANA, centavos: 8000, day: '2026-12-13', at: '2026-12-13T03:00:00.000Z' }] })
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)

    expect(rows(await openWhoOwes())).toEqual(['Dina Cruz Last utang: Sat, Dec 12 ₱100.00', 'Ana Reyes Last paid: Sun, Dec 13 −₱20.00'])
    await userEvent.click(screen.getByRole('button', { name: /^Ana Reyes Last/ }))
    const page = screen.getByRole('dialog', { name: 'Ana Reyes' })
    await waitFor(() => expect(within(page).getByRole('region', { name: 'Balance' })).toHaveTextContent('Overpaid₱20.00'))
    expect(within(page).getAllByRole('listitem')[0]).toHaveTextContent('Payment Sun, Dec 13 −₱80.00 −₱20.00 left')
    expect(within(page).queryByRole('button', { name: 'Log payment' })).not.toBeInTheDocument()
    expect(within(page).queryByRole('button', { name: 'Will not pay? Write off the balance' })).not.toBeInTheDocument()
  })

  it('leaves the payment out of the Balance when the Customer is deleted on this phone', async () => {
    const db = await station({ money: [{ table: 'utang_payments', customer: ANA, centavos: 8000, day: '2026-12-13', at: '2026-12-13T03:00:00.000Z' }] })
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    expect(rows(await openWhoOwes())).toHaveLength(2)

    await db.execute("UPDATE customers SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [ANA])

    await waitFor(() => expect(rows(screen.getByRole('list', { name: 'Who owes' }))).toEqual(['Dina Cruz Last utang: Sat, Dec 12 ₱100.00']))
  })
})
