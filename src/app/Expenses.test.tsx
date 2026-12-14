import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW, UUID } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #31: Expenses on the Today tab (variant EC). NOW is Monday 14 December 2026, 10:00 AM in Manila.

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'

type PastExpense = { title: string; centavos: number; at: string; by?: string; deleted?: boolean }

/** Today: Electricity ₱150.00 by Ben at 9:30 AM and Gasoline ₱80.00 by Mara at 8:15 AM. Yesterday: Water bill. Deleted: Snacks. */
const EXPENSES: PastExpense[] = [
  { title: 'Gasoline', centavos: 8000, at: '2026-12-14T00:15:00.000Z' },
  { title: 'Electricity', centavos: 15000, at: '2026-12-14T01:30:00.000Z', by: BEN },
  { title: 'Water bill', centavos: 30000, at: '2026-12-13T03:00:00.000Z' },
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
    await db.execute('INSERT INTO expenses (id, title, amount_centavos, logged_by, logged_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)', [
      `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      e.title,
      e.centavos,
      e.by ?? MARA,
      e.at,
      e.deleted ? e.at : null,
    ])
  }
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function openExpenses(db: Station, { online = true } = {}) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={online} />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Today' }))
  await userEvent.click(await screen.findByRole('button', { name: /^Expenses/ }))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('The Sales and Expenses switch', () => {
  it('opens on Sales, as before, and shows how many Expenses today has', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await station())
    await userEvent.click(screen.getByRole('button', { name: 'Today' }))

    expect(screen.getByRole('button', { name: 'Sales' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('button', { name: 'Expenses (2)' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('region', { name: 'Revenue today' })).toBeInTheDocument()
  })
})

describe('The Expenses view', () => {
  it('shows Expenses today and today’s Net income, with a minus sign below zero', async () => {
    await openExpenses(await station())

    const card = screen.getByRole('region', { name: 'Expenses today' })
    expect(await within(card).findByText('₱230.00')).toBeInTheDocument()
    expect(within(card).getByText('−₱174.00')).toBeInTheDocument()
  })

  it('lists today’s Expenses, newest first, with who logged each one, the amount, and the time', async () => {
    await openExpenses(await station())

    const list = await screen.findByRole('list', { name: 'Today’s expenses' })
    expect(within(list).getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Electricity by Ben ₱150.00 9:30 AM', 'Gasoline by Mara ₱80.00 8:15 AM'])
  })

  it('says so when no Expense is logged yet today, and Net income is the Revenue', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await station([]))
    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    await userEvent.click(screen.getByRole('button', { name: 'Expenses' }))

    expect(screen.getByText('No expenses yet today.')).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Expenses today' })).findByText('₱56.00')).toBeInTheDocument()
  })
})

describe('Log expense', () => {
  async function openLog(db: Station) {
    await openExpenses(db, { online: false })
    await userEvent.click(screen.getByRole('button', { name: 'New expense' }))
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
    expect(queued!.crud[0].opData).toEqual({ title: 'Bottle caps', amount_centavos: 15000, logged_by: MARA, logged_at: NOW.toISOString() })
    expect(await within(screen.getByRole('region', { name: 'Expenses today' })).findByText('₱380.00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Expenses (3)' })).toBeInTheDocument()
  })
})

describe('One Expense', () => {
  it('opens in a sheet with who logged it, asks before a Delete, and deletes it offline', async () => {
    const db = await station()
    await openExpenses(db, { online: false })

    await userEvent.click(await screen.findByRole('button', { name: /^Electricity/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Electricity' })
    expect(within(sheet).getByText('9:30 AM by Ben')).toBeInTheDocument()
    expect(within(sheet).getByText('An expense cannot change. To fix it, delete it and log it again.')).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete expense' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this expense?' })
    expect(within(question).getByText('Electricity, ₱150.00.')).toBeInTheDocument()
    expect(within(question).getByText('You can restore it for 30 days, from More, then Deleted items.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete expense' }))

    expect(await screen.findByText('Deleted Electricity')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Expenses today' })).getByText('₱80.00')).toBeInTheDocument())
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'expenses', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
  })
})
