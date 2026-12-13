// PROTOTYPE. Small pieces the variants share. Each variant owns its own layout.
import { useState, type ReactNode } from 'react'
import { CUSTOMERS, customerOf, peso, productOf, time, type Customer, type Order } from './data'

const paths: Record<string, ReactNode> = {
  home: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  bottle: <path d="M9 2h6v3l2 3v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8l2-3zM7 12h10" />,
  person: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  check: <path d="M5 12l5 5 9-10" />,
  search: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.5-4.5" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  log: <path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5" />,
  fee: <path d="M3 7h13v10H3zM16 10h3l2 3v4h-5M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />,
  restore: <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />,
  expense: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3" />,
  report: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  key: <path d="M14.5 4a5.5 5.5 0 1 1-2.2 10.5L10 17H8v2H6v2H3v-3l6.6-6.6A5.5 5.5 0 0 1 14.5 4zM16 8h.01" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
}

export function Icon({ name, className = 'h-6 w-6' }: { name: keyof typeof paths | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {paths[name]}
    </svg>
  )
}

/** Sync status text. Each variant decides where and how it shows. */
export function syncText(offline: boolean, pending: number) {
  if (offline) return pending ? `Offline · ${pending} waiting to sync` : 'Offline · saved on this phone'
  return 'Synced'
}

export function SyncDot({ offline, pending }: { offline: boolean; pending: number }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${offline ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
      <span className={`h-2 w-2 rounded-full ${offline ? 'bg-amber-500' : 'bg-emerald-500'}`} />
      {syncText(offline, pending)}
    </span>
  )
}

export function TypeChip({ type }: { type: Order['type'] }) {
  return type === 'delivery' ? (
    <span className="rounded bg-sky-100 px-1.5 py-0.5 text-xs font-semibold text-sky-800">Delivery</span>
  ) : (
    <span className="rounded bg-teal-50 px-1.5 py-0.5 text-xs font-semibold text-teal-800">Walk-in</span>
  )
}

export function OrderRow({ order, onDelete }: { order: Order; onDelete: (id: string) => void }) {
  const c = customerOf(order)
  const p = productOf(order)
  return (
    <li className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate font-semibold ${c ? '' : 'text-slate-500'}`}>{c ? c.name : 'No customer'}</span>
          <TypeChip type={order.type} />
        </div>
        <div className="truncate text-sm text-slate-600">
          {order.quantity} × {p.name}
        </div>
      </div>
      <div className="text-right">
        <div className="font-semibold tabular-nums">{peso(order.total)}</div>
        <div className="text-xs text-slate-500">{time(order.loggedAt)}</div>
      </div>
      <button
        className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-400 active:bg-red-50 active:text-danger"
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

export function Stepper({ value, onChange, big = false }: { value: number; onChange: (n: number) => void; big?: boolean }) {
  const h = big ? 'h-16 w-16 text-3xl' : 'h-12 w-12 text-2xl'
  return (
    <div className="flex items-center gap-3">
      <button
        className={`${h} grid shrink-0 place-items-center rounded-full border-2 border-brand-line font-bold text-brand active:bg-brand-soft disabled:opacity-30`}
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={value <= 1}
        aria-label="One less"
      >
        −
      </button>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label="Quantity"
        className={`${big ? 'h-16 text-3xl' : 'h-12 text-xl'} w-full min-w-0 rounded-xl border-2 border-brand-line bg-white text-center font-bold tabular-nums outline-none focus:border-brand`}
        value={value || ''}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || 0)}
        onBlur={() => value < 1 && onChange(1)}
      />
      <button
        className={`${h} grid shrink-0 place-items-center rounded-full bg-brand font-bold text-white active:bg-brand-dark`}
        onClick={() => onChange(value + 1)}
        aria-label="One more"
      >
        +
      </button>
    </div>
  )
}

export function CustomerSearch({ selected, onSelect, autoFocus = false }: { selected: string | null; onSelect: (c: Customer) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('')
  const list = CUSTOMERS.filter((c) => !c.deletedAt && `${c.name} ${c.address}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div>
      <label className="relative block">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          autoFocus={autoFocus}
          placeholder="Search name or address"
          className="h-12 w-full rounded-xl border-2 border-brand-line bg-white pl-10 pr-3 outline-none focus:border-brand"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <ul className="mt-2 divide-y divide-slate-100 rounded-xl bg-white">
        {list.map((c) => (
          <li key={c.id}>
            <button
              className={`flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-brand-soft ${selected === c.id ? 'bg-brand-soft' : ''}`}
              onClick={() => onSelect(c)}
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{c.name}</div>
                <div className="text-sm text-slate-500">{c.address}</div>
              </div>
              {selected === c.id && <Icon name="check" className="h-5 w-5 text-brand" />}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="px-3 py-4 text-slate-500">No customer matches “{q}”.</li>}
      </ul>
    </div>
  )
}

/** Brief message at the top after logging. */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  const show = (m: string) => {
    setMsg(m)
    window.setTimeout(() => setMsg(null), 2200)
  }
  const node = msg ? (
    <div className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
      <div className="flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg">
        <Icon name="check" className="h-5 w-5 text-emerald-400" />
        {msg}
      </div>
    </div>
  ) : null
  return { show, node }
}

/** Plain list used for screens this ticket does not design yet. */
export function NotDesignedYet({ title, rows }: { title: string; rows: { a: string; b?: string }[] }) {
  return (
    <div>
      <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{title} is designed in the next ticket. This list shows only how the frame holds it.</p>
      <ul className="divide-y divide-slate-100 rounded-xl bg-white">
        {rows.map((r) => (
          <li key={r.a} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2">
            <span className="font-medium">{r.a}</span>
            {r.b && <span className="shrink-0 text-slate-500">{r.b}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
