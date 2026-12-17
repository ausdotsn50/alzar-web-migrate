import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, type TestStaff } from './helpers'

// A phone can run an old version of the app for weeks, or hold its changes offline until after an update.
// If the server refuses one change, that phone sends nothing after it. So every migration must keep accepting what the
// live version sends: it adds to the database or loosens a rule, and a new column has a default or allows null.
//
// This file holds each kind of upload of the live version at commit ed76c58 (2026-12-15), as recorded from its upload
// queue. Never change these uploads to fit a migration or the new app. When a new version goes live and sends something
// different, add its uploads next to these. Remove old ones only when no phone can still hold them.
//
// It also holds each kind of upload of the Log book version at commit e295c69 (2026-12-17, ticket #105), the next
// version to go live. To record the uploads of a version, use its own code: in a throwaway screen test, open a local
// copy (src/test/local-copy.tsx), call each of its write hooks from src/data once, and print what
// db.getNextCrudTransaction() holds. Copy each upload here as it was: the table, the fields, and their values. Only
// the ids and the times change, so that each test has its own rows.

type Upload = { op: 'PUT' | 'PATCH'; table: string; id: string; data: Record<string, unknown> }

/** Sends one upload the way that version did. It does not use the app's connector, because the connector can change. */
async function send(staff: TestStaff, { op, table, id, data }: Upload) {
  const rows = staff.client.from(table)
  const { error } = op === 'PUT' ? await rows.upsert({ ...data, id }) : await rows.update(data).eq('id', id)
  return error && { upload: `${op} ${table}: ${Object.keys(data).join(', ')}`, code: error.code, message: error.message }
}

/** Sends the uploads in order, and returns each one that the server refused. */
async function refused(staff: TestStaff, uploads: Upload[]) {
  const problems = []
  for (const upload of uploads) {
    const problem = await send(staff, upload)
    if (problem) problems.push(problem)
  }
  return problems
}

/** Phone times in the order of the queue. They are in the past, so the shared Delivery fee of the other tests stays. */
const at = (second: number) => new Date(Date.UTC(2026, 11, 1, 2, 0, second)).toISOString()

/** Everything that a phone on commit ed76c58 can queue, except the Deletes and the message. */
function logged(staffId: string) {
  const product = randomUUID()
  const customer = randomUUID()
  const walkIn = randomUUID()
  const walkInWithCustomer = randomUUID()
  const delivery = randomUUID()
  const expense = randomUUID()
  const uploads: Upload[] = [
    {
      op: 'PUT',
      table: 'products',
      id: product,
      data: {
        name: 'Round gallon refill',
        name_changed_at: at(1),
        base_price_centavos: 2800,
        base_price_centavos_changed_at: at(1),
        created_by: staffId,
        created_at: at(1),
        last_changed_by: staffId,
        last_changed_at: at(1),
      },
    },
    {
      op: 'PUT',
      table: 'customers',
      id: customer,
      data: {
        name: 'Ana Reyes',
        name_changed_at: at(2),
        address: 'Purok 4',
        address_changed_at: at(2),
        created_by: staffId,
        created_at: at(2),
        last_changed_by: staffId,
        last_changed_at: at(2),
      },
    },
    // An edit sends only what changed. "last_changed_by" is missing when the same Staff member changed the row before.
    { op: 'PATCH', table: 'products', id: product, data: { base_price_centavos: 3000, base_price_centavos_changed_at: at(3), last_changed_at: at(3) } },
    { op: 'PATCH', table: 'products', id: product, data: { name: 'Slim gallon refill', name_changed_at: at(4), last_changed_at: at(4) } },
    { op: 'PATCH', table: 'customers', id: customer, data: { address: 'Purok 5', address_changed_at: at(5), last_changed_at: at(5) } },
    {
      op: 'PATCH',
      table: 'station_settings',
      id: 'station',
      data: { delivery_fee_centavos: 600, delivery_fee_centavos_changed_at: at(6), last_changed_by: staffId, last_changed_at: at(6) },
    },
    // A Walk-in order with no Customer sends no "customer_id" at all.
    {
      op: 'PUT',
      table: 'orders',
      id: walkIn,
      data: { product_id: product, type: 'walk-in', quantity: 2, unit_price_centavos: 3000, delivery_fee_centavos: 0, total_centavos: 6000, logged_by: staffId, logged_at: at(7) },
    },
    {
      op: 'PUT',
      table: 'orders',
      id: walkInWithCustomer,
      data: { product_id: product, customer_id: customer, type: 'walk-in', quantity: 1, unit_price_centavos: 3000, delivery_fee_centavos: 0, total_centavos: 3000, logged_by: staffId, logged_at: at(8) },
    },
    {
      op: 'PUT',
      table: 'orders',
      id: delivery,
      data: { product_id: product, customer_id: customer, type: 'delivery', quantity: 3, unit_price_centavos: 3000, delivery_fee_centavos: 600, total_centavos: 10800, logged_by: staffId, logged_at: at(9) },
    },
    { op: 'PUT', table: 'expenses', id: expense, data: { title: 'Electricity', amount_centavos: 15000, logged_by: staffId, logged_at: at(10) } },
  ]
  return { product, customer, walkIn, walkInWithCustomer, delivery, expense, uploads }
}

const deleteOf = (staffId: string, table: string, id: string, second: number): Upload => ({
  op: 'PATCH',
  table,
  id,
  data: { deleted_at: at(second), deleted_by: staffId },
})

describe('A phone on the live version of 2026-12-15', () => {
  it('uploads everything it can log, and the server keeps it', async () => {
    const mara = await newStaffMember('Mara')
    const phone = logged(mara.id)

    expect(await refused(mara, phone.uploads)).toEqual([])

    const { data: product } = await mara.client.from('products').select('name, base_price_centavos').eq('id', phone.product).single()
    expect(product).toEqual({ name: 'Slim gallon refill', base_price_centavos: 3000 })
    const { data: customer } = await mara.client.from('customers').select('name, address').eq('id', phone.customer).single()
    expect(customer).toEqual({ name: 'Ana Reyes', address: 'Purok 5' })
    const { data: orders } = await mara.client
      .from('orders')
      .select('id, type, customer_id, quantity, total_centavos, deleted_at')
      .eq('product_id', phone.product)
      .order('logged_at')
    expect(orders).toEqual([
      { id: phone.walkIn, type: 'walk-in', customer_id: null, quantity: 2, total_centavos: 6000, deleted_at: null },
      { id: phone.walkInWithCustomer, type: 'walk-in', customer_id: phone.customer, quantity: 1, total_centavos: 3000, deleted_at: null },
      { id: phone.delivery, type: 'delivery', customer_id: phone.customer, quantity: 3, total_centavos: 10800, deleted_at: null },
    ])
    const { data: expense } = await mara.client.from('expenses').select('title, amount_centavos, deleted_at').eq('id', phone.expense).single()
    expect(expense).toEqual({ title: 'Electricity', amount_centavos: 15000, deleted_at: null })
  })

  it('uploads its Deletes, and an Order that joins a Delete with the tap on OK', async () => {
    const mara = await newStaffMember('Mara')
    const phone = logged(mara.id)
    await refused(mara, phone.uploads)
    const late = { ...phone.uploads.find((u) => u.id === phone.delivery)!, id: randomUUID() }

    const problems = await refused(mara, [
      deleteOf(mara.id, 'orders', phone.walkIn, 11),
      deleteOf(mara.id, 'expenses', phone.expense, 12),
      deleteOf(mara.id, 'customers', phone.customer, 13),
      deleteOf(mara.id, 'products', phone.product, 14),
      late,
      { op: 'PATCH', table: 'order_notices', id: late.id, data: { dismissed_at: at(15) } },
    ])

    expect(problems).toEqual([])
    const { data: counted } = await mara.client.from('orders').select('id').eq('product_id', phone.product).is('deleted_at', null)
    expect(counted).toEqual([])
    const { data: expense } = await mara.client.from('expenses').select('deleted_at').eq('id', phone.expense).single()
    expect(Date.parse(expense!.deleted_at)).toBe(Date.parse(at(12)))
    const { data: notice } = await mara.client.from('order_notices').select('dismissed_at').eq('id', late.id).single()
    expect(Date.parse(notice!.dismissed_at)).toBe(Date.parse(at(15)))
  })

  it('can send each upload two times, as after a lost answer', async () => {
    const mara = await newStaffMember('Mara')
    const phone = logged(mara.id)
    const queue = [...phone.uploads, deleteOf(mara.id, 'orders', phone.delivery, 11), deleteOf(mara.id, 'expenses', phone.expense, 12)]

    expect(await refused(mara, queue.flatMap((u) => [u, u]))).toEqual([])
  })
})

/**
 * Everything that a phone on commit e295c69 (the Log book) can queue that the live version cannot, except the Deletes
 * and the message. A Product, the edit of a Customer, and the Delivery fee send what the live version sends.
 * PowerSync keeps a boolean as a number, so the Utang mark goes up as 0 or 1.
 */
function loggedInLogBook(staffId: string) {
  const product = randomUUID()
  const customer = randomUUID()
  const walkIn = randomUUID()
  const walkInUtang = randomUUID()
  const expense = randomUUID()
  const deliveryCount = randomUUID()
  const utang = randomUUID()
  const payment = randomUUID()
  const writeOff = randomUUID()
  const uploads: Upload[] = [
    {
      op: 'PUT',
      table: 'products',
      id: product,
      data: {
        base_price_centavos: 2000,
        base_price_centavos_changed_at: at(21),
        created_at: at(21),
        created_by: staffId,
        last_changed_at: at(21),
        last_changed_by: staffId,
        name: 'Round gallon refill',
        name_changed_at: at(21),
      },
    },
    // A Customer with no address sends empty text.
    {
      op: 'PUT',
      table: 'customers',
      id: customer,
      data: {
        address: '',
        address_changed_at: at(22),
        created_at: at(22),
        created_by: staffId,
        last_changed_at: at(22),
        last_changed_by: staffId,
        name: 'Ana Reyes',
        name_changed_at: at(22),
      },
    },
    // A Walk-in order now always sends the Utang mark.
    {
      op: 'PUT',
      table: 'orders',
      id: walkIn,
      data: { delivery_fee_centavos: 0, is_utang: 0, logged_at: at(23), logged_by: staffId, product_id: product, quantity: 2, total_centavos: 4000, type: 'walk-in', unit_price_centavos: 2000 },
    },
    {
      op: 'PUT',
      table: 'orders',
      id: walkInUtang,
      data: {
        customer_id: customer,
        delivery_fee_centavos: 0,
        is_utang: 1,
        logged_at: at(24),
        logged_by: staffId,
        product_id: product,
        quantity: 4,
        total_centavos: 8000,
        type: 'walk-in',
        unit_price_centavos: 2000,
      },
    },
    // An Expense now sends its Business day, here the day before its logged time.
    { op: 'PUT', table: 'expenses', id: expense, data: { amount_centavos: 70000, business_day: '2026-11-30', logged_at: at(25), logged_by: staffId, title: 'Pay' } },
    {
      op: 'PUT',
      table: 'delivery_counts',
      id: deliveryCount,
      data: { business_day: '2026-11-30', delivery_fee_centavos: 0, logged_at: at(26), logged_by: staffId, product_id: product, total_centavos: 220000, unit_price_centavos: 2000, units: 110 },
    },
    {
      op: 'PUT',
      table: 'utangs',
      id: utang,
      data: {
        business_day: '2026-11-30',
        customer_id: customer,
        delivery_fee_centavos: 0,
        logged_at: at(27),
        logged_by: staffId,
        product_id: product,
        total_centavos: 20000,
        unit_price_centavos: 2000,
        units: 10,
      },
    },
    { op: 'PUT', table: 'utang_payments', id: payment, data: { amount_centavos: 10000, business_day: '2026-11-30', customer_id: customer, logged_at: at(28), logged_by: staffId } },
    { op: 'PUT', table: 'write_offs', id: writeOff, data: { amount_centavos: 5000, business_day: '2026-12-01', customer_id: customer, logged_at: at(29), logged_by: staffId } },
  ]
  return { product, customer, walkIn, walkInUtang, expense, deliveryCount, utang, payment, writeOff, uploads }
}

/** The tables of the entries that the Log book version logs, with the id of each in one queue. */
const entriesOf = (phone: ReturnType<typeof loggedInLogBook>) =>
  [
    ['orders', phone.walkIn],
    ['orders', phone.walkInUtang],
    ['expenses', phone.expense],
    ['delivery_counts', phone.deliveryCount],
    ['utangs', phone.utang],
    ['utang_payments', phone.payment],
    ['write_offs', phone.writeOff],
  ] as const

describe('A phone on the Log book version of 2026-12-17', () => {
  it('uploads everything it can log, and the server keeps it', async () => {
    const mara = await newStaffMember('Mara')
    const phone = loggedInLogBook(mara.id)

    expect(await refused(mara, phone.uploads)).toEqual([])

    const { data: customer } = await mara.client.from('customers').select('name, address').eq('id', phone.customer).single()
    expect(customer).toEqual({ name: 'Ana Reyes', address: '' })
    const { data: orders } = await mara.client.from('orders').select('id, customer_id, is_utang, total_centavos').eq('product_id', phone.product).order('logged_at')
    expect(orders).toEqual([
      { id: phone.walkIn, customer_id: null, is_utang: false, total_centavos: 4000 },
      { id: phone.walkInUtang, customer_id: phone.customer, is_utang: true, total_centavos: 8000 },
    ])
    const { data: expense } = await mara.client.from('expenses').select('business_day, amount_centavos').eq('id', phone.expense).single()
    expect(expense).toEqual({ business_day: '2026-11-30', amount_centavos: 70000 })
    const { data: count } = await mara.client.from('delivery_counts').select('business_day, units, total_centavos').eq('id', phone.deliveryCount).single()
    expect(count).toEqual({ business_day: '2026-11-30', units: 110, total_centavos: 220000 })
    const { data: utang } = await mara.client.from('utangs').select('business_day, units, total_centavos').eq('id', phone.utang).single()
    expect(utang).toEqual({ business_day: '2026-11-30', units: 10, total_centavos: 20000 })
    const { data: payment } = await mara.client.from('utang_payments').select('business_day, amount_centavos').eq('id', phone.payment).single()
    expect(payment).toEqual({ business_day: '2026-11-30', amount_centavos: 10000 })
    const { data: writeOff } = await mara.client.from('write_offs').select('business_day, amount_centavos').eq('id', phone.writeOff).single()
    expect(writeOff).toEqual({ business_day: '2026-12-01', amount_centavos: 5000 })
  })

  it('uploads a Delete of each kind of entry, of the Customer and the Product, and entries that join a Delete with the tap on OK', async () => {
    const mara = await newStaffMember('Mara')
    const phone = loggedInLogBook(mara.id)
    await refused(mara, phone.uploads)
    const lateOf = (id: string) => ({ ...phone.uploads.find((u) => u.id === id)!, id: randomUUID() })
    const late = [lateOf(phone.deliveryCount), lateOf(phone.utang), lateOf(phone.payment), lateOf(phone.writeOff)]

    const problems = await refused(mara, [
      ...entriesOf(phone).map(([table, id], i) => deleteOf(mara.id, table, id, 30 + i)),
      deleteOf(mara.id, 'customers', phone.customer, 40),
      deleteOf(mara.id, 'products', phone.product, 41),
      ...late,
      ...late.map((u, i): Upload => ({ op: 'PATCH', table: 'order_notices', id: u.id, data: { dismissed_at: at(42 + i) } })),
    ])

    expect(problems).toEqual([])
    // Each entry keeps the time of its own Delete, from before the Delete of its Customer or Product.
    for (const [i, [table, id]] of entriesOf(phone).entries()) {
      const { data } = await mara.client.from(table).select('deleted_at').eq('id', id).single()
      expect({ table, deletedAt: Date.parse(data!.deleted_at) }).toEqual({ table, deletedAt: Date.parse(at(30 + i)) })
    }
    for (const { table, id } of late) {
      const { data } = await mara.client.from(table).select('deleted_with').eq('id', id).single()
      expect([phone.customer, phone.product]).toContain(data!.deleted_with)
    }
    const { data: notices } = await mara.client.from('order_notices').select('id, dismissed_at').in('id', late.map((u) => u.id))
    expect(notices).toHaveLength(late.length)
    expect(notices!.every((n) => n.dismissed_at !== null)).toBe(true)
  })

  it('can send each upload two times, as after a lost answer', async () => {
    const mara = await newStaffMember('Mara')
    const phone = loggedInLogBook(mara.id)
    const queue = [
      ...phone.uploads,
      ...entriesOf(phone).map(([table, id], i) => deleteOf(mara.id, table, id, 30 + i)),
      deleteOf(mara.id, 'customers', phone.customer, 40),
      deleteOf(mara.id, 'products', phone.product, 41),
    ]

    expect(await refused(mara, queue.flatMap((u) => [u, u]))).toEqual([])
  })
})
