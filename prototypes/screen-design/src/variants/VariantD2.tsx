// PROTOTYPE Variant D2: the second D, kept for comparison after the design principles review.
// Changes from D1 after the evaluation:
// - Header: logo, "Alzar", "Hi, <Staff member>", sync status.
// - Today: revenue card, equal Walk-in and Delivery tiles, By Product, a small Top Customer line,
//   and Orders as separate cards under hour headings with filter chips.
// - Larger tab labels and stronger text contrast on blue.
import { useState } from 'react'
import { CUSTOMERS, PRODUCTS, STAFF, customerOf, longDay, peso, productOf, time, type Order, type Product, type Store } from '../data'
import { Icon, NotDesignedYet, SyncDot, TypeChip, useToast } from '../shared'
import { OrderSheet } from './VariantB'

type Tab = 'register' | 'today' | 'products' | 'customers' | 'more'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'register', label: 'Register', icon: 'plus' },
  { key: 'today', label: 'Today', icon: 'home' },
  { key: 'products', label: 'Products', icon: 'bottle' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'more', label: 'More', icon: 'more' },
]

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

export function VariantD2({ store }: { store: Store }) {
  const [tab, setTab] = useState<Tab>('register')
  const [product, setProduct] = useState<Product | null>(null)
  const toast = useToast()
  const { summary } = store

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <header className="pt-safe sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="px-safe flex h-16 items-center gap-3">
          <Logo />
          <div className="min-w-0 flex-1">
            {tab === 'register' ? (
              <>
                <div className="text-lg font-bold leading-tight text-brand-dark">Alzar</div>
                <div className="truncate text-sm text-slate-600">Hi, {STAFF}</div>
              </>
            ) : (
              <>
                <div className="truncate text-lg font-bold leading-tight text-brand-dark">{TABS.find((t) => t.key === tab)!.label}</div>
                <div className="truncate text-sm text-slate-600">
                  {tab === 'today' ? longDay(Date.now()) : `Hi, ${STAFF}`}
                </div>
              </>
            )}
          </div>
          <SyncDot offline={store.offline} pending={store.pending} />
        </div>
      </header>

      <main className="px-safe flex-1 pb-[calc(env(safe-area-inset-bottom)+150px)] pt-4">
        {tab === 'register' && (
          <>
            <button
              onClick={() => setTab('today')}
              className="mb-4 flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left text-sm shadow-sm"
            >
              <span className="text-slate-600">Today</span>
              <span className="text-lg font-bold tabular-nums text-brand-dark">{peso(summary.revenue)}</span>
              <span className="ml-auto text-slate-600">{summary.deliveries + summary.walkins} Orders</span>
              <Icon name="chevron" className="h-4 w-4 text-slate-400" />
            </button>
            <div className="grid grid-cols-2 gap-3">
              {PRODUCTS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setProduct(p)}
                  className="flex min-h-32 flex-col justify-between rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 active:scale-[0.98] active:bg-brand-soft"
                >
                  <Icon name="bottle" className="h-7 w-7 text-brand" />
                  <div>
                    <div className="font-bold leading-snug">{p.name}</div>
                    <div className="text-slate-600 tabular-nums">{peso(p.price)}</div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        {tab === 'today' && <Today store={store} />}
        {tab === 'products' && <NotDesignedYet title="Products" rows={PRODUCTS.map((p) => ({ a: p.name, b: peso(p.price) }))} />}
        {tab === 'customers' && <NotDesignedYet title="Customers" rows={CUSTOMERS.map((c) => ({ a: c.name, b: c.address }))} />}
        {tab === 'more' && (
          <NotDesignedYet
            title="More"
            rows={[{ a: 'Delivery fee', b: peso(store.deliveryFee) }, { a: 'Change log' }, { a: 'Deleted items' }, { a: `Signed in as ${STAFF}`, b: 'Sign out' }]}
          />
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
                className={`flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? 'text-brand-dark' : 'text-slate-600'}`}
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
            toast.show(`Order logged · ${peso(total)}`)
          }}
        />
      )}
      {toast.node}
    </div>
  )
}

const hourFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric' })

type Filter = 'all' | 'walk-in' | 'delivery'

function Today({ store }: { store: Store }) {
  const { orders, summary } = store
  const [filter, setFilter] = useState<Filter>('all')

  const units = orders.reduce((s, o) => s + o.quantity, 0)
  const walkins = orders.filter((o) => o.type === 'walk-in')
  const deliveries = orders.filter((o) => o.type === 'delivery')
  const sum = (list: Order[]) => list.reduce((s, o) => s + o.total, 0)

  const byProduct = PRODUCTS.map((p) => {
    const list = orders.filter((o) => o.productId === p.id)
    return { product: p, units: list.reduce((s, o) => s + o.quantity, 0), total: sum(list) }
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
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
          <div className="text-sm font-medium text-white/90">Revenue today</div>
          <div className="mt-0.5 text-4xl font-bold tabular-nums">{peso(summary.revenue)}</div>
          <div className="mt-1 text-sm text-white/90">
            {orders.length} Orders · {units} units
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Walk-in" count={walkins.length} amount={sum(walkins)} tone="walkin" />
          <StatTile label="Delivery" count={deliveries.length} amount={sum(deliveries)} tone="delivery" />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-600">By Product</h2>
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
          {byProduct.map((r) => (
            <li key={r.product.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1 font-medium">{r.product.name}</span>
              <span className="w-16 text-right font-bold tabular-nums">{r.units}</span>
              <span className="w-24 text-right text-slate-600 tabular-nums">{peso(r.total)}</span>
            </li>
          ))}
          {byProduct.length === 0 && <li className="py-3 text-slate-500">Nothing sold yet today.</li>}
        </ul>
        <p className="mt-2 px-1 text-sm text-slate-600">
          Top Customer:{' '}
          <span className="font-semibold text-slate-900">{summary.top ? `${summary.top.customer.name} · ${peso(summary.top.total)}` : 'None yet'}</span>
        </p>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Orders</h2>
          <div className="flex gap-1.5">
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
        {groups.length === 0 && <p className="rounded-2xl bg-white p-4 text-slate-500">No Orders here yet today.</p>}
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.hour}>
              <h3 className="mb-2 px-1 text-sm font-semibold text-slate-500">{g.hour}</h3>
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

function StatTile({ label, count, amount, tone }: { label: string; count: number; amount: number; tone: 'walkin' | 'delivery' }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <span className={`h-2.5 w-2.5 rounded-full ${tone === 'walkin' ? 'bg-walkin' : 'bg-delivery'}`} />
        {label}
      </div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{count}</div>
      <div className="text-sm text-slate-600 tabular-nums">{peso(amount)}</div>
    </div>
  )
}

function OrderCard({ order, onDelete }: { order: Order; onDelete: (id: string) => void }) {
  const c = customerOf(order)
  const p = productOf(order)
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white p-3 pr-1 shadow-sm">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate font-semibold ${c ? '' : 'text-slate-500'}`}>{c ? c.name : 'No customer'}</span>
          <TypeChip type={order.type} />
        </div>
        <div className="truncate text-sm text-slate-700">
          {order.quantity} × {p.name}
        </div>
        <div className="text-xs text-slate-500">
          {time(order.loggedAt)} · by {order.loggedBy}
        </div>
      </div>
      <div className="text-right font-bold tabular-nums">{peso(order.total)}</div>
      <button
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-400 active:bg-red-50 active:text-danger"
        aria-label="Delete order"
        onClick={() => {
          if (confirm(`Delete this Order?\n${order.quantity} × ${p.name}, ${peso(order.total)}\nYou can restore it for 30 days.`)) onDelete(order.id)
        }}
      >
        <Icon name="trash" className="h-5 w-5" />
      </button>
    </li>
  )
}
