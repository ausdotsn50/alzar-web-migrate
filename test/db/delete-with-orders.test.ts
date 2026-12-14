import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, type TestStaff } from './helpers'

// Ticket #29: a Delete of a Customer or a Product takes its Orders with it.

async function newProduct(staff: TestStaff): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name: 'Round gallon refill', base_price_centavos: 2800 })
  if (error) throw error
  return id
}

async function newCustomer(staff: TestStaff): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('customers').insert({ id, name: 'Ana Reyes', address: 'Purok 4' })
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
    logged_at: '2026-12-14T01:00:00.000Z',
  })
  if (error) throw error
  return id
}

const DELETE_TIME = '2026-12-14T03:00:00.000Z'

async function ordersOf(staff: TestStaff, ids: string[]) {
  const { data, error } = await staff.client.from('orders').select('id, deleted_at, deleted_by, deleted_with').in('id', ids)
  if (error) throw error
  return Object.fromEntries(data.map((o) => [o.id, o]))
}

describe('Delete a Product or a Customer with its Orders', () => {
  it('deletes each Order of a deleted Product, with the same time and "deleted by", and records the Delete it went with', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    const first = await logOrder(mara, productId)
    const second = await logOrder(ben, productId)

    const { error } = await ben.client.from('products').update({ deleted_at: DELETE_TIME, deleted_by: ben.id }).eq('id', productId)
    expect(error).toBeNull()

    const orders = await ordersOf(mara, [first, second])
    for (const id of [first, second]) {
      expect(orders[id]).toEqual({ id, deleted_at: '2026-12-14T03:00:00+00:00', deleted_by: ben.id, deleted_with: productId })
    }
  })

  it('deletes each Order of a deleted Customer, and leaves the other Orders of the same Product', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const customerId = await newCustomer(mara)
    const delivery = await logOrder(mara, productId, customerId)
    const walkIn = await logOrder(mara, productId)

    await mara.client.from('customers').update({ deleted_at: DELETE_TIME, deleted_by: mara.id }).eq('id', customerId)

    const orders = await ordersOf(mara, [delivery, walkIn])
    expect(orders[delivery]).toMatchObject({ deleted_at: '2026-12-14T03:00:00+00:00', deleted_with: customerId })
    expect(orders[walkIn]).toMatchObject({ deleted_at: null, deleted_with: null })
  })

  it('leaves an Order deleted on its own before with its own Delete', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    const deletedBefore = await logOrder(mara, productId)
    await mara.client.from('orders').update({ deleted_at: '2026-12-14T02:00:00.000Z' }).eq('id', deletedBefore)

    await ben.client.from('products').update({ deleted_at: DELETE_TIME }).eq('id', productId)

    expect((await ordersOf(mara, [deletedBefore]))[deletedBefore]).toEqual({
      id: deletedBefore,
      deleted_at: '2026-12-14T02:00:00+00:00',
      deleted_by: mara.id,
      deleted_with: null,
    })
  })

  it('accepts an edit to a deleted Product and keeps it on the hidden record, and the Delete still wins', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    await mara.client.from('products').update({ deleted_at: DELETE_TIME }).eq('id', productId)

    // Ben's phone was offline, did not see the Delete, and changed the price.
    const later = new Date(Date.now() + 60_000).toISOString()
    const { error } = await ben.client
      .from('products')
      .update({ base_price_centavos: 3000, base_price_centavos_changed_at: later, last_changed_at: later })
      .eq('id', productId)
    expect(error).toBeNull()

    const { data } = await mara.client.from('products').select('base_price_centavos, deleted_at, deleted_by').eq('id', productId).single()
    expect(data).toEqual({ base_price_centavos: 3000, deleted_at: '2026-12-14T03:00:00+00:00', deleted_by: mara.id })
  })

  it('accepts an edit to a deleted Customer and keeps it on the hidden record, and the Delete still wins', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const customerId = await newCustomer(mara)
    await mara.client.from('customers').update({ deleted_at: DELETE_TIME }).eq('id', customerId)

    const later = new Date(Date.now() + 60_000).toISOString()
    const { error } = await ben.client.from('customers').update({ address: 'Purok 5', address_changed_at: later, last_changed_at: later }).eq('id', customerId)
    expect(error).toBeNull()

    const { data } = await mara.client.from('customers').select('address, deleted_at').eq('id', customerId).single()
    expect(data).toEqual({ address: 'Purok 5', deleted_at: '2026-12-14T03:00:00+00:00' })
  })

  it('keeps the first Delete when another phone deletes the same Customer later, and does not bring it back on a write', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const customerId = await newCustomer(mara)
    await mara.client.from('customers').update({ deleted_at: DELETE_TIME }).eq('id', customerId)

    const second = await ben.client.from('customers').update({ deleted_at: '2026-12-14T04:00:00.000Z' }).eq('id', customerId)
    const back = await ben.client.from('customers').update({ deleted_at: null }).eq('id', customerId)
    expect(second.error).toBeNull()
    expect(back.error).toBeNull()

    const { data } = await mara.client.from('customers').select('deleted_at, deleted_by').eq('id', customerId).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T03:00:00+00:00', deleted_by: mara.id })
  })
})
