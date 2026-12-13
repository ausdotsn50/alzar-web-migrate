// PROTOTYPE Variant D1: the first version of D, kept for comparison.
// The bottom tab bar from A. Register (B's grid and bottom panel) opens first.
// Today is A's full dashboard.
import { useState } from 'react'
import { CUSTOMERS, PRODUCTS, peso, type Product, type Store } from '../data'
import { Icon, NotDesignedYet, SyncDot, useToast } from '../shared'
import { Home } from './VariantA'
import { OrderSheet } from './VariantB'

type Tab = 'register' | 'today' | 'products' | 'customers' | 'more'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'register', label: 'Register', icon: 'plus' },
  { key: 'today', label: 'Today', icon: 'home' },
  { key: 'products', label: 'Products', icon: 'bottle' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'more', label: 'More', icon: 'more' },
]

export function VariantD1({ store }: { store: Store }) {
  const [tab, setTab] = useState<Tab>('register')
  const [product, setProduct] = useState<Product | null>(null)
  const toast = useToast()
  const { summary } = store

  return (
    <div className="flex min-h-dvh flex-col bg-brand-soft/50">
      <header className="pt-safe sticky top-0 z-20 border-b border-brand-line bg-white">
        <div className="px-safe flex h-14 items-center justify-between gap-2">
          <h1 className="truncate text-xl font-bold text-brand-dark">{tab === 'register' ? 'Alzar' : TABS.find((t) => t.key === tab)!.label}</h1>
          <SyncDot offline={store.offline} pending={store.pending} />
        </div>
      </header>

      <main className="px-safe flex-1 pb-[calc(env(safe-area-inset-bottom)+150px)] pt-4">
        {tab === 'register' && (
          <>
            <button
              onClick={() => setTab('today')}
              className="mb-4 flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2 text-left text-sm shadow-sm"
            >
              <span className="text-slate-500">Today</span>
              <span className="text-lg font-bold tabular-nums text-brand-dark">{peso(summary.revenue)}</span>
              <span className="ml-auto text-slate-500">
                {summary.deliveries + summary.walkins} Orders
              </span>
              <Icon name="chevron" className="h-4 w-4 text-slate-300" />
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
        {tab === 'today' && <Home store={store} />}
        {tab === 'products' && <NotDesignedYet title="Products" rows={PRODUCTS.map((p) => ({ a: p.name, b: peso(p.price) }))} />}
        {tab === 'customers' && <NotDesignedYet title="Customers" rows={CUSTOMERS.map((c) => ({ a: c.name, b: c.address }))} />}
        {tab === 'more' && (
          <NotDesignedYet
            title="More"
            rows={[{ a: 'Delivery fee', b: peso(store.deliveryFee) }, { a: 'Change log' }, { a: 'Deleted items' }, { a: 'Signed in as Mara', b: 'Sign out' }]}
          />
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-brand-line bg-white/95 backdrop-blur">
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
                className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? 'text-brand' : 'text-slate-500'}`}
              >
                <span className={`grid h-8 w-12 place-items-center rounded-full ${active ? 'bg-brand-soft' : ''}`}>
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
