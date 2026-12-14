import { describe, expect, it } from 'vitest'
import { newStaffMember, signedOut } from './helpers'

describe('Station setting', () => {
  it('has one Station setting with a Delivery fee that a signed-in Staff member can read', async () => {
    const mara = await newStaffMember('Mara')

    const { data, error } = await mara.client.from('station_settings').select('id, delivery_fee_centavos').single()

    expect(error).toBeNull()
    expect(data).toEqual({ id: 'station', delivery_fee_centavos: expect.any(Number) })
  })

  it('refuses to read or change the Station setting without a signed-in login', async () => {
    const { error: readError } = await signedOut().from('station_settings').select('id')
    const { error: changeError } = await signedOut().from('station_settings').update({ delivery_fee_centavos: 0 }).eq('id', 'station')

    expect(readError?.code).toBe('42501')
    expect(changeError?.code).toBe('42501')
  })

  it('lets a Staff member change the Delivery fee, and records the login and the phone time', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')

    const { error } = await mara.client
      .from('station_settings')
      .update({ delivery_fee_centavos: 700, last_changed_by: ben.id, last_changed_at: '2026-12-14T02:00:00.000Z' })
      .eq('id', 'station')
    expect(error).toBeNull()

    const { data } = await mara.client.from('station_settings').select('delivery_fee_centavos, last_changed_by, last_changed_at').single()
    expect(data).toEqual({ delivery_fee_centavos: 700, last_changed_by: mara.id, last_changed_at: '2026-12-14T02:00:00+00:00' })
  })

  it('refuses a negative Delivery fee', async () => {
    const mara = await newStaffMember('Mara')

    const { error } = await mara.client.from('station_settings').update({ delivery_fee_centavos: -1 }).eq('id', 'station')

    expect(error?.code).toBe('23514')
  })

  it('keeps the minimum version out of reach of a login, and refuses a second Station setting', async () => {
    const mara = await newStaffMember('Mara')
    const { data: before } = await mara.client.from('station_settings').select('minimum_version').single()

    await mara.client.from('station_settings').update({ minimum_version: '9999.12.31-1' }).eq('id', 'station')
    const { error: insertError } = await mara.client.from('station_settings').insert({ id: 'other', delivery_fee_centavos: 0 })

    const { data: after } = await mara.client.from('station_settings').select('minimum_version').single()
    expect(after).toEqual(before)
    expect(insertError?.code).toBe('42501')
  })
})
