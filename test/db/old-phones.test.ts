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
