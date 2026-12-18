import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW, UUID } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #31: Expenses, now in the Expenses part of the Log book (#95). NOW is Monday 14 December 2026, 10:00 AM in Manila.

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'

/** `day` is the Business day. An Expense that the old version logged on this phone has none until it syncs (#97). */
type PastExpense = { title: string; centavos: number; at: string; day?: string; by?: string; deleted?: boolean }

/** Today: Electricity ₱150.00 by Ben at 9:30 AM and Gasoline ₱80.00 by Mara at 8:15 AM. Yesterday: Water bill. Deleted: Snacks. */
const EXPENSES: PastExpense[] = [
  { title: 'Gasoline', centavos: 8000, at: '2026-12-14T00:15:00.000Z', day: '2026-12-14' },
  { title: 'Electricity', centavos: 15000, at: '2026-12-14T01:30:00.000Z', day: '2026-12-14', by: BEN },
  { title: 'Water bill', centavos: 30000, at: '2026-12-13T03:00:00.000Z', day: '2026-12-13' },
  { title: 'Snacks', centavos: 5000, at: '2026-12-14T01:00:00.000Z', deleted: true },
]

let n = 0
/** One Order today worth ₱56.00, and the Expenses given. */
async function station(expenses: PastExpense[] = EXPENSES) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', [ROUND, 'Round gallon refill', 2800])
  await db.execute(
    `INSERT INTO orders (id, product_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
     VALUES (?, ?, 'walk-in', 2, 2800, 0, 5600, ?, '2026-12-14T00:40:00.000Z')`,
    [`00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, ROUND, MARA],
  )
  for (const e of expenses) {
    await db.execute('INSERT INTO expenses (id, title, amount_centavos, business_day, logged_by, logged_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      e.title,
      e.centavos,
      e.day ?? null,
      e.by ?? MARA,
      e.at,
      e.deleted ? e.at : null,
    ])
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

/** Opens the Log book at today, offline or online, and waits for the Expenses of today. */
async function openLogBook(db: Station, { online = true } = {}) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={online} />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
  return screen.findByRole('region', { name: 'Expenses' })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Log expense', () => {
  async function openLog(db: Station) {
    const part = await openLogBook(db, { online: false })
    await userEvent.click(within(part).getByRole('button', { name: 'Add expense' }))
    return screen.findByRole('dialog', { name: 'Log expense' })
  }

  it('offers the titles used before, most recent first, filtered by what staff type; a tap fills the title and moves to the amount', async () => {
    const sheet = await openLog(await station())
    const usedBefore = await within(sheet).findByRole('group', { name: 'Used before' })
    expect(within(usedBefore).getAllByRole('button').map((b) => b.textContent)).toEqual(['Electricity', 'Gasoline', 'Water bill'])

    await userEvent.type(within(sheet).getByLabelText('What was it for?'), 'wa')
    expect(within(usedBefore).getAllByRole('button').map((b) => b.textContent)).toEqual(['Water bill'])

    await userEvent.click(within(usedBefore).getByRole('button', { name: 'Water bill' }))
    expect(within(sheet).getByLabelText('What was it for?')).toHaveValue('Water bill')
    expect(within(sheet).getByLabelText('Amount')).toHaveFocus()
  })

  it('keeps a title to 60 letters, the most the server takes', async () => {
    const sheet = await openLog(await station([]))

    await userEvent.type(within(sheet).getByLabelText('What was it for?'), 'x'.repeat(70))
    expect(within(sheet).getByLabelText('What was it for?')).toHaveValue('x'.repeat(60))
  })

  it('offers at most six titles', async () => {
    const titles = ['Ice', 'Tape', 'Soap', 'Caps', 'Seals', 'Labels', 'Fuel', 'Rent']
    const sheet = await openLog(await station(titles.map((title, i) => ({ title, centavos: 1000, at: `2026-12-1${i % 3}T01:0${i}:00.000Z` }))))

    expect(within(await within(sheet).findByRole('group', { name: 'Used before' })).getAllByRole('button')).toHaveLength(6)
  })

  it('names what is missing, then logs the Expense offline with its amount, and it shows at once', async () => {
    const db = await station()
    const sheet = await openLog(db)
    const button = within(sheet).getByRole('button', { name: 'Enter what it was for' })
    expect(button).toBeDisabled()
    expect(within(sheet).getByText('For Today, Dec 14')).toBeInTheDocument()

    await userEvent.type(within(sheet).getByLabelText('What was it for?'), 'Bottle caps')
    expect(within(sheet).getByRole('button', { name: 'Enter an amount' })).toBeDisabled()
    await userEvent.type(within(sheet).getByLabelText('Amount'), '0')
    expect(within(sheet).getByRole('button', { name: 'Enter an amount' })).toBeDisabled()
    await userEvent.clear(within(sheet).getByLabelText('Amount'))
    await userEvent.type(within(sheet).getByLabelText('Amount'), '150')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log expense | ₱150.00' }))

    expect(await screen.findByText('Expense logged | ₱150.00')).toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    expect(queued!.crud[0].op).toBe('PUT')
    expect(queued!.crud[0].table).toBe('expenses')
    expect(queued!.crud[0].id).toMatch(UUID)
    expect(queued!.crud[0].opData).toEqual({ title: 'Bottle caps', amount_centavos: 15000, business_day: '2026-12-14', logged_by: MARA, logged_at: NOW.toISOString() })
    const part = screen.getByRole('region', { name: 'Expenses' })
    expect(await within(part).findByText('₱380.00')).toBeInTheDocument()
    expect(within(part).getByRole('button', { name: /^Bottle caps by Mara ₱150.00/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Net income today' })).getByText('−₱324.00')).toBeInTheDocument()
  })
})

describe('The day of the page (#97)', () => {
  const expenses = () => screen.getByRole('region', { name: 'Expenses' })
  const netIncome = () => screen.getByRole('region', { name: /^Net income/ })

  it('logs an Expense from the page of an earlier day under that day, from a sheet that names the day and has no day field', async () => {
    const db = await station()
    await openLogBook(db, { online: false })
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Sat, Dec 12' })).toBeInTheDocument()

    await userEvent.click(within(expenses()).getByRole('button', { name: 'Add expense' }))
    const sheet = await screen.findByRole('dialog', { name: 'Log expense' })
    expect(within(sheet).getByText('For Sat, Dec 12')).toBeInTheDocument()
    // The only fields: no day field.
    expect([...sheet.querySelectorAll('input, select, label')].map((f) => f.textContent || f.tagName)).toEqual([
      'What was it for?',
      'INPUT',
      'Amount',
      'INPUT',
    ])
    await userEvent.type(within(sheet).getByLabelText('What was it for?'), 'Pay')
    await userEvent.type(within(sheet).getByLabelText('Amount'), '500')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log expense | ₱500.00' }))

    expect(await screen.findByText('Expense logged | ₱500.00')).toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud[0].opData).toEqual({ title: 'Pay', amount_centavos: 50000, business_day: '2026-12-12', logged_by: MARA, logged_at: NOW.toISOString() })
    await waitFor(() => expect(within(netIncome()).getByText('−₱500.00')).toBeInTheDocument())
    expect(within(within(expenses()).getByRole('list')).getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Pay by Mara ₱500.00 10:00 AM'])

    // Today stays as it was.
    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    await waitFor(() => expect(within(expenses()).getByText('₱230.00')).toBeInTheDocument())
    expect(within(expenses()).queryByText('Pay')).not.toBeInTheDocument()
  })

  it('puts an Expense on its Business day, not on the day it was logged', async () => {
    // Logged this morning, for the page of yesterday.
    await openLogBook(await station([{ title: 'Pay', centavos: 50000, at: '2026-12-14T00:30:00.000Z', day: '2026-12-13' }]), { online: false })
    await waitFor(() => expect(within(expenses()).getByText('No expenses typed yet.')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    expect(await within(expenses()).findByText('Pay')).toBeInTheDocument()
    await waitFor(() => expect(within(netIncome()).getByText('−₱500.00')).toBeInTheDocument())
  })

  it('puts an Expense with no Business day yet, from the old version on this phone, on the day it was logged', async () => {
    // 11:59 PM on Dec 13 and 12:01 AM on Dec 14 in Manila.
    await openLogBook(
      await station([
        { title: 'Late', centavos: 1000, at: '2026-12-13T15:59:00.000Z' },
        { title: 'Early', centavos: 2000, at: '2026-12-13T16:01:00.000Z' },
      ]),
      { online: false },
    )

    expect(await within(expenses()).findByText('Early')).toBeInTheDocument()
    expect(within(expenses()).queryByText('Late')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    expect(await within(expenses()).findByText('Late')).toBeInTheDocument()
  })

  it('shows the Business day of an Expense in its sheet, and the day it was logged when that is another day', async () => {
    await openLogBook(await station([{ title: 'Pay', centavos: 50000, at: '2026-12-14T01:30:00.000Z', day: '2026-12-12', by: BEN }]), { online: false })
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    await userEvent.click(await screen.findByRole('button', { name: /^Pay/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Pay' })
    expect(within(sheet).getByText('Sat, Dec 12')).toBeInTheDocument()
    expect(within(sheet).getByText('Dec 14, 9:30 AM by Ben')).toBeInTheDocument()
  })
})

describe('One Expense', () => {
  it('opens in a sheet with who logged it, asks before a Delete, and deletes it offline', async () => {
    const db = await station()
    await openLogBook(db, { online: false })

    await userEvent.click(await screen.findByRole('button', { name: /^Electricity/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Electricity' })
    expect(within(sheet).getByText('Today, Dec 14')).toBeInTheDocument()
    expect(within(sheet).getByText('9:30 AM by Ben')).toBeInTheDocument()
    expect(within(sheet).getByText('An expense cannot change. To fix it, delete it and log it again.')).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete expense' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this expense?' })
    expect(within(question).getByText('Electricity, ₱150.00.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore it for 30 days, from More, then Deleted items.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete expense' }))

    expect(await screen.findByText('Deleted Electricity')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Net income today' })).getByText('₱80.00')).toBeInTheDocument())
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'expenses', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
  })
})
