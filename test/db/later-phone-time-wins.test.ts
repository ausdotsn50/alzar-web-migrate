import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, type TestStaff } from './helpers'

// Two phones change one record while offline. Each upload sends only the changed fields, each with the phone
// time of its change, as PowerSync does. The server keeps, for each field, the value with the later phone time.

const EARLY = '2026-12-14T01:00:00.000Z'
const MIDDLE = '2026-12-14T02:00:00.000Z'
const LATE = '2026-12-14T03:00:00.000Z'

async function newProduct(staff: TestStaff): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({
    id,
    name: 'Round gallon refill',
    base_price_centavos: 2800,
    created_at: EARLY,
    last_changed_at: EARLY,
    name_changed_at: EARLY,
    base_price_centavos_changed_at: EARLY,
  })
  if (error) throw error
  return id
}

async function product(staff: TestStaff, id: string) {
  const { data, error } = await staff.client.from('products').select('name, base_price_centavos, last_changed_by, last_changed_at').eq('id', id).single()
  if (error) throw error
  return data
}

describe('Later phone time wins per field', () => {
  it('keeps the price with the later phone time when it arrives first', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)

    await ben.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: LATE, last_changed_at: LATE }).eq('id', id)
    const { error } = await mara.client.from('products').update({ base_price_centavos: 2900, base_price_centavos_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)

    expect(error).toBeNull()
    expect(await product(mara, id)).toMatchObject({ base_price_centavos: 3000, last_changed_by: ben.id, last_changed_at: '2026-12-14T03:00:00+00:00' })
  })

  it('keeps the price with the later phone time when it arrives last', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)

    await mara.client.from('products').update({ base_price_centavos: 2900, base_price_centavos_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)
    await ben.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: LATE, last_changed_at: LATE }).eq('id', id)

    expect(await product(mara, id)).toMatchObject({ base_price_centavos: 3000, last_changed_by: ben.id, last_changed_at: '2026-12-14T03:00:00+00:00' })
  })

  it('keeps both changes when two phones change different fields', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)

    await ben.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: LATE, last_changed_at: LATE }).eq('id', id)
    await mara.client.from('products').update({ name: 'Round gallon', name_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)

    expect(await product(mara, id)).toMatchObject({ name: 'Round gallon', base_price_centavos: 3000, last_changed_by: ben.id, last_changed_at: '2026-12-14T03:00:00+00:00' })
  })

  it('does the same for the address of a Customer', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = randomUUID()
    await mara.client.from('customers').insert({ id, name: 'Ana Reyes', address: 'Purok 4', created_at: EARLY, last_changed_at: EARLY, name_changed_at: EARLY, address_changed_at: EARLY })

    await ben.client.from('customers').update({ address: 'Purok 5', address_changed_at: LATE, last_changed_at: LATE }).eq('id', id)
    await mara.client.from('customers').update({ address: 'Purok 1', address_changed_at: MIDDLE, name: 'Ana R. Reyes', name_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)

    const { data } = await mara.client.from('customers').select('name, address').eq('id', id).single()
    expect(data).toEqual({ name: 'Ana R. Reyes', address: 'Purok 5' })
  })

  it('does the same for the Delivery fee', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const { data: before } = await mara.client.from('station_settings').select('delivery_fee_centavos_changed_at').single()
    const later = new Date(Math.max(Date.parse(before!.delivery_fee_centavos_changed_at), Date.now()) + 60_000)
    const latest = new Date(later.getTime() + 60_000)

    await ben.client.from('station_settings').update({ delivery_fee_centavos: 700, delivery_fee_centavos_changed_at: latest.toISOString(), last_changed_at: latest.toISOString() }).eq('id', 'station')
    await mara.client.from('station_settings').update({ delivery_fee_centavos: 600, delivery_fee_centavos_changed_at: later.toISOString(), last_changed_at: later.toISOString() }).eq('id', 'station')

    const { data } = await mara.client.from('station_settings').select('delivery_fee_centavos, last_changed_by').single()
    expect(data).toEqual({ delivery_fee_centavos: 700, last_changed_by: ben.id })
  })

  it('keeps who last changed a record when the change that arrives loses on every field', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)
    await ben.client.from('products').update({ name: 'Round gallon', name_changed_at: LATE, last_changed_at: LATE }).eq('id', id)

    await mara.client.from('products').update({ name: 'Round', name_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)

    expect(await product(mara, id)).toMatchObject({ name: 'Round gallon', last_changed_by: ben.id, last_changed_at: '2026-12-14T03:00:00+00:00' })
  })

  it('ends with the same value whichever order two changes with the same phone time arrive in', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const first = await newProduct(mara)
    const second = await newProduct(mara)
    const maraChange = { name: 'Round gallon', name_changed_at: MIDDLE, last_changed_at: MIDDLE }
    const benChange = { name: 'Round refill', name_changed_at: MIDDLE, last_changed_at: MIDDLE }

    await mara.client.from('products').update(maraChange).eq('id', first)
    await ben.client.from('products').update(benChange).eq('id', first)
    await ben.client.from('products').update(benChange).eq('id', second)
    await mara.client.from('products').update(maraChange).eq('id', second)

    const a = await product(mara, first)
    const b = await product(mara, second)
    expect(a.name).toBe(b.name)
  })

  it('uses the phone time of the edit, not the time it arrives: an old offline edit loses to a newer synced one', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await newProduct(mara)
    await ben.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: LATE, last_changed_at: LATE }).eq('id', id)

    // Mara's phone was offline since MIDDLE and syncs now.
    await mara.client.from('products').update({ base_price_centavos: 2500, base_price_centavos_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)
    await mara.client.from('products').update({ base_price_centavos: 2500, base_price_centavos_changed_at: MIDDLE, last_changed_at: MIDDLE }).eq('id', id)

    expect(await product(mara, id)).toMatchObject({ base_price_centavos: 3000 })
  })
})

