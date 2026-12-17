import { PowerSyncContext } from '@powersync/react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { kindsOf, type ChangeLine, type ChangeLogReader } from '../data/changeLog'
import { ServerContext, type Server } from '../data/server'
import { markSynced, openLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #32: the Change log page and its More row. The Change log lives on the server. These tests give the screens
// a reader with the server's rules (newest phone time first, then the newest line; a page starts after the last line
// shown; a filter keeps its kinds). Seam 1 checks the real reader against the database with the same rules.

let nextId = 1

function line(at: string, fields: Partial<ChangeLine>): ChangeLine {
  return {
    id: nextId++,
    changed_at: at,
    staff_name: 'Ben',
    record_kind: 'product',
    record_name: 'Round gallon refill',
    action: 'create',
    field: null,
    old_value: null,
    new_value: null,
    orders_count: null,
    business_day: null,
    ...fields,
  }
}

function serverLog(lines: ChangeLine[]) {
  const asked: Parameters<ChangeLogReader>[0][] = []
  const newestFirst = (a: ChangeLine, b: ChangeLine) => Date.parse(b.changed_at) - Date.parse(a.changed_at) || b.id - a.id
  const read: ChangeLogReader = async (page) => {
    asked.push(page)
    const { kind, after, limit } = page
    return [...lines]
      .sort(newestFirst)
      .filter((l) => kindsOf(kind)?.includes(l.record_kind) ?? true)
      .filter((l) => !after || newestFirst(l, { ...l, ...after }) > 0)
      .slice(0, limit)
  }
  return { lines, asked, read }
}

type Log = ReturnType<typeof serverLog>

async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos, last_changed_by, last_changed_at) VALUES ('station', 500, ?, '2026-12-11T03:00:00.000Z')", [BEN])
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

function screens(db: Station, log: Log, online: boolean) {
  return (
    <PowerSyncContext.Provider value={db}>
      <ServerContext.Provider value={{ readChangeLog: log.read, readDeleted: async () => [], restore: async () => 0 } satisfies Server}>
        <Tabs staffId={MARA} online={online} />
      </ServerContext.Provider>
    </PowerSyncContext.Provider>
  )
}

async function openMore(db: Station, log: Log, online = true) {
  const view = render(screens(db, log, online))
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  return { setOnline: (now: boolean) => view.rerender(screens(db, log, now)) }
}

async function openChangeLog(db: Station, log: Log, online = true) {
  const more = await openMore(db, log, online)
  await userEvent.click(screen.getByRole('button', { name: /^Change log/ }))
  return { ...more, page: screen.getByRole('dialog', { name: 'Change log' }) }
}

/** The headline and the line under it of each row on the page, in order. */
const rows = (page: HTMLElement) =>
  within(page)
    .queryAllByRole('listitem')
    .map((li) => li.textContent)

afterEach(() => {
  vi.useRealTimers()
})

describe('Change log row on More', () => {
  it('shows who made the last change and when, online', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await openMore(await station(), serverLog([line('2026-12-14T01:30:00+00:00', { staff_name: 'Ben' }), line('2026-12-13T01:00:00+00:00', { staff_name: 'Mara' })]))

    expect(await screen.findByRole('button', { name: 'Change log Last: Ben, today at 9:30 AM' })).toBeInTheDocument()
  })

  it('shows nothing under the name offline, and stays tappable', async () => {
    const log = serverLog([line('2026-12-14T01:30:00+00:00', {})])
    await openMore(await station(), log, false)

    expect(await screen.findByRole('button', { name: 'Change log' })).toBeEnabled()
    expect(log.asked).toEqual([])
  })
})

describe('Change log page', () => {
  it('lists every kind of change, newest phone time first, under day headings', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const log = serverLog([
      line('2026-12-14T01:00:00+00:00', { record_kind: 'order', record_name: '3 × Round gallon refill', action: 'create', new_value: '7500' }),
      line('2026-12-14T01:30:00+00:00', { record_kind: 'expense', record_name: 'Electricity', action: 'create', new_value: '15000', staff_name: 'Mara' }),
      line('2026-12-13T02:00:00+00:00', { action: 'edit', field: 'base_price_centavos', old_value: '2200', new_value: '2500' }),
      line('2026-12-13T03:00:00+00:00', { record_kind: 'customer', record_name: 'Carlo Mendoza', action: 'edit', field: 'address', old_value: 'Purok 1', new_value: 'Purok 2' }),
      line('2026-12-11T02:00:00+00:00', { record_name: 'Water dispenser rental', action: 'delete', orders_count: 2 }),
      line('2026-12-11T01:00:00+00:00', { record_kind: 'fee', record_name: 'Delivery fee', action: 'edit', field: 'delivery_fee_centavos', old_value: '400', new_value: '500' }),
      line('2026-12-10T01:00:00+00:00', { record_kind: 'customer', record_name: 'Ana Reyes', action: 'create' }),
      line('2026-12-01T01:00:00+00:00', { record_kind: 'order', record_name: '1 × Round gallon refill', action: 'delete' }),
    ])
    const { page } = await openChangeLog(await station(), log)

    expect(await within(page).findByRole('list', { name: 'Today' })).toBeInTheDocument()
    expect(within(page).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Today', 'Yesterday', 'Friday', 'Thursday', 'Dec 1'])
    expect(rows(page)).toEqual([
      'Electricity₱150.00 expense logged | Mara9:30 AM',
      '3 × Round gallon refillOrder logged | Ben9:00 AM',
      'Carlo MendozaAddress was Purok 1 | Ben11:00 AM',
      'Round gallon refillPrice ₱22.00 to ₱25.00 | Ben10:00 AM',
      'Water dispenser rentalProduct deleted with 2 orders | Ben10:00 AM',
      'Delivery fee₱4.00 to ₱5.00 | Ben9:00 AM',
      'Ana ReyesNew customer | Ben9:00 AM',
      '1 × Round gallon refillOrder deleted | Ben9:00 AM',
    ])
  })

  it('keeps one line for the Delete or the Restore of a Customer or a Product, with the count of each kind that went with it (#103)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const log = serverLog([
      line('2026-12-14T01:30:00+00:00', { record_kind: 'customer', record_name: 'Ana Reyes', action: 'restore', orders_count: 0, utangs_count: 1, utang_payments_count: 2, write_offs_count: 0 }),
      line('2026-12-14T01:00:00+00:00', { record_kind: 'customer', record_name: 'Ana Reyes', action: 'delete', orders_count: 3, utangs_count: 1, utang_payments_count: 2, write_offs_count: 1 }),
      line('2026-12-14T00:30:00+00:00', { record_name: 'Round gallon refill', action: 'delete', orders_count: 0, delivery_counts_count: 4, utangs_count: 0 }),
    ])
    const { page } = await openChangeLog(await station(), log)

    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual([
      'Ana ReyesCustomer restored with 1 utang and 2 payments | Ben9:30 AM',
      'Ana ReyesCustomer deleted with 3 orders, 1 utang, 2 payments, and 1 write-off | Ben9:00 AM',
      'Round gallon refillProduct deleted with 4 delivery counts | Ben8:30 AM',
    ])
  })

  it('names the Business day of an Expense when it is not the day of the change (#97)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const log = serverLog([
      line('2026-12-14T01:30:00+00:00', { record_kind: 'expense', record_name: 'Pay', action: 'create', new_value: '50000', business_day: '2026-12-12' }),
      line('2026-12-14T01:40:00+00:00', { record_kind: 'expense', record_name: 'Pay', action: 'delete', new_value: '50000', business_day: '2026-12-12' }),
    ])
    const { page } = await openChangeLog(await station(), log)

    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual(['Pay₱500.00 expense for Dec 12 deleted | Ben9:40 AM', 'Pay₱500.00 expense for Dec 12 logged | Ben9:30 AM'])
  })

  it('has a line when staff log or Delete a Delivery count, with its amount, and its day when that is not the day of typing (#98)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const log = serverLog([
      line('2026-12-14T01:00:00+00:00', { record_kind: 'delivery_count', record_name: '110 × Round gallon refill', action: 'create', new_value: '275000' }),
      line('2026-12-14T01:30:00+00:00', { record_kind: 'delivery_count', record_name: '7 × Slim gallon refill', action: 'create', new_value: '14000', business_day: '2026-12-12' }),
      line('2026-12-14T01:40:00+00:00', { record_kind: 'delivery_count', record_name: '7 × Slim gallon refill', action: 'delete', new_value: '14000', business_day: '2026-12-12', staff_name: 'Mara' }),
      line('2026-12-14T00:30:00+00:00', { record_kind: 'expense', record_name: 'Ice', action: 'create', new_value: '2000' }),
    ])
    const { page } = await openChangeLog(await station(), log)
    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual([
      '7 × Slim gallon refill₱140.00 delivery count for Dec 12 deleted | Mara9:40 AM',
      '7 × Slim gallon refill₱140.00 delivery count for Dec 12 logged | Ben9:30 AM',
      '110 × Round gallon refill₱2,750.00 delivery count logged | Ben9:00 AM',
      'Ice₱20.00 expense logged | Ben8:30 AM',
    ])

    await userEvent.click(within(page).getByRole('button', { name: 'Deliveries' }))
    await waitFor(() => expect(within(page).queryByText('Ice')).toBeNull())
    expect(rows(page)).toHaveLength(3)
    expect(log.asked.at(-1)).toEqual({ kind: 'delivery_count', limit: 51 })
  })

  it('says when there are no changes to deliveries', async () => {
    const { page } = await openChangeLog(await station(), serverLog([line('2026-12-14T01:00:00+00:00', {})]))
    await within(page).findByText('Round gallon refill')

    await userEvent.click(within(page).getByRole('button', { name: 'Deliveries' }))
    expect(await within(page).findByText('No changes to deliveries.')).toBeInTheDocument()
  })

  it('says "No address before" when staff add a first address to a Customer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const log = serverLog([
      line('2026-12-14T01:00:00+00:00', { record_kind: 'customer', record_name: 'Ana Reyes', action: 'edit', field: 'address', old_value: '', new_value: 'Purok 4' }),
    ])
    const { page } = await openChangeLog(await station(), log)

    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual(['Ana ReyesNo address before | Ben9:00 AM'])
  })

  it('names the Customer of a walk-in Utang and says that it is Utang, when it is logged and when it is deleted (#99)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const utang = { record_kind: 'order', record_name: '2 × Round gallon refill', new_value: '5600', customer_name: 'Ana Reyes', is_utang: true } as const
    const log = serverLog([
      line('2026-12-14T01:00:00+00:00', { ...utang, action: 'create' }),
      line('2026-12-14T01:30:00+00:00', { ...utang, action: 'delete' }),
      line('2026-12-14T00:30:00+00:00', { record_kind: 'order', record_name: '1 × Round gallon refill', action: 'create', new_value: '2800', customer_name: 'Ana Reyes', is_utang: false }),
    ])
    const { page } = await openChangeLog(await station(), log)

    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual([
      '2 × Round gallon refillUtang of Ana Reyes deleted | Ben9:30 AM',
      '2 × Round gallon refillUtang of Ana Reyes logged | Ben9:00 AM',
      '1 × Round gallon refillOrder logged | Ben8:30 AM',
    ])
  })

  it('has a line when staff log or Delete a delivery Utang, with its amount, its Customer, and its day when that is not the day of typing (#100)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const late = { record_kind: 'utang', record_name: '2 × Slim gallon refill', new_value: '4000', customer_name: 'Carlo Mendoza', business_day: '2026-12-12' } as const
    const log = serverLog([
      line('2026-12-14T01:00:00+00:00', { record_kind: 'utang', record_name: '5 × Round gallon refill', action: 'create', new_value: '10000', customer_name: 'Ana Reyes' }),
      line('2026-12-14T01:30:00+00:00', { ...late, action: 'create' }),
      line('2026-12-14T01:40:00+00:00', { ...late, action: 'delete', staff_name: 'Mara' }),
      line('2026-12-14T00:30:00+00:00', { record_kind: 'delivery_count', record_name: '110 × Round gallon refill', action: 'create', new_value: '275000' }),
    ])
    const { page } = await openChangeLog(await station(), log)
    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual([
      '2 × Slim gallon refill₱40.00 utang of Carlo Mendoza for Dec 12 deleted | Mara9:40 AM',
      '2 × Slim gallon refill₱40.00 utang of Carlo Mendoza for Dec 12 logged | Ben9:30 AM',
      '5 × Round gallon refill₱100.00 utang of Ana Reyes logged | Ben9:00 AM',
      '110 × Round gallon refill₱2,750.00 delivery count logged | Ben8:30 AM',
    ])

    await userEvent.click(within(page).getByRole('button', { name: 'Utang' }))
    await waitFor(() => expect(within(page).queryByText('110 × Round gallon refill')).toBeNull())
    expect(rows(page)).toHaveLength(3)
    expect(log.asked.at(-1)).toEqual({ kind: 'utang', limit: 51 })
  })

  it('has a line when staff log or Delete an Utang payment or a Write-off, and the Utang filter finds them (#101)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const log = serverLog([
      line('2026-12-14T01:00:00+00:00', { record_kind: 'utang_payment', record_name: 'Utang payment', action: 'create', new_value: '2000', customer_name: 'Ana Reyes' }),
      line('2026-12-14T01:30:00+00:00', { record_kind: 'utang_payment', record_name: 'Utang payment', action: 'delete', new_value: '1500', customer_name: 'Ana Reyes', business_day: '2026-12-12', staff_name: 'Mara' }),
      line('2026-12-14T01:40:00+00:00', { record_kind: 'write_off', record_name: 'Write-off', action: 'create', new_value: '4500', customer_name: 'Carlo Mendoza' }),
      line('2026-12-14T00:30:00+00:00', { record_kind: 'delivery_count', record_name: '110 × Round gallon refill', action: 'create', new_value: '275000' }),
    ])
    const { page } = await openChangeLog(await station(), log)
    await within(page).findByRole('list', { name: 'Today' })
    expect(rows(page)).toEqual([
      'Write-off₱45.00 write-off of Carlo Mendoza logged | Ben9:40 AM',
      'Utang payment₱15.00 payment of Ana Reyes for Dec 12 deleted | Mara9:30 AM',
      'Utang payment₱20.00 payment of Ana Reyes logged | Ben9:00 AM',
      '110 × Round gallon refill₱2,750.00 delivery count logged | Ben8:30 AM',
    ])

    await userEvent.click(within(page).getByRole('button', { name: 'Utang' }))
    await waitFor(() => expect(within(page).queryByText('110 × Round gallon refill')).toBeNull())
    expect(rows(page)).toHaveLength(3)
  })

  it('says when there are no changes to utang', async () => {
    const { page } = await openChangeLog(await station(), serverLog([line('2026-12-14T01:00:00+00:00', {})]))
    await within(page).findByText('Round gallon refill')

    await userEvent.click(within(page).getByRole('button', { name: 'Utang' }))
    expect(await within(page).findByText('No changes to utang.')).toBeInTheDocument()
  })

  it('loads the newest 50 lines, and the next 50 with Show more', async () => {
    const lines = Array.from({ length: 60 }, (_, i) => line(new Date(Date.parse('2026-12-14T01:00:00Z') - i * 60_000).toISOString(), { record_name: `Product ${i + 1}` }))
    const { page } = await openChangeLog(await station(), serverLog(lines))

    await within(page).findByText('Product 1')
    expect(rows(page)).toHaveLength(50)
    expect(within(page).queryByText('Product 51')).toBeNull()

    await userEvent.click(within(page).getByRole('button', { name: 'Show more' }))
    expect(await within(page).findByText('Product 60')).toBeInTheDocument()
    expect(rows(page)).toHaveLength(60)
    expect(within(page).queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('asks the server for one kind when staff choose a filter, and says when it has none', async () => {
    const log = serverLog([line('2026-12-14T01:00:00+00:00', { record_name: 'Round gallon refill' }), line('2026-12-14T00:00:00+00:00', { record_kind: 'customer', record_name: 'Ana Reyes' })])
    const { page } = await openChangeLog(await station(), log)
    await within(page).findByText('Round gallon refill')

    await userEvent.click(within(page).getByRole('button', { name: 'Customers' }))
    expect(await within(page).findByText('Ana Reyes')).toBeInTheDocument()
    expect(within(page).queryByText('Round gallon refill')).toBeNull()
    expect(within(page).getByRole('button', { name: 'Customers' })).toHaveAttribute('aria-pressed', 'true')
    expect(log.asked.at(-1)).toEqual({ kind: 'customer', limit: 51 })

    await userEvent.click(within(page).getByRole('button', { name: 'Expenses' }))
    expect(await within(page).findByText('No changes to expenses.')).toBeInTheDocument()
  })

  it('says when there are no changes yet', async () => {
    const { page } = await openChangeLog(await station(), serverLog([]))

    expect(await within(page).findByText('No changes yet.')).toBeInTheDocument()
  })

  it('shows one line offline, and loads by itself when the internet comes back', async () => {
    const log = serverLog([line('2026-12-14T01:00:00+00:00', { record_name: 'Round gallon refill' })])
    const { page, setOnline } = await openChangeLog(await station(), log, false)

    expect(within(page).getByText('You are offline. Connect to the internet to see the Change log.')).toBeInTheDocument()
    expect(within(page).queryByRole('button', { name: /Try again/ })).toBeNull()
    expect(log.asked).toEqual([])

    setOnline(true)
    expect(await within(page).findByText('Round gallon refill')).toBeInTheDocument()
    expect(within(page).queryByText(/You are offline/)).toBeNull()
  })

  it('says how many changes on this phone are still syncing, and loads again when they have all synced', async () => {
    const db = await station()
    const log = serverLog([line('2026-12-14T01:00:00+00:00', { record_name: 'Round gallon refill' })])
    for (const name of ['Slim gallon refill', 'Ice tube', 'Caps and seals']) {
      await db.execute("INSERT INTO products (id, name, base_price_centavos) VALUES (uuid(), ?, 2500)", [name])
    }
    const { page } = await openChangeLog(db, log)

    expect(await within(page).findByText('3 changes on this phone are still syncing. They show here after they sync.')).toBeInTheDocument()
    await within(page).findByText('Round gallon refill')
    expect(within(page).queryByText('Slim gallon refill')).toBeNull()

    // The uploads arrive, and the server writes their lines.
    log.lines.push(line('2026-12-14T01:10:00+00:00', { record_name: 'Slim gallon refill', staff_name: 'Mara' }))
    await markSynced(db)

    expect(await within(page).findByText('Slim gallon refill')).toBeInTheDocument()
    await waitFor(() => expect(within(page).queryByText(/still syncing/)).toBeNull())
  })

  it('closes with Back', async () => {
    const { page } = await openChangeLog(await station(), serverLog([]))
    await within(page).findByText('No changes yet.')

    await userEvent.click(within(page).getByRole('button', { name: 'Back' }))
    expect(screen.queryByRole('dialog', { name: 'Change log' })).toBeNull()
  })
})
