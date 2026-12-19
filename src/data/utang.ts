// The entries of utang and the Balance of each Customer (#99), worked out from the phone's copy, so they show offline
// and change at once after a Delete. "Who owes", the page of a Customer, and the New utang part of the Log book use
// this module. It holds walk-in Utang (#99), delivery Utang (#100), Utang payments, and Write-offs (#101). The payment
// sheet and the Write-off use it too.
import { usePowerSync } from '@powersync/react'
import { useCallback, useMemo } from 'react'
import { deliveredPrice, MAX_UNITS } from './deliveries'
import { peso } from './money'
import { useQuery } from './query'
import type { Product } from './station'
import { businessDay, storedTime } from './when'

/**
 * The kinds of entry that change a Balance. A walk-in Utang is an Order with the Utang mark. The two kinds of Utang
 * raise it. An Utang payment and a Write-off lower it.
 */
export type UtangKind = 'walk-in utang' | 'delivery utang' | 'payment' | 'write-off'

/** One entry of a Customer's utang. */
export type UtangEntry = {
  id: string
  kind: UtangKind
  customerId: string
  customerName: string
  /** What it was, for example "3 × Round gallon refill", "Payment", or "Write-off". */
  headline: string
  /** What it does to the Balance, in centavos: above zero raises it, below zero lowers it. */
  changeCentavos: number
  /**
   * The Business day it belongs to, as "2026-12-14". A walk-in Utang belongs to the day when staff logged it. A
   * delivery Utang and an Utang payment belong to the day of the Log book page where staff typed it. An entry from the
   * page of a Customer, and every Write-off, belong to the day when staff logged it.
   */
  day: string
  /** The phone time of logging, as stored. */
  loggedAt: string
}

type EntryRow = {
  id: string
  kind: UtangKind
  customer_id: string
  /** The Product of an Utang. A payment and a Write-off have none. */
  product_id: string | null
  customer_name: string
  headline: string
  change_centavos: number
  /** Every entry but a walk-in Utang has one. */
  business_day: string | null
  logged_at: string
}

/**
 * Every entry that counts, as rows. It leaves out a deleted entry, and an entry whose Customer or Product is deleted on
 * this phone or gone from it, so a Delete shows at once, even offline, and also after it syncs.
 */
const ENTRIES = `
  SELECT o.id, 'walk-in utang' AS kind, o.customer_id, o.product_id, c.name AS customer_name, o.quantity || ' × ' || p.name AS headline,
         o.total_centavos AS change_centavos, NULL AS business_day, o.logged_at
  FROM orders o
  JOIN customers c ON c.id = o.customer_id AND c.deleted_at IS NULL
  JOIN products p ON p.id = o.product_id AND p.deleted_at IS NULL
  WHERE o.deleted_at IS NULL AND o.is_utang = 1
  UNION ALL
  SELECT u.id, 'delivery utang' AS kind, u.customer_id, u.product_id, c.name AS customer_name, u.units || ' × ' || p.name AS headline,
         u.total_centavos AS change_centavos, u.business_day, u.logged_at
  FROM utangs u
  JOIN customers c ON c.id = u.customer_id AND c.deleted_at IS NULL
  JOIN products p ON p.id = u.product_id AND p.deleted_at IS NULL
  WHERE u.deleted_at IS NULL
  UNION ALL
  SELECT y.id, 'payment' AS kind, y.customer_id, NULL AS product_id, c.name AS customer_name, 'Payment' AS headline,
         -y.amount_centavos AS change_centavos, y.business_day, y.logged_at
  FROM utang_payments y
  JOIN customers c ON c.id = y.customer_id AND c.deleted_at IS NULL
  WHERE y.deleted_at IS NULL
  UNION ALL
  SELECT w.id, 'write-off' AS kind, w.customer_id, NULL AS product_id, c.name AS customer_name, 'Write-off' AS headline,
         -w.amount_centavos AS change_centavos, w.business_day, w.logged_at
  FROM write_offs w
  JOIN customers c ON c.id = w.customer_id AND c.deleted_at IS NULL
  WHERE w.deleted_at IS NULL`

const fromRow = (r: EntryRow): UtangEntry => ({
  id: r.id,
  kind: r.kind,
  customerId: r.customer_id,
  customerName: r.customer_name,
  headline: r.headline,
  changeCentavos: r.change_centavos,
  day: r.business_day ?? businessDay(storedTime(r.logged_at)),
  loggedAt: r.logged_at,
})

/** Oldest first: by Business day, then by the time of logging. */
function byDayThenTime(a: UtangEntry, b: UtangEntry): number {
  if (a.day !== b.day) return a.day < b.day ? -1 : 1
  return storedTime(a.loggedAt).getTime() - storedTime(b.loggedAt).getTime() || (a.id < b.id ? -1 : 1)
}

/** Every entry that counts, of every Customer, oldest first. */
export function useUtangEntries(): UtangEntry[] {
  const { data } = useQuery<EntryRow>(ENTRIES)
  return useMemo(() => data.map(fromRow).sort(byDayThenTime), [data])
}

/**
 * The utang that the Delete of a Customer or a Product takes with it (#103), from the same entries as every Balance:
 * - utangs: how many delivery Utang go. A walk-in Utang is an Order, so the count of Orders has it.
 * - payments and writeOffs: how many go. Only a Customer has them. The Delete of a Product leaves them.
 * - utangCentavos: the Utang of both kinds that goes, so what customers owe goes down by that much.
 * - balanceCentavos: for a Customer, the Balance. Below zero means they paid too much.
 */
export type UtangWith = { utangs: number; payments: number; writeOffs: number; utangCentavos: number; balanceCentavos: number }

/** The utang of a Customer or a Product that still counts on this phone. Null until it loads. */
export function useUtangWith(kind: 'product' | 'customer', id: string): UtangWith | null {
  const column = kind === 'product' ? 'product_id' : 'customer_id'
  const { data } = useQuery<UtangWith>(
    `SELECT COALESCE(SUM(kind = 'delivery utang'), 0) AS utangs,
            COALESCE(SUM(kind = 'payment'), 0) AS payments,
            COALESCE(SUM(kind = 'write-off'), 0) AS writeOffs,
            COALESCE(SUM(MAX(change_centavos, 0)), 0) AS utangCentavos,
            COALESCE(SUM(change_centavos), 0) AS balanceCentavos
     FROM (${ENTRIES}) e
     WHERE e.${column} = ?`,
    [id],
  )
  return data[0] ?? null
}

/** A Customer's Balance and the last entry that changed it. */
export type CustomerBalance = { customerId: string; name: string; balanceCentavos: number; last: UtangEntry }

/**
 * The Balance of each Customer with entries: the entries added up. A Balance below zero means the Customer paid too
 * much. The entries must be oldest first, so the last one is the newest.
 */
export function balancesOf(entries: UtangEntry[]): CustomerBalance[] {
  const by = new Map<string, CustomerBalance>()
  for (const e of entries) {
    const before = by.get(e.customerId)?.balanceCentavos ?? 0
    by.set(e.customerId, { customerId: e.customerId, name: e.customerName, balanceCentavos: before + e.changeCentavos, last: e })
  }
  return [...by.values()]
}

/**
 * "Who owes": each Customer whose Balance is not zero, the largest first, then A to Z. A Customer who paid too much
 * stays in the list, so that staff can find the mistake. The total adds up only what customers owe, so an overpaid
 * Customer does not lower it.
 */
export function useWhoOwes(): { owing: CustomerBalance[]; totalCentavos: number } {
  const entries = useUtangEntries()
  return useMemo(() => {
    const owing = balancesOf(entries)
      .filter((b) => b.balanceCentavos !== 0)
      .sort((a, b) => b.balanceCentavos - a.balanceCentavos || a.name.localeCompare(b.name))
    return { owing, totalCentavos: owing.reduce((sum, b) => sum + Math.max(b.balanceCentavos, 0), 0) }
  }, [entries])
}

/** An entry on the page of a Customer, with the Balance that was left after it. */
export type EntryWithLeft = UtangEntry & { leftCentavos: number }

/** The Balance of one Customer and their entries, newest first, each with what was left after it. */
export function useCustomerUtang(customerId: string): { balanceCentavos: number; entries: EntryWithLeft[] } {
  const entries = useUtangEntries()
  return useMemo(() => {
    let left = 0
    const lines = entries.filter((e) => e.customerId === customerId).map((e) => ({ ...e, leftCentavos: (left += e.changeCentavos) }))
    return { balanceCentavos: left, entries: lines.reverse() }
  }, [entries, customerId])
}

/** The new Utang of one Business day, newest first, for the Log book. */
export function useNewUtangOfDay(day: string): UtangEntry[] {
  const entries = useUtangEntries()
  return useMemo(() => entries.filter((e) => e.day === day && e.changeCentavos > 0).reverse(), [entries, day])
}

/** The Utang payments and Write-offs of one Business day, newest first, for the Old utang paid part of the Log book. */
export function useOldUtangPaidOfDay(day: string): UtangEntry[] {
  const entries = useUtangEntries()
  return useMemo(() => entries.filter((e) => e.day === day && (e.kind === 'payment' || e.kind === 'write-off')).reverse(), [entries, day])
}

/** The customers who owe, with a Balance above zero, A to Z, for the payment sheet. */
export function useCustomersWhoOwe(): CustomerBalance[] {
  const entries = useUtangEntries()
  return useMemo(
    () =>
      balancesOf(entries)
        .filter((b) => b.balanceCentavos > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [entries],
  )
}

/** What an Utang payment still needs before it can be logged, or null when nothing. It is never above the Balance. */
export function missingFromPayment({ customerId, centavos, balanceCentavos }: { customerId: string | null; centavos: number | null; balanceCentavos: number }): string | null {
  if (!customerId) return 'Choose a customer'
  if (centavos === null) return 'Enter an amount'
  if (centavos > balanceCentavos) return `They owe only ${peso(Math.max(balanceCentavos, 0))}`
  return null
}

/** The two tables of entries that lower a Balance. */
export type UtangMoneyTable = 'utang_payments' | 'write_offs'

/**
 * Logs one Utang payment or one Write-off for a Customer under the Business day given, at the phone time, online or
 * offline. The server takes any amount above zero, so the sheet keeps a payment to the Balance (missingFromPayment),
 * and a Write-off is always the Balance that the phone shows.
 */
export function useLogUtangMoney(table: UtangMoneyTable, staffId: string): (entry: { day: string; customerId: string; centavos: number }) => Promise<number> {
  const db = usePowerSync()
  return useCallback(
    async ({ day, customerId, centavos }) => {
      if (!(Number.isInteger(centavos) && centavos > 0)) throw new Error('Enter an amount')
      // uuid() makes the ID on the phone, so two offline phones never make the same one.
      await db.execute(`INSERT INTO ${table} (id, business_day, customer_id, amount_centavos, logged_by, logged_at) VALUES (uuid(), ?, ?, ?, ?, ?)`, [
        day,
        customerId,
        centavos,
        staffId,
        new Date().toISOString(),
      ])
      return centavos
    },
    [db, table, staffId],
  )
}

/** An Utang payment or a Write-off as its sheet shows it, with the current names of its Customer and Staff member. */
export type UtangMoneyLine = {
  id: string
  business_day: string
  customer_name: string
  amount_centavos: number
  logged_at: string
  logged_by_name: string | null
}

/** One Utang payment or Write-off that is not deleted, once it loads, or null. */
export function useUtangMoney(table: UtangMoneyTable, id: string): UtangMoneyLine | null {
  const { data } = useQuery<UtangMoneyLine>(
    `SELECT m.id, m.business_day, c.name AS customer_name, m.amount_centavos, m.logged_at, s.name AS logged_by_name
     FROM ${table} m
     JOIN customers c ON c.id = m.customer_id
     LEFT JOIN staff s ON s.id = m.logged_by
     WHERE m.id = ? AND m.deleted_at IS NULL`,
    [id],
  )
  return data[0] ?? null
}

/** A delivery Utang as its sheet shows it, with the current names of its Customer, Product, and Staff member. */
export type DeliveryUtangLine = {
  id: string
  business_day: string
  customer_name: string
  product_name: string
  units: number
  unit_price_centavos: number
  delivery_fee_centavos: number
  total_centavos: number
  logged_at: string
  logged_by_name: string | null
}

/** One delivery Utang that is not deleted, once it loads, or null. */
export function useDeliveryUtang(id: string): DeliveryUtangLine | null {
  const { data } = useQuery<DeliveryUtangLine>(
    `SELECT u.id, u.business_day, c.name AS customer_name, p.name AS product_name, u.units, u.unit_price_centavos,
            u.delivery_fee_centavos, u.total_centavos, u.logged_at, s.name AS logged_by_name
     FROM utangs u
     JOIN customers c ON c.id = u.customer_id
     JOIN products p ON p.id = u.product_id
     LEFT JOIN staff s ON s.id = u.logged_by
     WHERE u.id = ? AND u.deleted_at IS NULL`,
    [id],
  )
  return data[0] ?? null
}

/** A delivery Utang before staff log it. The units are the units not paid. */
export type NewDeliveryUtang = { day: string; customerId: string | null; product: Product | null; units: number }

/** What a delivery Utang still needs before it can be logged, or null when nothing. */
export function missingFromDeliveryUtang({ customerId, product, units }: NewDeliveryUtang): 'Choose a customer' | 'Enter the units' | 'Choose a product' | null {
  if (!customerId) return 'Choose a customer'
  if (!Number.isInteger(units) || units <= 0 || units > MAX_UNITS) return 'Enter the units'
  if (!product) return 'Choose a product'
  return null
}

/**
 * Logs one delivery Utang under the Business day given, at the phone time, online or offline. It saves the base price
 * and the Delivery fee in use now, so a later change does not change the Balance. Resolves to its total.
 */
export function useLogDeliveryUtang(staffId: string): (draft: NewDeliveryUtang & { feeCentavos: number }) => Promise<number> {
  const db = usePowerSync()
  return useCallback(
    async (draft) => {
      const missing = missingFromDeliveryUtang(draft)
      if (missing) throw new Error(missing)
      const { day, customerId, units, feeCentavos } = draft
      const product = draft.product!
      const total = deliveredPrice(product, feeCentavos) * units
      // uuid() makes the ID on the phone, so two offline phones never make the same one.
      await db.execute(
        `INSERT INTO utangs (id, business_day, customer_id, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
         VALUES (uuid(), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [day, customerId, product.id, units, product.base_price_centavos, feeCentavos, total, staffId, new Date().toISOString()],
      )
      return total
    },
    [db, staffId],
  )
}
