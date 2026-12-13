// PROTOTYPE, wipe me. Made-up data in memory only. No real Customers.
import { useMemo, useRef, useState } from 'react'

export type OrderType = 'walk-in' | 'delivery'

export type Product = { id: string; name: string; price: number; changedBy: string; changedAt: number; deletedAt?: number; deletedBy?: string }
export type Customer = { id: string; name: string; address: string; changedBy: string; changedAt: number; deletedAt?: number; deletedBy?: string }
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
  deletedAt?: number
  deletedBy?: string
  /** The Product or Customer whose Delete took this Order with it (data model rule 2). */
  deletedWith?: string
}

/** Money the Station spends (ticket #18). It never changes after logging, like an Order. */
export type Expense = {
  id: string
  title: string
  amount: number
  loggedAt: number
  loggedBy: string
  deleted: boolean
  deletedAt?: number
  deletedBy?: string
}

/** One line of the Change log (data model rule 8). */
export type LogLine = {
  id: string
  at: number
  by: string
  record: string
  kind: 'product' | 'customer' | 'order' | 'expense' | 'fee'
  action: 'create' | 'edit' | 'delete' | 'restore'
  field?: string
  from?: string
  to?: string
  /** For a Delete or Restore of a Product or Customer: how many Orders went with it. */
  orders?: number
  /** False while the change waits on this phone. The server writes the line only when it syncs (ticket #17). */
  synced?: boolean
}

/** A Delete older than this is wiped for good (glossary: Wipe). */
export const WIPE_DAYS = 30

export const STAFF = 'Mara'

const DAY = 86_400_000

// The Products prototype changes this list in place, so productOf() and orderTotal() see the changes.
export const PRODUCTS: Product[] = [
  { id: 'p1', name: 'Round gallon refill', price: 25, changedBy: 'Ben', changedAt: Date.now() - 2 * DAY },
  { id: 'p2', name: 'Slim gallon refill', price: 25, changedBy: 'Mara', changedAt: Date.now() - 9 * DAY },
  { id: 'p3', name: '1-liter bottle', price: 10, changedBy: 'Ben', changedAt: Date.now() - 20 * DAY },
  { id: 'p4', name: 'New round gallon with water', price: 200, changedBy: 'Mara', changedAt: Date.now() - 1 * DAY },
  { id: 'p5', name: 'Small 3-gallon refill with cap', price: 18, changedBy: 'Ben', changedAt: Date.now() - 4 * DAY },
  { id: 'p6', name: 'Water dispenser rental', price: 50, changedBy: 'Ben', changedAt: Date.now() - 40 * DAY, deletedAt: Date.now() - 3 * DAY, deletedBy: 'Ben' },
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
  // Deleted: two Orders that went with the Water dispenser rental, and one Order deleted on its own.
  { ...makeOrder('p6', 'c5', 'delivery', 1, 12 * 1440, 5), deleted: true, deletedAt: Date.now() - 3 * DAY, deletedBy: 'Ben', deletedWith: 'p6' },
  { ...makeOrder('p6', 'c2', 'delivery', 1, 8 * 1440, 5), deleted: true, deletedAt: Date.now() - 3 * DAY, deletedBy: 'Ben', deletedWith: 'p6' },
  { ...makeOrder('p3', null, 'walk-in', 4, 1 * 1440 + 200, 5, 'Mara'), deleted: true, deletedAt: Date.now() - 1 * DAY, deletedBy: 'Mara' },
  ...history(),
]

/** Made-up walk-in sales for the 70 days before today, so the Sales report has a month and a last month. */
function history(): Order[] {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const out: Order[] = []
  for (let d = 1; d <= 70; d++) {
    const n = 4 + Math.floor(rand() * 6)
    for (let i = 0; i < n; i++) {
      const pid = rand() < 0.6 ? 'p1' : rand() < 0.6 ? 'p2' : rand() < 0.7 ? 'p3' : 'p5'
      const delivery = rand() < 0.35
      const cust = delivery ? CUSTOMERS[Math.floor(rand() * 6)].id : null
      out.push(makeOrder(pid, cust, delivery ? 'delivery' : 'walk-in', 1 + Math.floor(rand() * 4), d * 1440 + 60 + Math.floor(rand() * 600), 5, rand() < 0.5 ? 'Ben' : 'Mara'))
    }
  }
  return out
}

function makeExpense(title: string, amount: number, minutesAgo: number, loggedBy = 'Ben'): Expense {
  return { id: `e${nextId++}`, title, amount, loggedAt: Date.now() - minutesAgo * MIN, loggedBy, deleted: false }
}

const SEED_EXPENSES: Expense[] = [
  makeExpense('Tricycle gas', 150, 40, 'Mara'),
  makeExpense('Caps and seals', 85, 150),
  makeExpense('Tricycle gas', 150, 1 * 1440 + 120),
  makeExpense('Salt for the softener', 320, 3 * 1440 + 60, 'Mara'),
  makeExpense('Electricity', 2850, 6 * 1440 + 30),
  makeExpense('Filter change', 1200, 9 * 1440 + 200, 'Mara'),
  makeExpense('Tricycle gas', 150, 11 * 1440),
  makeExpense('Water testing', 600, 18 * 1440, 'Mara'),
  makeExpense('Electricity', 2710, 36 * 1440),
  makeExpense('Tricycle gas', 150, 40 * 1440),
  makeExpense('Caps and seals', 85, 45 * 1440, 'Mara'),
  makeExpense('Filter change', 1200, 52 * 1440),
  { ...makeExpense('Snacks', 60, 2 * 1440, 'Ben'), deleted: true, deletedAt: Date.now() - 2 * DAY, deletedBy: 'Ben' },
]

const SEED_LOG: LogLine[] = ([
  { id: 'l1', at: Date.now() - 1 * DAY, by: 'Mara', record: '4 × 1-liter bottle', kind: 'order', action: 'delete' },
  { id: 'l2', at: Date.now() - 1 * DAY - 3_600_000, by: 'Mara', record: 'New round gallon with water', kind: 'product', action: 'edit', field: 'price', from: '₱190.00', to: '₱200.00' },
  { id: 'l3', at: Date.now() - 2 * DAY, by: 'Ben', record: 'Round gallon refill', kind: 'product', action: 'edit', field: 'price', from: '₱22.00', to: '₱25.00' },
  { id: 'l4', at: Date.now() - 2 * DAY - 7_200_000, by: 'Ben', record: 'Carlo Mendoza', kind: 'customer', action: 'create' },
  { id: 'l5', at: Date.now() - 3 * DAY, by: 'Ben', record: 'Water dispenser rental', kind: 'product', action: 'delete', orders: 2 },
  { id: 'l6', at: Date.now() - 10 * DAY, by: 'Mara', record: 'Delivery fee', kind: 'fee', action: 'edit', from: '₱4.00', to: '₱5.00' },
  { id: 'l7', at: Date.now() - 40 * MIN, by: 'Mara', record: 'Tricycle gas', kind: 'expense', action: 'create', to: '₱150.00' },
  { id: 'l8', at: Date.now() - 150 * MIN, by: 'Ben', record: 'Caps and seals', kind: 'expense', action: 'create', to: '₱85.00' },
  { id: 'l9', at: Date.now() - 2 * DAY, by: 'Ben', record: 'Snacks', kind: 'expense', action: 'delete', to: '₱60.00' },
  { id: 'l10', at: Date.now() - 6 * DAY - 30 * MIN, by: 'Ben', record: 'Electricity', kind: 'expense', action: 'create', to: '₱2,850.00' },
  // Enough older lines that the page needs "Show more".
  ...SEED.filter((o) => !o.deleted && o.loggedAt < Date.now() - 2 * DAY).slice(0, 60).map((o, i): LogLine => ({
    id: `lh${i}`, at: o.loggedAt, by: o.loggedBy, record: `${o.quantity} × ${PRODUCTS.find((p) => p.id === o.productId)!.name}`, kind: 'order', action: 'create',
  })),
] as LogLine[]).sort((a, b) => b.at - a.at)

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
  const [deliveryFee, setFee] = useState(5)
  const [feeChange, setFeeChange] = useState({ by: 'Mara', at: Date.now() - 10 * DAY })
  const [log, setLog] = useState<LogLine[]>(SEED_LOG)
  const [offline, setOfflineRaw] = useState(false)
  const [pending, setPending] = useState(0)
  const [expenses, setExpenses] = useState<Expense[]>(SEED_EXPENSES)
  const [lastSync, setLastSync] = useState(Date.now() - 2 * MIN)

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

  const add = (l: Omit<LogLine, 'id' | 'at' | 'by'>) => setLog((prev) => [{ id: `l${nextId++}`, at: Date.now(), by: STAFF, synced: !offline, ...l }, ...prev])
  const touch = () => {
    setVersion((v) => v + 1)
    if (offline) setPending((x) => x + 1)
  }
  const orderName = (o: Order) => `${o.quantity} × ${productOf(o).name}`

  function logOrder(n: NewOrder) {
    const o = makeOrder(n.productId, n.customerId, n.type, n.quantity, 0, deliveryFee, STAFF)
    setOrders((prev) => [o, ...prev])
    add({ record: orderName(o), kind: 'order', action: 'create' })
    touch()
    return o
  }

  function deleteOrder(id: string) {
    const o = orders.find((x) => x.id === id)
    setOrders((prev) => prev.map((x) => (x.id === id ? { ...x, deleted: true, deletedAt: Date.now(), deletedBy: STAFF } : x)))
    if (o) add({ record: orderName(o), kind: 'order', action: 'delete' })
    touch()
  }

  function logExpense(title: string, amount: number) {
    const e = makeExpense(title.trim(), amount, 0, STAFF)
    setExpenses((prev) => [e, ...prev])
    add({ record: e.title, kind: 'expense', action: 'create', to: peso(e.amount) })
    touch()
    return e
  }

  function deleteExpense(id: string) {
    const e = expenses.find((x) => x.id === id)
    setExpenses((prev) => prev.map((x) => (x.id === id ? { ...x, deleted: true, deletedAt: Date.now(), deletedBy: STAFF } : x)))
    if (e) add({ record: e.title, kind: 'expense', action: 'delete', to: peso(e.amount) })
    touch()
  }

  function saveProduct(d: ProductDraft) {
    const existing = d.id ? PRODUCTS.find((p) => p.id === d.id) : undefined
    if (existing) {
      if (existing.name !== d.name) add({ record: d.name, kind: 'product', action: 'edit', field: 'name', from: existing.name, to: d.name })
      if (existing.price !== d.price) add({ record: d.name, kind: 'product', action: 'edit', field: 'price', from: peso(existing.price), to: peso(d.price) })
      Object.assign(existing, { name: d.name, price: d.price, changedBy: STAFF, changedAt: Date.now() })
    } else {
      PRODUCTS.push({ id: `p${nextId++}`, name: d.name, price: d.price, changedBy: STAFF, changedAt: Date.now() })
      add({ record: d.name, kind: 'product', action: 'create' })
    }
    touch()
  }

  /** A Delete takes every live Order of the item with it, and marks them so a Restore brings back only those. */
  function takeOrders(match: (o: Order) => boolean, withId: string) {
    const n = orders.filter((o) => match(o) && !o.deleted).length
    setOrders((prev) => prev.map((o) => (match(o) && !o.deleted ? { ...o, deleted: true, deletedAt: Date.now(), deletedBy: STAFF, deletedWith: withId } : o)))
    return n
  }

  function deleteProduct(id: string) {
    const p = PRODUCTS.find((x) => x.id === id)!
    Object.assign(p, { deletedAt: Date.now(), deletedBy: STAFF })
    const n = takeOrders((o) => o.productId === id, id)
    add({ record: p.name, kind: 'product', action: 'delete', orders: n })
    touch()
  }

  function saveCustomer(d: { id?: string; name: string; address: string }) {
    const existing = d.id ? CUSTOMERS.find((c) => c.id === d.id) : undefined
    if (existing) {
      if (existing.name !== d.name) add({ record: d.name, kind: 'customer', action: 'edit', field: 'name', from: existing.name, to: d.name })
      if (existing.address !== d.address) add({ record: d.name, kind: 'customer', action: 'edit', field: 'address', from: existing.address, to: d.address })
      Object.assign(existing, { name: d.name, address: d.address, changedBy: STAFF, changedAt: Date.now() })
    } else {
      CUSTOMERS.push({ id: `c${nextId++}`, name: d.name, address: d.address, changedBy: STAFF, changedAt: Date.now() })
      add({ record: d.name, kind: 'customer', action: 'create' })
    }
    touch()
  }

  function deleteCustomer(id: string) {
    const c = CUSTOMERS.find((x) => x.id === id)!
    Object.assign(c, { deletedAt: Date.now(), deletedBy: STAFF })
    const n = takeOrders((o) => o.customerId === id, id)
    add({ record: c.name, kind: 'customer', action: 'delete', orders: n })
    touch()
  }

  /** Restore is online only (ADR 0002). It brings back the item and only the Orders its own Delete took. */
  function restore(kind: 'product' | 'customer' | 'order' | 'expense', id: string) {
    if (kind === 'expense') {
      const e = expenses.find((x) => x.id === id)!
      setExpenses((prev) => prev.map((x) => (x.id === id ? { ...x, deleted: false, deletedAt: undefined, deletedBy: undefined } : x)))
      add({ record: e.title, kind: 'expense', action: 'restore', to: peso(e.amount) })
    } else if (kind === 'order') {
      const o = orders.find((x) => x.id === id)!
      setOrders((prev) => prev.map((x) => (x.id === id ? { ...x, deleted: false, deletedAt: undefined, deletedBy: undefined } : x)))
      add({ record: orderName(o), kind: 'order', action: 'restore' })
    } else {
      const item = (kind === 'product' ? PRODUCTS : CUSTOMERS).find((x) => x.id === id)!
      item.deletedAt = undefined
      item.deletedBy = undefined
      const n = orders.filter((o) => o.deletedWith === id).length
      setOrders((prev) => prev.map((o) => (o.deletedWith === id ? { ...o, deleted: false, deletedAt: undefined, deletedBy: undefined, deletedWith: undefined } : o)))
      add({ record: item.name, kind, action: 'restore', orders: n })
    }
    setVersion((v) => v + 1)
  }

  function setDeliveryFee(n: number) {
    add({ record: 'Delivery fee', kind: 'fee', action: 'edit', from: peso(deliveryFee), to: peso(n) })
    setFee(n)
    setFeeChange({ by: STAFF, at: Date.now() })
    if (offline) setPending((x) => x + 1)
  }

  const customers = CUSTOMERS.filter((c) => !c.deletedAt)
  const products = PRODUCTS.filter((p) => !p.deletedAt)
  const liveOrders = orders.filter((o) => !o.deleted)

  /** Deleted items within the 30 days before the Wipe. Orders that went with a Product or Customer sit under it. */
  const deleted = [
    ...PRODUCTS.filter((p) => p.deletedAt).map((p) => ({ kind: 'product' as const, id: p.id, name: p.name, at: p.deletedAt!, by: p.deletedBy ?? '', orders: orders.filter((o) => o.deletedWith === p.id).length })),
    ...CUSTOMERS.filter((c) => c.deletedAt).map((c) => ({ kind: 'customer' as const, id: c.id, name: c.name, at: c.deletedAt!, by: c.deletedBy ?? '', orders: orders.filter((o) => o.deletedWith === c.id).length })),
    ...orders.filter((o) => o.deleted && !o.deletedWith && o.deletedAt).map((o) => ({ kind: 'order' as const, id: o.id, name: orderName(o), at: o.deletedAt!, by: o.deletedBy ?? '', orders: 0, total: o.total })),
    ...expenses.filter((e) => e.deleted && e.deletedAt).map((e) => ({ kind: 'expense' as const, id: e.id, name: e.title, at: e.deletedAt!, by: e.deletedBy ?? '', orders: 0, total: e.amount })),
  ].sort((a, b) => b.at - a.at)

  const syncTimer = useRef(0)
  /** Back online: the waiting changes take a few seconds to sync, so the "still syncing" note can be seen. */
  function setOffline(v: boolean) {
    setOfflineRaw(v)
    window.clearTimeout(syncTimer.current)
    if (!v) {
      syncTimer.current = window.setTimeout(() => {
        setPending(0)
        setLog((prev) => prev.map((l) => (l.synced === false ? { ...l, synced: true } : l)))
        setLastSync(Date.now())
      }, 6000)
    }
  }

  const liveExpenses = expenses.filter((e) => !e.deleted).sort((a, b) => b.loggedAt - a.loggedAt)
  const todaysExpenses = liveExpenses.filter((e) => businessDay(e.loggedAt) === today)
  /** Titles staff typed before, most recent first, each once. */
  const pastTitles = [...new Set(liveExpenses.map((e) => e.title))]

  return {
    orders: todays,
    allOrders: liveOrders,
    expenses: liveExpenses,
    todaysExpenses,
    pastTitles,
    lastSync: offline || pending ? lastSync : Date.now(),
    logExpense,
    deleteExpense,
    products,
    customers,
    summary,
    deliveryFee,
    feeChange,
    log,
    deleted,
    allOrdersDeletedWith: (id: string) => orders.filter((o) => o.deletedWith === id),
    offline,
    pending,
    setOffline,
    logOrder,
    deleteOrder,
    saveProduct,
    deleteProduct,
    saveCustomer,
    deleteCustomer,
    restore,
    setDeliveryFee,
  }
}

export type Store = ReturnType<typeof useStore>

export function orderTotal(productId: string | null, type: OrderType, quantity: number, fee: number) {
  const p = PRODUCTS.find((x) => x.id === productId)
  if (!p || quantity < 1) return 0
  return (p.price + (type === 'delivery' ? fee : 0)) * quantity
}
