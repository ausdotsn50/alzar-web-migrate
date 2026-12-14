// Today's sales, worked out from the phone's copy, so they show offline and change at once after a Delete.
import { useQuery } from '@powersync/react'
import { useEffect, useState } from 'react'
import type { OrderType } from './station'
import { businessDay, businessDayRange } from './when'

/** An Order as Today shows it, with the current names of its Product, Customer, and Staff member. */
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
  customer_name: string | null
  logged_by_name: string | null
}

/**
 * The Orders of one Business day that count: not deleted, and their Product and Customer not deleted on this phone.
 * So the effect of a Delete shows at once, even offline. Newest first.
 */
export function useOrdersOfDay(day: string): OrderLine[] {
  const { start, end } = businessDayRange(day)
  const { data } = useQuery<OrderLine>(
    `SELECT o.id, o.type, o.quantity, o.unit_price_centavos, o.delivery_fee_centavos, o.total_centavos, o.logged_at,
            o.product_id, p.name AS product_name, c.name AS customer_name, s.name AS logged_by_name
     FROM orders o
     JOIN products p ON p.id = o.product_id AND p.deleted_at IS NULL
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN staff s ON s.id = o.logged_by
     WHERE o.deleted_at IS NULL
       AND (o.customer_id IS NULL OR c.deleted_at IS NULL)
       AND julianday(o.logged_at) >= julianday(?) AND julianday(o.logged_at) < julianday(?)
     ORDER BY julianday(o.logged_at) DESC`,
    [start, end],
  )
  return data
}

/** Today's Business day, as "2026-12-14". It moves on by itself at midnight in Manila. */
export function useToday(): string {
  const [day, setDay] = useState(() => businessDay(new Date()))
  useEffect(() => {
    const { end } = businessDayRange(day)
    const timer = window.setTimeout(() => setDay(businessDay(new Date())), Math.max(1000, Date.parse(end) - Date.now() + 1000))
    return () => window.clearTimeout(timer)
  }, [day])
  return day
}

export type TypeTotal = { count: number; centavos: number }

export type SalesSummary = {
  revenueCentavos: number
  orderCount: number
  units: number
  walkIn: TypeTotal
  delivery: TypeTotal
  /** Units sold and total for each Product that sold, most units first. */
  byProduct: { productId: string; name: string; units: number; centavos: number }[]
}

/** Revenue, counts, the split by type, and By product, for the Orders given. Every Order counts as paid. */
export function summarize(orders: OrderLine[]): SalesSummary {
  const byType = (type: OrderType): TypeTotal => {
    const list = orders.filter((o) => o.type === type)
    return { count: list.length, centavos: list.reduce((sum, o) => sum + o.total_centavos, 0) }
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
