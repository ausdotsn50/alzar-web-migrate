// Orders on the phone, worked out from the phone's copy, so they show offline and change at once after a Delete.
import { useQuery } from '@powersync/react'
import { useEffect, useState } from 'react'
import { rowsOf, type Rows } from './rows'
import type { OrderType } from './station'
import { businessDay, businessDayRange } from './when'

/** An Order as the Log book and the Sales report show it, with the current names of its Product, Customer, and Staff member. */
export type OrderLine = {
  id: string
  type: OrderType
  quantity: number
  unit_price_centavos: number
  delivery_fee_centavos: number
  total_centavos: number
  logged_at: string
  product_id: string
  product_name: string
  customer_id: string | null
  customer_name: string | null
  customer_address: string | null
  logged_by_name: string | null
  /** 1 if the Customer did not pay at the time (#99), else 0. It counts in Revenue all the same. */
  is_utang: 0 | 1
}

/**
 * The Orders of one Business day that count: not deleted, and their Product and Customer still on this phone and not
 * deleted. So the effect of a Delete shows at once, even offline, and also after the Delete syncs and the row leaves
 * the phone. Newest first.
 */
export function useOrdersOfDay(day: string): OrderLine[] {
  const { start, end } = businessDayRange(day)
  return useOrdersBetween(start, end).rows
}

/** The columns of an OrderLine, and the rule for the Orders that count. Each query adds its own conditions. */
const ORDER_LINES = `
  SELECT o.id, o.type, o.quantity, o.unit_price_centavos, o.delivery_fee_centavos, o.total_centavos, o.logged_at,
         o.product_id, p.name AS product_name, o.customer_id, c.name AS customer_name, c.address AS customer_address, s.name AS logged_by_name,
         COALESCE(o.is_utang, 0) AS is_utang
  FROM orders o
  JOIN products p ON p.id = o.product_id AND p.deleted_at IS NULL
  LEFT JOIN customers c ON c.id = o.customer_id
  LEFT JOIN staff s ON s.id = o.logged_by
  WHERE o.deleted_at IS NULL
    AND (o.customer_id IS NULL OR (c.id IS NOT NULL AND c.deleted_at IS NULL))`

/** The Orders that count, logged from `start` up to but not including `end` (ISO times), newest first. */
export function useOrdersBetween(start: string, end: string): Rows<OrderLine> {
  const result = useQuery<OrderLine>(
    `${ORDER_LINES}
       AND julianday(o.logged_at) >= julianday(?) AND julianday(o.logged_at) < julianday(?)
     ORDER BY julianday(o.logged_at) DESC`,
    [start, end],
  )
  return rowsOf(result)
}

/** One Order, if it still counts on this phone, else null. */
export function useOrder(id: string): OrderLine | null {
  const { data } = useQuery<OrderLine>(`${ORDER_LINES} AND o.id = ?`, [id])
  return data[0] ?? null
}

/** The kinds of item whose Delete takes its Orders with it. */
export type ItemKind = 'product' | 'customer'

/** The Orders that a Delete of a Product or Customer takes with it: how many, their worth, and how many are from today. */
export type OrdersWith = { count: number; centavos: number; today: number }

/**
 * Counts the Orders of a Product or Customer that still count on this phone: not deleted, and their other Product or
 * Customer still here and not deleted (the same rule as useOrdersOfDay). Null until they load.
 */
export function useOrdersWith(kind: ItemKind, id: string): OrdersWith | null {
  const { start, end } = businessDayRange(useToday())
  const column = kind === 'product' ? 'product_id' : 'customer_id'
  const { data } = useQuery<OrdersWith>(
    `SELECT COUNT(*) AS count, COALESCE(SUM(o.total_centavos), 0) AS centavos,
            COALESCE(SUM(julianday(o.logged_at) >= julianday(?) AND julianday(o.logged_at) < julianday(?)), 0) AS today
     FROM orders o
     JOIN products p ON p.id = o.product_id AND p.deleted_at IS NULL
     LEFT JOIN customers c ON c.id = o.customer_id
     WHERE o.${column} = ? AND o.deleted_at IS NULL
       AND (o.customer_id IS NULL OR (c.id IS NOT NULL AND c.deleted_at IS NULL))`,
    [start, end, id],
  )
  return data[0] ?? null
}

/**
 * Today's Business day, as "2026-12-14". It moves on by itself at midnight in Manila. A phone can pause timers while
 * it sleeps, so the day is also checked again each time the app comes back to the front.
 */
export function useToday(): string {
  const [day, setDay] = useState(() => businessDay(new Date()))
  useEffect(() => {
    let timer = 0
    const check = () => {
      window.clearTimeout(timer)
      const today = businessDay(new Date())
      setDay(today)
      timer = window.setTimeout(check, Math.max(1000, Date.parse(businessDayRange(today).end) - Date.now() + 1000))
    }
    const checkWhenShown = () => {
      if (document.visibilityState === 'visible') check()
    }
    check()
    document.addEventListener('visibilitychange', checkWhenShown)
    window.addEventListener('focus', check)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', checkWhenShown)
      window.removeEventListener('focus', check)
    }
  }, [])
  return day
}

/** The entries of one type of sale: how many, their units, and their total. */
export type TypeTotal = { count: number; units: number; centavos: number }

export type SalesSummary = {
  revenueCentavos: number
  orderCount: number
  units: number
  walkIn: TypeTotal
  delivery: TypeTotal
  /** Units sold and total for each Product that sold, most units first. */
  byProduct: { productId: string; name: string; units: number; centavos: number }[]
}

/** Revenue, counts, the split by type, and By product, for the Orders given. An Utang order counts as a sale too. */
export function summarize(orders: OrderLine[]): SalesSummary {
  const byType = (type: OrderType): TypeTotal => {
    const list = orders.filter((o) => o.type === type)
    return { count: list.length, units: list.reduce((sum, o) => sum + o.quantity, 0), centavos: list.reduce((sum, o) => sum + o.total_centavos, 0) }
  }
  const products = new Map<string, SalesSummary['byProduct'][number]>()
  for (const o of orders) {
    const row = products.get(o.product_id) ?? { productId: o.product_id, name: o.product_name, units: 0, centavos: 0 }
    row.units += o.quantity
    row.centavos += o.total_centavos
    products.set(o.product_id, row)
  }
  return {
    revenueCentavos: orders.reduce((sum, o) => sum + o.total_centavos, 0),
    orderCount: orders.length,
    units: orders.reduce((sum, o) => sum + o.quantity, 0),
    walkIn: byType('walk-in'),
    delivery: byType('delivery'),
    byProduct: [...products.values()].sort((a, b) => b.units - a.units || a.name.localeCompare(b.name)),
  }
}
