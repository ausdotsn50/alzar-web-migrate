import { randomInt, randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { readChangeLogWith } from '../../src/backend/server'
import { newStaffMember, signedOut, type TestStaff } from './helpers'

// Ticket #32: the Change log. Triggers write one line for each create, edit, Delete, and Restore, with the phone time
// of the change. Every change gets a normal line, a change that lost included (ticket #9, item 4).

const CREATED = '2026-12-14T00:00:00.000Z'

async function newProduct(staff: TestStaff, name = 'Round gallon refill'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({
    id,
    name,
    base_price_centavos: 2500,
    created_at: CREATED,
    last_changed_at: CREATED,
    name_changed_at: CREATED,
    base_price_centavos_changed_at: CREATED,
  })
  if (error) throw error
  return id
}

async function newOrder(staff: TestStaff, productId: string, loggedAt = '2026-12-14T01:00:00.000Z'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('orders').insert({
    id,
    product_id: productId,
    type: 'walk-in',
    quantity: 3,
    unit_price_centavos: 2500,
    delivery_fee_centavos: 0,
    total_centavos: 7500,
    logged_at: loggedAt,
  })
  if (error) throw error
  return id
}

/** The lines of one record, oldest phone time first, with only the parts a test checks. */
async function linesOf(staff: TestStaff, recordId: string) {
  const { data, error } = await staff.client
    .from('change_log')
    .select('changed_at, staff_name, record_kind, record_name, action, field, old_value, new_value, orders_count')
    .eq('record_id', recordId)
    .order('changed_at')
    .order('id')
  if (error) throw error
  return data
}

describe('Change log lines', () => {
  it('writes a line for the create, each edited field, and the Delete of a Product, with the phone time and the Staff member', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)
    await newOrder(mara, id)
    await newOrder(mara, id)

    const edited = '2026-12-14T02:00:00.000Z'
    await ben.client
      .from('products')
      .update({ name: 'Round refill', name_changed_at: edited, base_price_centavos: 2800, base_price_centavos_changed_at: edited, last_changed_at: edited })
      .eq('id', id)
    await ben.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', id)

    expect(await linesOf(mara, id)).toEqual([
      { changed_at: '2026-12-14T00:00:00+00:00', staff_name: 'Mara', record_kind: 'product', record_name: 'Round gallon refill', action: 'create', field: null, old_value: null, new_value: null, orders_count: null },
      { changed_at: '2026-12-14T02:00:00+00:00', staff_name: 'Ben', record_kind: 'product', record_name: 'Round refill', action: 'edit', field: 'name', old_value: 'Round gallon refill', new_value: 'Round refill', orders_count: null },
      { changed_at: '2026-12-14T02:00:00+00:00', staff_name: 'Ben', record_kind: 'product', record_name: 'Round refill', action: 'edit', field: 'base_price_centavos', old_value: '2500', new_value: '2800', orders_count: null },
      { changed_at: '2026-12-14T03:00:00+00:00', staff_name: 'Ben', record_kind: 'product', record_name: 'Round refill', action: 'delete', field: null, old_value: null, new_value: null, orders_count: 2 },
    ])
  })

  it('keeps the server time of arrival beside the phone time', async () => {
    const mara = await newStaffMember('Mara')
    const before = Date.now()
    const id = await newProduct(mara)

    const { data } = await mara.client.from('change_log').select('changed_at, arrived_at').eq('record_id', id).single()
    expect(data!.changed_at).toBe('2026-12-14T00:00:00+00:00')
    expect(Date.parse(data!.arrived_at)).toBeGreaterThanOrEqual(before - 5_000)
  })

  it('gives a change that lost its own line at its phone time, so the newest line matches the current value', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)

    // Ben sets ₱28 at 10:00. Mara set ₱30 at 9:00 offline, and it arrives later.
    await ben.client.from('products').update({ base_price_centavos: 2800, base_price_centavos_changed_at: '2026-12-14T02:00:00.000Z', last_changed_at: '2026-12-14T02:00:00.000Z' }).eq('id', id)
    await mara.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: '2026-12-14T01:00:00.000Z', last_changed_at: '2026-12-14T01:00:00.000Z' }).eq('id', id)

    const edits = (await linesOf(mara, id)).filter((l) => l.action === 'edit')
    expect(edits.map((l) => [l.changed_at, l.staff_name, l.old_value, l.new_value])).toEqual([
      ['2026-12-14T01:00:00+00:00', 'Mara', '2500', '3000'],
      ['2026-12-14T02:00:00+00:00', 'Ben', '2500', '2800'],
    ])
  })

  it('writes no edit line for a create that the phone sends again', async () => {
    const mara = await newStaffMember('Mara')
    const id = await newProduct(mara)
    await mara.client.from('products').update({ base_price_centavos: 2800, base_price_centavos_changed_at: '2026-12-14T02:00:00.000Z', last_changed_at: '2026-12-14T02:00:00.000Z' }).eq('id', id)

    await mara.client.from('products').upsert({
      id,
      name: 'Round gallon refill',
      base_price_centavos: 2500,
      created_at: CREATED,
      last_changed_at: CREATED,
      name_changed_at: CREATED,
      base_price_centavos_changed_at: CREATED,
    })

    expect((await linesOf(mara, id)).map((l) => l.action)).toEqual(['create', 'edit'])
  })

  // Ticket #96: the page shows "No address before" for a line whose old address is empty text.
  it('writes the first address of a Customer saved with none as a change from empty text', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = randomUUID()
    await mara.client.from('customers').insert({ id: customerId, name: 'Ana Reyes', address: '', created_at: CREATED, last_changed_at: CREATED, name_changed_at: CREATED, address_changed_at: CREATED })
    await mara.client.from('customers').update({ address: 'Purok 4', address_changed_at: '2026-12-14T02:00:00.000Z', last_changed_at: '2026-12-14T02:00:00.000Z' }).eq('id', customerId)

    expect((await linesOf(mara, customerId)).map((l) => [l.action, l.field, l.old_value, l.new_value])).toEqual([
      ['create', null, null, null],
      ['edit', 'address', '', 'Purok 4'],
    ])
  })

  it('writes lines for a Customer, an Order logged and deleted alone, an Expense, and the Delivery fee', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = randomUUID()
    await mara.client.from('customers').insert({ id: customerId, name: 'Ana Reyes', address: 'Purok 4', created_at: CREATED, last_changed_at: CREATED, name_changed_at: CREATED, address_changed_at: CREATED })
    await mara.client.from('customers').update({ address: 'Purok 5', address_changed_at: '2026-12-14T02:00:00.000Z', last_changed_at: '2026-12-14T02:00:00.000Z' }).eq('id', customerId)
    const orderId = await newOrder(mara, await newProduct(mara))
    await mara.client.from('orders').update({ deleted_at: '2026-12-14T01:30:00.000Z' }).eq('id', orderId)
    const expenseId = randomUUID()
    await mara.client.from('expenses').insert({ id: expenseId, title: 'Electricity', amount_centavos: 15000, logged_at: '2026-12-14T01:40:00.000Z' })
    const { data: fee } = await mara.client.from('station_settings').select('delivery_fee_centavos, delivery_fee_centavos_changed_at').single()
    const feeTime = new Date(Math.max(Date.parse(fee!.delivery_fee_centavos_changed_at) + 1000, Date.now())).toISOString()
    await mara.client.from('station_settings').update({ delivery_fee_centavos: fee!.delivery_fee_centavos + 100, delivery_fee_centavos_changed_at: feeTime, last_changed_at: feeTime }).eq('id', 'station')

    expect((await linesOf(mara, customerId)).map((l) => [l.action, l.field, l.old_value, l.new_value])).toEqual([
      ['create', null, null, null],
      ['edit', 'address', 'Purok 4', 'Purok 5'],
    ])
    expect((await linesOf(mara, orderId)).map((l) => [l.record_name, l.action, l.new_value])).toEqual([
      ['3 × Round gallon refill', 'create', '7500'],
      ['3 × Round gallon refill', 'delete', '7500'],
    ])
    expect((await linesOf(mara, expenseId)).map((l) => [l.record_name, l.action, l.new_value])).toEqual([['Electricity', 'create', '15000']])
    const feeLines = await linesOf(mara, 'station')
    expect(feeLines.at(-1)).toMatchObject({
      record_kind: 'fee',
      record_name: 'Delivery fee',
      action: 'edit',
      staff_name: 'Mara',
      old_value: String(fee!.delivery_fee_centavos),
      new_value: String(fee!.delivery_fee_centavos + 100),
    })
  })

  it('gives an Order that went with a Delete no line of its own: the Delete counts it', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const orderId = await newOrder(mara, productId)

    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', productId)

    expect((await linesOf(mara, orderId)).map((l) => l.action)).toEqual(['create'])
    expect((await linesOf(mara, productId)).at(-1)).toMatchObject({ action: 'delete', orders_count: 1 })
  })

  it('names the Customer and marks the line of a walk-in Utang, when it is logged and when it is deleted (#99)', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const customerId = randomUUID()
    await mara.client.from('customers').insert({ id: customerId, name: 'Ana Reyes', created_at: CREATED, last_changed_at: CREATED, name_changed_at: CREATED, address_changed_at: CREATED })
    const order = { product_id: productId, customer_id: customerId, type: 'walk-in', quantity: 3, unit_price_centavos: 2500, delivery_fee_centavos: 0, total_centavos: 7500 }
    const utangId = randomUUID()
    const paidId = randomUUID()
    const noCustomerId = await newOrder(mara, productId)
    // One upload at a time, as a phone sends them. A bulk insert would fill the missing mark of the paid one with null.
    for (const row of [
      { ...order, id: utangId, is_utang: true, logged_at: '2026-12-14T01:00:00.000Z' },
      { ...order, id: paidId, logged_at: '2026-12-14T01:10:00.000Z' },
    ]) {
      expect((await mara.client.from('orders').insert(row)).error).toBeNull()
    }
    await mara.client.from('orders').update({ deleted_at: '2026-12-14T01:30:00.000Z' }).eq('id', utangId)

    const marks = async (id: string) =>
      (await mara.client.from('change_log').select('action, record_name, customer_name, is_utang').eq('record_id', id).order('changed_at')).data
    expect(await marks(utangId)).toEqual([
      { action: 'create', record_name: '3 × Round gallon refill', customer_name: 'Ana Reyes', is_utang: true },
      { action: 'delete', record_name: '3 × Round gallon refill', customer_name: 'Ana Reyes', is_utang: true },
    ])
    expect(await marks(paidId)).toEqual([{ action: 'create', record_name: '3 × Round gallon refill', customer_name: 'Ana Reyes', is_utang: false }])
    expect(await marks(noCustomerId)).toEqual([{ action: 'create', record_name: '3 × Round gallon refill', customer_name: null, is_utang: false }])
    expect(await marks(productId)).toEqual([{ action: 'create', record_name: 'Round gallon refill', customer_name: null, is_utang: false }])
  })

  it('names the Business day of an Expense in its lines when it is not the day of the change (#97)', async () => {
    const mara = await newStaffMember('Mara')
    const read = readChangeLogWith(mara.client)
    // A year of its own, so the reader finds only these lines. Logged at 9:40 AM on Dec 14 in Manila: one for the page
    // of Dec 12, one for the page of that day.
    const year = 2200 + randomInt(700)
    const late = randomUUID()
    const sameDay = randomUUID()
    const loggedAt = `${year}-12-14T01:40:00.000Z`
    await mara.client.from('expenses').insert({ id: late, title: 'Pay', amount_centavos: 50000, business_day: `${year}-12-12`, logged_at: loggedAt })
    await mara.client.from('expenses').insert({ id: sameDay, title: 'Ice', amount_centavos: 2000, business_day: `${year}-12-14`, logged_at: loggedAt })
    await mara.client.from('expenses').update({ deleted_at: new Date().toISOString() }).eq('id', late)
    expect((await mara.client.rpc('restore_deleted', { kind: 'expense', item_id: late })).error).toBeNull()

    const { data } = await mara.client.from('change_log').select('record_id, action, business_day').in('record_id', [late, sameDay]).order('id')
    expect(data).toEqual([
      { record_id: late, action: 'create', business_day: `${year}-12-12` },
      { record_id: sameDay, action: 'create', business_day: null },
      { record_id: late, action: 'delete', business_day: `${year}-12-12` },
      { record_id: late, action: 'restore', business_day: `${year}-12-12` },
    ])
    // The reader of the app gets the day too.
    const lines = await read({ kind: 'expense', after: { changed_at: `${year}-12-15T00:00:00.000Z`, id: 0 }, limit: 2 })
    expect(lines.map((l) => [l.record_name, l.business_day])).toEqual([
      ['Ice', null],
      ['Pay', `${year}-12-12`],
    ])
  })

  it('lets a signed-in Staff member only read the Change log', async () => {
    const mara = await newStaffMember('Mara')
    const id = await newProduct(mara)

    expect((await mara.client.from('change_log').insert({ changed_at: CREATED, record_kind: 'product', record_id: id, record_name: 'X', action: 'create' })).error).not.toBeNull()
    await mara.client.from('change_log').update({ record_name: 'X' }).eq('record_id', id)
    await mara.client.from('change_log').delete().eq('record_id', id)
    expect((await linesOf(mara, id)).map((l) => l.record_name)).toEqual(['Round gallon refill'])
    expect((await signedOut().from('change_log').select('id')).data ?? []).toEqual([])
  })
})

describe('Change log reader', () => {
  // Lines far in the future, in a window of their own, so lines from other tests do not fall among them. The reader
  // starts after the end of the window.
  async function window(staff: TestStaff, count: number) {
    const start = Date.UTC(2200 + randomInt(700), randomInt(12), 1)
    const ids: string[] = []
    // Two Expenses share each minute, so lines with the same phone time meet at a page break.
    for (let i = 0; i < count; i++) {
      const id = randomUUID()
      const { error } = await staff.client.from('expenses').insert({ id, title: `Item ${i}`, amount_centavos: 100, logged_at: new Date(start + Math.floor(i / 2) * 60_000).toISOString() })
      if (error) throw error
      ids.push(id)
    }
    const end = { changed_at: new Date(start + 86_400_000).toISOString(), id: 0 }
    return { start, end, ids }
  }

  it('reads pages of 50, newest phone time first and the newest line first at the same time, with no line twice', async () => {
    const mara = await newStaffMember('Mara')
    const read = readChangeLogWith(mara.client)
    const { end } = await window(mara, 55)

    const first = await read({ kind: 'all', after: end, limit: 50 })
    expect(first.map((l) => l.record_name)).toEqual(Array.from({ length: 50 }, (_, i) => `Item ${54 - i}`))

    const last = first[first.length - 1]
    const second = await read({ kind: 'all', after: { changed_at: last.changed_at, id: last.id }, limit: 50 })
    expect(second.slice(0, 5).map((l) => l.record_name)).toEqual(['Item 4', 'Item 3', 'Item 2', 'Item 1', 'Item 0'])
  })

  it('reads one kind when asked: Products, Customers, Orders, Expenses, and the Fee', async () => {
    const mara = await newStaffMember('Mara')
    const read = readChangeLogWith(mara.client)
    const { start, end } = await window(mara, 2)
    const at = new Date(start + 60_000 * 30).toISOString()
    const productId = randomUUID()
    await mara.client.from('products').insert({ id: productId, name: 'Future refill', base_price_centavos: 2500, created_at: at, last_changed_at: at, name_changed_at: at, base_price_centavos_changed_at: at })
    await mara.client.from('customers').insert({ id: randomUUID(), name: 'Future customer', address: 'Purok 4', created_at: at, last_changed_at: at, name_changed_at: at, address_changed_at: at })
    await newOrder(mara, productId, at)

    const first = async (kind: 'product' | 'customer' | 'order') => (await read({ kind, after: end, limit: 50 }))[0]
    expect(await first('product')).toMatchObject({ record_kind: 'product', record_name: 'Future refill' })
    expect(await first('customer')).toMatchObject({ record_kind: 'customer', record_name: 'Future customer' })
    expect(await first('order')).toMatchObject({ record_kind: 'order', record_name: '3 × Future refill' })
    expect((await read({ kind: 'expense', after: end, limit: 2 })).map((l) => l.record_name)).toEqual(['Item 1', 'Item 0'])
    for (const kind of ['product', 'customer', 'order', 'expense'] as const) {
      expect((await read({ kind, after: end, limit: 50 })).every((l) => l.record_kind === kind)).toBe(true)
    }

    // The Delivery fee is one shared setting, so its lines are read without the window.
    const fee = await read({ kind: 'fee', limit: 50 })
    expect(fee.every((l) => l.record_kind === 'fee' && l.record_name === 'Delivery fee')).toBe(true)
  })
})
