import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newStaffMember, signedOut } from './helpers'

// Ticket #31: the Expense record.

function expense(amount = 15000) {
  return { id: randomUUID(), title: 'Electricity', amount_centavos: amount, logged_at: '2026-12-14T01:30:00.000Z' }
}

describe('Expenses', () => {
  it('lets a signed-in Staff member log an Expense with a phone-made ID, and records the login as "logged by"', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const e = expense()

    const { error } = await mara.client.from('expenses').insert({ ...e, logged_by: ben.id })
    expect(error).toBeNull()

    const { data } = await ben.client.from('expenses').select('id, title, amount_centavos, logged_by, logged_at, deleted_at').eq('id', e.id).single()
    expect(data).toEqual({ ...e, logged_by: mara.id, logged_at: '2026-12-14T01:30:00+00:00', deleted_at: null })
  })

  it('refuses an Expense without a signed-in login, and refuses to show Expenses to one', async () => {
    expect((await signedOut().from('expenses').insert(expense())).error).not.toBeNull()
    expect((await signedOut().from('expenses').select('id')).data ?? []).toEqual([])
  })

  it('refuses an amount of ₱0, an empty title, and an amount above ₱99,999.99', async () => {
    const mara = await newStaffMember('Mara')
    expect((await mara.client.from('expenses').insert(expense(0))).error?.code).toBe('23514')
    expect((await mara.client.from('expenses').insert({ ...expense(), title: '  ' })).error?.code).toBe('23514')
    expect((await mara.client.from('expenses').insert(expense(10_000_000))).error?.code).toBe('23514')
  })

  it('refuses any change to an Expense, and says why', async () => {
    const mara = await newStaffMember('Mara')
    const e = expense()
    await mara.client.from('expenses').insert(e)

    const { error } = await mara.client.from('expenses').update({ amount_centavos: 20000 }).eq('id', e.id)

    expect(error?.message).toBe('An Expense cannot change. Delete it and log it again.')
  })

  it('lets a Staff member Delete an Expense, records the login as "deleted by", and keeps the first of two Deletes', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const e = expense()
    await mara.client.from('expenses').insert(e)

    expect((await ben.client.from('expenses').update({ deleted_at: '2026-12-14T02:00:00.000Z', deleted_by: mara.id }).eq('id', e.id)).error).toBeNull()
    expect((await mara.client.from('expenses').update({ deleted_at: '2026-12-14T02:05:00.000Z' }).eq('id', e.id)).error).toBeNull()

    const { data } = await mara.client.from('expenses').select('deleted_at, deleted_by').eq('id', e.id).single()
    expect(data).toEqual({ deleted_at: '2026-12-14T02:00:00+00:00', deleted_by: ben.id })
  })

  it('refuses to bring back a deleted Expense through a change', async () => {
    const mara = await newStaffMember('Mara')
    const e = expense()
    await mara.client.from('expenses').insert({ ...e, deleted_at: '2026-12-14T02:00:00.000Z' })

    const { error } = await mara.client.from('expenses').update({ deleted_at: null }).eq('id', e.id)

    expect(error?.message).toBe('An Expense cannot change. Delete it and log it again.')
  })

  it('accepts the same upload twice, as the phone sends it again after a dropped answer', async () => {
    const mara = await newStaffMember('Mara')
    const e = expense()
    await mara.client.from('expenses').upsert(e)

    expect((await mara.client.from('expenses').upsert(e)).error).toBeNull()
  })
})
