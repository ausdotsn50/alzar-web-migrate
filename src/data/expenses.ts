// Expenses on the phone (#31): money the Station spent. They read and write only the phone's copy, so they work offline.
import { usePowerSync, useQuery } from '@powersync/react'
import { useCallback } from 'react'
import { MAX_PESO_CENTAVOS } from './money'
import { rowsOf, type Rows } from './rows'

/**
 * An Expense as the Log book and the Sales report show it, with the current name of the Staff member who logged it.
 * `business_day` is the day it counts on (#97), as "2026-12-14".
 */
export type ExpenseLine = { id: string; title: string; amount_centavos: number; business_day: string; logged_at: string; logged_by_name: string | null }

/**
 * The Business day of an Expense in SQL. An Expense that the old version logged on this phone has none until it syncs,
 * so it counts on the day it was logged, in Philippine time (UTC+8 all year), as the server sets it.
 */
const DAY = "COALESCE(e.business_day, date(e.logged_at, '+8 hours'))"

/** The Expenses of one Business day that are not deleted, newest first. */
export function useExpensesOfDay(day: string): ExpenseLine[] {
  return useExpensesOfDays(day, day).rows
}

/** The Expenses that are not deleted, of the Business days from `from` to `to`, both included, newest first. */
export function useExpensesOfDays(from: string, to: string): Rows<ExpenseLine> {
  const result = useQuery<ExpenseLine>(
    `SELECT e.id, e.title, e.amount_centavos, ${DAY} AS business_day, e.logged_at, s.name AS logged_by_name
     FROM expenses e LEFT JOIN staff s ON s.id = e.logged_by
     WHERE e.deleted_at IS NULL AND ${DAY} >= ? AND ${DAY} <= ?
     ORDER BY ${DAY} DESC, julianday(e.logged_at) DESC`,
    [from, to],
  )
  return rowsOf(result)
}

/** The titles of Expenses logged before, each once (any capitals), most recently used first. */
export function usePastTitles(): string[] {
  const { data } = useQuery<{ title: string }>(
    `SELECT title, MAX(julianday(logged_at)) AS last_used FROM expenses WHERE deleted_at IS NULL
     GROUP BY lower(title) ORDER BY last_used DESC`,
  )
  return data.map((r) => r.title)
}

/** The titles to offer under "What was it for?": up to six, most recent first, that contain what staff typed. */
export function titlesToOffer(past: string[], typed: string): string[] {
  const q = typed.trim().toLowerCase()
  return past.filter((t) => t.toLowerCase() !== q && t.toLowerCase().includes(q)).slice(0, 6)
}

/** The longest title the server takes, in letters. */
export const MAX_TITLE_LETTERS = 60

/** `day` is the Business day of the Log book page, which staff never choose in the sheet (#97). */
export type ExpenseDraft = { title: string; amountCentavos: number | null; day: string }

/** What an Expense still needs, as the words of the button, or null when it can be logged. */
export function missingFromExpense({ title, amountCentavos: c }: Omit<ExpenseDraft, 'day'>): 'Enter what it was for' | 'Enter an amount' | null {
  // The server refuses a longer title, and a refused upload would block the upload queue.
  if (!title.trim() || [...title.trim()].length > MAX_TITLE_LETTERS) return 'Enter what it was for'
  if (c === null || !Number.isInteger(c) || c <= 0 || c > MAX_PESO_CENTAVOS) return 'Enter an amount'
  return null
}

/**
 * Logs an Expense on the phone at the phone time, under the Business day of the draft, online or offline. It uploads
 * later. Resolves to its amount.
 */
export function useLogExpense(staffId: string): (draft: ExpenseDraft) => Promise<number> {
  const db = usePowerSync()
  return useCallback(
    async (draft) => {
      const missing = missingFromExpense(draft)
      if (missing) throw new Error(missing)
      const amount = draft.amountCentavos!
      // uuid() makes the ID on the phone, so two offline phones never make the same one.
      await db.execute('INSERT INTO expenses (id, title, amount_centavos, business_day, logged_by, logged_at) VALUES (uuid(), ?, ?, ?, ?, ?)', [
        draft.title.trim(),
        amount,
        draft.day,
        staffId,
        new Date().toISOString(),
      ])
      return amount
    },
    [db, staffId],
  )
}
