import { useState } from 'react'
import { useExpensesOfDay } from '../data/expenses'
import { peso } from '../data/money'
import { summarize, useOrdersOfDay, useToday, type OrderLine, type TypeTotal } from '../data/sales'
import { ORDER_TYPES, typeLabel, type OrderType } from '../data/station'
import { plural, wordFor } from '../data/words'
import { clockTime, hourText, storedTime } from '../data/when'
import { Chip } from '../ui/Chip'
import { Icon } from '../ui/Icon'
import { AmountRow, EmptyNote, ItemList } from '../ui/List'
import { SectionHeading } from '../ui/Section'
import { useToast } from '../ui/Toast'
import { TodayExpenses } from './TodayExpenses'
import { OrderSheet, orderHeadline } from './OrderSheet'

type Filter = 'all' | OrderType

const FILTERS: { key: Filter; label: string }[] = [{ key: 'all', label: 'All' }, ...ORDER_TYPES.map((t) => ({ key: t.type, label: t.label }))]

/**
 * The Today tab: a Sales and Expenses switch (variant EC, ticket #18) over the Sales view (variant D, card revision)
 * or the Expenses view. The Business day runs from midnight to midnight in Manila, by the phone time of logging.
 */
export function Today({ staffId }: { staffId: string }) {
  const day = useToday()
  const orders = useOrdersOfDay(day)
  const expenses = useExpensesOfDay(day)
  const [view, setView] = useState<'sales' | 'expenses'>('sales')
  const { show, toast } = useToast()
  const views = [
    { key: 'sales', label: 'Sales' },
    { key: 'expenses', label: expenses.length ? `Expenses (${expenses.length})` : 'Expenses' },
  ] as const
  return (
    <div className="flex flex-col gap-6">
      {/* The Sales and Expenses switch: variant EC on the prototype branch (ticket #18). */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200 p-1">
        {views.map((v) => (
          <button
            key={v.key}
            type="button"
            aria-pressed={view === v.key}
            onClick={() => setView(v.key)}
            className={`h-11 rounded-lg text-sm font-semibold ${view === v.key ? 'bg-white text-brand-dark shadow-sm' : 'text-slate-700'}`}
          >
            {v.label}
          </button>
        ))}
      </div>
      {view === 'sales' ? (
        <TodaySales orders={orders} staffId={staffId} onDone={show} />
      ) : (
        <TodayExpenses expenses={expenses} revenueCentavos={summarize(orders).revenueCentavos} staffId={staffId} onDone={show} />
      )}
      {toast}
    </div>
  )
}

/** The Sales view: Revenue today, the split by type, By product, and today's Orders. */
function TodaySales({ orders, staffId, onDone }: { orders: OrderLine[]; staffId: string; onDone: (message: string) => void }) {
  const summary = summarize(orders)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = orders.find((o) => o.id === openId)
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <section aria-label="Revenue today" className="flex items-end gap-4 rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-white">Revenue today</p>
            <p className="mt-1 text-4xl font-bold tabular-nums">{peso(summary.revenueCentavos)}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-1 border-l border-white/30 pl-4">
            <Count n={summary.orderCount} word="order" />
            <Count n={summary.units} word="unit" />
          </div>
        </section>
        <div className="grid grid-cols-2 gap-2">
          <TypeTile type="walk-in" total={summary.walkIn} />
          <TypeTile type="delivery" total={summary.delivery} />
        </div>
      </div>

      <section aria-labelledby="by-product" className="flex flex-col gap-3">
        <SectionHeading id="by-product">By product</SectionHeading>
        {summary.byProduct.length === 0 ? (
          <EmptyNote>Nothing sold yet today.</EmptyNote>
        ) : (
          <ItemList label="By product">
            {summary.byProduct.map((r) => (
              <AmountRow key={r.productId} headline={r.name} detail={`${r.units} sold`} amount={peso(r.centavos)} />
            ))}
          </ItemList>
        )}
      </section>

      <OrdersSection orders={orders} onOpen={setOpenId} />
      {open && (
        <OrderSheet
          order={open}
          staffId={staffId}
          onClose={() => setOpenId(null)}
          onDeleted={(headline) => {
            setOpenId(null)
            onDone(`Deleted ${headline}`)
          }}
        />
      )}
    </div>
  )
}

/** A count beside the Revenue: the number in bold, its word after it. */
function Count({ n, word }: { n: number; word: string }) {
  return (
    <p className="tabular-nums">
      <span className="text-xl font-bold">{n}</span> <span className="text-sm text-white">{wordFor(n, word)}</span>
    </p>
  )
}

function TypeDot({ type }: { type: OrderType }) {
  return <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${type === 'walk-in' ? 'bg-walkin' : 'bg-delivery'}`} />
}

/** A tile with the type, its total, and its order count, in the same order as the Revenue card. */
function TypeTile({ type, total }: { type: OrderType; total: TypeTotal }) {
  return (
    <section aria-label={typeLabel(type)} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <TypeDot type={type} />
        {typeLabel(type)}
      </p>
      <p className="mt-1 text-xl font-bold tabular-nums">{peso(total.centavos)}</p>
      <p className="mt-1 text-sm text-slate-600">{plural(total.count, 'order')}</p>
    </section>
  )
}

/** Today's Orders grouped by hour, newest first, with All, Walk-in, and Delivery filters. */
function OrdersSection({ orders, onOpen }: { orders: OrderLine[]; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all')
  const shown = filter === 'all' ? orders : orders.filter((o) => o.type === filter)
  const groups: { hour: string; list: OrderLine[] }[] = []
  for (const o of shown) {
    const hour = hourText(storedTime(o.logged_at))
    const last = groups[groups.length - 1]
    if (last?.hour === hour) last.list.push(o)
    else groups.push({ hour, list: [o] })
  }
  return (
    <section aria-labelledby="orders" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading id="orders">Orders</SectionHeading>
        <div className="flex gap-2">
          {FILTERS.map((f) => (
            <Chip key={f.key} pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </Chip>
          ))}
        </div>
      </div>
      {groups.length === 0 && <EmptyNote>No orders here yet today.</EmptyNote>}
      <div className="flex flex-col gap-4">
        {groups.map((g) => (
          <div key={g.hour} className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-semibold text-slate-600">{g.hour}</h3>
              <div className="h-px flex-1 bg-slate-300" />
            </div>
            <ItemList label={g.hour}>
              {g.list.map((o) => (
                <OrderRow key={o.id} order={o} onOpen={() => onOpen(o.id)} />
              ))}
            </ItemList>
          </div>
        ))}
      </div>
    </section>
  )
}

/** The sale as the headline, then the customer, the type, and who logged it, and the amount over its time. A tap opens it. */
function OrderRow({ order: o, onOpen }: { order: OrderLine; onOpen: () => void }) {
  const parts = [o.customer_name, typeLabel(o.type), o.logged_by_name && `by ${o.logged_by_name}`].filter(Boolean)
  return (
    <AmountRow
      headline={orderHeadline(o)}
      onOpen={onOpen}
      amount={peso(o.total_centavos)}
      meta={clockTime(storedTime(o.logged_at))}
      detail={
        <span className="flex items-start gap-2">
          <span className="flex h-5 items-center">
            <TypeDot type={o.type} />
          </span>
          <span>{parts.join(' | ')}</span>
        </span>
      }
    />
  )
}

/** The strip on Register: today's Revenue and order count. A tap opens the Today tab. */
export function TodayStrip({ onOpen }: { onOpen: () => void }) {
  const summary = summarize(useOrdersOfDay(useToday()))
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 active:bg-brand-soft">
      <span className="text-sm text-slate-600">Today</span>{' '}
      <span className="font-bold text-brand-dark tabular-nums">{peso(summary.revenueCentavos)}</span>{' '}
      <span className="ml-auto text-sm text-slate-600">{plural(summary.orderCount, 'order')}</span>
      <Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-500" />
    </button>
  )
}
