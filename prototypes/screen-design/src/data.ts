// PROTOTYPE, wipe me. Made-up data in memory only. No real Customers.
import { useMemo, useState } from 'react'

export type OrderType = 'walk-in' | 'delivery'

export type Product = { id: string; name: string; price: number; changedBy: string; changedAt: number; deletedAt?: number }
export type Customer = { id: string; name: string; address: string; changedBy: string; changedAt: number; deletedAt?: number }
export type Order = {
  id: string
  productId: string
  customerId: string | null
  type: OrderType
  quantity: number
  unitPrice: number
  feePerUnit: number
  total: number
  loggedAt: number
  loggedBy: string
  deleted: boolean
}

export const STAFF = 'Mara'

const DAY = 86_400_000

// The Products prototype changes this list in place, so productOf() and orderTotal() see the changes.
export const PRODUCTS: Product[] = [
  { id: 'p1', name: 'Round gallon refill', price: 25, changedBy: 'Ben', changedAt: Date.now() - 2 * DAY },
  { id: 'p2', name: 'Slim gallon refill', price: 25, changedBy: 'Mara', changedAt: Date.now() - 9 * DAY },
  { id: 'p3', name: '1-liter bottle', price: 10, changedBy: 'Ben', changedAt: Date.now() - 20 * DAY },
  { id: 'p4', name: 'New round gallon with water', price: 200, changedBy: 'Mara', changedAt: Date.now() - 1 * DAY },
  { id: 'p5', name: 'Small 3-gallon refill with cap', price: 18, changedBy: 'Ben', changedAt: Date.now() - 4 * DAY },
]

// The Customers prototype changes this list in place, so customerOf() sees the changes.
export const CUSTOMERS: Customer[] = [
  { id: 'c1', name: 'Maria Santos', address: 'Purok 1', changedBy: 'Ben', changedAt: Date.now() - 3 * DAY },
  { id: 'c2', name: 'Jun Reyes', address: 'Purok 3', changedBy: 'Mara', changedAt: Date.now() - 1 * DAY },
  { id: 'c3', name: 'Liza Dela Cruz', address: 'Near the market', changedBy: 'Ben', changedAt: Date.now() - 12 * DAY },
  { id: 'c4', name: 'Rodel Bautista', address: 'Purok 2', changedBy: 'Mara', changedAt: Date.now() - 6 * DAY },
  { id: 'c5', name: 'Nena Villanueva', address: 'Behind the school', changedBy: 'Ben', changedAt: Date.now() - 25 * DAY },
  { id: 'c6', name: 'Carlo Mendoza', address: 'Purok 5', changedBy: 'Ben', changedAt: Date.now() - 2 * DAY },
  { id: 'c7', name: 'Ma. Teresita Concepcion-Abanilla', address: 'Purok 4, house with the blue gate', changedBy: 'Mara', changedAt: Date.now() - 8 * DAY },
]

const MIN = 60_000
let nextId = 100

function makeOrder(
  productId: string,
  customerId: string | null,
  type: OrderType,
  quantity: number,
  minutesAgo: number,
  fee: number,
  loggedBy = 'Ben',
): Order {
  const p = PRODUCTS.find((x) => x.id === productId)!
  const feePerUnit = type === 'delivery' ? fee : 0
  return {
    id: `o${nextId++}`,
    productId,
    customerId,
    type,
    quantity,
    unitPrice: p.price,
    feePerUnit,
    total: (p.price + feePerUnit) * quantity,
    loggedAt: Date.now() - minutesAgo * MIN,
    loggedBy,
    deleted: false,
  }
}

const SEED: Order[] = [
  makeOrder('p1', null, 'walk-in', 2, 5, 5),
  makeOrder('p1', 'c1', 'delivery', 4, 18, 5),
  makeOrder('p3', null, 'walk-in', 6, 31, 5),
  makeOrder('p2', 'c7', 'delivery', 3, 47, 5),
  makeOrder('p1', null, 'walk-in', 1, 62, 5),
  makeOrder('p4', 'c2', 'delivery', 1, 80, 5),
  makeOrder('p5', null, 'walk-in', 2, 95, 5),
  makeOrder('p1', 'c3', 'walk-in', 2, 120, 5),
  // Earlier days. They do not count in Today, but they give customers a history.
  makeOrder('p1', 'c1', 'delivery', 4, 1 * 1440 + 30, 5, 'Mara'),
  makeOrder('p1', 'c1', 'delivery', 3, 3 * 1440 + 10, 5),
  makeOrder('p4', 'c1', 'delivery', 1, 6 * 1440 + 50, 5, 'Mara'),
  makeOrder('p1', 'c2', 'delivery', 5, 2 * 1440 + 20, 5),
  makeOrder('p2', 'c4', 'delivery', 2, 1 * 1440 + 90, 5, 'Mara'),
  makeOrder('p1', 'c5', 'delivery', 6, 9 * 1440, 5),
  makeOrder('p2', 'c7', 'delivery', 3, 4 * 1440 + 40, 5, 'Mara'),
  makeOrder('p1', 'c3', 'walk-in', 2, 5 * 1440, 5),
]

const manilaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' })
export const businessDay = (t: number) => manilaDay.format(t)

const pesoFmt = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const peso = (n: number) => `₱${pesoFmt.format(n)}`

const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })
export const time = (t: number) => timeFmt.format(t)

const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric' })
export const longDay = (t: number) => dayFmt.format(t)

const weekdayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', weekday: 'long' })
const shortDayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric' })
/** "today at 3:10 PM", "yesterday", "on Friday", or "on Dec 2". */
export function whenText(t: number) {
  const nb = (x: string) => x.replace(/ /g, '\u00a0') // keep "Dec 4" and "7:56 PM" on one line
  const days = Math.round((Date.parse(businessDay(Date.now())) - Date.parse(businessDay(t))) / DAY)
  if (days === 0) return `today at ${nb(time(t))}`
  if (days === 1) return 'yesterday'
  if (days < 7) return `on ${weekdayFmt.format(t)}`
  return `on ${nb(shortDayFmt.format(t))}`
}

export type ProductDraft = { id?: string; name: string; price: number }

export const productOf = (o: Order) => PRODUCTS.find((p) => p.id === o.productId)!
export const customerOf = (o: Order) => CUSTOMERS.find((c) => c.id === o.customerId) ?? null

export type NewOrder = { productId: string; customerId: string | null; type: OrderType; quantity: number }

export function useStore() {
  const [orders, setOrders] = useState<Order[]>(SEED)
  const [, setVersion] = useState(0)
  const [deliveryFee] = useState(5)
  const [offline, setOfflineRaw] = useState(false)
  const [pending, setPending] = useState(0)

  const today = businessDay(Date.now())
  const todays = useMemo(
    () => orders.filter((o) => !o.deleted && businessDay(o.loggedAt) === today).sort((a, b) => b.loggedAt - a.loggedAt),
    [orders, today],
  )

  const summary = useMemo(() => {
    const revenue = todays.reduce((s, o) => s + o.total, 0)
    const walkins = todays.filter((o) => o.type === 'walk-in').length
    const deliveries = todays.filter((o) => o.type === 'delivery').length
    const byCustomer = new Map<string, { total: number; quantity: number }>()
    for (const o of todays) {
      if (!o.customerId) continue
      const cur = byCustomer.get(o.customerId) ?? { total: 0, quantity: 0 }
      byCustomer.set(o.customerId, { total: cur.total + o.total, quantity: cur.quantity + o.quantity })
    }
    let top: { customer: Customer; total: number; quantity: number } | null = null
    for (const [id, v] of byCustomer) {
      if (!top || v.total > top.total) top = { customer: CUSTOMERS.find((c) => c.id === id)!, ...v }
    }
    return { revenue, walkins, deliveries, top }
  }, [todays])

  function logOrder(n: NewOrder) {
    const o = makeOrder(n.productId, n.customerId, n.type, n.quantity, 0, deliveryFee, STAFF)
    setOrders((prev) => [o, ...prev])
    if (offline) setPending((x) => x + 1)
    return o
  }

  function deleteOrder(id: string) {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, deleted: true } : o)))
    if (offline) setPending((x) => x + 1)
  }

  function saveProduct(d: ProductDraft) {
    const existing = d.id ? PRODUCTS.find((p) => p.id === d.id) : undefined
    if (existing) Object.assign(existing, { name: d.name, price: d.price, changedBy: STAFF, changedAt: Date.now() })
    else PRODUCTS.push({ id: `p${nextId++}`, name: d.name, price: d.price, changedBy: STAFF, changedAt: Date.now() })
    setVersion((v) => v + 1)
    if (offline) setPending((x) => x + 1)
  }

  /** A Delete takes every Order of the Product with it. */
  function deleteProduct(id: string) {
    const p = PRODUCTS.find((x) => x.id === id)
    if (p) p.deletedAt = Date.now()
    setOrders((prev) => prev.map((o) => (o.productId === id && !o.deleted ? { ...o, deleted: true } : o)))
    setVersion((v) => v + 1)
    if (offline) setPending((x) => x + 1)
  }

  function saveCustomer(d: { id?: string; name: string; address: string }) {
    const existing = d.id ? CUSTOMERS.find((c) => c.id === d.id) : undefined
    if (existing) Object.assign(existing, { name: d.name, address: d.address, changedBy: STAFF, changedAt: Date.now() })
    else CUSTOMERS.push({ id: `c${nextId++}`, name: d.name, address: d.address, changedBy: STAFF, changedAt: Date.now() })
    setVersion((v) => v + 1)
    if (offline) setPending((x) => x + 1)
  }

  /** A Delete takes every Order of the Customer with it. */
  function deleteCustomer(id: string) {
    const c = CUSTOMERS.find((x) => x.id === id)
    if (c) c.deletedAt = Date.now()
    setOrders((prev) => prev.map((o) => (o.customerId === id && !o.deleted ? { ...o, deleted: true } : o)))
    setVersion((v) => v + 1)
    if (offline) setPending((x) => x + 1)
  }

  const customers = CUSTOMERS.filter((c) => !c.deletedAt)
  const products = PRODUCTS.filter((p) => !p.deletedAt)
  const liveOrders = orders.filter((o) => !o.deleted)

  function setOffline(v: boolean) {
    setOfflineRaw(v)
    if (!v) setPending(0)
  }

  return { orders: todays, allOrders: liveOrders, products, customers, saveCustomer, deleteCustomer, summary, deliveryFee, offline, pending, setOffline, logOrder, deleteOrder, saveProduct, deleteProduct }
}

export type Store = ReturnType<typeof useStore>

export function orderTotal(productId: string | null, type: OrderType, quantity: number, fee: number) {
  const p = PRODUCTS.find((x) => x.id === productId)
  if (!p || quantity < 1) return 0
  return (p.price + (type === 'delivery' ? fee : 0)) * quantity
}
