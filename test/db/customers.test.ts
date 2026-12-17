import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, signedOut, type TestStaff } from './helpers'

/** A Customer as the phone uploads it. */
function customer(fields: Partial<Record<string, unknown>> = {}) {
  return { id: randomUUID(), name: 'Ana Reyes', address: 'Purok 4, house with the blue gate', created_at: '2026-12-14T01:00:00.000Z', last_changed_at: '2026-12-14T01:00:00.000Z', ...fields }
}

async function addCustomer(staff: TestStaff, fields: Partial<Record<string, unknown>> = {}): Promise<string> {
  const row = customer(fields)
  const { error } = await staff.client.from('customers').insert(row)
  if (error) throw error
  return row.id
}

describe('Customers', () => {
  it('lets a signed-in Staff member add a Customer with a phone-made ID and read it back', async () => {
    const mara = await newStaffMember('Mara')
    const row = customer()

    const { error } = await mara.client.from('customers').insert(row)
    expect(error).toBeNull()

    const { data } = await mara.client.from('customers').select('id, name, address, created_at, deleted_at').eq('id', row.id).single()
    expect(data).toEqual({ id: row.id, name: 'Ana Reyes', address: 'Purok 4, house with the blue gate', created_at: '2026-12-14T01:00:00+00:00', deleted_at: null })
  })

  it('refuses to read Customers without a signed-in login', async () => {
    const { data, error } = await signedOut().from('customers').select('id')

    expect(data).toBeNull()
    expect(error?.code).toBe('42501')
  })

  it('refuses to add or change a Customer without a signed-in login', async () => {
    const mara = await newStaffMember('Mara')
    const id = await addCustomer(mara)

    const { error: addError } = await signedOut().from('customers').insert(customer())
    expect(addError?.code).toBe('42501')

    await signedOut().from('customers').update({ name: 'Someone else' }).eq('id', id)
    const { data } = await mara.client.from('customers').select('name').eq('id', id).single()
    expect(data).toEqual({ name: 'Ana Reyes' })
  })

  it('refuses a Customer with a blank name', async () => {
    const mara = await newStaffMember('Mara')

    const { error: blank } = await mara.client.from('customers').insert(customer({ name: '  ' }))
    const { error: empty } = await mara.client.from('customers').insert(customer({ name: '', address: '' }))

    expect(blank?.code).toBe('23514')
    expect(empty?.code).toBe('23514')
  })

  // Ticket #96: the paper often has no address. A missing address is empty text, because the old version shows null as a word.
  it('accepts a Customer with no address, as empty text', async () => {
    const mara = await newStaffMember('Mara')
    const empty = customer({ address: '' })
    const missing: Partial<ReturnType<typeof customer>> = customer()
    delete missing.address

    const { error: emptyError } = await mara.client.from('customers').insert(empty)
    const { error: missingError } = await mara.client.from('customers').insert(missing)

    expect(emptyError).toBeNull()
    expect(missingError).toBeNull()
    const { data } = await mara.client.from('customers').select('id, address').in('id', [empty.id, missing.id])
    expect(data?.map((c) => c.address)).toEqual(['', ''])
  })

  it('lets staff add a first address to a Customer with none, and clear it again', async () => {
    const mara = await newStaffMember('Mara')
    const id = await addCustomer(mara, { address: '' })

    const { error: added } = await mara.client.from('customers').update({ address: 'Purok 4', address_changed_at: '2026-12-14T02:00:00.000Z', last_changed_at: '2026-12-14T02:00:00.000Z' }).eq('id', id)
    expect(added).toBeNull()
    expect((await mara.client.from('customers').select('address').eq('id', id).single()).data).toEqual({ address: 'Purok 4' })

    const { error: cleared } = await mara.client.from('customers').update({ address: '', address_changed_at: '2026-12-14T03:00:00.000Z', last_changed_at: '2026-12-14T03:00:00.000Z' }).eq('id', id)
    expect(cleared).toBeNull()
    expect((await mara.client.from('customers').select('address').eq('id', id).single()).data).toEqual({ address: '' })
  })

  it('lets two Customers share a name', async () => {
    const mara = await newStaffMember('Mara')

    await addCustomer(mara, { name: 'Ana Reyes', address: 'Purok 4' })
    const { error } = await mara.client.from('customers').insert(customer({ name: 'Ana Reyes', address: 'Purok 1' }))

    expect(error).toBeNull()
  })

  it('records the login as "created by" and "last changed by", and ignores values from the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')

    const id = await addCustomer(mara, { created_by: ben.id, last_changed_by: ben.id })

    const { data } = await mara.client.from('customers').select('created_by, last_changed_by').eq('id', id).single()
    expect(data).toEqual({ created_by: mara.id, last_changed_by: mara.id })
  })

  it('records who last changed a Customer and when on the phone, and keeps who created it', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = await addCustomer(mara)

    await ben.client.from('customers').update({ address: 'Purok 5', address_changed_at: '2026-12-14T03:00:00.000Z', last_changed_by: mara.id, last_changed_at: '2026-12-14T03:00:00.000Z', created_by: ben.id }).eq('id', id)

    const { data } = await mara.client.from('customers').select('address, created_by, last_changed_by, last_changed_at').eq('id', id).single()
    expect(data).toEqual({ address: 'Purok 5', created_by: mara.id, last_changed_by: ben.id, last_changed_at: '2026-12-14T03:00:00+00:00' })
  })

  // Since the Wipe (#34), an Order that names no Customer is dropped without an error, so a long-offline phone does not
  // block its upload queue on an Order for a wiped Customer.
  it('lets an Order name a saved Customer and drops, without an error, one that names no Customer', async () => {
    const mara = await newStaffMember('Mara')
    const productId = randomUUID()
    await mara.client.from('products').insert({ id: productId, name: 'Round gallon refill', base_price_centavos: 2800 })
    const customerId = await addCustomer(mara)
    const order = (customer_id: string) => ({
      id: randomUUID(),
      product_id: productId,
      customer_id,
      type: 'walk-in',
      quantity: 1,
      unit_price_centavos: 2800,
      delivery_fee_centavos: 0,
      total_centavos: 2800,
      logged_at: '2026-12-14T01:23:45.678Z',
    })

    const unknown = order(randomUUID())
    const { error: saved } = await mara.client.from('orders').insert(order(customerId))
    const { error: dropped } = await mara.client.from('orders').insert(unknown)
    const { data: stored } = await mara.client.from('orders').select('id').eq('id', unknown.id)

    expect(saved).toBeNull()
    expect(dropped).toBeNull()
    expect(stored).toEqual([])
  })
})
