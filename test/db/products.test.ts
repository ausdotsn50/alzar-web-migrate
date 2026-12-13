import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, signedOut } from './helpers'

describe('Products', () => {
  it('lets a signed-in Staff member add a Product with a phone-made ID and read it back', async () => {
    const mara = await newStaffMember('Mara')
    const id = randomUUID()

    const { error } = await mara.client.from('products').insert({ id, name: 'Round gallon refill', base_price_centavos: 2800 })
    expect(error).toBeNull()

    const { data } = await mara.client.from('products').select('id, name, base_price_centavos').eq('id', id).single()
    expect(data).toEqual({ id, name: 'Round gallon refill', base_price_centavos: 2800 })
  })

  it('refuses to read Products without a signed-in login', async () => {
    const { data, error } = await signedOut().from('products').select('id')

    expect(data).toBeNull()
    expect(error?.code).toBe('42501')
  })

  it('refuses to add a Product without a signed-in login', async () => {
    const { error } = await signedOut().from('products').insert({ id: randomUUID(), name: 'Slim gallon refill', base_price_centavos: 2500 })

    expect(error?.code).toBe('42501')
  })

  it('records the login as "created by" and ignores a value from the phone', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = randomUUID()

    await mara.client.from('products').insert({ id, name: 'Slim gallon refill', base_price_centavos: 2500, created_by: ben.id, last_changed_by: ben.id })

    const { data } = await mara.client.from('products').select('created_by, last_changed_by').eq('id', id).single()
    expect(data).toEqual({ created_by: mara.id, last_changed_by: mara.id })
  })

  it('records who last changed a Product and keeps who created it', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const id = randomUUID()
    await mara.client.from('products').insert({ id, name: 'Slim gallon refill', base_price_centavos: 2500 })

    await ben.client.from('products').update({ base_price_centavos: 3000, created_by: ben.id }).eq('id', id)

    const { data } = await mara.client.from('products').select('base_price_centavos, created_by, last_changed_by').eq('id', id).single()
    expect(data).toEqual({ base_price_centavos: 3000, created_by: mara.id, last_changed_by: ben.id })
  })

  it('lets a signed-in Staff member read Staff member names', async () => {
    const mara = await newStaffMember('Mara')

    const { data } = await mara.client.from('staff').select('name').eq('id', mara.id).single()
    expect(data).toEqual({ name: 'Mara' })
  })

  it('refuses to read Staff member names without a signed-in login', async () => {
    const { error } = await signedOut().from('staff').select('name')

    expect(error?.code).toBe('42501')
  })
})
