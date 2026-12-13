// PROTOTYPE Variant D: Register tab + Today tab, following docs/design-principles.md.
// Changes from D2:
// - One type scale: 36 main number, 20 title, 18 section heading, 16 body, 14 secondary, 12 chips and tabs.
// - Three weights only. Spacing steps 4/8/12/16/24/32: cards 16 padding, items 8 apart, groups 16, sections 32.
// - Every number has a label ("5 orders", "9 sold"). Names wrap instead of being cut off.
// - One row pattern on Today: name, detail line, bold amount on the right.
// - Order cards: Walk-in/Delivery chip moved to the time line, trash moved away from the amount.
// - Product tiles: name sits right under the icon, so names line up.
// - Hour headings and the trash icon have enough contrast.
// - Header on Register: "Hi, <Staff member>" and what to do. Other tabs: tab name and what it holds.
// - Sync status in the header is one word. When offline, a strip under the header says what waits to sync.
// - Screen text writes "order", "customer" and "product" in lowercase and uses | as a separator, never a middle dot.
// - Section headings in capitals (16 px, wide letter spacing). Hour headings sit on a thin line, flush with the cards.
// - Revenue card: order and unit counts on its right, so the card has no empty side.
// - No Top Customer on Today: it did not fit with the other figures. The Customers screen can show it later.
// Card revision (proposal after the POS card research; D3 keeps the approved version):
// - Cards only for summaries and tap targets. Items of one kind (orders, products, by product) sit in one list per group.
// - One row anatomy: headline, one supporting line, and one trailing slot (amount over its time, or action icons).
// - Orders: headline is the sale ("2 × Round gallon refill"), the line under it is customer and type.
//   Who logged it and Delete move to an order sheet that a tap on the row opens.
// - Register tiles: the same places on every tile. Icon and name at the top, price at the bottom.
// - Rows keep at least 24 px between the text on the left and the amount on the right.
// - Products rows: name and price only. Who changed it last moves to the edit sheet.
import { useState, type ReactNode } from 'react'
import { STAFF, customerOf, longDay, peso, productOf, time, type Order, type Product, type Store } from '../data'
import { Icon, NotDesignedYet, useToast } from '../shared'
import { OrderSheet } from './VariantB'
import { ConfirmDelete, EditSheet } from './ProductsVariants'
import { CustomersScreen } from './CustomersVariants'
import { MoreScreen } from './MoreVariants'
import { ExpensesTab, LogExpense, TodayExpenseTiles, TodayExpensesPane, TodayExpensesSection } from './ExpenseVariants'

export type Tab = 'register' | 'today' | 'expenses' | 'products' | 'customers' | 'more'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'register', label: 'Register', icon: 'plus' },
  { key: 'today', label: 'Today', icon: 'home' },
  { key: 'products', label: 'Products', icon: 'bottle' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'more', label: 'More', icon: 'more' },
]

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Short status so the greeting keeps its room. When offline, the strip under the header gives the details. */
function SyncBadge({ offline, pending = 0 }: { offline: boolean; pending?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${offline ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
      <span className={`h-2 w-2 rounded-full ${offline ? 'bg-amber-500' : 'bg-emerald-500'}`} />
      {offline ? 'Offline' : pending ? 'Syncing' : 'Synced'}
    </span>
  )
}

function Logo() {
  // Placeholder logo. The owner can replace it with a drawn one.
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
        <path d="M12 2.5c-.3 0-.6.2-.8.4C9.6 5 6 9.6 6 13.8 6 17.5 8.7 20.5 12 20.5s6-3 6-6.7c0-4.2-3.6-8.8-5.2-10.9-.2-.2-.5-.4-.8-.4zm-2.6 11.6c.4 0 .7.3.7.7 0 1.2.9 2.1 2.1 2.1.4 0 .7.3.7.7s-.3.7-.7.7c-2 0-3.5-1.6-3.5-3.5 0-.4.3-.7.7-.7z" />
      </svg>
    </span>
  )
}

export function VariantD({
  store,
  initialTab = 'register',
  customersVariant = 'A',
  moreVariant = 'A',
  expenseVariant,
}: {
  store: Store
  initialTab?: Tab
  customersVariant?: string
  moreVariant?: string
  /** Ticket #18: A own tab, B shared on Register and Today, C a Sales | Expenses switch on Today. None: no expenses. */
  expenseVariant?: string
}) {
  const tabs = expenseVariant === 'A' ? [TABS[0], TABS[1], { key: 'expenses' as Tab, label: 'Expenses', icon: 'expense' }, ...TABS.slice(2)] : TABS
  const [tab, setTab] = useState<Tab>(initialTab)
  const [product, setProduct] = useState<Product | null>(null)
  const toast = useToast()
  const { summary } = store

  // Register greets the Staff member and says what to do. Other tabs name the tab and say what it holds.
  const HEADINGS: Record<Tab, { title: string; subtitle: string }> = {
    register: { title: `Hi, ${STAFF}`, subtitle: 'Log an order below' },
    today: { title: 'Today', subtitle: longDay(Date.now()) },
    expenses: { title: 'Expenses', subtitle: 'Money the station spends' },
    products: { title: 'Products', subtitle: 'Items and prices' },
    customers: { title: 'Customers', subtitle: 'Names and addresses' },
    more: { title: 'More', subtitle: 'Settings and records' },
  }
  const { title, subtitle } = HEADINGS[tab]

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <header className="pt-safe sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-3 py-2">
          <Logo />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xl font-bold leading-tight text-brand-dark">{title}</div>
            <div className="text-sm leading-snug text-slate-600">{subtitle}</div>
          </div>
          <SyncBadge offline={store.offline} pending={store.pending} />
        </div>
        {store.offline && (
          <div className="px-safe border-t border-amber-200 bg-amber-50 py-2 text-sm text-amber-900">
            {store.pending
              ? store.pending === 1
                ? '1 change waits on this phone. It syncs when you are back online.'
                : `${store.pending} changes wait on this phone. They sync when you are back online.`
              : 'New orders save on this phone. They sync when you are back online.'}
          </div>
        )}
      </header>

      <main className="px-safe flex-1 pb-[calc(env(safe-area-inset-bottom)+150px)] pt-4">
        {tab === 'register' && (
          <div className="space-y-4">
            <button onClick={() => setTab('today')} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm">
              <span className="text-sm text-slate-600">Today</span>
              <span className="font-bold tabular-nums text-brand-dark">{peso(summary.revenue)}</span>
              <span className="ml-auto text-sm text-slate-600">{plural(summary.deliveries + summary.walkins, 'order')}</span>
              <Icon name="chevron" className="h-4 w-4 text-slate-500" />
            </button>
            <div className="grid grid-cols-2 gap-2">
              {store.products.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setProduct(p)}
                  className="flex min-h-32 flex-col items-start justify-between gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 active:scale-[0.98] active:bg-brand-soft"
                >
                  <div className="space-y-3">
                    <Icon name="bottle" className="h-7 w-7 text-brand" />
                    <div className="font-semibold leading-snug">{p.name}</div>
                  </div>
                  <div className="text-slate-600 tabular-nums">{peso(p.price)}</div>
                </button>
              ))}
            </div>
            {expenseVariant === 'B' && (
              <div className="pt-4">
                <LogExpense store={store} toast={toast.show} secondary />
              </div>
            )}
          </div>
        )}
        {tab === 'today' && <Today store={store} expenseVariant={expenseVariant} toast={toast.show} />}
        {tab === 'expenses' && <ExpensesTab store={store} toast={toast.show} />}
        {tab === 'products' && <ProductsList store={store} toast={toast.show} />}
        {tab === 'customers' && <CustomersScreen variant={customersVariant} store={store} toast={toast.show} />}
        {tab === 'more' && <MoreScreen variant={moreVariant} store={store} toast={toast.show} />}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className={`grid ${tabs.length === 6 ? 'grid-cols-6' : 'grid-cols-5'}`}>
          {tabs.map((t) => {
            const active = t.key === tab
            return (
              <button
                key={t.key}
                onClick={() => {
                  setTab(t.key)
                  window.scrollTo(0, 0)
                }}
                className={`flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-xs font-semibold ${tabs.length === 6 ? 'tracking-tight' : ''} ${active ? 'text-brand-dark' : 'text-slate-600'}`}
              >
                <span className={`grid h-8 ${tabs.length === 6 ? 'w-11' : 'w-12'} place-items-center rounded-full ${active ? 'bg-brand-soft text-brand' : ''}`}>
                  <Icon name={t.icon} className="h-5 w-5" />
                </span>
                <span className="leading-tight">{t.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {product && (
        <OrderSheet
          product={product}
          store={store}
          onClose={() => setProduct(null)}
          onLogged={(total) => {
            setProduct(null)
            toast.show(`Order logged | ${peso(total)}`)
          }}
        />
      )}
      {toast.node}
    </div>
  )
}

const hourFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  hour: 'numeric',
})

type Filter = 'all' | 'walk-in' | 'delivery'

/** 16 px all-caps section heading. The gap under it is 12 px everywhere. */
function SectionHeading({ children }: { children: ReactNode }) {
  // The text stays in sentence case in the code, so screen readers read it as words. CSS shows it in capitals.
  return <h2 className="text-base font-bold uppercase tracking-wider text-brand-dark">{children}</h2>
}

/** The one row anatomy: a headline, one supporting line, and on the right the amount over its meta. */
function Row({ name, detail, amount, meta }: { name: string; detail: ReactNode; amount: number; meta?: ReactNode }) {
  return (
    <div className="flex gap-6">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="font-semibold leading-snug">{name}</div>
        <div className="text-sm text-slate-600">{detail}</div>
      </div>
      <div className="shrink-0 space-y-1 text-right">
        <div className="font-bold leading-snug tabular-nums">{peso(amount)}</div>
        {meta && <div className="text-sm text-slate-600 tabular-nums">{meta}</div>}
      </div>
    </div>
  )
}

function Today({ store, expenseVariant, toast }: { store: Store; expenseVariant?: string; toast: (m: string) => void }) {
  const [pane, setPane] = useState<'sales' | 'expenses'>('sales')
  if (expenseVariant !== 'C') return <TodaySales store={store} expenseVariant={expenseVariant} toast={toast} />
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200 p-1">
        {(['sales', 'expenses'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPane(p)}
            className={`h-11 rounded-lg text-sm font-semibold ${pane === p ? 'bg-white text-brand-dark shadow-sm' : 'text-slate-700'}`}
          >
            {p === 'sales' ? 'Sales' : `Expenses${store.todaysExpenses.length ? ` (${store.todaysExpenses.length})` : ''}`}
          </button>
        ))}
      </div>
      {pane === 'sales' ? <TodaySales store={store} toast={toast} /> : <TodayExpensesPane store={store} revenue={store.summary.revenue} toast={toast} />}
    </div>
  )
}

function TodaySales({ store, expenseVariant, toast }: { store: Store; expenseVariant?: string; toast: (m: string) => void }) {
  const { orders, summary } = store
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<Order | null>(null)

  const units = orders.reduce((s, o) => s + o.quantity, 0)
  const walkins = orders.filter((o) => o.type === 'walk-in')
  const deliveries = orders.filter((o) => o.type === 'delivery')
  const sum = (list: Order[]) => list.reduce((s, o) => s + o.total, 0)

  const byProduct = store.products.map((p) => {
    const list = orders.filter((o) => o.productId === p.id)
    return {
      product: p,
      units: list.reduce((s, o) => s + o.quantity, 0),
      total: sum(list),
    }
  })
    .filter((r) => r.units > 0)
    .sort((a, b) => b.units - a.units)

  const shown = filter === 'all' ? orders : orders.filter((o) => o.type === filter)
  const groups: { hour: string; list: Order[] }[] = []
  for (const o of shown) {
    const h = hourFmt.format(o.loggedAt)
    const last = groups[groups.length - 1]
    if (last && last.hour === h) last.list.push(o)
    else groups.push({ hour: h, list: [o] })
  }

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <div className="flex items-end gap-4 rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-white/90">Revenue today</div>
            <div className="mt-1 text-4xl font-bold tabular-nums">{peso(summary.revenue)}</div>
          </div>
          <div className="shrink-0 space-y-1 border-l border-white/25 pl-4">
            <Count n={orders.length} label={orders.length === 1 ? 'order' : 'orders'} />
            <Count n={units} label={units === 1 ? 'unit' : 'units'} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <StatTile label="Walk-in" count={walkins.length} amount={sum(walkins)} tone="walkin" />
          <StatTile label="Delivery" count={deliveries.length} amount={sum(deliveries)} tone="delivery" />
        </div>
        {expenseVariant === 'B' && <TodayExpenseTiles store={store} revenue={summary.revenue} />}
      </section>

      <section className="space-y-3">
        <SectionHeading>By product</SectionHeading>
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
          {byProduct.map((r) => (
            <li key={r.product.id} className="py-3">
              <Row name={r.product.name} detail={`${r.units} sold`} amount={r.total} />
            </li>
          ))}
          {byProduct.length === 0 && <li className="py-4 text-slate-600">Nothing sold yet today.</li>}
        </ul>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <SectionHeading>Orders</SectionHeading>
          <div className="flex gap-2">
            {(['all', 'walk-in', 'delivery'] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`h-9 rounded-full px-3 text-sm font-semibold ${filter === f ? 'bg-brand-dark text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}
              >
                {f === 'all' ? 'All' : f === 'walk-in' ? 'Walk-in' : 'Delivery'}
              </button>
            ))}
          </div>
        </div>
        {groups.length === 0 && <p className="rounded-2xl bg-white p-4 text-slate-600">No orders here yet today.</p>}
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.hour} className="space-y-2">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold text-slate-600">{g.hour}</h3>
                <div className="h-px flex-1 bg-slate-300" />
              </div>
              <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
                {g.list.map((o) => (
                  <OrderRow key={o.id} order={o} onOpen={() => setOpen(o)} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      {expenseVariant === 'B' && <TodayExpensesSection store={store} toast={toast} />}
      {open && (
        <OrderDetail
          order={open}
          onClose={() => setOpen(null)}
          onDelete={() => {
            store.deleteOrder(open.id)
            setOpen(null)
          }}
        />
      )}
    </div>
  )
}

/** A count beside the Revenue number: the number in bold, its label after it. */
function Count({ n, label }: { n: number; label: string }) {
  return (
    <div className="tabular-nums">
      <span className="text-xl font-bold">{n}</span> <span className="text-sm text-white/90">{label}</span>
    </div>
  )
}

function StatTile({ label, count, amount, tone }: { label: string; count: number; amount: number; tone: 'walkin' | 'delivery' }) {
  // Same order as the Revenue card: label, amount, count.
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <span className={`h-2.5 w-2.5 rounded-full ${tone === 'walkin' ? 'bg-walkin' : 'bg-delivery'}`} />
        {label}
      </div>
      <div className="mt-1 text-xl font-bold tabular-nums">{peso(amount)}</div>
      <div className="mt-1 text-sm text-slate-600">{plural(count, 'order')}</div>
    </div>
  )
}

function TypeDot({ type }: { type: Order['type'] }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${type === 'walk-in' ? 'bg-walkin' : 'bg-delivery'}`} />
}

const typeLabel = (t: Order['type']) => (t === 'walk-in' ? 'Walk-in' : 'Delivery')

/** Order row: the sale as the headline, customer and type under it, amount over time on the right. */
function OrderRow({ order, onOpen }: { order: Order; onOpen: () => void }) {
  const c = customerOf(order)
  const p = productOf(order)
  return (
    <li>
      <button onClick={onOpen} className="block w-full py-3 text-left active:bg-brand-soft">
        <Row
          name={`${order.quantity} × ${p.name}`}
          amount={order.total}
          meta={time(order.loggedAt)}
          detail={
            <span className="flex items-start gap-2">
              <span className="flex h-5 items-center">
                <TypeDot type={order.type} />
              </span>
              <span>{c ? `${c.name} | ${typeLabel(order.type)}` : typeLabel(order.type)}</span>
            </span>
          }
        />
      </button>
    </li>
  )
}

/** Everything about one order, and Delete. Opens from a tap on its row. */
function OrderDetail({ order, onClose, onDelete }: { order: Order; onClose: () => void; onDelete: () => void }) {
  const c = customerOf(order)
  const p = productOf(order)
  const rows: [string, string][] = [
    ['Customer', c ? `${c.name}, ${c.address}` : 'No customer'],
    ['Type', typeLabel(order.type)],
    ['Price', `${peso(order.unitPrice)} each${order.feePerUnit ? ` + ${peso(order.feePerUnit)} delivery fee` : ''}`],
    ['Logged', `${time(order.loggedAt)} by ${order.loggedBy}`],
  ]
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="pb-safe relative rounded-t-3xl bg-white shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" />
        <div className="flex items-start gap-3 px-4 pb-4 pt-3">
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-bold leading-tight">
              {order.quantity} × {p.name}
            </div>
            <div className="mt-1 text-2xl leading-tight text-slate-600 tabular-nums">{peso(order.total)}</div>
          </div>
          <button className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100" onClick={onClose} aria-label="Close">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <dl className="mx-4 divide-y divide-slate-100 border-y border-slate-100">
          {rows.map(([k, v]) => (
            <div key={k} className="flex gap-3 py-3">
              <dt className="w-24 shrink-0 text-sm text-slate-600">{k}</dt>
              <dd className="min-w-0 flex-1">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="space-y-2 px-4 py-4">
          <p className="text-sm text-slate-600">An order cannot change. To fix it, delete it and log it again.</p>
          <button
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-50 font-semibold text-danger active:bg-red-100"
            onClick={() => {
              if (confirm(`Delete this order?\n${order.quantity} × ${p.name}, ${peso(order.total)}\nYou can restore it for 30 days.`)) onDelete()
            }}
          >
            <Icon name="trash" className="h-5 w-5" />
            Delete order
          </button>
        </div>
      </div>
    </div>
  )
}

/** Products: name and price per row, edit and delete icons on the right. */
function ProductsList({ store, toast }: { store: Store; toast: (m: string) => void }) {
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  return (
    <div className="space-y-4">
      <button onClick={() => setEditing('new')} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-bold text-white active:bg-brand-dark">
        <Icon name="plus" className="h-5 w-5" />
        New product
      </button>
      <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
        {store.products.map((p) => (
          <li key={p.id} className="flex items-center gap-2 py-3">
            <button onClick={() => setEditing(p)} className="min-w-0 flex-1 space-y-1 text-left">
              <div className="font-semibold leading-snug">{p.name}</div>
              <div className="font-bold tabular-nums">{peso(p.price)}</div>
            </button>
            <div className="-mr-2 flex shrink-0">
              <button className="grid h-11 w-11 place-items-center rounded-full text-brand active:bg-brand-soft" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                <Icon name="pencil" className="h-5 w-5" />
              </button>
              <button className="grid h-11 w-11 place-items-center rounded-full text-slate-500 active:bg-red-50 active:text-danger" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}>
                <Icon name="trash" className="h-5 w-5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editing && (
        <EditSheet
          product={editing === 'new' ? undefined : editing}
          store={store}
          onClose={() => setEditing(null)}
          onDone={(m) => {
            setEditing(null)
            toast(m)
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          product={deleting}
          store={store}
          onCancel={() => setDeleting(null)}
          onDeleted={() => {
            toast(`Deleted ${deleting.name}`)
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}
