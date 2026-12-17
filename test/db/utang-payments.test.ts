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

// Ticket #101: the Utang payment and the Write-off. Each one has a Business day, a Customer, and an amount, and lowers
// the Balance, which the phone works out. They follow the server rules of a Delivery count. The names are made up.

async function newCustomer(staff: TestStaff, name = 'Ana Reyes'): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('customers').insert({ id, name, address: '' })
  if (error) throw error
  return id
}

/** ₱60.00 for Dec 14, as the phone uploads it. */
function entry(customerId: string, fields: Record<string, unknown> = {}) {
  return { id: randomUUID(), business_day: '2026-12-14', customer_id: customerId, amount_centavos: 6000, logged_at: '2026-12-14T11:00:00.000Z', ...fields }
}

const COLUMNS = 'id, business_day, customer_id, amount_centavos, logged_at, logged_by, deleted_at, deleted_by, deleted_with'

const KINDS = [
  { table: 'utang_payments', kind: 'utang_payment', name: 'Utang payment', refusal: 'An Utang payment cannot change. Delete it and log it again.' },
  { table: 'write_offs', kind: 'write_off', name: 'Write-off', refusal: 'A Write-off cannot change. Delete it and log it again.' },
] as const

describe.each(KINDS)('$name', ({ table, refusal }) => {
  it('lets a signed-in Staff member log one with a phone-made ID, and records the login as "logged by"', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const row = entry(await newCustomer(mara))

    expect((await mara.client.from(table).insert({ ...row, logged_by: ben.id })).error).toBeNull()

    const { data } = await ben.client.from(table).select(COLUMNS).eq('id', row.id).single()
    expect(data).toEqual({ ...row, logged_at: '2026-12-14T11:00:00+00:00', logged_by: mara.id, deleted_at: null, deleted_by: null, deleted_with: null })
  })

  it('refuses one without a signed-in login, and refuses to show them to one', async () => {
    const mara = await newStaffMember('Mara')
    const row = entry(await newCustomer(mara))

    expect((await signedOut().from(table).insert(row)).error).not.toBeNull()
    await mara.client.from(table).insert(row)
    expect((await signedOut().from(table).select('id')).data ?? []).toEqual([])
    await signedOut().from(table).update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', row.id)
    const { data } = await mara.client.from(table).select('deleted_at').eq('id', row.id).single()
    expect(data).toEqual({ deleted_at: null })
  })

  it('refuses an amount of ₱0.00 and no Customer', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = await newCustomer(mara)

    expect((await mara.client.from(table).insert(entry(customerId, { amount_centavos: 0 }))).error?.code).toBe('23514')
    expect((await mara.client.from(table).insert(entry(customerId, { customer_id: null }))).error?.code).toBe('23502')
  })

  it('accepts an amount above the Balance, a future day, and the same amount two times, because two offline phones can log the same payment', async () => {
    const mara = await newStaffMember('Mara')
    // Ana has no Utang at all, so her Balance is ₱0.00.
    const customerId = await newCustomer(mara)
    const rows = [entry(customerId), entry(customerId), entry(customerId, { amount_centavos: 9_999_999_99, business_day: '2099-01-01' })]

    // One at a time, so that every row arrives as the phone sends it.
    for (const row of rows) {
      expect((await mara.client.from(table).insert(row)).error).toBeNull()
    }

    const { data } = await mara.client.from(table).select('business_day, amount_centavos').eq('customer_id', customerId).order('business_day').order('amount_centavos')
    expect(data).toEqual([
      { business_day: '2026-12-14', amount_centavos: 6000 },
      { business_day: '2026-12-14', amount_centavos: 6000 },
      { business_day: '2099-01-01', amount_centavos: 9_999_999_99 },
    ])
  })

  it('refuses any change except its Delete, and says why', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = await newCustomer(mara)
    const row = entry(customerId)
    await mara.client.from(table).insert(row)
    const other = await newCustomer(mara, 'Carlo Mendoza')

    for (const change of [{ amount_centavos: 5000 }, { business_day: '2026-12-13' }, { customer_id: other }]) {
      const { error } = await mara.client.from(table).update(change).eq('id', row.id)
      expect(error?.message).toBe(refusal)
    }
    const { data } = await mara.client.from(table).select('business_day, customer_id, amount_centavos').eq('id', row.id).single()
    expect(data).toEqual({ business_day: '2026-12-14', customer_id: customerId, amount_centavos: 6000 })
  })

  it('lets a Staff member Delete one, records the login as "deleted by", and keeps the first of two Deletes', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const row = entry(await newCustomer(mara))
    await mara.client.from(table).insert(row)

    expect((await ben.client.from(table).update({ deleted_at: '2026-12-14T12:00:00.000Z', deleted_by: mara.id }).eq('id', row.id)).error).toBeNull()
    expect((await mara.client.from(table).update({ deleted_at: '2026-12-14T12:05:00.000Z' }).eq('id', row.id)).error).toBeNull()

    const { data } = await mara.client.from(table).select('deleted_at, deleted_by').eq('id', row.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T12:00:00+00:00', deleted_by: ben.id })
  })

  it('refuses to bring back a deleted one through a change', async () => {
    const mara = await newStaffMember('Mara')
    const row = entry(await newCustomer(mara), { deleted_at: '2026-12-14T12:00:00.000Z' })
    await mara.client.from(table).insert(row)

    const { error } = await mara.client.from(table).update({ deleted_at: null }).eq('id', row.id)

    expect(error?.message).toBe(refusal)
  })

  it('ignores "the Delete it went with" from the phone, on a new one and on a Delete', async () => {
    const mara = await newStaffMember('Mara')
    const customerId = await newCustomer(mara)
    const row = entry(customerId)
    await mara.client.from(table).insert({ ...row, deleted_with: customerId })
    await mara.client.from(table).update({ deleted_at: '2026-12-14T12:00:00.000Z', deleted_with: customerId }).eq('id', row.id)

    const { data } = await mara.client.from(table).select('deleted_with').eq('id', row.id).single()
    expect(data).toEqual({ deleted_with: null })
  })

  it('changes nothing when the same upload comes two times, also after another phone deleted it', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const row = entry(await newCustomer(mara))

    expect((await mara.client.from(table).upsert(row)).error).toBeNull()
    expect((await mara.client.from(table).upsert(row)).error).toBeNull()
    await ben.client.from(table).update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', row.id)
    expect((await mara.client.from(table).upsert(row)).error).toBeNull()

    const { data } = await mara.client.from(table).select('amount_centavos, logged_by, deleted_by').eq('id', row.id).single()
    expect(data).toEqual({ amount_centavos: 6000, logged_by: mara.id, deleted_by: ben.id })
    const { data: lines } = await mara.client.from('change_log').select('action').eq('record_id', row.id).order('id')
    expect(lines).toEqual([{ action: 'create' }, { action: 'delete' }])
  })
})

describe('Upload of an Utang payment and a Write-off from the phone', () => {
  const opened: { db: PowerSyncDatabase; dir: string }[] = []
  afterEach(async () => {
    for (const { db, dir } of opened.splice(0)) {
      await db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('uploads both under the login of the Staff member on the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const customerId = await newCustomer(mara)
    const payment = { ...entry(customerId), logged_by: ben.id }
    const writeOff = { ...entry(customerId, { amount_centavos: 4000 }), logged_by: ben.id }
    const dir = mkdtempSync(join(tmpdir(), 'alzar-upload-'))
    const phone = new PowerSyncDatabase({ schema: AppSchema, database: { dbFilename: 'alzar.db', dbLocation: dir } })
    await phone.init()
    opened.push({ db: phone, dir })
    for (const [table, columns] of [
      ['utang_payments', payment],
      ['write_offs', writeOff],
    ] as const) {
      await phone.execute(`INSERT INTO ${table} (${Object.keys(columns).join(', ')}) VALUES (${Object.keys(columns).map(() => '?').join(', ')})`, Object.values(columns))
      await new SupabaseConnector(mara.client, 'https://powersync.test').uploadData(phone)
    }

    expect((await mara.client.from('utang_payments').select('id, amount_centavos, logged_by').eq('id', payment.id)).data).toEqual([{ id: payment.id, amount_centavos: 6000, logged_by: mara.id }])
    expect((await mara.client.from('write_offs').select('id, amount_centavos, logged_by').eq('id', writeOff.id)).data).toEqual([{ id: writeOff.id, amount_centavos: 4000, logged_by: mara.id }])
    expect(await phone.getNextCrudTransaction()).toBeNull()
  })
})

describe('Change log lines of an Utang payment and a Write-off', () => {
  it.each(KINDS)('has a line when staff log or Delete a $name, with its amount, its Customer, and its day when that is not the day of typing', async ({ table, kind, name }) => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const customerId = await newCustomer(mara)
    // Typed at 7:00 PM on Dec 14 in Manila: one for the page of Dec 12, one for the page of that day.
    const late = entry(customerId, { business_day: '2026-12-12', amount_centavos: 1500 })
    const sameDay = entry(customerId)
    await mara.client.from(table).insert(late)
    await mara.client.from(table).insert(sameDay)
    await ben.client.from(table).update({ deleted_at: '2026-12-14T12:00:00.000Z' }).eq('id', late.id)

    const { data } = await mara.client
      .from('change_log')
      .select('record_id, changed_at, staff_name, record_kind, record_name, action, new_value, business_day, customer_name')
      .in('record_id', [late.id, sameDay.id])
      .order('id')
    const line = { record_kind: kind, record_name: name, customer_name: 'Ana Reyes' }
    expect(data).toEqual([
      { ...line, record_id: late.id, changed_at: '2026-12-14T11:00:00+00:00', staff_name: 'Mara', action: 'create', new_value: '1500', business_day: '2026-12-12' },
      { ...line, record_id: sameDay.id, changed_at: '2026-12-14T11:00:00+00:00', staff_name: 'Mara', action: 'create', new_value: '6000', business_day: null },
      { ...line, record_id: late.id, changed_at: '2026-12-14T12:00:00+00:00', staff_name: 'Ben', action: 'delete', new_value: '1500', business_day: '2026-12-12' },
    ])
  })

  it('is found by the Utang filter of the reader, with the lines of Utang, and not by the other filters', async () => {
    const mara = await newStaffMember('Mara')
    const read = readChangeLogWith(mara.client)
    // A year of its own, so the reader finds only these lines.
    const year = 2200 + randomInt(700)
    const customerId = await newCustomer(mara)
    const productId = randomUUID()
    await mara.client.from('products').insert({ id: productId, name: 'Round gallon refill', base_price_centavos: 1500 })
    const at = (hour: number) => ({ business_day: `${year}-12-14`, logged_at: `${year}-12-14T0${hour}:00:00.000Z` })
    await mara.client.from('utangs').insert({
      id: randomUUID(),
      customer_id: customerId,
      product_id: productId,
      units: 5,
      unit_price_centavos: 1500,
      delivery_fee_centavos: 500,
      total_centavos: 10000,
      ...at(1),
    })
    await mara.client.from('utang_payments').insert(entry(customerId, at(2)))
    await mara.client.from('write_offs').insert(entry(customerId, { ...at(3), amount_centavos: 4000 }))
    const after = { changed_at: `${year}-12-15T00:00:00.000Z`, id: 0 }

    const lines = await read({ kind: 'utang', after, limit: 3 })
    expect(lines.map((l) => [l.record_kind, l.new_value, l.customer_name])).toEqual([
      ['write_off', '4000', 'Ana Reyes'],
      ['utang_payment', '6000', 'Ana Reyes'],
      ['utang', '10000', 'Ana Reyes'],
    ])
    expect((await read({ kind: 'order', after, limit: 50 })).some((l) => l.changed_at.startsWith(String(year)))).toBe(false)
  })
})

describe('The Wipe with Utang payments and Write-offs', () => {
  const DAY = 86_400_000
  const longAgo = () => new Date(Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))).toISOString()

  // Before #103, the Delete of a Customer left their payments and Write-offs. Now it takes them, so the Wipe removes both.
  it.each(KINDS)('removes a wiped Customer with the $name that the Delete took, and never fails on them', async ({ table }) => {
    const mara = await newStaffMember('Mara')
    const deleted = longAgo()
    const customerId = await newCustomer(mara)
    const row = entry(customerId)
    await mara.client.from(table).insert(row)
    await mara.client.from('customers').update({ deleted_at: deleted }).eq('id', customerId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(Date.parse(deleted) + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('customers').select('id').eq('id', customerId)).data).toEqual([])
    expect((await asOwner().from(table).select('id').eq('id', row.id)).data).toEqual([])
  })

  it('removes a wiped Customer with their deleted payments and Write-offs and their Change log lines', async () => {
    const mara = await newStaffMember('Mara')
    const deleted = longAgo()
    const customerId = await newCustomer(mara)
    const payment = entry(customerId)
    const writeOff = entry(customerId)
    await mara.client.from('utang_payments').insert(payment)
    await mara.client.from('write_offs').insert(writeOff)
    await mara.client.from('utang_payments').update({ deleted_at: deleted }).eq('id', payment.id)
    await mara.client.from('write_offs').update({ deleted_at: deleted }).eq('id', writeOff.id)
    await mara.client.from('customers').update({ deleted_at: deleted }).eq('id', customerId)

    expect((await asOwner().rpc('wipe', { as_of: new Date(Date.parse(deleted) + 31 * DAY).toISOString() })).error).toBeNull()

    expect((await asOwner().from('customers').select('id').eq('id', customerId)).data).toEqual([])
    expect((await asOwner().from('utang_payments').select('id').eq('id', payment.id)).data).toEqual([])
    expect((await asOwner().from('write_offs').select('id').eq('id', writeOff.id)).data).toEqual([])
    expect((await asOwner().from('change_log').select('id').in('record_id', [customerId, payment.id, writeOff.id])).data).toEqual([])
  })
})
