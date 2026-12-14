import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { MARA, NOW } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #30: the message on the phone that logged an Order offline that joined a Delete on upload.
// The upload writes the message (seam 1, test/db/orders.test.ts); here the phone shows it.

async function phoneWithNotices(notices: { id: string; headline: string; total: number; at: string; kind: 'product' | 'customer'; name: string }[]) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await markSynced(db)
  for (const n of notices) {
    await db.execute('INSERT INTO order_notices (id, headline, total_centavos, logged_at, item_kind, item_name) VALUES (?, ?, ?, ?, ?, ?)', [
      n.id,
      n.headline,
      n.total,
      n.at,
      n.kind,
      n.name,
    ])
  }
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
  it('tells the Staff member which Order left Revenue and why, on any tab, until they tap OK', async () => {
    const db = await phoneWithNotices([
      { id: '00000000-0000-4000-8000-000000000001', headline: '2 × Round gallon refill', total: 5600, at: '2026-12-14T01:05:00.000Z', kind: 'product', name: 'Round gallon refill' },
    ])
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    const message = await screen.findByRole('alert')
    expect(within(message).getByText('An order left Revenue')).toBeInTheDocument()
    expect(
      within(message).getByText(
        '2 × Round gallon refill, ₱56.00, logged today at 9:05 AM. Another phone deleted the product Round gallon refill before this order synced, so the order went with it.',
      ),
    ).toBeInTheDocument()
    expect(within(message).getByText('To bring it back, restore Round gallon refill from More, then Deleted items.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await userEvent.click(within(message).getByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(await db.getAll('SELECT id FROM order_notices')).toEqual([])
    expect(await db.getNextCrudTransaction()).toBeNull()
  })

  it('names a deleted Customer, and shows the next message after OK', async () => {
    const db = await phoneWithNotices([
      { id: '00000000-0000-4000-8000-000000000001', headline: '1 × Slim gallon refill', total: 3000, at: '2026-12-14T01:05:00.000Z', kind: 'customer', name: 'Ana Reyes' },
      { id: '00000000-0000-4000-8000-000000000002', headline: '3 × Round gallon refill', total: 8400, at: '2026-12-14T01:20:00.000Z', kind: 'product', name: 'Round gallon refill' },
    ])
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    const first = await screen.findByRole('alert')
    expect(within(first).getByText(/^1 × Slim gallon refill, ₱30.00, .* Another phone deleted the customer Ana Reyes before/)).toBeInTheDocument()

    await userEvent.click(within(first).getByRole('button', { name: 'OK' }))
    expect(await screen.findByText(/^3 × Round gallon refill, ₱84.00/)).toBeInTheDocument()
  })
})
