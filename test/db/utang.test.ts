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

// Ticket #100: the delivery Utang. A Customer did not pay for units of one Product delivered on one Business day. It
// follows the server rules of a Delivery count. The names below are made up.

async function newProduct(staff: TestStaff, name = 'Round gallon refill'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name, base_price_centavos: 1500 })
  if (error) throw error
  return id
}

async function newCustomer(staff: TestStaff, name = 'Ana Reyes'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('customers').insert({ id, name, address: '' })
  if (error) throw error
  return id
}

/** Ana and a Round gallon refill, made by the Staff member given. */
async function anaAndRound(staff: TestStaff) {
  return { customerId: await newCustomer(staff), productId: await newProduct(staff) }
}

/** 5 units at ₱15.00 plus ₱5.00 per unit, as the phone uploads it. */
function utang({ customerId, productId }: { customerId: string; productId: string }, fields: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    business_day: '2026-12-14',
    customer_id: customerId,
    product_id: productId,
    units: 5,
    unit_price_centavos: 1500,
    delivery_fee_centavos: 500,
    total_centavos: 10000,
    logged_at: '2026-12-14T11:00:00.000Z',
    ...fields,
  }
}

const COLUMNS =
  'id, business_day, customer_id, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_at, logged_by, deleted_at, deleted_by, deleted_with'

describe('Delivery Utang', () => {
  it('lets a signed-in Staff member log one with a phone-made ID, records the login as "logged by", and keeps both prices', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const entry = utang(await anaAndRound(mara))

    expect((await mara.client.from('utangs').insert({ ...entry, logged_by: ben.id })).error).toBeNull()

    const { data } = await ben.client.from('utangs').select(COLUMNS).eq('id', entry.id).single()
    expect(data).toEqual({ ...entry, logged_at: '2026-12-14T11:00:00+00:00', logged_by: mara.id, deleted_at: null, deleted_by: null, deleted_with: null })
  })

  it('refuses one without a signed-in login, and refuses to show them to one', async () => {
    const mara = await newStaffMember('Mara')
    const entry = utang(await anaAndRound(mara))

    expect((await signedOut().from('utangs').insert(entry)).error).not.toBeNull()
    await mara.client.from('utangs').insert(entry)
    expect((await signedOut().from('utangs').select('id')).data ?? []).toEqual([])
    await signedOut().from('utangs').update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', entry.id)
    const { data } = await mara.client.from('utangs').select('deleted_at').eq('id', entry.id).single()
    expect(data).toEqual({ deleted_at: null })
  })

  it('refuses a total that is not (unit price + Delivery fee per unit) × units, 0 units, and no Customer', async () => {
    const mara = await newStaffMember('Mara')
    const both = await anaAndRound(mara)

    expect((await mara.client.from('utangs').insert(utang(both, { total_centavos: 7500 }))).error?.code).toBe('23514')
    expect((await mara.client.from('utangs').insert(utang(both, { units: 0, total_centavos: 0 }))).error?.code).toBe('23514')
    expect((await mara.client.from('utangs').insert(utang(both, { customer_id: null }))).error?.code).toBe('23502')
  })

  it('accepts a future day, and two for the same day, Customer, and Product', async () => {
    const mara = await newStaffMember('Mara')
    const both = await anaAndRound(mara)
    const entries = [utang(both), utang(both, { units: 2, total_centavos: 4000 }), utang(both, { business_day: '2099-01-01' })]

    for (const entry of entries) {
      expect((await mara.client.from('utangs').insert(entry)).error).toBeNull()
    }

    const { data } = await mara.client.from('utangs').select('business_day, units').eq('customer_id', both.customerId).order('business_day').order('units')
    expect(data).toEqual([
      { business_day: '2026-12-14', units: 2 },
      { business_day: '2026-12-14', units: 5 },
      { business_day: '2099-01-01', units: 5 },
    ])
  })

  it('refuses any change except its Delete, and says why', async () => {
    const mara = await newStaffMember('Mara')
    const both = await anaAndRound(mara)
    const entry = utang(both)
    await mara.client.from('utangs').insert(entry)
    const other = await newCustomer(mara, 'Carlo Mendoza')

    for (const change of [{ units: 4, total_centavos: 8000 }, { business_day: '2026-12-13' }, { customer_id: other }]) {
      const { error } = await mara.client.from('utangs').update(change).eq('id', entry.id)
      expect(error?.message).toBe('An Utang cannot change. Delete it and log it again.')
    }
    const { data } = await mara.client.from('utangs').select('business_day, customer_id, units, total_centavos').eq('id', entry.id).single()
    expect(data).toEqual({ business_day: '2026-12-14', customer_id: both.customerId, units: 5, total_centavos: 10000 })
  })

  it('lets a Staff member Delete one, records the login as "deleted by", and keeps the first of two Deletes', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const entry = utang(await anaAndRound(mara))
    await mara.client.from('utangs').insert(entry)

    expect((await ben.client.from('utangs').update({ deleted_at: '2026-12-14T12:00:00.000Z', deleted_by: mara.id }).eq('id', entry.id)).error).toBeNull()
    expect((await mara.client.from('utangs').update({ deleted_at: '2026-12-14T12:05:00.000Z' }).eq('id', entry.id)).error).toBeNull()

    const { data } = await mara.client.from('utangs').select('deleted_at, deleted_by').eq('id', entry.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T12:00:00+00:00', deleted_by: ben.id })
  })

  it('refuses to bring back a deleted one through a change', async () => {
    const mara = await newStaffMember('Mara')
    const entry = utang(await anaAndRound(mara), { deleted_at: '2026-12-14T12:00:00.000Z' })
    await mara.client.from('utangs').insert(entry)

    const { error } = await mara.client.from('utangs').update({ deleted_at: null }).eq('id', entry.id)

    expect(error?.message).toBe('An Utang cannot change. Delete it and log it again.')
  })

  it('ignores "the Delete it went with" from the phone, on a new one and on a Delete', async () => {
    const mara = await newStaffMember('Mara')
    const both = await anaAndRound(mara)
    const entry = utang(both)
    await mara.client.from('utangs').insert({ ...entry, deleted_with: both.customerId })
    await mara.client.from('utangs').update({ deleted_at: '2026-12-14T12:00:00.000Z', deleted_with: both.customerId }).eq('id', entry.id)

    const { data } = await mara.client.from('utangs').select('deleted_with').eq('id', entry.id).single()
    expect(data).toEqual({ deleted_with: null })
  })

  it('changes nothing when the same upload comes two times, also after another phone deleted it', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const entry = utang(await anaAndRound(mara))

    expect((await mara.client.from('utangs').upsert(entry)).error).toBeNull()
    expect((await mara.client.from('utangs').upsert(entry)).error).toBeNull()
    await ben.client.from('utangs').update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', entry.id)
    expect((await mara.client.from('utangs').upsert(entry)).error).toBeNull()

    const { data } = await mara.client.from('utangs').select('units, logged_by, deleted_by').eq('id', entry.id).single()
    expect(data).toEqual({ units: 5, logged_by: mara.id, deleted_by: ben.id })
    const { data: lines } = await mara.client.from('change_log').select('action').eq('record_id', entry.id).order('id')
    expect(lines).toEqual([{ action: 'create' }, { action: 'delete' }])
  })
})

describe('Upload of a delivery Utang from the phone', () => {
  const opened: { db: PowerSyncDatabase; dir: string }[] = []
  afterEach(async () => {
    for (const { db, dir } of opened.splice(0)) {
      await db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('uploads it under the login of the Staff member on the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const entry = utang(await anaAndRound(mara))
    const dir = mkdtempSync(join(tmpdir(), 'alzar-upload-'))
    const phone = new PowerSyncDatabase({ schema: AppSchema, database: { dbFilename: 'alzar.db', dbLocation: dir } })
    await phone.init()
    opened.push({ db: phone, dir })
    const columns = { ...entry, logged_by: ben.id }
    await phone.execute(`INSERT INTO utangs (${Object.keys(columns).join(', ')}) VALUES (${Object.keys(columns).map(() => '?').join(', ')})`, Object.values(columns))

    await new SupabaseConnector(mara.client, 'https://powersync.test').uploadData(phone)

    const { data } = await mara.client.from('utangs').select('id, total_centavos, logged_by').eq('id', entry.id)
    expect(data).toEqual([{ id: entry.id, total_centavos: 10000, logged_by: mara.id }])
    expect(await phone.getNextCrudTransaction()).toBeNull()
  })
})

describe('Change log lines of a delivery Utang', () => {
  it('has a line when staff log or Delete one, with its amount, its Customer, and its day when that is not the day of typing', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const both = await anaAndRound(mara)
    // Typed at 7:00 PM on Dec 14 in Manila: one for the page of Dec 12, one for the page of that day.
    const late = utang(both, { business_day: '2026-12-12', units: 2, total_centavos: 4000 })
    const sameDay = utang(both)
    await mara.client.from('utangs').insert(late)
    await mara.client.from('utangs').insert(sameDay)
    await ben.client.from('utangs').update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', late.id)

    const { data } = await mara.client
      .from('change_log')
      .select('record_id, changed_at, staff_name, record_kind, record_name, action, new_value, business_day, customer_name')
      .in('record_id', [late.id, sameDay.id])
      .order('id')
    const line = { record_kind: 'utang', customer_name: 'Ana Reyes' }
    expect(data).toEqual([
      { ...line, record_id: late.id, changed_at: '2026-12-14T11:00:00+00:00', staff_name: 'Mara', record_name: '2 × Round gallon refill', action: 'create', new_value: '4000', business_day: '2026-12-12' },
      { ...line, record_id: sameDay.id, changed_at: '2026-12-14T11:00:00+00:00', staff_name: 'Mara', record_name: '5 × Round gallon refill', action: 'create', new_value: '10000', business_day: null },
      { ...line, record_id: late.id, changed_at: '2026-12-14T12:00:00+00:00', staff_name: 'Ben', record_name: '2 × Round gallon refill', action: 'delete', new_value: '4000', business_day: '2026-12-12' },
    ])
  })

  it('is found by the Utang filter of the reader, and only those lines', async () => {
    const mara = await newStaffMember('Mara')
    const read = readChangeLogWith(mara.client)
    // A year of its own, so the reader finds only these lines.
    const year = 2200 + randomInt(700)
    const both = await anaAndRound(mara)
    const entry = utang(both, { business_day: `${year}-12-14`, logged_at: `${year}-12-14T03:00:00.000Z` })
    await mara.client.from('utangs').insert(entry)
    await mara.client.from('delivery_counts').insert({
      id: randomUUID(),
      business_day: `${year}-12-14`,
      product_id: both.productId,
      units: 10,
      unit_price_centavos: 1500,
      delivery_fee_centavos: 500,
      total_centavos: 20000,
      logged_at: `${year}-12-14T03:30:00.000Z`,
    })

    const lines = await read({ kind: 'utang', after: { changed_at: `${year}-12-15T00:00:00.000Z`, id: 0 }, limit: 50 })
    expect(lines[0]).toMatchObject({ record_kind: 'utang', record_name: '5 × Round gallon refill', action: 'create', new_value: '10000', customer_name: 'Ana Reyes', business_day: null })
    // Lines of an earlier year can follow, for example the payments of another test, which the Utang filter also finds.
    // This year has only the line of the Utang, not the one of the Delivery count.
    expect(lines.filter((l) => l.changed_at.startsWith(String(year))).map((l) => l.record_kind)).toEqual(['utang'])
  })
})

describe('The Wipe with delivery Utang', () => {
  const DAY = 86_400_000

  // Before #103, the Delete of a Customer or a Product left its Utang. Now it takes it, so the Wipe removes all three.
  it('removes a wiped Customer and Product with the Utang that the Delete took, and never fails on them', async () => {
    const mara = await newStaffMember('Mara')
    const deleted = new Date(Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28)))
    const both = await anaAndRound(mara)
    const entry = utang(both)
    await mara.client.from('utangs').insert(entry)
    await mara.client.from('customers').update({ deleted_at: deleted.toISOString() }).eq('id', both.customerId)
    await mara.client.from('products').update({ deleted_at: deleted.toISOString() }).eq('id', both.productId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(deleted.getTime() + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('customers').select('id').eq('id', both.customerId)).data).toEqual([])
    expect((await asOwner().from('products').select('id').eq('id', both.productId)).data).toEqual([])
    expect((await asOwner().from('utangs').select('id').eq('id', entry.id)).data).toEqual([])
  })

  it('removes a wiped Customer with their deleted Utang and its Change log lines', async () => {
    const mara = await newStaffMember('Mara')
    const deleted = new Date(Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))).toISOString()
    const both = await anaAndRound(mara)
    const entry = utang(both)
    await mara.client.from('utangs').insert(entry)
    await mara.client.from('utangs').update({ deleted_at: deleted }).eq('id', entry.id)
    await mara.client.from('customers').update({ deleted_at: deleted }).eq('id', both.customerId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(Date.parse(deleted) + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('customers').select('id').eq('id', both.customerId)).data).toEqual([])
    expect((await asOwner().from('utangs').select('id').eq('id', entry.id)).data).toEqual([])
    expect((await asOwner().from('change_log').select('id').in('record_id', [both.customerId, entry.id])).data).toEqual([])
    // The Product stays: only its Utang went.
    expect((await asOwner().from('products').select('id').eq('id', both.productId)).data).toEqual([{ id: both.productId }])
  })

  it('removes a wiped Product with its deleted Utang', async () => {
    const mara = await newStaffMember('Mara')
    const deleted = new Date(Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))).toISOString()
    const both = await anaAndRound(mara)
    const entry = utang(both)
    await mara.client.from('utangs').insert(entry)
    await mara.client.from('utangs').update({ deleted_at: deleted }).eq('id', entry.id)
    await mara.client.from('products').update({ deleted_at: deleted }).eq('id', both.productId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(Date.parse(deleted) + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('products').select('id').eq('id', both.productId)).data).toEqual([])
    expect((await asOwner().from('utangs').select('id').eq('id', entry.id)).data).toEqual([])
  })
})
