// PROTOTYPE Variant A: Tabs and form.
// A fixed bottom tab bar like the old app. Log order is one form page.
import { useState } from 'react'
import { CUSTOMERS, PRODUCTS, longDay, orderTotal, peso, type OrderType, type Store } from '../data'
import { CustomerSearch, Icon, NotDesignedYet, OrderRow, Stepper, SyncDot, useToast } from '../shared'

type Tab = 'home' | 'log' | 'products' | 'customers' | 'more'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'log', label: 'Log order', icon: 'plus' },
  { key: 'products', label: 'Products', icon: 'bottle' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'more', label: 'More', icon: 'more' },
]

export function VariantA({ store }: { store: Store }) {
  const [tab, setTab] = useState<Tab>('home')
  const toast = useToast()
  const title = TABS.find((t) => t.key === tab)!.label

  return (
    <div className="flex min-h-dvh flex-col bg-brand-soft/50">
      <header className="pt-safe sticky top-0 z-20 border-b border-brand-line bg-white">
        <div className="px-safe flex h-14 items-center justify-between gap-2">
          <h1 className="truncate text-xl font-bold text-brand-dark">{tab === 'home' ? 'Alzar' : title}</h1>
          <SyncDot offline={store.offline} pending={store.pending} />
        </div>
      </header>

      <main className="px-safe flex-1 pb-[calc(env(safe-area-inset-bottom)+150px)] pt-4">
        {tab === 'home' && <Home store={store} />}
        {tab === 'log' && (
          <LogForm
            store={store}
            onLogged={(total) => toast.show(`Order logged · ${peso(total)}`)}
          />
        )}
        {tab === 'products' && <NotDesignedYet title="Products" rows={PRODUCTS.map((p) => ({ a: p.name, b: peso(p.price) }))} />}
        {tab === 'customers' && <NotDesignedYet title="Customers" rows={CUSTOMERS.map((c) => ({ a: c.name, b: c.address }))} />}
        {tab === 'more' && (
          <ul className="divide-y divide-slate-100 rounded-xl bg-white">
            {[
              { icon: 'fee', a: 'Delivery fee', b: peso(store.deliveryFee) },
              { icon: 'log', a: 'Change log' },
              { icon: 'restore', a: 'Deleted items' },
              { icon: 'person', a: 'Signed in as Mara', b: 'Sign out' },
            ].map((r) => (
              <li key={r.a} className="flex min-h-14 items-center gap-3 px-3">
                <Icon name={r.icon} className="h-5 w-5 text-brand" />
                <span className="flex-1 font-medium">{r.a}</span>
                {r.b && <span className="text-slate-500">{r.b}</span>}
                <Icon name="chevron" className="h-4 w-4 text-slate-300" />
              </li>
            ))}
          </ul>
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-brand-line bg-white/95 backdrop-blur">
        <div className="grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.key === tab
            const isLog = t.key === 'log'
            return (
              <button
                key={t.key}
                onClick={() => {
                  setTab(t.key)
                  window.scrollTo(0, 0)
                }}
                className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? 'text-brand' : 'text-slate-500'}`}
              >
                <span className={`grid place-items-center rounded-full ${isLog ? 'h-8 w-12 bg-brand text-white' : 'h-8 w-12'} ${active && !isLog ? 'bg-brand-soft' : ''}`}>
                  <Icon name={t.icon} className="h-5 w-5" />
                </span>
                <span className="leading-tight">{t.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
      {toast.node}
    </div>
  )
}

export function Home({ store }: { store: Store }) {
  const { summary, orders } = store
  return (
    <>
      <section className="rounded-2xl bg-brand p-4 text-white shadow-sm">
        <div className="text-sm text-white/80">Today · {longDay(Date.now())}</div>
        <div className="mt-1 text-4xl font-bold tabular-nums">{peso(summary.revenue)}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/15 px-3 py-2">
            <div className="text-2xl font-bold tabular-nums">{summary.deliveries}</div>
            <div className="text-sm text-white/85">Delivery orders</div>
          </div>
          <div className="rounded-xl bg-white/15 px-3 py-2">
            <div className="text-2xl font-bold tabular-nums">{summary.walkins}</div>
            <div className="text-sm text-white/85">Walk-in orders</div>
          </div>
        </div>
        <div className="mt-3 border-t border-white/20 pt-3 text-sm">
          <div className="text-white/80">Top Customer</div>
          {summary.top ? (
            <div className="font-semibold">
              {summary.top.customer.name} · {peso(summary.top.total)}
            </div>
          ) : (
            <div className="font-semibold">None yet</div>
          )}
        </div>
      </section>

      <h2 className="mb-1 mt-6 text-lg font-bold text-brand-dark">Recent Orders</h2>
      {orders.length === 0 ? (
        <p className="rounded-xl bg-white p-4 text-slate-500">No Orders yet today.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl bg-white px-3">
          {orders.map((o) => (
            <OrderRow key={o.id} order={o} onDelete={store.deleteOrder} />
          ))}
        </ul>
      )}
    </>
  )
}

function LogForm({ store, onLogged }: { store: Store; onLogged: (total: number) => void }) {
  const [type, setType] = useState<OrderType>('walk-in')
  const [productId, setProductId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [pickCustomer, setPickCustomer] = useState(false)

  const customer = CUSTOMERS.find((c) => c.id === customerId) ?? null
  const total = orderTotal(productId, type, quantity, store.deliveryFee)
  const missing = !productId ? 'Choose a Product' : type === 'delivery' && !customerId ? 'Choose a Customer' : null

  const submit = () => {
    if (missing || !productId) return
    store.logOrder({ productId, customerId, type, quantity })
    onLogged(total)
    setProductId(null)
    setQuantity(1)
    setCustomerId(null)
    setPickCustomer(false)
    window.scrollTo(0, 0)
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 rounded-xl bg-white p-1 shadow-sm">
        {(['walk-in', 'delivery'] as OrderType[]).map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`h-12 rounded-lg text-base font-bold ${type === t ? 'bg-brand text-white' : 'text-slate-600'}`}
          >
            {t === 'walk-in' ? 'Walk-in' : 'Delivery'}
          </button>
        ))}
      </div>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-bold text-brand-dark">Customer</h2>
          {type === 'walk-in' && <span className="text-sm text-slate-500">Optional</span>}
        </div>
        {customer && !pickCustomer ? (
          <div className="flex items-center gap-3 rounded-xl bg-white p-3">
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{customer.name}</div>
              <div className="text-sm text-slate-500">{customer.address}</div>
            </div>
            <button className="h-11 px-2 font-semibold text-brand" onClick={() => setPickCustomer(true)}>
              Change
            </button>
            {type === 'walk-in' && (
              <button className="h-11 px-2 font-semibold text-slate-500" onClick={() => setCustomerId(null)}>
                Clear
              </button>
            )}
          </div>
        ) : type === 'walk-in' && !pickCustomer ? (
          <button className="flex h-12 w-full items-center justify-between rounded-xl bg-white px-3 text-left" onClick={() => setPickCustomer(true)}>
            <span className="text-slate-500">No customer</span>
            <span className="font-semibold text-brand">Choose</span>
          </button>
        ) : (
          <CustomerSearch
            selected={customerId}
            onSelect={(c) => {
              setCustomerId(c.id)
              setPickCustomer(false)
            }}
          />
        )}
      </section>

      <section>
        <h2 className="mb-2 font-bold text-brand-dark">Product</h2>
        <div className="grid grid-cols-2 gap-2">
          {PRODUCTS.map((p) => (
            <button
              key={p.id}
              onClick={() => setProductId(p.id)}
              className={`min-h-20 rounded-xl border-2 p-3 text-left ${productId === p.id ? 'border-brand bg-brand-soft' : 'border-transparent bg-white'}`}
            >
              <div className="font-semibold leading-snug">{p.name}</div>
              <div className="mt-1 text-sm text-slate-600 tabular-nums">{peso(p.price)}</div>
            </button>
          ))}
        </div>
        {type === 'delivery' && <p className="mt-2 text-sm text-slate-600">Delivery adds {peso(store.deliveryFee)} per unit.</p>}
      </section>

      <section>
        <h2 className="mb-2 font-bold text-brand-dark">Quantity</h2>
        <Stepper value={quantity} onChange={setQuantity} />
      </section>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+72px)] z-10 rounded-2xl bg-white p-3 shadow-lg ring-1 ring-brand-line">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-slate-600">Total</span>
          <span className="text-2xl font-bold tabular-nums">{peso(total)}</span>
        </div>
        <button
          onClick={submit}
          disabled={!!missing}
          className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
        >
          {missing ?? 'Log order'}
        </button>
      </div>
    </div>
  )
}
