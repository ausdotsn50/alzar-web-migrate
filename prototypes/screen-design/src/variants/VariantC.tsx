// PROTOTYPE Variant C: List with steps.
// Home is today's Orders. A large "+ Order" button opens a full-screen flow, one question per step.
// Tabs at the top switch between Today, Products, Customers, and More.
import { useEffect, useState } from 'react'
import { CUSTOMERS, PRODUCTS, longDay, orderTotal, peso, type Customer, type OrderType, type Product, type Store } from '../data'
import { CustomerSearch, Icon, NotDesignedYet, OrderRow, Stepper, SyncDot } from '../shared'

type Tab = 'today' | 'products' | 'customers' | 'more'
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'products', label: 'Products' },
  { key: 'customers', label: 'Customers' },
  { key: 'more', label: 'More' },
]

export function VariantC({ store }: { store: Store }) {
  const [tab, setTab] = useState<Tab>('today')
  const [flow, setFlow] = useState(false)
  const [open, setOpen] = useState(false)
  const { summary, orders } = store

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="pt-safe sticky top-0 z-20 bg-white shadow-[0_1px_0_#e2e8f0]">
        <div className="px-safe flex items-center justify-between gap-2 pb-1 pt-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Alzar</div>
            <h1 className="truncate text-xl font-bold">{longDay(Date.now())}</h1>
          </div>
          <SyncDot offline={store.offline} pending={store.pending} />
        </div>
        <nav className="px-safe flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`h-12 shrink-0 border-b-[3px] px-3 font-semibold ${tab === t.key ? 'border-brand text-brand-dark' : 'border-transparent text-slate-500'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="px-safe flex-1 pb-[calc(env(safe-area-inset-bottom)+170px)] pt-3">
        {tab === 'today' && (
          <>
            <button onClick={() => setOpen(!open)} className="w-full rounded-2xl bg-slate-900 p-4 text-left text-white">
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/70">Today's revenue</span>
                <Icon name="chevron" className={`h-4 w-4 text-white/60 transition ${open ? 'rotate-90' : ''}`} />
              </div>
              <div className="text-3xl font-bold tabular-nums">{peso(summary.revenue)}</div>
              <div className="mt-1 flex gap-4 text-sm">
                <span>
                  <b className="tabular-nums">{summary.deliveries}</b> Delivery
                </span>
                <span>
                  <b className="tabular-nums">{summary.walkins}</b> Walk-in
                </span>
              </div>
              {open && (
                <div className="mt-3 border-t border-white/15 pt-3 text-sm">
                  <div className="text-white/70">Top Customer</div>
                  <div className="font-semibold">{summary.top ? `${summary.top.customer.name} · ${peso(summary.top.total)}` : 'None yet'}</div>
                </div>
              )}
            </button>

            <h2 className="mt-5 text-sm font-semibold uppercase tracking-wide text-slate-500">Orders, newest first</h2>
            {orders.length === 0 ? (
              <p className="py-6 text-slate-500">No Orders yet today. Tap “+ Order” to log one.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <OrderRow key={o.id} order={o} onDelete={store.deleteOrder} />
                ))}
              </ul>
            )}
          </>
        )}
        {tab === 'products' && <NotDesignedYet title="Products" rows={PRODUCTS.map((p) => ({ a: p.name, b: peso(p.price) }))} />}
        {tab === 'customers' && <NotDesignedYet title="Customers" rows={CUSTOMERS.map((c) => ({ a: c.name, b: c.address }))} />}
        {tab === 'more' && (
          <NotDesignedYet
            title="More"
            rows={[{ a: 'Delivery fee', b: peso(store.deliveryFee) }, { a: 'Change log' }, { a: 'Deleted items' }, { a: 'Signed in as Mara', b: 'Sign out' }]}
          />
        )}
      </main>

      {tab === 'today' && !flow && (
        <div className="px-safe pointer-events-none fixed inset-x-0 bottom-0 z-30 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          <button
            onClick={() => setFlow(true)}
            className="pointer-events-auto flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-xl font-bold text-white shadow-xl active:bg-brand-dark"
          >
            <Icon name="plus" className="h-7 w-7" /> Order
          </button>
        </div>
      )}

      {flow && <OrderFlow store={store} onClose={() => setFlow(false)} />}
    </div>
  )
}

type Step = 'type' | 'customer' | 'product' | 'quantity' | 'done'

function OrderFlow({ store, onClose }: { store: Store; onClose: () => void }) {
  const [step, setStep] = useState<Step>('type')
  const [type, setType] = useState<OrderType>('walk-in')
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [product, setProduct] = useState<Product | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [loggedTotal, setLoggedTotal] = useState(0)

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  const order: Step[] = ['type', 'customer', 'product', 'quantity']
  const n = order.indexOf(step) + 1
  const back = () => {
    if (step === 'type') onClose()
    else setStep(order[order.indexOf(step) - 1])
  }
  const total = orderTotal(product?.id ?? null, type, quantity, store.deliveryFee)
  const titles: Record<Step, string> = {
    type: 'Walk-in or Delivery?',
    customer: type === 'delivery' ? 'Deliver to which Customer?' : 'Which Customer?',
    product: 'Which Product?',
    quantity: 'How many?',
    done: '',
  }

  if (step === 'done')
    return (
      <div className="pt-safe pb-safe px-safe fixed inset-0 z-50 flex flex-col items-center justify-center bg-white text-center">
        <div className="grid h-20 w-20 place-items-center rounded-full bg-emerald-100 text-emerald-600">
          <Icon name="check" className="h-10 w-10" />
        </div>
        <div className="mt-4 text-2xl font-bold">Order logged</div>
        <div className="mt-1 text-slate-600">
          {quantity} × {product?.name} · {peso(loggedTotal)}
        </div>
        {store.offline && <div className="mt-2 text-sm text-amber-800">Saved on this phone. It syncs when you are online.</div>}
        <div className="mt-8 w-full max-w-sm space-y-3">
          <button
            className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white"
            onClick={() => {
              setStep('type')
              setCustomer(null)
              setProduct(null)
              setQuantity(1)
            }}
          >
            Log another
          </button>
          <button className="h-14 w-full rounded-xl bg-slate-100 text-lg font-bold text-slate-700" onClick={onClose}>
            Back to Today
          </button>
        </div>
      </div>
    )

  return (
    <div className="pt-safe fixed inset-0 z-50 flex flex-col bg-white">
      <div className="px-safe flex h-14 items-center gap-2">
        <button className="-ml-2 grid h-11 w-11 place-items-center rounded-full active:bg-slate-100" onClick={back} aria-label="Back">
          <Icon name="back" />
        </button>
        <div className="flex-1 text-center text-sm font-semibold text-slate-500">Step {n} of 4</div>
        <button className="-mr-2 h-11 px-2 font-semibold text-slate-500" onClick={onClose}>
          Cancel
        </button>
      </div>
      <div className="px-safe">
        <div className="h-1 rounded-full bg-slate-100">
          <div className="h-1 rounded-full bg-brand transition-all" style={{ width: `${(n / 4) * 100}%` }} />
        </div>
        <h2 className="mt-4 text-2xl font-bold">{titles[step]}</h2>
        {(customer || product) && (
          <div className="mt-1 truncate text-sm text-slate-500">
            {type === 'walk-in' ? 'Walk-in' : 'Delivery'}
            {step !== 'customer' && ` · ${customer ? customer.name : 'No customer'}`}
            {product && step === 'quantity' && ` · ${product.name}`}
          </div>
        )}
      </div>

      <div className="px-safe flex-1 overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+120px)] pt-4">
        {step === 'type' && (
          <div className="grid gap-3">
            {(['walk-in', 'delivery'] as OrderType[]).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setType(t)
                  if (t === 'delivery' && !customer) setCustomer(null)
                  setStep('customer')
                }}
                className="flex min-h-28 flex-col justify-center rounded-2xl border-2 border-brand-line p-5 text-left active:bg-brand-soft"
              >
                <span className="text-2xl font-bold">{t === 'walk-in' ? 'Walk-in' : 'Delivery'}</span>
                <span className="text-slate-600">
                  {t === 'walk-in' ? 'Picked up at the Station. Base price.' : `Brought to a Customer. + ${peso(store.deliveryFee)} per unit.`}
                </span>
              </button>
            ))}
          </div>
        )}

        {step === 'customer' && (
          <>
            {type === 'walk-in' && (
              <button
                onClick={() => {
                  setCustomer(null)
                  setStep('product')
                }}
                className="mb-3 flex h-16 w-full items-center justify-between rounded-2xl bg-brand px-5 text-lg font-bold text-white"
              >
                No customer <Icon name="chevron" className="h-5 w-5" />
              </button>
            )}
            <CustomerSearch
              selected={customer?.id ?? null}
              onSelect={(c) => {
                setCustomer(c)
                setStep('product')
              }}
            />
          </>
        )}

        {step === 'product' && (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {PRODUCTS.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => {
                    setProduct(p)
                    setStep('quantity')
                  }}
                  className={`flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-brand-soft ${product?.id === p.id ? 'bg-brand-soft' : ''}`}
                >
                  <span className="flex-1 text-lg font-semibold">{p.name}</span>
                  <span className="text-slate-600 tabular-nums">{peso(p.price + (type === 'delivery' ? store.deliveryFee : 0))}</span>
                  <Icon name="chevron" className="h-5 w-5 text-slate-300" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {step === 'quantity' && product && (
          <div className="space-y-5">
            <Stepper value={quantity} onChange={setQuantity} big />
            <dl className="divide-y divide-slate-100 rounded-2xl bg-slate-50 px-4 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Type</dt>
                <dd className="font-semibold">{type === 'walk-in' ? 'Walk-in' : 'Delivery'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Customer</dt>
                <dd className="text-right font-semibold">{customer?.name ?? 'No customer'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Product</dt>
                <dd className="text-right font-semibold">{product.name}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Price per unit</dt>
                <dd className="font-semibold tabular-nums">{peso(product.price + (type === 'delivery' ? store.deliveryFee : 0))}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>

      {step === 'quantity' && product && (
        <div className="px-safe pb-safe fixed inset-x-0 bottom-0 border-t border-slate-100 bg-white pt-3">
          <button
            onClick={() => {
              store.logOrder({ productId: product.id, customerId: customer?.id ?? null, type, quantity })
              setLoggedTotal(total)
              setStep('done')
            }}
            className="mb-3 flex h-16 w-full items-center justify-between rounded-2xl bg-brand px-5 text-xl font-bold text-white active:bg-brand-dark"
          >
            <span>Log order</span>
            <span className="tabular-nums">{peso(total)}</span>
          </button>
        </div>
      )}
    </div>
  )
}
