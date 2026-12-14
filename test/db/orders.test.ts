import { PowerSyncDatabase } from '@powersync/node'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SupabaseConnector } from '../../src/backend/connector'
import { AppSchema } from '../../src/data/schema'
import { newStaffMember, signedOut, type TestStaff } from './helpers'

/** A Product that the Order is for. */
async function newProduct(staff: TestStaff): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name: 'Round gallon refill', base_price_centavos: 2800 })
  if (error) throw error
  return id
}

/** A Walk-in order of 2 × ₱28.00, as the phone uploads it. */
function walkInOrder(productId: string) {
  return {
    id: randomUUID(),
    product_id: productId,
    customer_id: null,
    type: 'walk-in',
    quantity: 2,
    unit_price_centavos: 2800,
    delivery_fee_centavos: 0,
    total_centavos: 5600,
    logged_at: '2026-12-14T01:23:45.678Z',
  }
}

describe('Orders', () => {
  it('lets a signed-in Staff member log a Walk-in order with a phone-made ID and read it back', async () => {
    const mara = await newStaffMember('Mara')
    const order = walkInOrder(await newProduct(mara))

    const { error } = await mara.client.from('orders').insert(order)
    expect(error).toBeNull()

    const { data } = await mara.client
      .from('orders')
      .select('id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_at, logged_by, deleted_at, deleted_by, deleted_with')
      .eq('id', order.id)
      .single()
    expect(data).toEqual({
      ...order,
      logged_at: '2026-12-14T01:23:45.678+00:00',
      logged_by: mara.id,
      deleted_at: null,
      deleted_by: null,
      deleted_with: null,
    })
  })

  it('refuses to log an Order without a signed-in login', async () => {
    const mara = await newStaffMember('Mara')
    const { error } = await signedOut().from('orders').insert(walkInOrder(await newProduct(mara)))

    expect(error?.code).toBe('42501')
  })

  it('refuses to read Orders without a signed-in login', async () => {
    const { data, error } = await signedOut().from('orders').select('id')

    expect(data).toBeNull()
    expect(error?.code).toBe('42501')
  })

  it('records the login as "logged by" and ignores a value from the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const order = walkInOrder(await newProduct(mara))

    await mara.client.from('orders').insert({ ...order, logged_by: ben.id })

    const { data } = await mara.client.from('orders').select('logged_by').eq('id', order.id).single()
    expect(data).toEqual({ logged_by: mara.id })
  })

  it('refuses any change to an Order', async () => {
    const mara = await newStaffMember('Mara')
    const order = walkInOrder(await newProduct(mara))
    await mara.client.from('orders').insert(order)

    for (const change of [{ quantity: 3, total_centavos: 8400 }, { logged_at: '2026-12-15T01:00:00.000Z' }, { customer_id: randomUUID() }]) {
      await mara.client.from('orders').update(change).eq('id', order.id)
    }

    const { data } = await mara.client.from('orders').select('quantity, total_centavos, logged_at, customer_id').eq('id', order.id).single()
    expect(data).toEqual({ quantity: 2, total_centavos: 5600, logged_at: '2026-12-14T01:23:45.678+00:00', customer_id: null })
  })

  it('says why it refuses a change to an Order', async () => {
    const mara = await newStaffMember('Mara')
    const order = walkInOrder(await newProduct(mara))
    await mara.client.from('orders').insert(order)

    const { error } = await mara.client.from('orders').update({ quantity: 3, total_centavos: 8400 }).eq('id', order.id)

    expect(error?.message).toBe('An Order cannot change. Delete it and log it again.')
  })

  it('lets a Staff member Delete an Order and records the login as "deleted by"', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const order = walkInOrder(await newProduct(mara))
    await mara.client.from('orders').insert(order)

    const { error } = await ben.client.from('orders').update({ deleted_at: '2026-12-14T02:00:00.000Z', deleted_by: mara.id }).eq('id', order.id)
    expect(error).toBeNull()

    const { data } = await mara.client.from('orders').select('deleted_at, deleted_by, logged_by').eq('id', order.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T02:00:00+00:00', deleted_by: ben.id, logged_by: mara.id })
  })

  it('stores an Order for a deleted Product as deleted, joined to that Delete', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', productId)

    // Ben logged it offline before he saw the Delete.
    const order = walkInOrder(productId)
    const { error } = await ben.client.from('orders').insert(order)
    expect(error).toBeNull()

    const { data } = await ben.client.from('orders').select('logged_by, deleted_at, deleted_by, deleted_with').eq('id', order.id).single()
    expect(data).toEqual({ logged_by: ben.id, deleted_at: '2026-12-14T03:00:00+00:00', deleted_by: mara.id, deleted_with: productId })
  })

  it('stores a Delivery order for a deleted Customer as deleted, joined to that Delete', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const customerId = randomUUID()
    await mara.client.from('customers').insert({ id: customerId, name: 'Ana Reyes', address: 'Purok 4' })
    await mara.client.from('customers').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', customerId)

    const order = { ...walkInOrder(productId), customer_id: customerId, type: 'delivery', delivery_fee_centavos: 500, total_centavos: 6600 }
    expect((await mara.client.from('orders').insert(order)).error).toBeNull()

    const { data } = await mara.client.from('orders').select('deleted_at, deleted_with').eq('id', order.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T03:00:00+00:00', deleted_with: customerId })
  })

  it('accepts a second Delete of the same Order from another phone, and keeps the first Delete', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const order = walkInOrder(await newProduct(mara))
    await mara.client.from('orders').insert(order)
    await mara.client.from('orders').update({ deleted_at: '2026-12-14T02:00:00.000Z', deleted_by: mara.id }).eq('id', order.id)

    // Ben's phone was offline and deleted the same Order a minute later.
    const { error } = await ben.client.from('orders').update({ deleted_at: '2026-12-14T02:01:00.000Z', deleted_by: ben.id }).eq('id', order.id)
    expect(error).toBeNull()

    const { data } = await mara.client.from('orders').select('deleted_at, deleted_by').eq('id', order.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T02:00:00+00:00', deleted_by: mara.id })
  })

  it('refuses to bring back a deleted Order through a change', async () => {
    const mara = await newStaffMember('Mara')
    const order = walkInOrder(await newProduct(mara))
    await mara.client.from('orders').insert({ ...order, deleted_at: '2026-12-14T02:00:00.000Z' })

    const { error } = await mara.client.from('orders').update({ deleted_at: null }).eq('id', order.id)

    expect(error?.message).toBe('An Order cannot change. Delete it and log it again.')
  })

  it('ignores "the Delete it went with" from the phone, on a new Order and on a Delete', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const arrivedDeleted = { ...walkInOrder(productId), deleted_at: '2026-12-14T02:00:00.000Z', deleted_with: productId }
    const deletedLater = walkInOrder(productId)
    await mara.client.from('orders').insert([arrivedDeleted, deletedLater])

    await mara.client.from('orders').update({ deleted_at: '2026-12-14T02:00:00.000Z', deleted_with: productId }).eq('id', deletedLater.id)

    const { data } = await mara.client.from('orders').select('deleted_with').in('id', [arrivedDeleted.id, deletedLater.id])
    expect(data).toEqual([{ deleted_with: null }, { deleted_with: null }])
  })

  it('accepts the same upload twice, as the phone sends it again after a dropped answer', async () => {
    const mara = await newStaffMember('Mara')
    const order = walkInOrder(await newProduct(mara))

    expect((await mara.client.from('orders').upsert(order)).error).toBeNull()
    expect((await mara.client.from('orders').upsert(order)).error).toBeNull()
  })

  it('refuses an Order whose total is not (unit price + Delivery fee per unit) × quantity', async () => {
    const mara = await newStaffMember('Mara')
    const { error } = await mara.client.from('orders').insert({ ...walkInOrder(await newProduct(mara)), total_centavos: 5000 })

    expect(error?.code).toBe('23514')
  })

  it('refuses a quantity of 0', async () => {
    const mara = await newStaffMember('Mara')
    const { error } = await mara.client.from('orders').insert({ ...walkInOrder(await newProduct(mara)), quantity: 0, total_centavos: 0 })

    expect(error?.code).toBe('23514')
  })

  it('refuses a Walk-in order with a Delivery fee', async () => {
    const mara = await newStaffMember('Mara')
    const { error } = await mara.client.from('orders').insert({ ...walkInOrder(await newProduct(mara)), delivery_fee_centavos: 500, total_centavos: 6600 })

    expect(error?.code).toBe('23514')
  })
})

describe('Upload from the phone', () => {
  const opened: { db: PowerSyncDatabase; dir: string }[] = []
  afterEach(async () => {
    for (const { db, dir } of opened.splice(0)) {
      await db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  /** A phone's local copy with one Order logged offline. It waits in the upload queue. A Product given has synced down. */
  async function phoneWithQueuedOrder(order: ReturnType<typeof walkInOrder>, loggedBy: string, synced?: { id: string; name: string }) {
    const dir = mkdtempSync(join(tmpdir(), 'alzar-upload-'))
    const db = new PowerSyncDatabase({ schema: AppSchema, database: { dbFilename: 'alzar.db', dbLocation: dir } })
    await db.init()
    opened.push({ db, dir })
    if (synced) {
      await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, 2800)', [synced.id, synced.name])
      await (await db.getNextCrudTransaction())?.complete()
    }
    const columns = { ...order, logged_by: loggedBy }
    await db.execute(
      `INSERT INTO orders (${Object.keys(columns).join(', ')}) VALUES (${Object.keys(columns).map(() => '?').join(', ')})`,
      Object.values(columns),
    )
    return db
  }

  it('keeps a message on the phone that logged an Order that joined a Delete, naming the deleted Product, once', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    const order = walkInOrder(productId)
    const phone = await phoneWithQueuedOrder(order, ben.id, { id: productId, name: 'Round gallon refill' })
    await mara.client.from('products').update({ deleted_at: '2026-12-14T03:00:00.000Z' }).eq('id', productId)

    const connector = new SupabaseConnector(ben.client, 'https://powersync.test')
    await connector.uploadData(phone)

    expect(await phone.getNextCrudTransaction()).toBeNull()
    expect(await phone.getAll('SELECT id, headline, total_centavos, item_kind, item_name FROM order_notices')).toEqual([
      { id: order.id, headline: '2 × Round gallon refill', total_centavos: 5600, item_kind: 'product', item_name: 'Round gallon refill' },
    ])
  })

  it('keeps no message when the uploaded Order counts', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const phone = await phoneWithQueuedOrder(walkInOrder(productId), mara.id, { id: productId, name: 'Round gallon refill' })

    await new SupabaseConnector(mara.client, 'https://powersync.test').uploadData(phone)

    expect(await phone.getAll('SELECT id FROM order_notices')).toEqual([])
  })

  it('uploads a queued Order under the login of the Staff member who signed in on the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const order = walkInOrder(await newProduct(mara))
    const phone = await phoneWithQueuedOrder(order, ben.id)

    await new SupabaseConnector(mara.client, 'https://powersync.test').uploadData(phone)

    const { data } = await mara.client.from('orders').select('id, total_centavos, logged_by').eq('id', order.id).single()
    expect(data).toEqual({ id: order.id, total_centavos: 5600, logged_by: mara.id })
    expect(await phone.getNextCrudTransaction()).toBeNull()
  })

  it('finishes the upload when the Order reached the server before and another phone deleted it since', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const order = walkInOrder(await newProduct(mara))
    // The first upload arrived, but its answer dropped, so the Order still waits on Mara's phone.
    await mara.client.from('orders').insert(order)
    await ben.client.from('orders').update({ deleted_at: '2026-12-14T02:00:00.000Z' }).eq('id', order.id)
    const phone = await phoneWithQueuedOrder(order, mara.id)

    await new SupabaseConnector(mara.client, 'https://powersync.test').uploadData(phone)

    expect(await phone.getNextCrudTransaction()).toBeNull()
    const { data } = await mara.client.from('orders').select('deleted_by').eq('id', order.id).single()
    expect(data).toEqual({ deleted_by: ben.id })
  })

  it('takes an Order whose total passes ₱21,474,836.47, the largest 32-bit number of centavos', async () => {
    const mara = await newStaffMember('Mara')
    const productId = randomUUID()
    await mara.client.from('products').insert({ id: productId, name: 'Water dispenser', base_price_centavos: 9_999_999 })

    const { error } = await mara.client.from('orders').insert({ ...walkInOrder(productId), quantity: 9_999, unit_price_centavos: 9_999_999, total_centavos: 99_989_990_001 })

    expect(error).toBeNull()
  })

  it('refuses a Delivery order with no Customer', async () => {
    const mara = await newStaffMember('Mara')
    const order = { ...walkInOrder(await newProduct(mara)), type: 'delivery', delivery_fee_centavos: 500, total_centavos: 6600 }

    const { error } = await mara.client.from('orders').insert(order)

    expect(error?.code).toBe('23514')
  })

  it('takes a Delivery order for a saved Customer, with the Delivery fee per unit in its total', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = randomUUID()
    await mara.client.from('customers').insert({ id: customerId, name: 'Ana Reyes', address: 'Purok 4' })
    const order = { ...walkInOrder(await newProduct(mara)), customer_id: customerId, type: 'delivery', delivery_fee_centavos: 500, total_centavos: 6600 }

    const { error } = await mara.client.from('orders').insert(order)
    const { error: wrongTotal } = await mara.client.from('orders').insert({ ...order, id: randomUUID(), total_centavos: 5600 })

    expect(error).toBeNull()
    expect(wrongTotal?.code).toBe('23514')
  })
})

