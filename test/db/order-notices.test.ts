import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, type TestStaff } from './helpers'

// Ticket #30: the message for the Staff member whose offline Order joined a Delete when it arrived.

async function newProduct(staff: TestStaff, name = 'Round gallon refill'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name, base_price_centavos: 2800 })
  if (error) throw error
  return id
}

function walkInOrder(productId: string) {
  return {
    id: randomUUID(),
    product_id: productId,
    type: 'walk-in',
    quantity: 2,
    unit_price_centavos: 2800,
    delivery_fee_centavos: 0,
    total_centavos: 5600,
    logged_at: '2026-12-14T01:05:00.000Z',
  }
}

const messageColumns = 'id, staff_id, headline, total_centavos, logged_at, item_kind, item_name, dismissed_at'

describe('The message for an Order that joined a Delete', () => {
  it('keeps a message for the Staff member who logged it, naming the deleted Product, and only they can read it', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', productId)

    const order = walkInOrder(productId)
    await ben.client.from('orders').insert(order)

    const { data } = await ben.client.from('order_notices').select(messageColumns).eq('id', order.id)
    expect(data).toEqual([
      {
        id: order.id,
        staff_id: ben.id,
        headline: '2 × Round gallon refill',
        total_centavos: 5600,
        logged_at: '2026-12-14T01:05:00+00:00',
        item_kind: 'product',
        item_name: 'Round gallon refill',
        dismissed_at: null,
      },
    ])
    expect((await mara.client.from('order_notices').select('id').eq('id', order.id)).data).toEqual([])
  })

  it('names the deleted Customer for a Delivery order', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const customerId = randomUUID()
    await mara.client.from('customers').insert({ id: customerId, name: 'Ana Reyes', address: 'Purok 4' })
    await mara.client.from('customers').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', customerId)

    const order = { ...walkInOrder(productId), customer_id: customerId, type: 'delivery', delivery_fee_centavos: 500, total_centavos: 6600 }
    await mara.client.from('orders').insert(order)

    const { data } = await mara.client.from('order_notices').select('item_kind, item_name').eq('id', order.id)
    expect(data).toEqual([{ item_kind: 'customer', item_name: 'Ana Reyes' }])
  })

  it('keeps no message for an Order that counts, nor for one that a later Delete took, and one message for an upload sent twice', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const live = await newProduct(mara)
    const counted = walkInOrder(live)
    await ben.client.from('orders').insert(counted)
    // A later Delete takes the Order with it. The retried upload of the Order then finds it deleted.
    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', live)
    await ben.client.from('orders').upsert(counted)

    const deleted = await newProduct(mara)
    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', deleted)
    const joined = walkInOrder(deleted)
    await ben.client.from('orders').upsert(joined)
    await ben.client.from('orders').upsert(joined)

    const { data } = await ben.client.from('order_notices').select('id').in('id', [counted.id, joined.id])
    expect(data).toEqual([{ id: joined.id }])
  })

  it('lets only that Staff member dismiss it, and refuses any other change', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', productId)
    const order = walkInOrder(productId)
    await ben.client.from('orders').insert(order)

    await mara.client.from('order_notices').update({ dismissed_at: '2026-12-14T04:00:00.000Z' }).eq('id', order.id)
    const changed = await ben.client.from('order_notices').update({ item_name: 'Something else' }).eq('id', order.id)
    expect(changed.error).not.toBeNull()
    const dismissed = await ben.client.from('order_notices').update({ dismissed_at: '2026-12-14T04:00:00.000Z' }).eq('id', order.id)
    expect(dismissed.error).toBeNull()

    const { data } = await ben.client.from('order_notices').select('item_name, dismissed_at').eq('id', order.id).single()
    expect(data).toEqual({ item_name: 'Round gallon refill', dismissed_at: '2026-12-14T04:00:00+00:00' })
  })
})
