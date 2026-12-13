// PROTOTYPE Variant D3: D as approved on 2026-12-13 (issue #10), kept for comparison with the card revision in D.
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
import { useState, type ReactNode } from 'react'
import { CUSTOMERS, STAFF, customerOf, longDay, peso, productOf, time, type Order, type Product, type Store } from '../data'
import { Icon, NotDesignedYet, TypeChip, useToast } from '../shared'
import { OrderSheet } from './VariantB'
import { ProductsScreen } from './ProductsVariants'

type Tab = 'register' | 'today' | 'products' | 'customers' | 'more'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'register', label: 'Register', icon: 'plus' },
  { key: 'today', label: 'Today', icon: 'home' },
  { key: 'products', label: 'Products', icon: 'bottle' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'more', label: 'More', icon: 'more' },
]

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Short status so the greeting keeps its room. When offline, the strip under the header gives the details. */
function SyncBadge({ offline }: { offline: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${offline ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
      <span className={`h-2 w-2 rounded-full ${offline ? 'bg-amber-500' : 'bg-emerald-500'}`} />
      {offline ? 'Offline' : 'Synced'}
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

export function VariantD3({ store, productsVariant = 'A', initialTab = 'register' }: { store: Store; productsVariant?: string; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [product, setProduct] = useState<Product | null>(null)
  const toast = useToast()
  const { summary } = store

  // Register greets the Staff member and says what to do. Other tabs name the tab and say what it holds.
  const HEADINGS: Record<Tab, { title: string; subtitle: string }> = {
    register: { title: `Hi, ${STAFF}`, subtitle: 'Log an order below' },
    today: { title: 'Today', subtitle: longDay(Date.now()) },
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
          <SyncBadge offline={store.offline} />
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
                  className="flex min-h-32 flex-col items-start gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 active:scale-[0.98] active:bg-brand-soft"
                >
                  <Icon name="bottle" className="h-7 w-7 text-brand" />
                  <div className="space-y-1">
                    <div className="font-semibold leading-snug">{p.name}</div>
                    <div className="text-slate-600 tabular-nums">{peso(p.price)}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        {tab === 'today' && <Today store={store} />}
        {tab === 'products' && <ProductsScreen variant={productsVariant} store={store} toast={toast.show} />}
        {tab === 'customers' && <NotDesignedYet title="Customers" rows={CUSTOMERS.map((c) => ({ a: c.name, b: c.address }))} />}
        {tab === 'more' && (
          <NotDesignedYet title="More" rows={[{ a: 'Delivery fee', b: peso(store.deliveryFee) }, { a: 'Change log' }, { a: 'Deleted items' }, { a: `Signed in as ${STAFF}`, b: 'Sign out' }]} />
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.key === tab
            return (
              <button
                key={t.key}
                onClick={() => {
                  setTab(t.key)
                  window.scrollTo(0, 0)
                }}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${active ? 'text-brand-dark' : 'text-slate-600'}`}
              >
                <span className={`grid h-8 w-12 place-items-center rounded-full ${active ? 'bg-brand-soft text-brand' : ''}`}>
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

/** The one row pattern on Today: name, a detail line, a bold amount on the right. */
function Row({ name, muted = false, detail, amount, aside }: { name: string; muted?: boolean; detail: ReactNode; amount: number; aside?: ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className={`font-semibold leading-snug ${muted ? 'text-slate-500' : ''}`}>{name}</div>
        {detail}
      </div>
      <div className="flex shrink-0 flex-col items-end justify-between">
        <div className="font-bold leading-snug tabular-nums">{peso(amount)}</div>
        {aside}
      </div>
    </div>
  )
}

function Today({ store }: { store: Store }) {
  const { orders, summary } = store
  const [filter, setFilter] = useState<Filter>('all')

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
      </section>

      <section className="space-y-3">
        <SectionHeading>By product</SectionHeading>
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
          {byProduct.map((r) => (
            <li key={r.product.id} className="py-3">
              <Row name={r.product.name} detail={<div className="text-sm text-slate-600">{r.units} sold</div>} amount={r.total} />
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
              <ul className="space-y-2">
                {g.list.map((o) => (
                  <OrderCard key={o.id} order={o} onDelete={store.deleteOrder} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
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

function OrderCard({ order, onDelete }: { order: Order; onDelete: (id: string) => void }) {
  const c = customerOf(order)
  const p = productOf(order)
  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm">
      <Row
        name={c ? c.name : 'No customer'}
        muted={!c}
        amount={order.total}
        detail={
          <>
            <div className="text-sm text-slate-600">
              {order.quantity} × {p.name}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <TypeChip type={order.type} />
              <span>
                {time(order.loggedAt)} | by {order.loggedBy}
              </span>
            </div>
          </>
        }
        aside={
          <button
            className="-mb-2 -mr-2 grid h-11 w-11 place-items-center rounded-full text-slate-500 active:bg-red-50 active:text-danger"
            aria-label="Delete order"
            onClick={() => {
              if (confirm(`Delete this order?\n${order.quantity} × ${p.name}, ${peso(order.total)}\nYou can restore it for 30 days.`)) onDelete(order.id)
            }}
          >
            <Icon name="trash" className="h-5 w-5" />
          </button>
        }
      />
    </li>
  )
}
