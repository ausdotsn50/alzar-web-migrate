import { randomInt, randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { readDeletedWith, restoreWith } from '../../src/backend/server'
import { asOwner, newStaffMember, type TestStaff } from './helpers'

// Ticket #103: the Delete of a Customer or a Product takes all of its entries, as it takes Orders (ticket #29). The
// Delete of a Customer takes their Orders, Utang, Utang payments, and Write-offs. The Delete of a Product takes its
// Orders, Delivery counts, and Utang. A Restore brings back only what its own Delete took. The names are made up.

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()

type EntryTable = 'orders' | 'delivery_counts' | 'utangs' | 'utang_payments' | 'write_offs'

/** A Product and a Customer with names of their own, so lists and lines find only this test's records. */
async function productAndCustomer(staff: TestStaff) {
  const productName = `Round ${randomUUID().slice(0, 8)}`
  const customerName = `Customer ${randomUUID().slice(0, 8)}`
  const productId = randomUUID()
  const customerId = randomUUID()
  const product = await staff.client.from('products').insert({ id: productId, name: productName, base_price_centavos: 1500 })
  const customer = await staff.client.from('customers').insert({ id: customerId, name: customerName, address: '' })
  if (product.error ?? customer.error) throw product.error ?? customer.error
  return { productId, customerId, productName, customerName }
}

type Both = Awaited<ReturnType<typeof productAndCustomer>>

/**
 * One entry as the phone uploads it, without sending it: a walk-in Utang order of 1 × ₱15.00, or 5 units at ₱15.00 +
 * ₱5.00 (₱100.00), or ₱40.00 for a payment or a Write-off.
 */
function entryRow(table: EntryTable, { productId, customerId }: Pick<Both, 'productId' | 'customerId'>, fields: Record<string, unknown> = {}) {
  const common = { id: randomUUID(), logged_at: '2026-12-14T03:00:00.000Z' }
  const units = { business_day: '2026-12-14', product_id: productId, units: 5, unit_price_centavos: 1500, delivery_fee_centavos: 500, total_centavos: 10000 }
  const rows: Record<EntryTable, Record<string, unknown>> = {
    orders: {
      product_id: productId,
      customer_id: customerId,
      type: 'walk-in',
      quantity: 1,
      unit_price_centavos: 1500,
      delivery_fee_centavos: 0,
      total_centavos: 1500,
      is_utang: true,
    },
    delivery_counts: units,
    utangs: { ...units, customer_id: customerId },
    utang_payments: { business_day: '2026-12-14', customer_id: customerId, amount_centavos: 4000 },
    write_offs: { business_day: '2026-12-14', customer_id: customerId, amount_centavos: 4000 },
  }
  return { ...common, ...rows[table], ...fields } as { id: string } & Record<string, unknown>
}

async function logEntry(
  staff: TestStaff,
  table: EntryTable,
  both: Pick<Both, 'productId' | 'customerId'>,
  fields: Record<string, unknown> = {},
): Promise<string> {
  const row = entryRow(table, both, fields)
  const { error } = await staff.client.from(table).insert(row)
  if (error) throw error
  return row.id
}

async function deleteRecord(staff: TestStaff, table: string, id: string, at = minutesAgo(30)) {
  const { error } = await staff.client.from(table).update({ deleted_at: at }).eq('id', id)
  if (error) throw error
}

async function stateOf(table: string, id: string) {
  const { data, error } = await asOwner().from(table).select('deleted_at, deleted_by, deleted_with').eq('id', id).single()
  if (error) throw error
  return data
}

const ITEM_LINE = 'action, orders_count, delivery_counts_count, utangs_count, utang_payments_count, write_offs_count'

async function itemLines(id: string) {
  const { data, error } = await asOwner().from('change_log').select(ITEM_LINE).eq('record_id', id).neq('action', 'create').order('id')
  if (error) throw error
  return data
}

describe('The Delete of a Customer', () => {
  it('takes their Orders, Utang, Utang payments, and Write-offs, with its time and "deleted by", and records the Delete on each', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const both = await productAndCustomer(mara)
    const tables = ['orders', 'utangs', 'utang_payments', 'write_offs'] as const
    const ids = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, await logEntry(mara, t, both)])))
    const deliveryCount = await logEntry(mara, 'delivery_counts', both)
    const deleted = minutesAgo(30)

    await deleteRecord(ben, 'customers', both.customerId, deleted)

    for (const table of tables) {
      const state = await stateOf(table, ids[table])
      expect(state).toEqual({ deleted_at: expect.any(String), deleted_by: ben.id, deleted_with: both.customerId })
      expect(Date.parse(state.deleted_at)).toBe(Date.parse(deleted))
    }
    // A Delivery count has no Customer, so it stays.
    expect(await stateOf('delivery_counts', deliveryCount)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
  })

  it('leaves an entry deleted on its own before with its own Delete, and the entries of other customers', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const other = await productAndCustomer(mara)
    const alone = await logEntry(mara, 'utang_payments', both)
    const ofOther = await logEntry(mara, 'utang_payments', { productId: both.productId, customerId: other.customerId })
    const before = minutesAgo(60)
    await deleteRecord(mara, 'utang_payments', alone, before)

    await deleteRecord(mara, 'customers', both.customerId)

    const state = await stateOf('utang_payments', alone)
    expect(state).toMatchObject({ deleted_by: mara.id, deleted_with: null })
    expect(Date.parse(state.deleted_at)).toBe(Date.parse(before))
    expect(await stateOf('utang_payments', ofOther)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
  })

  it('stays one Change log line, with the count of each kind that went with it', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    await logEntry(mara, 'orders', both)
    const taken = [
      await logEntry(mara, 'utangs', both),
      await logEntry(mara, 'utangs', both),
      await logEntry(mara, 'utang_payments', both),
      await logEntry(mara, 'write_offs', both),
    ]

    await deleteRecord(mara, 'customers', both.customerId)

    expect(await itemLines(both.customerId)).toEqual([
      { action: 'delete', orders_count: 1, delivery_counts_count: null, utangs_count: 2, utang_payments_count: 1, write_offs_count: 1 },
    ])
    // The entries that went with it have no Delete line of their own.
    const { data } = await asOwner().from('change_log').select('record_id').in('record_id', taken).eq('action', 'delete')
    expect(data).toEqual([])
  })
})

describe('The Delete of a Product', () => {
  it('takes its Orders, Delivery counts, and Utang, and leaves the Utang payments and Write-offs', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const order = await logEntry(mara, 'orders', both)
    const count = await logEntry(mara, 'delivery_counts', both)
    const utang = await logEntry(mara, 'utangs', both)
    const payment = await logEntry(mara, 'utang_payments', both)
    const writeOff = await logEntry(mara, 'write_offs', both)

    await deleteRecord(mara, 'products', both.productId)

    for (const [table, id] of [
      ['orders', order],
      ['delivery_counts', count],
      ['utangs', utang],
    ] as const) {
      expect(await stateOf(table, id)).toMatchObject({ deleted_by: mara.id, deleted_with: both.productId })
    }
    expect(await stateOf('utang_payments', payment)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
    expect(await stateOf('write_offs', writeOff)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
    expect(await itemLines(both.productId)).toEqual([
      { action: 'delete', orders_count: 1, delivery_counts_count: 1, utangs_count: 1, utang_payments_count: null, write_offs_count: null },
    ])
  })

  it('leaves the Customer overpaid by what they paid, and its Restore brings back what they owe', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    // ₱100.00 of Utang for Product X, and the Customer paid ₱40.00.
    await logEntry(mara, 'utangs', both)
    await logEntry(mara, 'utang_payments', both)
    const balance = async () => {
      const sum = async (table: string, column: string) => {
        const { data } = await asOwner().from(table).select(column).eq('customer_id', both.customerId).is('deleted_at', null)
        return (data as unknown as Record<string, number>[]).reduce((s, r) => s + r[column], 0)
      }
      return (await sum('utangs', 'total_centavos')) - (await sum('utang_payments', 'amount_centavos')) - (await sum('write_offs', 'amount_centavos'))
    }

    await deleteRecord(mara, 'products', both.productId)
    expect(await balance()).toBe(-4000)

    await restoreWith(mara.client)({ kind: 'product', id: both.productId })
    expect(await balance()).toBe(6000)
  })
})

describe('The Restore of a Customer or a Product', () => {
  it('brings back only what its own Delete took, and an entry deleted on its own before stays deleted', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const both = await productAndCustomer(mara)
    const alone = await logEntry(mara, 'write_offs', both)
    const taken = {
      utangs: await logEntry(mara, 'utangs', both),
      utang_payments: await logEntry(mara, 'utang_payments', both),
      write_offs: await logEntry(mara, 'write_offs', both),
    }
    await deleteRecord(mara, 'write_offs', alone, minutesAgo(60))
    await deleteRecord(mara, 'customers', both.customerId)

    // The answer stays the number of Orders that came back.
    expect(await restoreWith(ben.client)({ kind: 'customer', id: both.customerId })).toBe(0)

    for (const [table, id] of Object.entries(taken)) expect(await stateOf(table, id)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
    expect(await stateOf('write_offs', alone)).toMatchObject({ deleted_with: null, deleted_by: mara.id })
    expect((await stateOf('write_offs', alone)).deleted_at).not.toBeNull()
    expect((await itemLines(both.customerId)).at(-1)).toEqual({
      action: 'restore',
      orders_count: 0,
      delivery_counts_count: null,
      utangs_count: 1,
      utang_payments_count: 1,
      write_offs_count: 1,
    })
  })

  it('moves an Utang whose Product is still deleted to that Delete, and the Product brings it back', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const utang = await logEntry(mara, 'utangs', both)
    const count = await logEntry(mara, 'delivery_counts', both)
    await deleteRecord(mara, 'customers', both.customerId, minutesAgo(40))
    await deleteRecord(mara, 'products', both.productId, minutesAgo(30))

    await restoreWith(mara.client)({ kind: 'customer', id: both.customerId })
    expect(await stateOf('utangs', utang)).toMatchObject({ deleted_with: both.productId })
    expect((await itemLines(both.customerId)).at(-1)).toMatchObject({ action: 'restore', utangs_count: 0 })

    await restoreWith(mara.client)({ kind: 'product', id: both.productId })
    expect(await stateOf('utangs', utang)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
    expect(await stateOf('delivery_counts', count)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
    expect((await itemLines(both.productId)).at(-1)).toEqual({
      action: 'restore',
      orders_count: 0,
      delivery_counts_count: 1,
      utangs_count: 1,
      utang_payments_count: null,
      write_offs_count: null,
    })
  })

  it('lists in Deleted items how many entries of each kind come back, and the live version still gets its rows', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    await logEntry(mara, 'orders', both)
    await logEntry(mara, 'delivery_counts', both)
    await logEntry(mara, 'utangs', both)
    await logEntry(mara, 'utang_payments', both)
    await logEntry(mara, 'write_offs', both)
    await logEntry(mara, 'write_offs', both)
    // The Customer's Delete takes the Utang first. The Product's Delete then finds it deleted, so it stays with the Customer.
    await deleteRecord(mara, 'customers', both.customerId, minutesAgo(40))
    await deleteRecord(mara, 'products', both.productId, minutesAgo(30))

    const items = (await readDeletedWith(mara.client)()).filter((i) => i.id === both.productId || i.id === both.customerId)
    const counts = (i: (typeof items)[number]) => [i.kind, i.orders_count, i.delivery_counts_count, i.utangs_count, i.utang_payments_count, i.write_offs_count]
    expect(items.map(counts)).toEqual([
      // The Product brings back its Delivery count. Its Utang and walk-in Utang order need the Customer back first.
      ['product', 0, 1, 0, null, null],
      // The Customer brings back the payment and the Write-offs. The Utang and the order need the Product back first.
      ['customer', 0, null, 0, 1, 2],
    ])

    const { data, error } = await mara.client.rpc('deleted_items')
    expect(error).toBeNull()
    expect((data as { id: string }[]).filter((i) => i.id === both.productId || i.id === both.customerId)).toHaveLength(2)
  })
})

describe('An entry that arrives for a deleted Customer or Product', () => {
  const KINDS = [
    { table: 'delivery_counts', kind: 'delivery_count', item: 'product', headline: (p: string) => `5 × ${p}`, total: 10000 },
    { table: 'utangs', kind: 'utang', item: 'product', headline: (p: string) => `5 × ${p}`, total: 10000 },
    { table: 'utang_payments', kind: 'utang_payment', item: 'customer', headline: () => 'Utang payment', total: 4000 },
    { table: 'write_offs', kind: 'write_off', item: 'customer', headline: () => 'Write-off', total: 4000 },
  ] as const

  it.each(KINDS)(
    'joins that Delete, and keeps the message of an Order for the Staff member who logged a $kind',
    async ({ table, kind, item, headline, total }) => {
      const mara = await newStaffMember('Mara')
      const ben = await newStaffMember('Ben')
      const both = await productAndCustomer(mara)
      const itemId = item === 'product' ? both.productId : both.customerId
      await deleteRecord(mara, `${item}s`, itemId)

      // Ben's phone was offline. It sends the entry two times.
      const row = entryRow(table, both)
      expect((await ben.client.from(table).upsert(row)).error).toBeNull()
      expect((await ben.client.from(table).upsert(row)).error).toBeNull()

      expect(await stateOf(table, row.id)).toMatchObject({ deleted_by: mara.id, deleted_with: itemId })
      const { data } = await ben.client.from('order_notices').select('*').eq('id', row.id)
      expect(data).toEqual([
        {
          id: row.id,
          staff_id: ben.id,
          // The fields that the old version reads stay.
          headline: headline(both.productName),
          total_centavos: total,
          logged_at: '2026-12-14T03:00:00+00:00',
          item_kind: item,
          item_name: item === 'product' ? both.productName : both.customerName,
          created_at: expect.any(String),
          dismissed_at: null,
          entry_kind: kind,
        },
      ])
      expect((await mara.client.from('order_notices').select('id').eq('id', row.id)).data).toEqual([])

      // A Restore of the item brings it back.
      await restoreWith(mara.client)({ kind: item, id: itemId })
      expect(await stateOf(table, row.id)).toEqual({ deleted_at: null, deleted_by: null, deleted_with: null })
    },
  )

  it('names the deleted Customer for an Utang whose Product is still here, and keeps no message for an entry that counts', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const counted = await logEntry(mara, 'utangs', both)
    await deleteRecord(mara, 'customers', both.customerId)

    const joined = await logEntry(mara, 'utangs', both)

    const { data } = await mara.client.from('order_notices').select('id, item_kind, item_name').in('id', [counted, joined])
    expect(data).toEqual([{ id: joined, item_kind: 'customer', item_name: both.customerName }])
  })

  it('keeps an entry that staff deleted before the Delete of its item, but that arrived after, deleted on its own', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const both = await productAndCustomer(mara)
    const utang = await logEntry(mara, 'utangs', both)
    await deleteRecord(mara, 'products', both.productId, minutesAgo(30))

    // Ben deleted the Utang offline before the Product's Delete. His Delete arrives now.
    await deleteRecord(ben, 'utangs', utang, minutesAgo(45))
    expect(await stateOf('utangs', utang)).toMatchObject({ deleted_by: ben.id, deleted_with: null })

    await restoreWith(mara.client)({ kind: 'product', id: both.productId })
    expect((await stateOf('utangs', utang)).deleted_at).not.toBeNull()
  })
})

describe('The Wipe of a Customer or a Product', () => {
  const DAY = 86_400_000
  /** A Delete date of its own in the past century, as in wipe.test.ts, so the Wipe cannot reach other test files. */
  const longAgo = () => Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))

  it('removes all of its deleted entries, their messages, and their Change log lines', async () => {
    const mara = await newStaffMember('Mara')
    const ben = await newStaffMember('Ben')
    const both = await productAndCustomer(mara)
    const deleted = longAgo()
    const taken = [
      await logEntry(mara, 'orders', both),
      await logEntry(mara, 'utangs', both),
      await logEntry(mara, 'utang_payments', both),
      await logEntry(mara, 'write_offs', both),
    ]
    await deleteRecord(mara, 'customers', both.customerId, new Date(deleted).toISOString())
    const joined = [await logEntry(ben, 'utang_payments', both), await logEntry(ben, 'utangs', both)]

    const { error } = await asOwner().rpc('wipe', { as_of: new Date(deleted + 31 * DAY).toISOString() })
    expect(error).toBeNull()

    expect((await asOwner().from('customers').select('id').eq('id', both.customerId)).data).toEqual([])
    for (const [table, id] of [
      ['orders', taken[0]],
      ['utangs', taken[1]],
      ['utang_payments', taken[2]],
      ['write_offs', taken[3]],
      ['utang_payments', joined[0]],
      ['utangs', joined[1]],
    ]) {
      expect((await asOwner().from(table).select('id').eq('id', id)).data).toEqual([])
    }
    expect((await asOwner().from('order_notices').select('id').in('id', joined)).data).toEqual([])
    expect(
      (
        await asOwner()
          .from('change_log')
          .select('id')
          .in('record_id', [both.customerId, ...taken, ...joined])
      ).data,
    ).toEqual([])
    // The Product stays.
    expect((await asOwner().from('products').select('id').eq('id', both.productId)).data).toEqual([{ id: both.productId }])
  })

  it('drops, without an error, an entry that a long-offline phone logged for a wiped Customer or Product', async () => {
    const mara = await newStaffMember('Mara')
    const both = await productAndCustomer(mara)
    const deleted = longAgo()
    await deleteRecord(mara, 'products', both.productId, new Date(deleted).toISOString())
    await deleteRecord(mara, 'customers', both.customerId, new Date(deleted).toISOString())
    await asOwner().rpc('wipe', { as_of: new Date(deleted + 31 * DAY).toISOString() })

    for (const table of ['delivery_counts', 'utangs', 'utang_payments', 'write_offs'] as const) {
      const row = entryRow(table, both)
      expect((await mara.client.from(table).insert(row)).error).toBeNull()
      expect((await asOwner().from(table).select('id').eq('id', row.id)).data).toEqual([])
    }
  })
})
