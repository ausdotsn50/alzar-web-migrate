import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, UUID } from '../test/screens'
import { Tabs } from './Tabs'

// Ticket #98: the Delivery count. The owners type the delivered units of a day into one sheet, as the paper shows them.
// NOW is Monday 14 December 2026, 9:00 PM in Manila (UTC+8). The Delivery fee is ₱5.00.

const NOW = new Date('2026-12-14T13:00:00.000Z')

const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'
const SLIM = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02'
const DISPENSER = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e03'
const ANA = '1c2d3e4f-0000-4000-8000-000000000001'

type Count = { product: string; units: number; unit: number; fee?: number; day: string; at: string; by?: string; deleted?: boolean }

let n = 0
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

/**
 * Three Products, A to Z: Dispenser rental ₱150, Round gallon refill ₱28, Slim gallon refill ₱15. Each delivered unit
 * costs ₱5 more. Slim is the most delivered of the last 30 days, then Round.
 */
async function station({ counts = [], fee = 500 }: { counts?: Count[]; fee?: number | null } = {}) {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)', [
    ROUND,
    'Round gallon refill',
    2800,
    SLIM,
    'Slim gallon refill',
    1500,
    DISPENSER,
    'Dispenser rental',
    15000,
  ])
  await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4'])
  if (fee !== null) await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', ?)", [fee])
  for (const c of counts) await addCount(db, c)
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function addCount(db: Station, c: Count) {
  const fee = c.fee ?? 500
  await db.execute(
    `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [nextId(), c.day, c.product, c.units, c.unit, fee, (c.unit + fee) * c.units, c.by ?? BEN, c.at, c.deleted ? c.at : null],
  )
}

/** Earlier Delivery counts: Slim is the most delivered of the last 30 days. A larger count of Round is older than that. */
const PAST: Count[] = [
  { product: SLIM, units: 40, unit: 1500, day: '2026-12-10', at: '2026-12-10T12:00:00.000Z' },
  { product: ROUND, units: 30, unit: 2800, day: '2026-11-15', at: '2026-12-01T12:00:00.000Z' },
  { product: ROUND, units: 100, unit: 2800, day: '2026-11-14', at: '2026-11-14T12:00:00.000Z' },
]

async function openLogBook(db: Station, { online = true } = {}) {
  renderWithLocalCopy(<Tabs staffId={MARA} online={online} />, db)
  await userEvent.click(screen.getByRole('button', { name: 'Log book' }))
  await screen.findByRole('heading', { level: 2, name: /^Today, / })
}

const delivered = () => screen.getByRole('region', { name: 'Delivered' })
const netIncome = () => screen.getByRole('region', { name: /^Net income/ })
const rows = (list: HTMLElement) => within(list).getAllByRole('listitem').map((r) => r.textContent)

async function expectFigures({ net, revenue, expenses }: { net: string; revenue: string; expenses: string }) {
  await waitFor(() => expect(netIncome().textContent!.replace(/^Net income (today|of the day)/, '')).toBe(`${net}Revenue${revenue}Expenses${expenses}`))
}

async function openSheet() {
  await userEvent.click(within(delivered()).getByRole('button', { name: 'Add delivery count' }))
  return screen.findByRole('dialog', { name: 'Delivered' })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('The Delivered sheet', () => {
  it('lists every Product with a units field and its delivered price, the most delivered of the last 30 days first', async () => {
    await openLogBook(await station({ counts: PAST }))

    const sheet = await openSheet()
    expect(within(sheet).getByText('For Today, Dec 14 | all units, utang included')).toBeInTheDocument()
    await waitFor(() =>
      expect(rows(within(sheet).getByRole('list'))).toEqual(['Slim gallon refill ₱20.00 each', 'Round gallon refill ₱33.00 each', 'Dispenser rental ₱155.00 each']),
    )
    expect(within(sheet).getAllByRole('textbox').map((f) => f.getAttribute('aria-label'))).toEqual([
      'Units of Slim gallon refill',
      'Units of Round gallon refill',
      'Units of Dispenser rental',
    ])
    expect(within(sheet).getByRole('button', { name: 'Enter the units' })).toBeDisabled()
  })

  it('logs one Delivery count for each Product with units, offline, at the prices in use, under the day of the page', async () => {
    const db = await station({ counts: PAST })
    await openLogBook(db, { online: false })

    const sheet = await openSheet()
    await userEvent.type(await within(sheet).findByLabelText('Units of Slim gallon refill'), '100')
    await userEvent.type(within(sheet).getByLabelText('Units of Round gallon refill'), '10')
    // ₱20.00 × 100 + ₱33.00 × 10
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log 110 delivered | ₱2,330.00' }))

    expect(await screen.findByText('110 delivered | ₱2,330.00')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Delivered' })).not.toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud.map((c) => [c.op, c.table, c.id, c.opData])).toEqual([
      [
        'PUT',
        'delivery_counts',
        expect.stringMatching(UUID),
        { business_day: '2026-12-14', product_id: SLIM, units: 100, unit_price_centavos: 1500, delivery_fee_centavos: 500, total_centavos: 200000, logged_by: MARA, logged_at: NOW.toISOString() },
      ],
      [
        'PUT',
        'delivery_counts',
        expect.stringMatching(UUID),
        { business_day: '2026-12-14', product_id: ROUND, units: 10, unit_price_centavos: 2800, delivery_fee_centavos: 500, total_centavos: 33000, logged_by: MARA, logged_at: NOW.toISOString() },
      ],
    ])
    await expectFigures({ net: '₱2,330.00', revenue: '₱2,330.00', expenses: '₱0.00' })
    // Logged at the same time, so A to Z.
    expect(rows(within(delivered()).getByRole('list'))).toEqual([
      '10 × Round gallon refill ₱33.00 each ₱330.00 9:00 PM',
      '100 × Slim gallon refill ₱20.00 each ₱2,000.00 9:00 PM',
    ])
    expect(within(delivered()).getByText('₱2,330.00', { selector: 'span' })).toBeInTheDocument()
  })

  it('logs under an earlier day from the page of that day, and today stays as it was', async () => {
    const db = await station()
    await openLogBook(db)
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))
    await screen.findByRole('heading', { level: 2, name: 'Yesterday, Dec 13' })

    const sheet = await openSheet()
    expect(within(sheet).getByText('For Yesterday, Dec 13 | all units, utang included')).toBeInTheDocument()
    await userEvent.type(await within(sheet).findByLabelText('Units of Round gallon refill'), '3')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Log 3 delivered | ₱99.00' }))

    await expectFigures({ net: '₱99.00', revenue: '₱99.00', expenses: '₱0.00' })
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud[0].opData).toMatchObject({ business_day: '2026-12-13', units: 3 })
    // Typed today for yesterday's page: the row has no time of its own day.
    expect(rows(within(delivered()).getByRole('list'))).toEqual(['3 × Round gallon refill ₱33.00 each ₱99.00'])

    await userEvent.click(screen.getByRole('button', { name: 'Day after' }))
    await expectFigures({ net: '₱0.00', revenue: '₱0.00', expenses: '₱0.00' })
  })

  it('stays off until the Delivery fee is on the phone, and never uses ₱0 for it', async () => {
    const db = await station({ fee: null })
    await openLogBook(db)

    const sheet = await openSheet()
    expect(within(sheet).getByText('The delivery fee is not on this phone yet. Connect to the internet, and wait for it to sync.')).toBeInTheDocument()
    expect(within(sheet).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(sheet).queryByText(/each/)).not.toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Waiting for the delivery fee' })).toBeDisabled()

    // The fee syncs while the sheet is open.
    await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 700)")
    await userEvent.type(await within(sheet).findByLabelText('Units of Round gallon refill'), '2')
    expect(within(sheet).getByText('₱35.00 each')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Log 2 delivered | ₱70.00' })).toBeEnabled()
  })

  it('keeps the price that a Delivery count saved after the Delivery fee changes', async () => {
    const db = await station({ counts: [{ product: ROUND, units: 10, unit: 2800, fee: 300, day: '2026-12-14', at: '2026-12-14T10:00:00.000Z' }] })
    await db.execute("UPDATE station_settings SET delivery_fee_centavos = 900 WHERE id = 'station'")
    await db.execute('UPDATE products SET base_price_centavos = 3000 WHERE id = ?', [ROUND])
    await openLogBook(db)

    await expectFigures({ net: '₱310.00', revenue: '₱310.00', expenses: '₱0.00' })
    expect(rows(within(delivered()).getByRole('list'))).toEqual(['10 × Round gallon refill ₱31.00 each ₱310.00 6:00 PM'])
  })

  it('adds up two Delivery counts of the same day and Product', async () => {
    await openLogBook(
      await station({
        counts: [
          { product: ROUND, units: 100, unit: 2800, day: '2026-12-14', at: '2026-12-14T10:00:00.000Z' },
          { product: ROUND, units: 10, unit: 2800, day: '2026-12-14', at: '2026-12-14T11:00:00.000Z' },
        ],
      }),
    )

    await expectFigures({ net: '₱3,630.00', revenue: '₱3,630.00', expenses: '₱0.00' })
  })
})

describe('Delivery counts in Revenue', () => {
  const TODAY: Count[] = [
    { product: ROUND, units: 10, unit: 2800, day: '2026-12-14', at: '2026-12-14T10:00:00.000Z' }, // ₱330
    { product: SLIM, units: 4, unit: 1500, day: '2026-12-14', at: '2026-12-14T10:30:00.000Z' }, // ₱80
    { product: SLIM, units: 9, unit: 1500, day: '2026-12-14', at: '2026-12-14T10:40:00.000Z', deleted: true },
    { product: ROUND, units: 7, unit: 2800, day: '2026-12-13', at: '2026-12-14T09:00:00.000Z' }, // typed today for yesterday
  ]

  it('counts in the strip on the Walk-in tab, by Business day', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await station({ counts: TODAY }))

    const strip = await screen.findByRole('button', { name: /^Today ₱/ })
    expect(await within(strip).findByText('₱410.00')).toBeInTheDocument()
    expect(within(strip).getByText('0 orders')).toBeInTheDocument()
  })

  it('leaves out at once, offline, the Delivery counts of a Product deleted on this phone, and of one whose Delete synced', async () => {
    const db = await station({ counts: TODAY })
    await db.execute("UPDATE products SET deleted_at = '2026-12-14T12:00:00.000Z' WHERE id = ?", [SLIM])
    await openLogBook(db, { online: false })
    await expectFigures({ net: '₱330.00', revenue: '₱330.00', expenses: '₱0.00' })

    await db.execute('DELETE FROM products WHERE id = ?', [ROUND])
    await expectFigures({ net: '₱0.00', revenue: '₱0.00', expenses: '₱0.00' })
    expect(within(delivered()).getByText('No deliveries typed yet.')).toBeInTheDocument()
  })

  it('shows a late Delivery order in the same part, with its Customer, beside the Delivery counts', async () => {
    const db = await station({ counts: TODAY })
    await db.execute(
      `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
       VALUES (?, ?, ?, 'delivery', 3, 2800, 500, 9900, ?, '2026-12-14T10:15:00.000Z')`,
      [nextId(), ROUND, ANA, BEN],
    )
    await markSynced(db)
    await openLogBook(db)

    await expectFigures({ net: '₱509.00', revenue: '₱509.00', expenses: '₱0.00' })
    expect(rows(within(delivered()).getByRole('list'))).toEqual([
      '4 × Slim gallon refill ₱20.00 each ₱80.00 6:30 PM',
      '3 × Round gallon refill Ana Reyes ₱99.00 6:15 PM',
      '10 × Round gallon refill ₱33.00 each ₱330.00 6:00 PM',
    ])

    // Its Delete works on the Order.
    await userEvent.click(screen.getByRole('button', { name: /^3 × Round gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '3 × Round gallon refill' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete order' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete order' }))
    await expectFigures({ net: '₱410.00', revenue: '₱410.00', expenses: '₱0.00' })
    expect((await db.getNextCrudTransaction())!.crud[0]).toMatchObject({ op: 'PATCH', table: 'orders' })
  })
})

describe('One Delivery count', () => {
  it('opens in a sheet with its day, its price, and who logged it, and deletes it offline after a question', async () => {
    const db = await station({ counts: [{ product: ROUND, units: 7, unit: 2800, day: '2026-12-13', at: '2026-12-14T01:30:00.000Z' }] })
    await openLogBook(db, { online: false })
    await userEvent.click(screen.getByRole('button', { name: 'Day before' }))

    await userEvent.click(await screen.findByRole('button', { name: /^7 × Round gallon refill/ }))
    const sheet = await screen.findByRole('dialog', { name: '7 × Round gallon refill' })
    expect(within(sheet).getByText('₱231.00')).toBeInTheDocument()
    expect(within(sheet).getByText('Yesterday, Dec 13')).toBeInTheDocument()
    expect(within(sheet).getByText('₱28.00 each + ₱5.00 delivery fee')).toBeInTheDocument()
    expect(within(sheet).getByText('Dec 14, 9:30 AM by Ben')).toBeInTheDocument()
    expect(within(sheet).getByText('A delivery count cannot change. To fix it, delete it and log it again.')).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete delivery count' }))
    const question = await screen.findByRole('alertdialog', { name: 'Delete this delivery count?' })
    expect(within(question).getByText('7 × Round gallon refill, ₱231.00. It stops counting in Revenue.')).toBeInTheDocument()
    await userEvent.click(within(question).getByRole('button', { name: 'Delete delivery count' }))

    expect(await screen.findByText('Deleted 7 × Round gallon refill')).toBeInTheDocument()
    await expectFigures({ net: '₱0.00', revenue: '₱0.00', expenses: '₱0.00' })
    expect(within(delivered()).getByText('No deliveries typed yet.')).toBeInTheDocument()
    const queued = await db.getNextCrudTransaction()
    expect(queued!.crud).toHaveLength(1)
    expect(queued!.crud[0]).toMatchObject({ op: 'PATCH', table: 'delivery_counts', opData: { deleted_at: NOW.toISOString(), deleted_by: MARA } })
  })
})
