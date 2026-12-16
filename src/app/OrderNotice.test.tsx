import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #30: the message for the Staff member whose offline Order joined a Delete when it arrived.
// The server writes it and syncs it only to that Staff member (seam 1, test/db/order-notices.test.ts); here a phone shows it.

type SyncedNotice = { id: string; headline: string; total: number; at: string; kind: 'product' | 'customer'; name: string; staff?: string; entry?: string }

/** A phone whose copy holds messages that synced down from the server. */
async function phoneWithNotices(notices: SyncedNotice[]) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  for (const n of notices) {
    // A message of the live version has no kind of entry. One that synced after #103 has it.
    await db.execute('INSERT INTO order_notices (id, staff_id, headline, total_centavos, logged_at, item_kind, item_name, entry_kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
      n.id,
      n.staff ?? MARA,
      n.headline,
      n.total,
      n.at,
      n.kind,
      n.name,
      n.entry ?? null,
    ])
  }
  await markSynced(db)
  return db
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW) // Monday 10:00 AM in Manila
})

afterEach(() => {
  vi.useRealTimers()
})

describe('An Order that joined a Delete', () => {
  it('shows only the messages of the Staff member who is signed in', async () => {
    const db = await phoneWithNotices([
      { id: '00000000-0000-4000-8000-000000000001', headline: '2 × Round gallon refill', total: 5600, at: '2026-12-14T01:05:00.000Z', kind: 'product', name: 'Round gallon refill', staff: BEN },
      { id: '00000000-0000-4000-8000-000000000002', headline: '1 × Slim gallon refill', total: 2500, at: '2026-12-14T01:20:00.000Z', kind: 'product', name: 'Slim gallon refill' },
    ])
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    const message = await screen.findByRole('status', { name: 'An order left Revenue' })
    expect(within(message).getByText(/^1 × Slim gallon refill/)).toBeInTheDocument()
    await userEvent.click(within(message).getByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByText('An order left Revenue')).not.toBeInTheDocument())
  })

  it('tells the Staff member which Order left Revenue and why, on any tab, until they tap OK', async () => {
    const db = await phoneWithNotices([
      { id: '00000000-0000-4000-8000-000000000001', headline: '2 × Round gallon refill', total: 5600, at: '2026-12-14T01:05:00.000Z', kind: 'product', name: 'Round gallon refill' },
    ])
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    const message = await screen.findByRole('status', { name: 'An order left Revenue' })
    expect(
      within(message).getByText(
        '2 × Round gallon refill, ₱56.00, logged today at 9:05 AM. Another phone deleted the product Round gallon refill before this order synced, so the order went with it.',
      ),
    ).toBeInTheDocument()
    expect(within(message).getByText('To bring it back, restore Round gallon refill from More, then Deleted items.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))
    expect(screen.getByRole('status', { name: 'An order left Revenue' })).toBeInTheDocument()

    await userEvent.click(within(message).getByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByRole('status', { name: 'An order left Revenue' })).not.toBeInTheDocument())
    const queued = await db.getNextCrudTransaction()
    expect(queued?.crud).toHaveLength(1)
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'order_notices', opData: { dismissed_at: NOW.toISOString() } })
  })

  it('names a deleted Customer, and shows the next message after OK', async () => {
    const db = await phoneWithNotices([
      { id: '00000000-0000-4000-8000-000000000001', headline: '1 × Slim gallon refill', total: 3000, at: '2026-12-14T01:05:00.000Z', kind: 'customer', name: 'Ana Reyes' },
      { id: '00000000-0000-4000-8000-000000000002', headline: '3 × Round gallon refill', total: 8400, at: '2026-12-14T01:20:00.000Z', kind: 'product', name: 'Round gallon refill' },
    ])
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    const first = await screen.findByRole('status', { name: 'An order left Revenue' })
    expect(within(first).getByText(/^1 × Slim gallon refill, ₱30.00, .* Another phone deleted the customer Ana Reyes before/)).toBeInTheDocument()

    await userEvent.click(within(first).getByRole('button', { name: 'OK' }))
    expect(await screen.findByText(/^3 × Round gallon refill, ₱84.00/)).toBeInTheDocument()
  })
})

// Ticket #103: an entry of the Log book that joined the Delete of its Customer or Product gets the same message, with the
// words for its kind.
describe('An entry of the Log book that joined a Delete', () => {
  it.each([
    {
      entry: 'delivery_count',
      title: 'A delivery count left Revenue',
      notice: { headline: '110 × Round gallon refill', total: 220000, kind: 'product', name: 'Round gallon refill' },
      text: '110 × Round gallon refill, ₱2,200.00, logged today at 9:05 AM. Another phone deleted the product Round gallon refill before this delivery count synced, so the delivery count went with it.',
    },
    {
      entry: 'utang',
      title: 'An utang left the balance',
      notice: { headline: '5 × Round gallon refill', total: 10000, kind: 'customer', name: 'Ana Reyes' },
      text: '5 × Round gallon refill, ₱100.00, logged today at 9:05 AM. Another phone deleted the customer Ana Reyes before this utang synced, so the utang went with it.',
    },
    {
      entry: 'utang_payment',
      title: 'A payment left the balance',
      notice: { headline: 'Utang payment', total: 6000, kind: 'customer', name: 'Ana Reyes' },
      text: 'Utang payment, ₱60.00, logged today at 9:05 AM. Another phone deleted the customer Ana Reyes before this payment synced, so the payment went with it.',
    },
    {
      entry: 'write_off',
      title: 'A write-off left the balance',
      notice: { headline: 'Write-off', total: 6000, kind: 'customer', name: 'Ana Reyes' },
      text: 'Write-off, ₱60.00, logged today at 9:05 AM. Another phone deleted the customer Ana Reyes before this write-off synced, so the write-off went with it.',
    },
  ] as const)('tells the Staff member which $entry left and why', async ({ entry, title, notice, text }) => {
    const db = await phoneWithNotices([{ id: '00000000-0000-4000-8000-000000000001', at: '2026-12-14T01:05:00.000Z', entry, ...notice }])
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    const message = await screen.findByRole('status', { name: title })
    expect(within(message).getByText(text)).toBeInTheDocument()
    expect(within(message).getByText(`To bring it back, restore ${notice.name} from More, then Deleted items.`)).toBeInTheDocument()
  })
})
