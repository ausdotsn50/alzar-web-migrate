// PROTOTYPE Variant B: Register.
// No tabs. Home is a grid of Product buttons. A tap opens a bottom panel to finish the Order.
// Everything else opens from the menu.
import { useEffect, useState } from 'react'
import { CUSTOMERS, PRODUCTS, longDay, orderTotal, peso, type OrderType, type Product, type Store } from '../data'
import { CustomerSearch, Icon, NotDesignedYet, OrderRow, Stepper, syncText, useToast } from '../shared'

type Screen = 'register' | 'orders' | 'products' | 'customers' | 'fee' | 'changelog' | 'deleted'

const MENU: { key: Screen; label: string; icon: string }[] = [
  { key: 'register', label: 'Register', icon: 'home' },
  { key: 'orders', label: "Today's Orders", icon: 'list' },
  { key: 'products', label: 'Products', icon: 'bottle' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'fee', label: 'Delivery fee', icon: 'fee' },
  { key: 'changelog', label: 'Change log', icon: 'log' },
  { key: 'deleted', label: 'Deleted items', icon: 'restore' },
]

export function VariantB({ store, richHeader = false }: { store: Store; richHeader?: boolean }) {
  const [screen, setScreen] = useState<Screen>('register')
  const [menuOpen, setMenuOpen] = useState(false)
  const [product, setProduct] = useState<Product | null>(null)
  const toast = useToast()
  const { summary, orders } = store

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="pt-safe sticky top-0 z-20 bg-brand-dark text-white">
        <div className="px-safe flex h-14 items-center gap-2">
          <button className="-ml-2 grid h-11 w-11 place-items-center rounded-full active:bg-white/15" onClick={() => setMenuOpen(true)} aria-label="Menu">
            <Icon name="menu" />
          </button>
          <h1 className="flex-1 truncate text-lg font-bold">{screen === 'register' ? 'Alzar' : MENU.find((m) => m.key === screen)!.label}</h1>
          <span className={`h-3 w-3 rounded-full ring-2 ring-white/40 ${store.offline ? 'bg-amber-400' : 'bg-emerald-400'}`} aria-label={syncText(store.offline, store.pending)} />
        </div>
        {store.offline && <div className="px-safe bg-amber-400 py-1 text-sm font-semibold text-black">{syncText(store.offline, store.pending)}</div>}
        {screen === 'register' && richHeader && (
          <button onClick={() => setScreen('orders')} className="px-safe block w-full bg-brand pb-3 pt-2 text-left">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-white/80">Today · {longDay(Date.now())}</span>
              <span className="flex items-center text-xs font-semibold text-white/80">
                Orders <Icon name="chevron" className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="mt-0.5 flex items-end gap-2">
              <span className="flex-1 text-3xl font-bold tabular-nums">{peso(summary.revenue)}</span>
              <span className="w-20 rounded-lg bg-white/15 px-2 py-1 text-center">
                <span className="block text-lg font-bold leading-tight tabular-nums">{summary.deliveries}</span>
                <span className="block text-[11px] text-white/85">Delivery</span>
              </span>
              <span className="w-20 rounded-lg bg-white/15 px-2 py-1 text-center">
                <span className="block text-lg font-bold leading-tight tabular-nums">{summary.walkins}</span>
                <span className="block text-[11px] text-white/85">Walk-in</span>
              </span>
            </div>
            <div className="mt-1.5 truncate text-xs text-white/85">
              Top Customer: <span className="font-semibold text-white">{summary.top ? `${summary.top.customer.name} · ${peso(summary.top.total)}` : 'None yet'}</span>
            </div>
          </button>
        )}
        {screen === 'register' && !richHeader && (
          <button onClick={() => setScreen('orders')} className="px-safe flex w-full items-center gap-4 bg-brand py-2 text-left text-sm">
            <span className="text-lg font-bold tabular-nums">{peso(summary.revenue)}</span>
            <span className="text-white/85">{summary.deliveries} Delivery</span>
            <span className="text-white/85">{summary.walkins} Walk-in</span>
            <Icon name="chevron" className="ml-auto h-4 w-4 text-white/70" />
          </button>
        )}
      </header>

      <main className="px-safe flex-1 pb-[calc(env(safe-area-inset-bottom)+140px)] pt-4">
        {screen === 'register' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {PRODUCTS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setProduct(p)}
                  className={`flex flex-col justify-between rounded-2xl bg-white text-left shadow-sm ring-1 ring-slate-200 active:scale-[0.98] active:bg-brand-soft ${richHeader ? 'min-h-20 p-3' : 'min-h-32 p-4'}`}
                >
                  {!richHeader && <Icon name="bottle" className="h-7 w-7 text-brand" />}
                  <div>
                    <div className="font-bold leading-snug">{p.name}</div>
                    <div className="text-slate-600 tabular-nums">{peso(p.price)}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mb-1 mt-6 flex items-baseline justify-between">
              <h2 className="font-bold text-slate-700">Last Orders</h2>
              <button className="h-11 font-semibold text-brand" onClick={() => setScreen('orders')}>
                See all
              </button>
            </div>
            <ul className="divide-y divide-slate-100 rounded-xl bg-white px-3">
              {orders.slice(0, 3).map((o) => (
                <OrderRow key={o.id} order={o} onDelete={store.deleteOrder} />
              ))}
            </ul>
          </>
        )}

        {screen === 'orders' && (
          <>
            <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
              <div className="text-sm text-slate-500">{longDay(Date.now())}</div>
              <div className="text-3xl font-bold tabular-nums">{peso(summary.revenue)}</div>
              <div className="mt-1 text-slate-600">
                {summary.deliveries} Delivery · {summary.walkins} Walk-in
              </div>
              <div className="mt-2 text-sm text-slate-600">
                Top Customer: <span className="font-semibold text-slate-900">{summary.top ? `${summary.top.customer.name} · ${peso(summary.top.total)}` : 'None yet'}</span>
              </div>
            </section>
            <ul className="divide-y divide-slate-100 rounded-xl bg-white px-3">
              {orders.map((o) => (
                <OrderRow key={o.id} order={o} onDelete={store.deleteOrder} />
              ))}
            </ul>
          </>
        )}
        {screen === 'products' && <NotDesignedYet title="Products" rows={PRODUCTS.map((p) => ({ a: p.name, b: peso(p.price) }))} />}
        {screen === 'customers' && <NotDesignedYet title="Customers" rows={CUSTOMERS.map((c) => ({ a: c.name, b: c.address }))} />}
        {screen === 'fee' && <NotDesignedYet title="Delivery fee" rows={[{ a: 'Delivery fee per unit', b: peso(store.deliveryFee) }]} />}
        {screen === 'changelog' && <NotDesignedYet title="Change log" rows={[{ a: 'Ben logged an Order', b: '9:12 AM' }]} />}
        {screen === 'deleted' && <NotDesignedYet title="Deleted items" rows={[{ a: 'Nothing deleted' }]} />}
      </main>

      {menuOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <nav
            className="pt-safe pb-safe absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between px-4">
              <span className="text-lg font-bold text-brand-dark">Alzar</span>
              <button className="-mr-2 grid h-11 w-11 place-items-center rounded-full" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <Icon name="close" />
              </button>
            </div>
            <ul className="flex-1 overflow-y-auto">
              {MENU.map((m) => (
                <li key={m.key}>
                  <button
                    onClick={() => {
                      setScreen(m.key)
                      setMenuOpen(false)
                      window.scrollTo(0, 0)
                    }}
                    className={`flex h-14 w-full items-center gap-3 px-4 text-left font-medium ${screen === m.key ? 'bg-brand-soft text-brand-dark' : ''}`}
                  >
                    <Icon name={m.icon} className="h-5 w-5 text-brand" />
                    {m.label}
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
              Signed in as Mara · <button className="h-11 font-semibold text-brand">Sign out</button>
            </div>
          </nav>
        </div>
      )}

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

export function OrderSheet({ product, store, onClose, onLogged }: { product: Product; store: Store; onClose: () => void; onLogged: (total: number) => void }) {
  const [type, setType] = useState<OrderType>('walk-in')
  const [quantity, setQuantity] = useState(1)
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const customer = CUSTOMERS.find((c) => c.id === customerId) ?? null
  const total = orderTotal(product.id, type, quantity, store.deliveryFee)
  const missing = type === 'delivery' && !customerId ? 'Choose a customer' : null

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="pb-safe relative flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" />
        <div className="flex items-start gap-3 px-4 pb-4 pt-3">
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-bold leading-tight">{product.name}</div>
            <div className="mt-1 text-2xl leading-tight text-slate-600 tabular-nums">{peso(product.price)} each</div>
            {type === 'delivery' && <div className="mt-1 text-slate-600 tabular-nums">+ {peso(store.deliveryFee)} delivery fee</div>}
          </div>
          <button className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100" onClick={onClose} aria-label="Close">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-3">
          <div className="grid grid-cols-2 gap-2">
            {(['walk-in', 'delivery'] as OrderType[]).map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`h-12 rounded-xl border-2 font-bold ${type === t ? 'border-brand bg-brand text-white' : 'border-slate-200 text-slate-600'}`}
              >
                {t === 'walk-in' ? 'Walk-in' : 'Delivery'}
              </button>
            ))}
          </div>

          <Stepper value={quantity} onChange={setQuantity} big />
          <div className="flex gap-2">
            {[1, 2, 3, 5, 10].map((n) => (
              <button
                key={n}
                onClick={() => setQuantity(n)}
                className={`h-11 flex-1 rounded-lg font-semibold ${quantity === n ? 'bg-brand-soft text-brand-dark ring-2 ring-brand' : 'bg-slate-100 text-slate-700'}`}
              >
                {n}
              </button>
            ))}
          </div>

          {(type === 'delivery' || customer || picking) && (
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="font-bold text-slate-700">Customer</span>
                {type === 'walk-in' && <span className="text-sm text-slate-500">Optional</span>}
              </div>
              {customer && !picking ? (
                <button className="flex w-full items-center gap-3 rounded-xl bg-brand-soft p-3 text-left" onClick={() => setPicking(true)}>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{customer.name}</div>
                    <div className="text-sm text-slate-600">{customer.address}</div>
                  </div>
                  <span className="font-semibold text-brand">Change</span>
                </button>
              ) : (
                <CustomerSearch
                  selected={customerId}
                  onSelect={(c) => {
                    setCustomerId(c.id)
                    setPicking(false)
                  }}
                />
              )}
            </div>
          )}
          {type === 'walk-in' && !customer && !picking && (
            <button className="h-11 font-semibold text-brand" onClick={() => setPicking(true)}>
              + Add a customer (optional)
            </button>
          )}
        </div>

        <div className="border-t border-slate-100 px-4 pt-3">
          <button
            disabled={!!missing}
            onClick={() => {
              store.logOrder({ productId: product.id, customerId, type, quantity })
              onLogged(total)
            }}
            className="mb-3 flex h-14 w-full items-center justify-between rounded-xl bg-brand px-5 text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
          >
            <span>{missing ?? 'Log order'}</span>
            <span className="tabular-nums">{peso(total)}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
