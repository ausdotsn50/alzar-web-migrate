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

    const later = new Date(Date.now() + 60_000).toISOString()
    await ben.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: later, last_changed_at: later, created_by: ben.id }).eq('id', id)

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

  it('refuses a Product with a blank name, with no base price, or with a base price of ₱0', async () => {
    const mara = await newStaffMember('Mara')

    const { error: noName } = await mara.client.from('products').insert({ id: randomUUID(), name: ' ', base_price_centavos: 2800 })
    const { error: noPrice } = await mara.client.from('products').insert({ id: randomUUID(), name: 'Round gallon refill' })
    const { error: zeroPrice } = await mara.client.from('products').insert({ id: randomUUID(), name: 'Round gallon refill', base_price_centavos: 0 })

    expect(noName?.code).toBe('23514')
    expect(noPrice?.code).toBe('23502')
    expect(zeroPrice?.code).toBe('23514')
  })

  it('leaves the saved unit price and total of past Orders as they were after a price change', async () => {
    const mara = await newStaffMember('Mara')
    const productId = randomUUID()
    await mara.client.from('products').insert({ id: productId, name: 'Round gallon refill', base_price_centavos: 2800 })
    const orderId = randomUUID()
    await mara.client.from('orders').insert({
      id: orderId,
      product_id: productId,
      type: 'walk-in',
      quantity: 2,
      unit_price_centavos: 2800,
      delivery_fee_centavos: 0,
      total_centavos: 5600,
      logged_at: '2026-12-14T01:23:45.678Z',
    })

    const later = new Date(Date.now() + 60_000).toISOString()
    const { error } = await mara.client.from('products').update({ base_price_centavos: 3000, base_price_centavos_changed_at: later, last_changed_at: later }).eq('id', productId)
    expect(error).toBeNull()
    const { data: changed } = await mara.client.from('products').select('base_price_centavos').eq('id', productId).single()
    expect(changed).toEqual({ base_price_centavos: 3000 })

    const { data } = await mara.client.from('orders').select('unit_price_centavos, total_centavos').eq('id', orderId).single()
    expect(data).toEqual({ unit_price_centavos: 2800, total_centavos: 5600 })
  })
})

