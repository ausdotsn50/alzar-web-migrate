import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { readChangeLogWith, readDeletedWith, restoreWith } from '../../src/backend/server'
import type { ChangeFilter } from '../../src/data/changeLog'
import { RestoreRefused, type DeletedItem } from '../../src/data/deleted'
import { asOwner, newStaffMember, signedOut, type TestStaff } from './helpers'

// Ticket #33: Restore. A Restore brings back the item and only the Orders that its own Delete took. One Order cannot
// come back while its Customer or Product is still deleted (ticket #6, rule 2). It works within 30 days of the Delete.

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()

async function newProduct(staff: TestStaff, name = 'Round gallon refill'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name, base_price_centavos: 2800 })
  if (error) throw error
  return id
}

async function newCustomer(staff: TestStaff, name = 'Ana Reyes'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('customers').insert({ id, name, address: 'Purok 4' })
  if (error) throw error
  return id
}

/** Logs an Order of 1 × ₱28.00, a Delivery order (+ ₱5.00) when it has a Customer. */
async function logOrder(staff: TestStaff, productId: string, customerId: string | null = null): Promise<string> {
  const id = randomUUID()
  const fee = customerId ? 500 : 0
  const { error } = await staff.client.from('orders').insert({
    id,
    product_id: productId,
    customer_id: customerId,
    type: customerId ? 'delivery' : 'walk-in',
    quantity: 1,
    unit_price_centavos: 2800,
    delivery_fee_centavos: fee,
    total_centavos: 2800 + fee,
    logged_at: minutesAgo(120),
  })
  if (error) throw error
  return id
}

async function deleteRecord(staff: TestStaff, table: string, id: string, at = minutesAgo(30)) {
  const { error } = await staff.client.from(table).update({ deleted_at: at }).eq('id', id)
  if (error) throw error
}

async function live(staff: TestStaff, table: string, ids: string[]): Promise<Record<string, boolean>> {
  const { data, error } = await staff.client.from(table).select('id, deleted_at').in('id', ids)
  if (error) throw error
  return Object.fromEntries(data.map((r) => [r.id, r.deleted_at === null]))
}

describe('Restore', () => {
  it('brings back a Product and only the Orders its own Delete took', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    const deletedBefore = await logOrder(mara, productId)
    const taken = [await logOrder(mara, productId), await logOrder(mara, productId)]
    await deleteRecord(mara, 'orders', deletedBefore, minutesAgo(60))
    await deleteRecord(mara, 'products', productId)

    expect(await restoreWith(ben.client)({ kind: 'product', id: productId })).toBe(2)

    expect(await live(ben, 'products', [productId])).toEqual({ [productId]: true })
    expect(await live(ben, 'orders', [deletedBefore, ...taken])).toEqual({ [deletedBefore]: false, [taken[0]]: true, [taken[1]]: true })
    const { data } = await ben.client.from('orders').select('deleted_by, deleted_with').in('id', taken)
    expect(data).toEqual([
      { deleted_by: null, deleted_with: null },
      { deleted_by: null, deleted_with: null },
    ])
  })

  it('moves an Order whose Customer is still deleted to that Delete, and the Customer brings it back', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const customerId = await newCustomer(mara)
    const order = await logOrder(mara, productId, customerId)
    await deleteRecord(mara, 'products', productId, minutesAgo(40))
    await deleteRecord(mara, 'customers', customerId, minutesAgo(30))

    expect(await restoreWith(mara.client)({ kind: 'product', id: productId })).toBe(0)
    const { data } = await mara.client.from('orders').select('deleted_with').eq('id', order).single()
    expect(data).toEqual({ deleted_with: customerId })

    expect(await restoreWith(mara.client)({ kind: 'customer', id: customerId })).toBe(1)
    expect(await live(mara, 'orders', [order])).toEqual({ [order]: true })
  })

  it('brings back an Order that joined the Delete when it arrived from an offline phone', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = await newCustomer(mara)
    await deleteRecord(mara, 'customers', customerId)
    const late = await logOrder(mara, await newProduct(mara), customerId)
    expect(await live(mara, 'orders', [late])).toEqual({ [late]: false })

    expect(await restoreWith(mara.client)({ kind: 'customer', id: customerId })).toBe(1)
    expect(await live(mara, 'orders', [late])).toEqual({ [late]: true })
  })

  it('keeps an Order deleted on its own before its Product, when that Delete arrives after the Product\'s', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    const order = await logOrder(mara, productId)
    await deleteRecord(ben, 'products', productId, minutesAgo(30))
    // Mara deleted the Order offline 20 minutes before Ben deleted the Product. Her upload arrives now.
    await deleteRecord(mara, 'orders', order, minutesAgo(50))

    const { data } = await mara.client.from('orders').select('deleted_by, deleted_with').eq('id', order).single()
    expect(data).toEqual({ deleted_by: mara.id, deleted_with: null })
    expect(await restoreWith(mara.client)({ kind: 'product', id: productId })).toBe(0)
    expect(await live(mara, 'orders', [order])).toEqual({ [order]: false })
  })

  it('refuses one Order while its Product or Customer is still deleted, and says which', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara, 'Ice tube')
    const order = await logOrder(mara, productId)
    await deleteRecord(mara, 'orders', order, minutesAgo(60))
    await deleteRecord(mara, 'products', productId)

    const restore = restoreWith(mara.client)
    await expect(restore({ kind: 'order', id: order })).rejects.toEqual(new RestoreRefused('Restore the product Ice tube first. An order cannot come back while its product is deleted.'))

    await restore({ kind: 'product', id: productId })
    expect(await restore({ kind: 'order', id: order })).toBe(0)
    expect(await live(mara, 'orders', [order])).toEqual({ [order]: true })
  })

  it('brings back an Expense', async () => {
    const mara = await newStaffMember('Mara')
    const id = randomUUID()
    await mara.client.from('expenses').insert({ id, title: 'Snacks', amount_centavos: 6000, logged_at: minutesAgo(90) })
    await deleteRecord(mara, 'expenses', id)

    await restoreWith(mara.client)({ kind: 'expense', id })
    expect(await live(mara, 'expenses', [id])).toEqual({ [id]: true })
  })

  it('refuses an item deleted more than 30 days ago, one that is not deleted, and a signed-out caller', async () => {
    const mara = await newStaffMember('Mara')
    const old = await newProduct(mara)
    await deleteRecord(mara, 'products', old, new Date(Date.now() - 31 * 86_400_000).toISOString())
    const restore = restoreWith(mara.client)

    await expect(restore({ kind: 'product', id: old })).rejects.toBeInstanceOf(RestoreRefused)
    await expect(restore({ kind: 'product', id: await newProduct(mara) })).rejects.toBeInstanceOf(RestoreRefused)
    expect((await signedOut().rpc('restore_deleted', { kind: 'product', item_id: old })).error).not.toBeNull()
  })

  it('still lets no phone write bring an item back', async () => {
    const mara = await newStaffMember('Mara')
    const id = await newProduct(mara)
    await deleteRecord(mara, 'products', id)

    await mara.client.from('products').update({ deleted_at: null }).eq('id', id)
    expect(await live(mara, 'products', [id])).toEqual({ [id]: false })
  })

  it('writes a Restore line in the Change log, with the Staff member and the Orders that came back', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const customerId = await newCustomer(mara, 'Carlo Mendoza')
    await logOrder(mara, await newProduct(mara), customerId)
    await deleteRecord(mara, 'customers', customerId)

    await restoreWith(ben.client)({ kind: 'customer', id: customerId })

    const { data } = await ben.client.from('change_log').select('staff_name, record_name, action, orders_count').eq('record_id', customerId).eq('action', 'restore')
    expect(data).toEqual([{ staff_name: 'Ben', record_name: 'Carlo Mendoza', action: 'restore', orders_count: 1 }])
  })
})

describe('Deleted items list', () => {
  it('lists Products and Customers with the Orders a Restore brings back, Orders deleted alone, and Expenses', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara, `Product ${randomUUID()}`)
    const customerId = await newCustomer(mara, `Customer ${randomUUID()}`)
    const alone = await logOrder(mara, productId)
    const taken = await logOrder(mara, productId)
    await logOrder(mara, productId, customerId)
    const expenseId = randomUUID()
    await mara.client.from('expenses').insert({ id: expenseId, title: 'Snacks', amount_centavos: 6000, logged_at: minutesAgo(90) })
    await deleteRecord(mara, 'orders', alone, minutesAgo(50))
    await deleteRecord(mara, 'products', productId, minutesAgo(40))
    await deleteRecord(mara, 'customers', customerId, minutesAgo(30))
    await deleteRecord(mara, 'expenses', expenseId, minutesAgo(20))

    const mine = new Set([productId, customerId, alone, taken, expenseId])
    const items = (await readDeletedWith(mara.client)()).filter((i) => mine.has(i.id))
    expect(items.map((i) => [i.kind, i.amount_centavos, i.orders_count, i.deleted_by_name])).toEqual([
      ['expense', 6000, null, 'Mara'],
      // The Customer's Order went with the Product's Delete, and needs the Product back first.
      ['customer', 0, 0, 'Mara'],
      // The Product brings back its walk-in Order. Its delivery Order stays with the deleted Customer.
      ['product', 2800, 1, 'Mara'],
      ['order', 2800, null, 'Mara'],
    ])
  })
})

// Ticket #102: a Delivery count, an Utang, an Utang payment, or a Write-off that staff deleted on its own shows in
// Deleted items for 30 days, and a Restore brings it back. The names are made up.

type EntryKind = 'delivery_count' | 'utang' | 'utang_payment' | 'write_off'

/** Logs one entry of this kind for Dec 1, as the phone uploads it: 5 units at ₱15.00 + ₱5.00, or ₱60.00. */
async function logEntry(staff: TestStaff, kind: EntryKind, { productId, customerId }: { productId: string; customerId: string }): Promise<string> {
  const id = randomUUID()
  const common = { id, business_day: '2026-12-01', logged_at: '2026-12-01T03:00:00.000Z' }
  const units = { product_id: productId, units: 5, unit_price_centavos: 1500, delivery_fee_centavos: 500, total_centavos: 10000 }
  const row: Record<string, unknown> =
    kind === 'delivery_count'
      ? { ...common, ...units }
      : kind === 'utang'
        ? { ...common, ...units, customer_id: customerId }
        : { ...common, customer_id: customerId, amount_centavos: 6000 }
  const { error } = await staff.client.from(`${kind}s`).insert(row)
  if (error) throw error
  return id
}

/** A Product and a Customer with names of their own, so the lists and the Change log find only this test's entries. */
async function productAndCustomer(staff: TestStaff) {
  const productName = `Round ${randomUUID().slice(0, 8)}`
  const customerName = `Customer ${randomUUID().slice(0, 8)}`
  return { productName, customerName, productId: await newProduct(staff, productName), customerId: await newCustomer(staff, customerName) }
}

const ENTRIES = [
  { kind: 'delivery_count', filter: 'delivery_count', name: (p: string) => `5 × ${p}`, amount: 10000, withCustomer: false },
  { kind: 'utang', filter: 'utang', name: (p: string) => `5 × ${p}`, amount: 10000, withCustomer: true },
  { kind: 'utang_payment', filter: 'utang', name: () => 'Utang payment', amount: 6000, withCustomer: true },
  { kind: 'write_off', filter: 'utang', name: () => 'Write-off', amount: 6000, withCustomer: true },
] as const satisfies { kind: EntryKind; filter: ChangeFilter; name: (product: string) => string; amount: number; withCustomer: boolean }[]

describe.each(ENTRIES)('Restore of a $kind', ({ kind, filter, name, amount, withCustomer }) => {
  it('lists it with its amount, Customer, Business day, and who deleted it', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const id = await logEntry(mara, kind, both)
    await deleteRecord(mara, `${kind}s`, id)

    const item = (await readDeletedWith(mara.client)()).find((i) => i.id === id)
    expect(item).toEqual({
      kind,
      id,
      name: name(both.productName),
      amount_centavos: amount,
      orders_count: null,
      deleted_at: expect.any(String),
      deleted_by_name: 'Mara',
      customer_name: withCustomer ? both.customerName : null,
      business_day: '2026-12-01',
      delivery_counts_count: null,
      utangs_count: null,
      utang_payments_count: null,
      write_offs_count: null,
    } satisfies Record<keyof DeletedItem, unknown>)
  })

  it('brings it back on its Business day, and writes a Change log line that its filter finds', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const both = await productAndCustomer(mara)
    const id = await logEntry(mara, kind, both)
    await deleteRecord(mara, `${kind}s`, id)

    expect(await restoreWith(ben.client)({ kind, id })).toBe(0)

    const { data } = await ben.client.from(`${kind}s`).select('business_day, deleted_at, deleted_by, deleted_with').eq('id', id).single()
    expect(data).toEqual({ business_day: '2026-12-01', deleted_at: null, deleted_by: null, deleted_with: null })
    expect((await readDeletedWith(ben.client)()).some((i) => i.id === id)).toBe(false)
    // The newest lines of the filter, from a minute ahead, so that the Restore line of now is among them.
    const lines = await readChangeLogWith(ben.client)({ kind: filter, after: { changed_at: new Date(Date.now() + 60_000).toISOString(), id: 0 }, limit: 20 })
    const restored = lines.filter((l) => l.action === 'restore' && l.record_name === name(both.productName) && (l.customer_name ?? null) === (withCustomer ? both.customerName : null))
    expect(restored.map((l) => [l.record_kind, l.staff_name, l.new_value, l.business_day])).toEqual([[kind, 'Ben', String(amount), '2026-12-01']])
  })
})

describe('Restore of an entry of the Log book', () => {
  it('refuses an entry while its Product or Customer is deleted, and says which one to restore first', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const ids = Object.fromEntries(await Promise.all(ENTRIES.map(async ({ kind }) => [kind, await logEntry(mara, kind, both)]))) as Record<EntryKind, string>
    for (const { kind } of ENTRIES) await deleteRecord(mara, `${kind}s`, ids[kind], minutesAgo(60))
    await deleteRecord(mara, 'products', both.productId)
    await deleteRecord(mara, 'customers', both.customerId)
    const restore = restoreWith(mara.client)
    const product = `Restore the product ${both.productName} first.`
    const customer = `Restore the customer ${both.customerName} first.`

    await expect(restore({ kind: 'delivery_count', id: ids.delivery_count })).rejects.toEqual(new RestoreRefused(`${product} A delivery count cannot come back while its product is deleted.`))
    await expect(restore({ kind: 'utang', id: ids.utang })).rejects.toEqual(new RestoreRefused(`${product} An utang cannot come back while its product is deleted.`))
    await expect(restore({ kind: 'utang_payment', id: ids.utang_payment })).rejects.toEqual(new RestoreRefused(`${customer} An utang payment cannot come back while its customer is deleted.`))
    await expect(restore({ kind: 'write_off', id: ids.write_off })).rejects.toEqual(new RestoreRefused(`${customer} A write-off cannot come back while its customer is deleted.`))

    await restore({ kind: 'product', id: both.productId })
    expect(await restore({ kind: 'delivery_count', id: ids.delivery_count })).toBe(0)
    await expect(restore({ kind: 'utang', id: ids.utang })).rejects.toEqual(new RestoreRefused(`${customer} An utang cannot come back while its customer is deleted.`))
    await restore({ kind: 'customer', id: both.customerId })
    for (const kind of ['utang', 'utang_payment', 'write_off'] as const) expect(await restore({ kind, id: ids[kind] })).toBe(0)
    for (const { kind } of ENTRIES) expect(await live(mara, `${kind}s`, [ids[kind]])).toEqual({ [ids[kind]]: true })
  })

  it('refuses an entry that is not deleted, or deleted more than 30 days ago', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const liveOne = await logEntry(mara, 'utang', both)
    const old = await logEntry(mara, 'write_off', both)
    await deleteRecord(mara, 'write_offs', old, new Date(Date.now() - 31 * 86_400_000).toISOString())
    const restore = restoreWith(mara.client)

    await expect(restore({ kind: 'utang', id: liveOne })).rejects.toEqual(new RestoreRefused('This utang is not deleted.'))
    await expect(restore({ kind: 'write_off', id: old })).rejects.toEqual(new RestoreRefused('This write-off was deleted more than 30 days ago.'))
  })

  it('lists an entry that went with the Delete of its Customer with that Customer, not on its own (#103)', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const taken = await logEntry(mara, 'utang_payment', both)
    await deleteRecord(mara, 'customers', both.customerId)
    // Only the server marks an entry as taken by a Delete. The owner's key stands in for that Delete here.
    const { data: customer } = await asOwner().from('customers').select('deleted_at').eq('id', both.customerId).single()
    const { error } = await asOwner().from('utang_payments').update({ deleted_at: customer?.deleted_at, deleted_with: both.customerId }).eq('id', taken)
    if (error) throw error

    const ids = (await readDeletedWith(mara.client)()).map((i) => i.id)
    expect(ids).toContain(both.customerId)
    expect(ids).not.toContain(taken)
  })

  it('keeps the list and the answer of the live version as they were', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const entries = await Promise.all(ENTRIES.map(({ kind }) => logEntry(mara, kind, both)))
    for (const [i, { kind }] of ENTRIES.entries()) await deleteRecord(mara, `${kind}s`, entries[i])
    const expense = randomUUID()
    await mara.client.from('expenses').insert({ id: expense, title: 'Snacks', amount_centavos: 6000, logged_at: minutesAgo(90) })
    await deleteRecord(mara, 'expenses', expense)

    // The live version asks with no argument. It gets only the kinds it knows, with every field it reads.
    const { data, error } = await mara.client.rpc('deleted_items')
    expect(error).toBeNull()
    const mine = (data as Record<string, unknown>[]).filter((i) => i.id === expense || entries.includes(i.id as string))
    expect(mine).toEqual([expect.objectContaining({ kind: 'expense', id: expense, name: 'Snacks', amount_centavos: 6000, orders_count: null, deleted_by_name: 'Mara' })])
    expect(Object.keys(mine[0])).toEqual(expect.arrayContaining(['kind', 'id', 'name', 'amount_centavos', 'orders_count', 'deleted_at', 'deleted_by_name']))

    // The answer to a Restore stays a number.
    expect((await mara.client.rpc('restore_deleted', { kind: 'expense', item_id: expense })).data).toBe(0)
  })
})
