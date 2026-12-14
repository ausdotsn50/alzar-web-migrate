// The one module through which screens read and write the phone's local copy of the Station's data.
import { usePowerSync, useQuery } from '@powersync/react'
import { useCallback } from 'react'
import { MAX_PESO_CENTAVOS } from './money'

export type Product = { id: string; name: string; base_price_centavos: number }

/** Who last changed a saved item and when, as the phone's copy holds it. */
export type LastChange = {
  last_changed_at: string | null
  /** The name of the Staff member who last changed it, or null until the names have synced. */
  last_changed_by_name: string | null
}

export type ProductListing = Product & LastChange

/**
 * Products that are not deleted, A to Z, with who last changed each one. A Product deleted on this phone leaves at once,
 * before it syncs. It reads only the phone's copy, so it works offline.
 */
export function useProducts(): ProductListing[] {
  const { data } = useQuery<ProductListing>(
    `SELECT p.id, p.name, p.base_price_centavos, p.last_changed_at, s.name AS last_changed_by_name
     FROM products p LEFT JOIN staff s ON s.id = p.last_changed_by
     WHERE p.deleted_at IS NULL
     ORDER BY p.name COLLATE NOCASE`,
  )
  return data
}

export type Customer = { id: string; name: string; address: string } & LastChange

/** Customers that are not deleted, A to Z, with who last changed each one. It reads only the phone's copy, so it works offline. */
export function useCustomers(): Customer[] {
  const { data } = useQuery<Customer>(
    `SELECT c.id, c.name, c.address, c.last_changed_at, s.name AS last_changed_by_name
     FROM customers c LEFT JOIN staff s ON s.id = c.last_changed_by
     WHERE c.deleted_at IS NULL
     ORDER BY c.name COLLATE NOCASE, c.address COLLATE NOCASE`,
  )
  return data
}

export type CustomerDraft = { name: string; address: string }

/** A Customer needs a name and an address. Says what is missing first, or null when nothing is. */
export function missingFromCustomer({ name, address }: CustomerDraft): 'Enter a name' | 'Enter an address' | null {
  if (!name.trim()) return 'Enter a name'
  if (!address.trim()) return 'Enter an address'
  return null
}

/**
 * Adds a Customer (no id) or changes one (with its id) on the phone, online or offline, at the phone time.
 * The phone writes the Staff member as "created by" and "last changed by" so the row shows it offline.
 * The server sets both from the login when the change uploads. Resolves to the saved name.
 */
export function useSaveCustomer(staffId: string): (customer: CustomerDraft & { id?: string }) => Promise<string> {
  const db = usePowerSync()
  return useCallback(
    async ({ id, ...draft }) => {
      const missing = missingFromCustomer(draft)
      if (missing) throw new Error(missing)
      const name = draft.name.trim()
      const address = draft.address.trim()
      const now = new Date().toISOString()
      if (id) {
        await db.execute('UPDATE customers SET name = ?, address = ?, last_changed_by = ?, last_changed_at = ? WHERE id = ?', [name, address, staffId, now, id])
      } else {
        // uuid() makes the ID on the phone, so two offline phones never make the same one.
        await db.execute(
          `INSERT INTO customers (id, name, address, created_by, created_at, last_changed_by, last_changed_at)
           VALUES (uuid(), ?, ?, ?, ?, ?, ?)`,
          [name, address, staffId, now, staffId, now],
        )
      }
      return name
    },
    [db, staffId],
  )
}

export type ProductDraft = { name: string; basePriceCentavos: number | null }

/** A Product needs a name and a base price from ₱0.01 to ₱99,999.99. Says what is missing first, or null when nothing is. */
export function missingFromProduct({ name, basePriceCentavos: c }: ProductDraft): 'Enter a name' | 'Enter a price' | null {
  if (!name.trim()) return 'Enter a name'
  if (c === null || !Number.isInteger(c) || c <= 0 || c > MAX_PESO_CENTAVOS) return 'Enter a price'
  return null
}

/**
 * Adds a Product (no id) or changes one (with its id) on the phone, online or offline, at the phone time.
 * A new base price applies only to Orders logged after it: each Order keeps the unit price it saved.
 * The phone writes the Staff member as "created by" and "last changed by" so the row shows it offline.
 * The server sets both from the login when the change uploads. Resolves to the saved name.
 */
export function useSaveProduct(staffId: string): (product: ProductDraft & { id?: string }) => Promise<string> {
  const db = usePowerSync()
  return useCallback(
    async ({ id, ...draft }) => {
      const missing = missingFromProduct(draft)
      if (missing) throw new Error(missing)
      const name = draft.name.trim()
      const now = new Date().toISOString()
      if (id) {
        await db.execute('UPDATE products SET name = ?, base_price_centavos = ?, last_changed_by = ?, last_changed_at = ? WHERE id = ?', [
          name,
          draft.basePriceCentavos,
          staffId,
          now,
          id,
        ])
      } else {
        // uuid() makes the ID on the phone, so two offline phones never make the same one.
        await db.execute(
          `INSERT INTO products (id, name, base_price_centavos, created_by, created_at, last_changed_by, last_changed_at)
           VALUES (uuid(), ?, ?, ?, ?, ?, ?)`,
          [name, draft.basePriceCentavos, staffId, now, staffId, now],
        )
      }
      return name
    },
    [db, staffId],
  )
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
