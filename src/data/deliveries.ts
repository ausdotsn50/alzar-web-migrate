// Delivery counts on the phone (#98): the units of one Product that employees delivered on one Business day, typed
// from the paper. They read and write only the phone's copy, so they work offline and change at once after a Delete.
import { usePowerSync, useQuery } from '@powersync/react'
import { useCallback } from 'react'
import { rowsOf, type Rows } from './rows'
import { useProducts, type Product } from './station'
import { addDays, daysRange } from './when'

/** A Delivery count as the Log book and the Sales report show it, with the current names of its Product and Staff member. */
export type DeliveryCountLine = {
  id: string
  /** The Business day it counts on, as "2026-12-14". */
  business_day: string
  product_id: string
  product_name: string
  units: number
  unit_price_centavos: number
  delivery_fee_centavos: number
  total_centavos: number
  logged_at: string
  logged_by_name: string | null
}

/**
 * The Delivery counts that count, of the Business days from `from` to `to`, both included: not deleted, and their
 * Product still on this phone and not deleted. So the Delete of a Product shows at once, even offline, and also after
 * it syncs and the Product leaves the phone. Newest first, and A to Z among those logged together.
 */
export function useDeliveryCountsOfDays(from: string, to: string): Rows<DeliveryCountLine> {
  const result = useQuery<DeliveryCountLine>(
    `SELECT d.id, d.business_day, d.product_id, p.name AS product_name, d.units, d.unit_price_centavos, d.delivery_fee_centavos,
            d.total_centavos, d.logged_at, s.name AS logged_by_name
     FROM delivery_counts d
     JOIN products p ON p.id = d.product_id AND p.deleted_at IS NULL
     LEFT JOIN staff s ON s.id = d.logged_by
     WHERE d.deleted_at IS NULL AND d.business_day >= ? AND d.business_day <= ?
     ORDER BY d.business_day DESC, julianday(d.logged_at) DESC, p.name COLLATE NOCASE`,
    [from, to],
  )
  return rowsOf(result)
}

/** The Delivery counts that count on one Business day, newest first. */
export function useDeliveryCountsOfDay(day: string): DeliveryCountLine[] {
  return useDeliveryCountsOfDays(day, day).rows
}

/** "110 × Round gallon refill", the units and the Product that name a Delivery count. */
export const deliveryCountHeadline = (c: Pick<DeliveryCountLine, 'units' | 'product_name'>) => `${c.units} × ${c.product_name}`

/** How many days back the order of the Delivered sheet looks, today included. */
const USUAL_DAYS = 30

/**
 * The Products that are not deleted, the most delivered in the last 30 days first, so the usual one is at the top of
 * the Delivered sheet. Delivery counts and Delivery orders both count. Products with the same units stay A to Z.
 */
export function useProductsByDelivered(today: string): Product[] {
  const products = useProducts()
  const from = addDays(today, -(USUAL_DAYS - 1))
  const { start, end } = daysRange(from, today)
  const { data } = useQuery<{ product_id: string; units: number }>(
    `SELECT product_id, SUM(units) AS units FROM (
       SELECT product_id, units FROM delivery_counts WHERE deleted_at IS NULL AND business_day >= ? AND business_day <= ?
       UNION ALL
       SELECT product_id, quantity AS units FROM orders
       WHERE deleted_at IS NULL AND type = 'delivery' AND julianday(logged_at) >= julianday(?) AND julianday(logged_at) < julianday(?)
     ) GROUP BY product_id`,
    [from, today, start, end],
  )
  const units = new Map(data.map((r) => [r.product_id, r.units]))
  // The sort is stable, so Products with the same units keep the A to Z order of useProducts.
  return [...products].sort((a, b) => (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0))
}

/** The Delivery counts that the Delete of a Product takes with it (#103): how many, and their worth. */
export type DeliveryCountsWith = { count: number; centavos: number }

/** The Delivery counts of a Product that are not deleted. Null until they load. */
export function useDeliveryCountsWith(productId: string): DeliveryCountsWith | null {
  const { data } = useQuery<DeliveryCountsWith>(
    'SELECT COUNT(*) AS count, COALESCE(SUM(total_centavos), 0) AS centavos FROM delivery_counts WHERE product_id = ? AND deleted_at IS NULL',
    [productId],
  )
  return data[0] ?? null
}

/** The most units that one field of the Delivered sheet takes. */
export const MAX_UNITS = 9999

/** Units typed into a field: whole numbers only, at most four digits. An empty field is 0. */
export function unitsFrom(text: string): number {
  return Number(text.replace(/\D/g, '').slice(0, String(MAX_UNITS).length))
}

/** The price of one delivered unit: the base price of the Product plus the Delivery fee per unit. */
export const deliveredPrice = (product: Product, feeCentavos: number) => product.base_price_centavos + feeCentavos

/** One line of the Delivered sheet that has units. */
export type DeliveredLine = { product: Product; units: number }

/** The units and the total of the lines given, at the Delivery fee given. */
export function deliveredTotal(lines: DeliveredLine[], feeCentavos: number): { units: number; centavos: number } {
  return {
    units: lines.reduce((sum, l) => sum + l.units, 0),
    centavos: lines.reduce((sum, l) => sum + l.units * deliveredPrice(l.product, feeCentavos), 0),
  }
}

/**
 * Logs one Delivery count for each line, under the Business day of the Log book page, at the phone time, online or
 * offline. Each saves the base price and the Delivery fee in use now, so a later change does not change past Revenue.
 * They upload later, together. Resolves to their units and total.
 */
export function useLogDeliveryCounts(staffId: string): (draft: { day: string; lines: DeliveredLine[]; feeCentavos: number }) => Promise<{ units: number; centavos: number }> {
  const db = usePowerSync()
  return useCallback(
    async ({ day, lines, feeCentavos }) => {
      const filled = lines.filter((l) => l.units > 0)
      if (filled.some((l) => !Number.isInteger(l.units) || l.units > MAX_UNITS)) throw new Error('Enter the units')
      if (filled.length === 0) throw new Error('Enter the units')
      const now = new Date().toISOString()
      await db.writeTransaction(async (tx) => {
        for (const { product, units } of filled) {
          // uuid() makes the ID on the phone, so two offline phones never make the same one.
          await tx.execute(
            `INSERT INTO delivery_counts (id, business_day, product_id, units, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
             VALUES (uuid(), ?, ?, ?, ?, ?, ?, ?, ?)`,
            [day, product.id, units, product.base_price_centavos, feeCentavos, deliveredPrice(product, feeCentavos) * units, staffId, now],
          )
        }
      })
      return deliveredTotal(filled, feeCentavos)
    },
    [db, staffId],
  )
}
