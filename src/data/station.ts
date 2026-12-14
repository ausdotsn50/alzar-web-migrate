// The one module through which screens read and write the phone's local copy of the Station's data.
import { usePowerSync, useQuery } from '@powersync/react'
import { useCallback } from 'react'

export type Product = { id: string; name: string; base_price_centavos: number }

/** Products that are not deleted, A to Z. A Product deleted on this phone leaves at once, before it syncs. */
export function useProducts(): Product[] {
  const { data } = useQuery<Product>(
    'SELECT id, name, base_price_centavos FROM products WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE',
  )
  return data
}

/** The Staff member's name for the screens, or null until it has synced. */
export function useStaffName(staffId: string): string | null {
  const { data } = useQuery<{ name: string }>('SELECT name FROM staff WHERE id = ?', [staffId])
  return data[0]?.name ?? null
}

/** Order total = (unit price + Delivery fee per unit) × quantity, in centavos. */
export function orderTotal({ unitPriceCentavos, deliveryFeeCentavos, quantity }: { unitPriceCentavos: number; deliveryFeeCentavos: number; quantity: number }): number {
  return (unitPriceCentavos + deliveryFeeCentavos) * quantity
}

/** How many changes on this phone wait in the upload queue. Each logged Order is one change. */
export function useWaitingChanges(): number {
  const { data } = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM ps_crud')
  return data[0]?.n ?? 0
}

/** The quantity of an Order is a whole number above 0. */
export function isValidQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity > 0
}

export type OrderPrice = { unitPriceCentavos: number; deliveryFeeCentavos: number; totalCentavos: number }

/** The price of a Walk-in order: the Product's price as it is now, and a Delivery fee per unit of ₱0. */
export function walkInPrice(product: Product, quantity: number): OrderPrice {
  const unitPriceCentavos = product.base_price_centavos
  const deliveryFeeCentavos = 0
  return { unitPriceCentavos, deliveryFeeCentavos, totalCentavos: orderTotal({ unitPriceCentavos, deliveryFeeCentavos, quantity }) }
}

export type NewOrder = { product: Product; quantity: number }

/**
 * Logs a Walk-in order on the phone, online or offline, at its walkInPrice and the phone time.
 * PowerSync puts it in the upload queue, and the upload sends it under the Staff member's login
 * when the phone is online. Resolves to its total.
 */
export function useLogOrder(staffId: string): (order: NewOrder) => Promise<number> {
  const db = usePowerSync()
  return useCallback(
    async ({ product, quantity }) => {
      if (!isValidQuantity(quantity)) throw new Error('The quantity must be a whole number above 0.')
      const price = walkInPrice(product, quantity)
      // uuid() makes the ID on the phone, so two offline phones never make the same one.
      await db.execute(
        `INSERT INTO orders (id, product_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
         VALUES (uuid(), ?, 'walk-in', ?, ?, ?, ?, ?, ?)`,
        [product.id, quantity, price.unitPriceCentavos, price.deliveryFeeCentavos, price.totalCentavos, staffId, new Date().toISOString()],
      )
      return price.totalCentavos
    },
    [db, staffId],
  )
}
