// The entries of utang and the Balance of each Customer (#99), worked out from the phone's copy, so they show offline
// and change at once after a Delete. "Who owes", the page of a Customer, and the New utang part of the Log book use
// this module. Later tickets of spec #93 add their entries here: delivery Utang, Utang payments, and Write-offs.
import { useQuery } from '@powersync/react'
import { useMemo } from 'react'
import { businessDay, storedTime } from './when'

/** The kinds of entry that change a Balance. A walk-in Utang is an Order with the Utang mark. */
export type UtangKind = 'walk-in utang'

/** One entry of a Customer's utang. */
export type UtangEntry = {
  id: string
  kind: UtangKind
  customerId: string
  customerName: string
  /** What it was, for example "3 × Round gallon refill". */
  headline: string
  /** What it does to the Balance, in centavos: above zero raises it, below zero lowers it. */
  changeCentavos: number
  /** The Business day it belongs to, as "2026-12-14". A walk-in Utang belongs to the day when staff logged it. */
  day: string
  /** The phone time of logging, as stored. */
  loggedAt: string
}

type EntryRow = { id: string; customer_id: string; customer_name: string; headline: string; change_centavos: number; logged_at: string }

/**
 * Every entry that counts, as rows. It leaves out a deleted entry, and an entry whose Customer or Product is deleted on
 * this phone or gone from it, so a Delete shows at once, even offline, and also after it syncs.
 */
const ENTRIES = `
  SELECT o.id, o.customer_id, c.name AS customer_name, o.quantity || ' × ' || p.name AS headline,
         o.total_centavos AS change_centavos, o.logged_at
  FROM orders o
  JOIN customers c ON c.id = o.customer_id AND c.deleted_at IS NULL
  JOIN products p ON p.id = o.product_id AND p.deleted_at IS NULL
  WHERE o.deleted_at IS NULL AND o.is_utang = 1`

const fromRow = (r: EntryRow): UtangEntry => ({
  id: r.id,
  kind: 'walk-in utang',
  customerId: r.customer_id,
  customerName: r.customer_name,
  headline: r.headline,
  changeCentavos: r.change_centavos,
  day: businessDay(storedTime(r.logged_at)),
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
