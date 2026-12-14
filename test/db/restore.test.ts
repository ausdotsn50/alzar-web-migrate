import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { readDeletedWith, restoreWith } from '../../src/backend/server'
import { RestoreRefused } from '../../src/data/deleted'
import { newStaffMember, signedOut, type TestStaff } from './helpers'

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
