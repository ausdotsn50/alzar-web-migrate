import { randomInt, randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { asOwner, newStaffMember, signedOut, type TestStaff } from './helpers'

// Ticket #34: the Wipe. Thirty days after a Delete, the server removes the deleted item, its deleted Orders, and their
// Change log lines for good, and nothing else. Each test deletes things on dates of its own before the year 2000, and
// runs the Wipe as of a date in that past. Other test files use dates from 2026 on, so the Wipe cannot reach their
// records. It can reach older records of earlier tests in this file, which run one after another and check nothing later.

const DAY = 86_400_000
const MINUTE = 60_000

/** A Delete date of its own in the past century, and the moment exactly 30 days after it. */
function dates() {
  const deleted = Date.UTC(1950 + randomInt(50), randomInt(12), 1 + randomInt(28))
  return { deleted, cutoff: deleted + 30 * DAY, at: (ms: number) => new Date(ms).toISOString() }
}

async function newProduct(staff: TestStaff): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('products').insert({ id, name: 'Round gallon refill', base_price_centavos: 2800 })
  if (error) throw error
  return id
}

async function newCustomer(staff: TestStaff): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('customers').insert({ id, name: 'Ana Reyes', address: 'Purok 4' })
  if (error) throw error
  return id
}

async function logOrder(staff: TestStaff, productId: string, customerId: string | null = null): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('orders').insert({
    id,
    product_id: productId,
    customer_id: customerId,
    type: customerId ? 'delivery' : 'walk-in',
    quantity: 1,
    unit_price_centavos: 2800,
    delivery_fee_centavos: customerId ? 500 : 0,
    total_centavos: customerId ? 3300 : 2800,
    logged_at: '2026-12-14T01:00:00.000Z',
  })
  if (error) throw error
  return id
}

async function newExpense(staff: TestStaff, loggedAt: string): Promise<string> {
  const id = randomUUID()
  const { error } = await staff.client.from('expenses').insert({ id, title: 'Snacks', amount_centavos: 6000, logged_at: loggedAt })
  if (error) throw error
  return id
}

const ENTRY_TABLES = ['delivery_counts', 'utangs', 'utang_payments', 'write_offs'] as const

/** One entry of each kind of ticket #102 for this Product and Customer, as the phone uploads it, by table. */
async function logEntries(staff: TestStaff, productId: string, customerId: string): Promise<Record<(typeof ENTRY_TABLES)[number], string>> {
  const common = () => ({ id: randomUUID(), business_day: '2026-12-14', logged_at: '2026-12-14T01:00:00.000Z' })
  const units = { product_id: productId, units: 5, unit_price_centavos: 1500, delivery_fee_centavos: 500, total_centavos: 10000 }
  const rows: Record<(typeof ENTRY_TABLES)[number], { id: string } & Record<string, unknown>> = {
    delivery_counts: { ...common(), ...units },
    utangs: { ...common(), ...units, customer_id: customerId },
    utang_payments: { ...common(), customer_id: customerId, amount_centavos: 6000 },
    write_offs: { ...common(), customer_id: customerId, amount_centavos: 4000 },
  }
  for (const table of ENTRY_TABLES) {
    const { error } = await staff.client.from(table).insert(rows[table])
    if (error) throw error
  }
  return { delivery_counts: rows.delivery_counts.id, utangs: rows.utangs.id, utang_payments: rows.utang_payments.id, write_offs: rows.write_offs.id }
}

async function deleteRecord(staff: TestStaff, table: string, id: string, at: string) {
  const { error } = await staff.client.from(table).update({ deleted_at: at }).eq('id', id)
  if (error) throw error
}

async function wipe(asOf: string) {
  const { error } = await asOwner().rpc('wipe', { as_of: asOf })
  if (error) throw error
}

/** Which of these records are still on the server, deleted or not, as the owner sees them. */
async function kept(table: string, ids: string[]): Promise<string[]> {
  const { data, error } = await asOwner().from(table).select('id').in('id', ids)
  if (error) throw error
  return data.map((r) => r.id).sort()
}

async function linesAbout(ids: string[]): Promise<string[]> {
  const { data, error } = await asOwner().from('change_log').select('record_id').in('record_id', ids)
  if (error) throw error
  return [...new Set(data.map((l) => l.record_id))].sort()
}

describe('Wipe', () => {
  it('removes a Product deleted more than 30 days ago, with its deleted Orders and their Change log lines', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const productId = await newProduct(mara)
    const deletedAlone = await logOrder(mara, productId)
    const taken = await logOrder(mara, productId)
    await deleteRecord(mara, 'orders', deletedAlone, at(deleted + 20 * DAY))
    await deleteRecord(mara, 'products', productId, at(deleted))

    await wipe(at(cutoff + MINUTE))

    expect(await kept('products', [productId])).toEqual([])
    expect(await kept('orders', [deletedAlone, taken])).toEqual([])
    expect(await linesAbout([productId, deletedAlone, taken])).toEqual([])
  })

  it('keeps a Product deleted less than 30 days ago, with its Orders and lines', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const productId = await newProduct(mara)
    const taken = await logOrder(mara, productId)
    await deleteRecord(mara, 'products', productId, at(deleted))

    await wipe(at(cutoff - MINUTE))

    expect(await kept('products', [productId])).toEqual([productId])
    expect(await kept('orders', [taken])).toEqual([taken])
    expect(await linesAbout([productId, taken])).toEqual([productId, taken].sort())
  })

  it('removes a Customer, an Order deleted alone, and an Expense past the line, and keeps the items that still exist', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const productId = await newProduct(mara)
    const customerId = await newCustomer(mara)
    const delivery = await logOrder(mara, productId, customerId)
    const alone = await logOrder(mara, productId)
    const live = await logOrder(mara, productId)
    const expenseId = await newExpense(mara, at(deleted))
    await deleteRecord(mara, 'customers', customerId, at(deleted))
    await deleteRecord(mara, 'orders', alone, at(deleted))
    await deleteRecord(mara, 'expenses', expenseId, at(deleted))

    await wipe(at(cutoff + MINUTE))

    expect(await kept('customers', [customerId])).toEqual([])
    expect(await kept('expenses', [expenseId])).toEqual([])
    expect(await kept('orders', [delivery, alone, live])).toEqual([live])
    expect(await kept('products', [productId])).toEqual([productId])
    // Lines about items that still exist stay.
    expect(await linesAbout([productId, customerId, delivery, alone, live, expenseId])).toEqual([productId, live].sort())
  })

  it('keeps a Customer, an Order deleted alone, and an Expense less than 30 days after their Delete', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const productId = await newProduct(mara)
    const customerId = await newCustomer(mara)
    const delivery = await logOrder(mara, productId, customerId)
    const alone = await logOrder(mara, productId)
    const expenseId = await newExpense(mara, at(deleted))
    await deleteRecord(mara, 'customers', customerId, at(deleted))
    await deleteRecord(mara, 'orders', alone, at(deleted))
    await deleteRecord(mara, 'expenses', expenseId, at(deleted))

    await wipe(at(cutoff - MINUTE))

    expect(await kept('customers', [customerId])).toEqual([customerId])
    expect(await kept('orders', [delivery, alone])).toEqual([delivery, alone].sort())
    expect(await kept('expenses', [expenseId])).toEqual([expenseId])
  })

  it('keeps a live Order of a Customer whose other Order went with a wiped Product', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const oldProduct = await newProduct(mara)
    const customerId = await newCustomer(mara)
    const taken = await logOrder(mara, oldProduct, customerId)
    const live = await logOrder(mara, await newProduct(mara), customerId)
    await deleteRecord(mara, 'products', oldProduct, at(deleted))

    await wipe(at(cutoff + MINUTE))

    expect(await kept('orders', [taken, live])).toEqual([live])
    expect(await kept('customers', [customerId])).toEqual([customerId])
  })

  it('drops, without an error, an Order that a long-offline phone logged for a wiped Product', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const productId = await newProduct(mara)
    await deleteRecord(mara, 'products', productId, at(deleted))
    await wipe(at(cutoff + MINUTE))

    const late = await logOrder(mara, productId)

    expect(await kept('orders', [late])).toEqual([])
  })

  it('removes a Delivery count, an Utang, an Utang payment, and a Write-off 30 days after its own Delete, with its lines, and nothing else', async () => {
    const mara = await newStaffMember('Mara')
    const { deleted, cutoff, at } = dates()
    const productId = await newProduct(mara)
    const customerId = await newCustomer(mara)
    const old = await logEntries(mara, productId, customerId)
    const recent = await logEntries(mara, productId, customerId)
    const live = await logEntries(mara, productId, customerId)
    for (const table of ENTRY_TABLES) {
      await deleteRecord(mara, table, old[table], at(deleted))
      await deleteRecord(mara, table, recent[table], at(deleted + 2 * DAY))
    }

    await wipe(at(cutoff + MINUTE))

    for (const table of ENTRY_TABLES) {
      expect(await kept(table, [old[table], recent[table], live[table]])).toEqual([recent[table], live[table]].sort())
    }
    const ids = (entries: Record<string, string>) => ENTRY_TABLES.map((t) => entries[t])
    expect(await linesAbout([...ids(old), ...ids(recent), ...ids(live)])).toEqual([...ids(recent), ...ids(live)].sort())
    // The Product and the Customer stay, and so does every entry that counts in a Balance.
    expect(await kept('products', [productId])).toEqual([productId])
    expect(await kept('customers', [customerId])).toEqual([customerId])
    const { data } = await asOwner().from('utangs').select('deleted_at').eq('id', live.utangs).single()
    expect(data).toEqual({ deleted_at: null })
  })

  it('lets only the owner run it', async () => {
    const mara = await newStaffMember('Mara')
    expect((await mara.client.rpc('wipe', { as_of: new Date().toISOString() })).error).not.toBeNull()
    expect((await signedOut().rpc('wipe', { as_of: new Date().toISOString() })).error).not.toBeNull()
  })
})
