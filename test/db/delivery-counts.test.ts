import { PowerSyncDatabase } from '@powersync/node'
import { randomInt, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SupabaseConnector } from '../../src/backend/connector'
import { readChangeLogWith } from '../../src/backend/server'
import { AppSchema } from '../../src/data/schema'
import { asOwner, newStaffMember, signedOut, type TestStaff } from './helpers'

// Ticket #98: the Delivery count. The units of one Product delivered on one Business day, with the prices in use when
// staff logged it. It follows the server rules of an Order.

async function newProduct(staff: TestStaff, name = 'Round gallon refill'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name, base_price_centavos: 2000 })
  if (error) throw error
  return id
}

/** 110 units at ₱20.00 plus ₱5.00 per unit, as the phone uploads it. */
function deliveryCount(productId: string, fields: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    business_day: '2026-12-14',
    product_id: productId,
    units: 110,
    unit_price_centavos: 2000,
    delivery_fee_centavos: 500,
    total_centavos: 275000,
    logged_at: '2026-12-14T11:00:00.000Z',
    ...fields,
  }
}

const COLUMNS = 'id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_at, logged_by, deleted_at, deleted_by, deleted_with'

describe('Delivery counts', () => {
  it('lets a signed-in Staff member log one with a phone-made ID, records the login as "logged by", and keeps both prices', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const count = deliveryCount(await newProduct(mara))

    expect((await mara.client.from('delivery_counts').insert({ ...count, logged_by: ben.id })).error).toBeNull()

    const { data } = await ben.client.from('delivery_counts').select(COLUMNS).eq('id', count.id).single()
    expect(data).toEqual({ ...count, logged_at: '2026-12-14T11:00:00+00:00', logged_by: mara.id, deleted_at: null, deleted_by: null, deleted_with: null })
  })

  it('refuses one without a signed-in login, and refuses to show them to one', async () => {
    const mara = await newStaffMember('Mara')
    const count = deliveryCount(await newProduct(mara))

    expect((await signedOut().from('delivery_counts').insert(count)).error).not.toBeNull()
    await mara.client.from('delivery_counts').insert(count)
    expect((await signedOut().from('delivery_counts').select('id')).data ?? []).toEqual([])
    await signedOut().from('delivery_counts').update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', count.id)
    const { data } = await mara.client.from('delivery_counts').select('deleted_at').eq('id', count.id).single()
    expect(data).toEqual({ deleted_at: null })
  })

  it('refuses a total that is not (unit price + Delivery fee per unit) × units, and 0 units', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)

    expect((await mara.client.from('delivery_counts').insert(deliveryCount(productId, { total_centavos: 220000 }))).error?.code).toBe('23514')
    expect((await mara.client.from('delivery_counts').insert(deliveryCount(productId, { units: 0, total_centavos: 0 }))).error?.code).toBe('23514')
  })

  it('takes a total above the largest 32-bit number of centavos', async () => {
    const mara = await newStaffMember('Mara')
    const count = deliveryCount(await newProduct(mara), { units: 9999, unit_price_centavos: 9999999, delivery_fee_centavos: 9999999, total_centavos: 9999 * 19999998 })

    expect((await mara.client.from('delivery_counts').insert(count)).error).toBeNull()
  })

  it('accepts two for the same day and Product, and a future day', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const first = deliveryCount(productId)
    const second = deliveryCount(productId, { units: 10, total_centavos: 25000 })
    const future = deliveryCount(productId, { business_day: '2099-01-01' })

    for (const count of [first, second, future]) {
      expect((await mara.client.from('delivery_counts').insert(count)).error).toBeNull()
    }

    const { data } = await mara.client.from('delivery_counts').select('business_day, units').eq('product_id', productId).order('units')
    expect(data).toEqual([
      { business_day: '2026-12-14', units: 10 },
      { business_day: '2026-12-14', units: 110 },
      { business_day: '2099-01-01', units: 110 },
    ])
  })

  it('refuses any change except its Delete, and says why', async () => {
    const mara = await newStaffMember('Mara')
    const count = deliveryCount(await newProduct(mara))
    await mara.client.from('delivery_counts').insert(count)

    for (const change of [{ units: 100, total_centavos: 250000 }, { business_day: '2026-12-13' }, { delivery_fee_centavos: 0, total_centavos: 220000 }]) {
      const { error } = await mara.client.from('delivery_counts').update(change).eq('id', count.id)
      expect(error?.message).toBe('A Delivery count cannot change. Delete it and log it again.')
    }
    const { data } = await mara.client.from('delivery_counts').select('business_day, units, total_centavos').eq('id', count.id).single()
    expect(data).toEqual({ business_day: '2026-12-14', units: 110, total_centavos: 275000 })
  })

  it('lets a Staff member Delete one, records the login as "deleted by", and keeps the first of two Deletes', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const count = deliveryCount(await newProduct(mara))
    await mara.client.from('delivery_counts').insert(count)

    expect((await ben.client.from('delivery_counts').update({ deleted_at: '2026-12-14T12:00:00.000Z', deleted_by: mara.id }).eq('id', count.id)).error).toBeNull()
    expect((await mara.client.from('delivery_counts').update({ deleted_at: '2026-12-14T12:05:00.000Z' }).eq('id', count.id)).error).toBeNull()

    const { data } = await mara.client.from('delivery_counts').select('deleted_at, deleted_by').eq('id', count.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T12:00:00+00:00', deleted_by: ben.id })
  })

  it('refuses to bring back a deleted one through a change', async () => {
    const mara = await newStaffMember('Mara')
    const count = deliveryCount(await newProduct(mara), { deleted_at: '2026-12-14T12:00:00.000Z' })
    await mara.client.from('delivery_counts').insert(count)

    const { error } = await mara.client.from('delivery_counts').update({ deleted_at: null }).eq('id', count.id)

    expect(error?.message).toBe('A Delivery count cannot change. Delete it and log it again.')
  })

  it('ignores "the Delete it went with" from the phone, on a new one and on a Delete', async () => {
    const mara = await newStaffMember('Mara')
    const productId = await newProduct(mara)
    const count = deliveryCount(productId)
    await mara.client.from('delivery_counts').insert({ ...count, deleted_with: productId })
    await mara.client.from('delivery_counts').update({ deleted_at: '2026-12-14T12:00:00.000Z', deleted_with: productId }).eq('id', count.id)

    const { data } = await mara.client.from('delivery_counts').select('deleted_with').eq('id', count.id).single()
    expect(data).toEqual({ deleted_with: null })
  })

  it('changes nothing when the same upload comes two times, also after another phone deleted it', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const count = deliveryCount(await newProduct(mara))

    expect((await mara.client.from('delivery_counts').upsert(count)).error).toBeNull()
    expect((await mara.client.from('delivery_counts').upsert(count)).error).toBeNull()
    await ben.client.from('delivery_counts').update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', count.id)
    expect((await mara.client.from('delivery_counts').upsert(count)).error).toBeNull()

    const { data } = await mara.client.from('delivery_counts').select('units, logged_by, deleted_by').eq('id', count.id).single()
    expect(data).toEqual({ units: 110, logged_by: mara.id, deleted_by: ben.id })
    const { data: lines } = await mara.client.from('change_log').select('action').eq('record_id', count.id).order('id')
    expect(lines).toEqual([{ action: 'create' }, { action: 'delete' }])
  })
})

describe('Upload of Delivery counts from the phone', () => {
  const opened: { db: PowerSyncDatabase; dir: string }[] = []
  afterEach(async () => {
    for (const { db, dir } of opened.splice(0)) {
      await db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('uploads the Delivery counts of one sheet, queued together, under the login of the Staff member on the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const round = await newProduct(mara)
    const slim = await newProduct(mara, 'Slim gallon refill')
    const dir = mkdtempSync(join(tmpdir(), 'alzar-upload-'))
    const phone = new PowerSyncDatabase({ schema: AppSchema, database: { dbFilename: 'alzar.db', dbLocation: dir } })
    await phone.init()
    opened.push({ db: phone, dir })
    const counts = [deliveryCount(round), deliveryCount(slim, { units: 4, total_centavos: 10000 })]
    await phone.writeTransaction(async (tx) => {
      for (const c of counts) {
        const columns = { ...c, logged_by: ben.id }
        await tx.execute(`INSERT INTO delivery_counts (${Object.keys(columns).join(', ')}) VALUES (${Object.keys(columns).map(() => '?').join(', ')})`, Object.values(columns))
      }
    })

    await new SupabaseConnector(mara.client, 'https://powersync.test').uploadData(phone)

    const { data } = await mara.client.from('delivery_counts').select('id, total_centavos, logged_by').in('id', counts.map((c) => c.id)).order('total_centavos')
    expect(data).toEqual([
      { id: counts[1].id, total_centavos: 10000, logged_by: mara.id },
      { id: counts[0].id, total_centavos: 275000, logged_by: mara.id },
    ])
    expect(await phone.getNextCrudTransaction()).toBeNull()
  })
})

describe('Change log lines of a Delivery count', () => {
  it('has a line when staff log or Delete one, with its amount, and its day when that is not the day of typing', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const productId = await newProduct(mara)
    // Typed at 7:00 PM on Dec 14 in Manila: one for the page of Dec 12, one for the page of that day.
    const late = deliveryCount(productId, { business_day: '2026-12-12', units: 7, total_centavos: 17500 })
    const sameDay = deliveryCount(productId)
    await mara.client.from('delivery_counts').insert(late)
    await mara.client.from('delivery_counts').insert(sameDay)
    await ben.client.from('delivery_counts').update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', late.id)

    const { data } = await mara.client
      .from('change_log')
      .select('record_id, changed_at, staff_name, record_kind, record_name, action, new_value, business_day')
      .in('record_id', [late.id, sameDay.id])
      .order('id')
    expect(data).toEqual([
      { record_id: late.id, changed_at: '2026-12-14T11:00:00+00:00', staff_name: 'Mara', record_kind: 'delivery_count', record_name: '7 × Round gallon refill', action: 'create', new_value: '17500', business_day: '2026-12-12' },
      { record_id: sameDay.id, changed_at: '2026-12-14T11:00:00+00:00', staff_name: 'Mara', record_kind: 'delivery_count', record_name: '110 × Round gallon refill', action: 'create', new_value: '275000', business_day: null },
      { record_id: late.id, changed_at: '2026-12-14T12:00:00+00:00', staff_name: 'Ben', record_kind: 'delivery_count', record_name: '7 × Round gallon refill', action: 'delete', new_value: '17500', business_day: '2026-12-12' },
    ])
  })

  it('names the day of a line by Philippine time: a count typed after midnight in Manila for that day has no day', async () => {
    const mara = await newStaffMember('Mara')
    const count = deliveryCount(await newProduct(mara), { business_day: '2026-12-15', logged_at: '2026-12-14T16:30:00.000Z' })
    await mara.client.from('delivery_counts').insert(count)

    const { data } = await mara.client.from('change_log').select('business_day').eq('record_id', count.id).single()
    expect(data).toEqual({ business_day: null })
  })

  it('is found by the Deliveries filter of the reader, and only those lines', async () => {
    const mara = await newStaffMember('Mara')
    const read = readChangeLogWith(mara.client)
    // A year of its own, so the reader finds only these lines.
    const year = 2200 + randomInt(700)
    const productId = await newProduct(mara)
    const count = deliveryCount(productId, { business_day: `${year}-12-14`, logged_at: `${year}-12-14T03:00:00.000Z` })
    await mara.client.from('delivery_counts').insert(count)
    await mara.client.from('expenses').insert({ id: randomUUID(), title: 'Ice', amount_centavos: 2000, logged_at: `${year}-12-14T03:30:00.000Z` })

    const lines = await read({ kind: 'delivery_count', after: { changed_at: `${year}-12-15T00:00:00.000Z`, id: 0 }, limit: 50 })
    expect(lines[0]).toMatchObject({ record_kind: 'delivery_count', record_name: '110 × Round gallon refill', action: 'create', new_value: '275000', business_day: null })
    expect(lines.every((l) => l.record_kind === 'delivery_count')).toBe(true)
  })
})

describe('The Wipe with Delivery counts', () => {
  const DAY = 86_400_000

  // Before #103, the Delete of a Product left its Delivery counts. Now it takes them, so the Wipe removes both.
  it('removes a wiped Product with the Delivery count that the Delete took, and never fails on it', async () => {
    const mara = await newStaffMember('Mara')
    const deleted = Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))
    const productId = await newProduct(mara)
    const count = deliveryCount(productId)
    await mara.client.from('delivery_counts').insert(count)
    await mara.client.from('products').update({ deleted_at: new Date(deleted).toISOString() }).eq('id', productId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(deleted + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('products').select('id').eq('id', productId)).data).toEqual([])
    expect((await asOwner().from('delivery_counts').select('id').eq('id', count.id)).data).toEqual([])
  })

  it('removes a wiped Product with its deleted Delivery counts and their Change log lines', async () => {
    const mara = await newStaffMember('Mara')
    const deleted = Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))
    const productId = await newProduct(mara)
    const count = deliveryCount(productId)
    await mara.client.from('delivery_counts').insert(count)
    await mara.client.from('delivery_counts').update({ deleted_at: new Date(deleted).toISOString() }).eq('id', count.id)
    await mara.client.from('products').update({ deleted_at: new Date(deleted).toISOString() }).eq('id', productId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(deleted + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('products').select('id').eq('id', productId)).data).toEqual([])
    expect((await asOwner().from('delivery_counts').select('id').eq('id', count.id)).data).toEqual([])
    expect((await asOwner().from('change_log').select('id').in('record_id', [productId, count.id])).data).toEqual([])
  })
})
