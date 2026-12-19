// The one module through which screens read and write the phone's local copy of the Station's data.
import { usePowerSync } from '@powersync/react'
import { useCallback } from 'react'
import { MAX_PESO_CENTAVOS } from './money'
import { useQuery } from './query'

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

/**
 * The SET part of an edit for some fields, with their values: each field whose value changes also gets `now` as its
 * "<field>_changed_at", so the later change wins per field on the server (#26). A field that stays the same keeps its time.
 */
function setFieldsWithChangeTimes(fields: Record<string, string | number | null>, now: string): { sql: string; params: (string | number | null)[] } {
  const parts: string[] = []
  const params: (string | number | null)[] = []
  for (const [field, value] of Object.entries(fields)) {
    parts.push(`${field}_changed_at = CASE WHEN ${field} IS ? THEN ${field}_changed_at ELSE ? END, ${field} = ?`)
    params.push(value, now, value)
  }
  return { sql: parts.join(', '), params }
}

export type CustomerDraft = { name: string; address: string }

/** The longest name that the Customer sheet takes. */
export const CUSTOMER_NAME_MAX = 60

/**
 * A Customer needs a name. The address is optional, because the paper often has none (#96). Says what is missing, or
 * null when nothing is.
 */
export function missingFromCustomer({ name }: CustomerDraft): 'Enter a name' | null {
  if (!name.trim()) return 'Enter a name'
  return null
}

/**
 * Adds a Customer (no id) or changes one (with its id) on the phone, online or offline, at the phone time.
 * A missing address is saved as empty text, never as null, because the old version of the app shows null as a word.
 * The phone writes the Staff member as "created by" and "last changed by" so the row shows it offline.
 * The server sets both from the login when the change uploads. Resolves to the Customer's id and saved name.
 */
export function useSaveCustomer(staffId: string): (customer: CustomerDraft & { id?: string }) => Promise<{ id: string; name: string }> {
  const db = usePowerSync()
  return useCallback(
    async ({ id, ...draft }) => {
      const missing = missingFromCustomer(draft)
      if (missing) throw new Error(missing)
      const name = draft.name.trim()
      const address = draft.address.trim()
      const now = new Date().toISOString()
      if (id) {
        const set = setFieldsWithChangeTimes({ name, address }, now)
        await db.execute(`UPDATE customers SET ${set.sql}, last_changed_by = ?, last_changed_at = ? WHERE id = ?`, [...set.params, staffId, now, id])
        return { id, name }
      }
      // uuid() makes the ID on the phone, so two offline phones never make the same one.
      const { id: newId } = await db.get<{ id: string }>('SELECT uuid() AS id')
      await db.execute(
        `INSERT INTO customers (id, name, address, created_by, created_at, last_changed_by, last_changed_at, name_changed_at, address_changed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newId, name, address, staffId, now, staffId, now, now, now],
      )
      return { id: newId, name }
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
        const set = setFieldsWithChangeTimes({ name, base_price_centavos: draft.basePriceCentavos }, now)
        await db.execute(`UPDATE products SET ${set.sql}, last_changed_by = ?, last_changed_at = ? WHERE id = ?`, [...set.params, staffId, now, id])
      } else {
        // uuid() makes the ID on the phone, so two offline phones never make the same one.
        await db.execute(
          `INSERT INTO products (id, name, base_price_centavos, created_by, created_at, last_changed_by, last_changed_at, name_changed_at, base_price_centavos_changed_at)
           VALUES (uuid(), ?, ?, ?, ?, ?, ?, ?, ?)`,
          [name, draft.basePriceCentavos, staffId, now, staffId, now, now, now],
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
  return useWaitingChangesOrLoading() ?? 0
}

/** How many changes wait in the upload queue, or undefined until the phone has counted them. */
export function useWaitingChangesOrLoading(): number | undefined {
  const { data, isLoading } = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM ps_crud')
  return isLoading ? undefined : (data[0]?.n ?? 0)
}

/** The quantity of an Order is a whole number above 0. */
export function isValidQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity > 0
}

/**
 * The Order types in the order the app shows them, with their labels. The app logs only Walk-in orders (#99), but the
 * server still takes a Delivery order from an old phone, and the Log book shows it.
 */
export const ORDER_TYPES = [
  { type: 'walk-in', label: 'Walk-in' },
  { type: 'delivery', label: 'Delivery' },
] as const

export type OrderType = (typeof ORDER_TYPES)[number]['type']

export const typeLabel = (type: OrderType) => ORDER_TYPES.find((t) => t.type === type)!.label

export type OrderPrice = { unitPriceCentavos: number; deliveryFeeCentavos: number; totalCentavos: number }

/**
 * The price of a Walk-in order: the Product's base price as it is now, with no Delivery fee. The Order saves it, so a
 * later change of price does not change it.
 */
export function walkInPrice({ product, quantity }: { product: Product; quantity: number }): OrderPrice {
  const unitPriceCentavos = product.base_price_centavos
  return { unitPriceCentavos, deliveryFeeCentavos: 0, totalCentavos: orderTotal({ unitPriceCentavos, deliveryFeeCentavos: 0, quantity }) }
}

/**
 * A Walk-in order, the only kind that the Log order sheet logs (#99). `utang` is true if the Customer does not pay at
 * the time. It still counts in Revenue on the day of the sale, and it adds to the Balance of the Customer.
 */
export type NewOrder = { product: Product; customerId: string | null; quantity: number; utang: boolean }

/** What an Order still needs before it can be logged, or null when nothing. Utang needs a saved Customer. */
export function missingFromOrder({ customerId, quantity, utang }: Pick<NewOrder, 'customerId' | 'quantity' | 'utang'>): 'Enter a quantity' | 'Choose a customer' | null {
  if (!isValidQuantity(quantity)) return 'Enter a quantity'
  if (utang && !customerId) return 'Choose a customer'
  return null
}

/**
 * Deletes one Order, Product, Customer, Expense, Delivery count, delivery Utang, Utang payment, or Write-off on the phone: it records who deleted it and when, and uploads later if the
 * phone is offline. An item deleted already stays as it was. The Orders of a Product or Customer leave the phone's
 * figures at once through the queries (useOrdersOfDay), and the server deletes them when the Delete arrives.
 */
export function useDeleteRecord(table: 'orders' | 'products' | 'customers' | 'expenses' | 'delivery_counts' | 'utangs' | 'utang_payments' | 'write_offs', staffId: string): (id: string) => Promise<void> {
  const db = usePowerSync()
  return useCallback(
    async (id) => {
      await db.execute(`UPDATE ${table} SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL`, [new Date().toISOString(), staffId, id])
    },
    [db, table, staffId],
  )
}

/**
 * Logs a Walk-in order on the phone, online or offline, at its walkInPrice and the phone time.
 * PowerSync puts it in the upload queue, and the upload sends it under the Staff member's login
 * when the phone is online. Resolves to its total.
 */
export function useLogOrder(staffId: string): (order: NewOrder) => Promise<number> {
  const db = usePowerSync()
  return useCallback(
    async (order) => {
      const missing = missingFromOrder(order)
      if (missing) throw new Error(missing)
      const price = walkInPrice(order)
      // uuid() makes the ID on the phone, so two offline phones never make the same one.
      await db.execute(
        `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, is_utang, logged_by, logged_at)
         VALUES (uuid(), ?, ?, 'walk-in', ?, ?, ?, ?, ?, ?, ?)`,
        [
          order.product.id,
          order.customerId,
          order.quantity,
          price.unitPriceCentavos,
          price.deliveryFeeCentavos,
          price.totalCentavos,
          order.utang ? 1 : 0,
          staffId,
          new Date().toISOString(),
        ],
      )
      return price.totalCentavos
    },
    [db, staffId],
  )
}

export type DeliveryFee = { centavos: number } & LastChange

/** The Delivery fee per unit as the phone's copy holds it, with its last change. Null until the Station setting has synced. */
export function useDeliveryFee(): DeliveryFee | null {
  const { data } = useQuery<DeliveryFee>(
    `SELECT t.delivery_fee_centavos AS centavos, t.last_changed_at, s.name AS last_changed_by_name
     FROM station_settings t LEFT JOIN staff s ON s.id = t.last_changed_by
     WHERE t.id = 'station'`,
  )
  return data[0] ?? null
}

/** A Delivery fee from ₱0 up to ₱99,999.99. */
export function isValidDeliveryFee(centavos: number | null): centavos is number {
  return centavos !== null && Number.isInteger(centavos) && centavos >= 0 && centavos <= MAX_PESO_CENTAVOS
}

/**
 * Changes the Delivery fee on the phone, online or offline, at the phone time. It applies only to Orders logged after it.
 * The server sets "last changed by" from the login when the change uploads.
 */
export function useSetDeliveryFee(staffId: string): (centavos: number) => Promise<void> {
  const db = usePowerSync()
  return useCallback(
    async (centavos) => {
      if (!isValidDeliveryFee(centavos)) throw new Error('Enter a fee')
      const now = new Date().toISOString()
      const set = setFieldsWithChangeTimes({ delivery_fee_centavos: centavos }, now)
      await db.execute(`UPDATE station_settings SET ${set.sql}, last_changed_by = ?, last_changed_at = ? WHERE id = 'station'`, [...set.params, staffId, now])
    },
    [db, staffId],
  )
}
