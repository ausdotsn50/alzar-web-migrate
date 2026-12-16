import { PowerSyncContext } from '@powersync/react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RestoreRefused, type DeletedItem } from '../data/deleted'
import { ServerContext, type Server } from '../data/server'
import { markSynced, openLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #33: Deleted items and Restore. Deleted items live on the server, not on the phone. These tests give the
// screens a server that lists them and restores one as the server function does; seam 1 checks the real rules.

const HOUR = 3_600_000

function deleted(fields: Partial<DeletedItem> & Pick<DeletedItem, 'kind' | 'name'>): DeletedItem {
  return { id: crypto.randomUUID(), amount_centavos: 0, orders_count: null, deleted_at: new Date(NOW.getTime() - HOUR).toISOString(), deleted_by_name: 'Ben', ...fields }
}

function fakeServer(items: DeletedItem[], refuse?: string) {
  const restored: Pick<DeletedItem, 'kind' | 'id'>[] = []
  const server: Server = {
    readChangeLog: async () => [],
    readDeleted: async () => [...items],
    restore: async (item) => {
      if (refuse) throw new RestoreRefused(refuse)
      restored.push({ kind: item.kind, id: item.id })
      items.splice(
        items.findIndex((i) => i.id === item.id),
        1,
      )
      return 0
    },
  }
  return { server, restored }
}

async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

function screens(db: Station, server: Server, online: boolean) {
  return (
    <PowerSyncContext.Provider value={db}>
      <ServerContext.Provider value={server}>
        <Tabs staffId={MARA} online={online} />
      </ServerContext.Provider>
    </PowerSyncContext.Provider>
  )
}

async function openDeletedItems(server: Server, online = true) {
  const db = await station()
  const view = render(screens(db, server, online))
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  await userEvent.click(screen.getByRole('button', { name: /^Deleted items/ }))
  return { page: screen.getByRole('dialog', { name: 'Deleted items' }), setOnline: (now: boolean) => view.rerender(screens(db, server, now)) }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Deleted items row on More', () => {
  it('shows how many items are kept, online, and nothing offline', async () => {
    const { server } = fakeServer([deleted({ kind: 'customer', name: 'Ana Reyes' }), deleted({ kind: 'expense', name: 'Snacks' })])
    const db = await station()
    const view = render(screens(db, server, true))
    await userEvent.click(screen.getByRole('button', { name: 'More' }))

    expect(await screen.findByRole('button', { name: 'Deleted items 2 items | kept 30 days' })).toBeInTheDocument()

    view.rerender(screens(db, server, false))
    expect(await screen.findByRole('button', { name: 'Deleted items' })).toBeEnabled()
  })
})

describe('Deleted items page', () => {
  it('lists each deleted item with what it is and its days left', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const { server } = fakeServer([
      deleted({ kind: 'expense', name: 'Snacks', amount_centavos: 6000 }),
      deleted({ kind: 'customer', name: 'Ana Reyes', orders_count: 3, amount_centavos: 22500, deleted_at: new Date(NOW.getTime() - 2 * 24 * HOUR).toISOString() }),
      deleted({ kind: 'order', name: '4 × 1-liter bottle', amount_centavos: 4000, deleted_at: new Date(NOW.getTime() - 29.5 * 24 * HOUR).toISOString() }),
      deleted({ kind: 'product', name: 'Ice tube' }),
    ])
    const { page } = await openDeletedItems(server)

    const list = await within(page).findByRole('list', { name: 'Deleted items' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Snacks₱60.00 expense | 30 days left',
      'Ana ReyesCustomer and 3 orders | 28 days left',
      '4 × 1-liter bottleOrder | 1 day left',
      'Ice tubeProduct | 30 days left',
    ])
    expect(within(list).getByRole('button', { name: 'Restore Ana Reyes' })).toBeInTheDocument()
  })

  it('asks before a Restore, says what comes back, restores, and lists the rest', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const ana = deleted({ kind: 'customer', name: 'Ana Reyes', orders_count: 3, amount_centavos: 22500 })
    const { server, restored } = fakeServer([ana, deleted({ kind: 'expense', name: 'Snacks', amount_centavos: 6000 })])
    const { page } = await openDeletedItems(server)

    await userEvent.click(await within(page).findByRole('button', { name: 'Restore Ana Reyes' }))
    const question = screen.getByRole('alertdialog', { name: 'Restore Ana Reyes?' })
    expect(within(question).getByText('This also brings back the 3 orders that went with it, worth ₱225.00. They count in Revenue again.')).toBeInTheDocument()
    expect(within(question).getByText('Deleted by Ben today at 9:00 AM.')).toBeInTheDocument()

    await userEvent.click(within(question).getByRole('button', { name: 'Restore customer and 3 orders' }))
    expect(restored).toEqual([{ kind: 'customer', id: ana.id }])
    expect(await screen.findByText('Restored Ana Reyes')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await vi.waitFor(() => expect(within(page).queryByText('Ana Reyes')).toBeNull())
    expect(within(page).getByText('Snacks')).toBeInTheDocument()
  })

  it('says what an Expense and an Order bring back', async () => {
    const { server } = fakeServer([deleted({ kind: 'expense', name: 'Snacks', amount_centavos: 6000 }), deleted({ kind: 'order', name: '4 × 1-liter bottle', amount_centavos: 4000 })])
    const { page } = await openDeletedItems(server)

    await userEvent.click(await within(page).findByRole('button', { name: 'Restore Snacks' }))
    let question = screen.getByRole('alertdialog', { name: 'Restore Snacks?' })
    expect(within(question).getByText('This ₱60.00 expense counts in Net income again on its day in the Log book.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }))

    await userEvent.click(within(page).getByRole('button', { name: 'Restore 4 × 1-liter bottle' }))
    question = screen.getByRole('alertdialog', { name: 'Restore 4 × 1-liter bottle?' })
    expect(within(question).getByText('This order counts in Revenue again on the day it was logged.')).toBeInTheDocument()
    expect(within(question).getByRole('button', { name: 'Restore order' })).toBeInTheDocument()
  })

  it('shows why the server would not restore an Order, and keeps the question open', async () => {
    const reason = 'Restore the customer Ana Reyes first. An order cannot come back while its customer is deleted.'
    const { server } = fakeServer([deleted({ kind: 'order', name: '4 × 1-liter bottle', amount_centavos: 4000 })], reason)
    const { page } = await openDeletedItems(server)

    await userEvent.click(await within(page).findByRole('button', { name: 'Restore 4 × 1-liter bottle' }))
    const question = screen.getByRole('alertdialog')
    await userEvent.click(within(question).getByRole('button', { name: 'Restore order' }))

    expect(await within(question).findByRole('alert')).toHaveTextContent(reason)
    expect(within(page).getByText('4 × 1-liter bottle')).toBeInTheDocument()
  })

  it('says when nothing is deleted', async () => {
    const { page } = await openDeletedItems(fakeServer([]).server)

    expect(await within(page).findByText('Nothing deleted in the last 30 days.')).toBeInTheDocument()
  })

  it('shows one line offline, and loads by itself when the internet comes back', async () => {
    const { page, setOnline } = await openDeletedItems(fakeServer([deleted({ kind: 'product', name: 'Ice tube' })]).server, false)

    expect(within(page).getByText('You are offline. Connect to the internet to see Deleted items.')).toBeInTheDocument()
    expect(within(page).queryByRole('button', { name: /Restore/ })).toBeNull()

    setOnline(true)
    expect(await within(page).findByRole('button', { name: 'Restore Ice tube' })).toBeInTheDocument()
  })
})
