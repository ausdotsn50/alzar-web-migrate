// PROTOTYPE: the Expense screens and the Sales report page (ticket #18), inside variant D.
// Question: do expenses get their own tab or share a tab with sales? Three variants, ?variant=EA|EB|EC.
// EA: an Expenses tab (six tabs). It lists expenses by day, newest first, for 30 days.
// EB: Log expense on Register. Today shows Expenses and Net income, and a list of today's expenses.
// EC: Today has a switch between Sales and Expenses. The Expenses view has New expense and today's list.
// Shared by all three: the Log expense sheet (title with past titles, amount), the expense sheet with Delete,
// the Sales report page with Export, the Change log changes, Change password, and expenses in Deleted items.
// Rules (ticket #14, #18, glossary): an Expense never changes. To fix one, staff delete it and log it again.
// Logging works offline. The report and the export work offline from the data on the phone.
import { useEffect, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { businessDay, peso, PRODUCTS, CUSTOMERS, time, whenText, type Expense, type Order, type Store } from '../data'
import { Icon } from '../shared'
import { DayHeading, List, Note, Row, SectionHeading, Sheet, SheetHeader, SubPage, dayLabel } from './MoreVariants'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
/** A negative amount shows a minus sign (ticket #14). */
export const signedPeso = (n: number) => (n < 0 ? `−${peso(-n)}` : peso(n))

// ---------- Log expense sheet ----------

export function LogExpenseSheet({ store, onClose, onLogged }: { store: Store; onClose: () => void; onLogged: (amount: number) => void }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const amount = Number(text)
  const q = title.trim().toLowerCase()
  const choices = store.pastTitles.filter((t) => t.toLowerCase() !== q && t.toLowerCase().includes(q)).slice(0, 6)
  const validAmount = text.trim() !== '' && Number.isFinite(amount) && amount > 0
  const ok = q !== '' && validAmount
  const label = q === '' ? 'Enter what it was for' : !validAmount ? 'Enter an amount' : `Log expense | ${peso(amount)}`
  return (
    <Sheet onClose={onClose}>
      <SheetHeader title="Log expense" sub="Money the station spent" onClose={onClose} />
      <div className="space-y-6 px-4 pb-4">
        <div className="space-y-3">
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">What was it for?</span>
            <input
              autoFocus
              enterKeyHint="next"
              placeholder="For example: Electricity"
              className="h-14 w-full rounded-xl border-2 border-brand-line bg-white px-3 text-lg outline-none focus:border-brand"
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 60))}
            />
          </label>
          {choices.length > 0 && (
            <div className="space-y-2">
              <div className="text-sm text-slate-600">Used before</div>
              <div className="flex flex-wrap gap-2">
                {choices.map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setTitle(t)
                      ;(document.getElementById('expense-amount') as HTMLInputElement | null)?.focus()
                    }}
                    className="min-h-11 rounded-full bg-white px-4 py-2 text-left font-semibold text-brand-dark ring-1 ring-brand-line active:bg-brand-soft"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Amount</span>
          <span className="relative block">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-slate-500">₱</span>
            <input
              id="expense-amount"
              inputMode="decimal"
              className="h-14 w-full rounded-xl border-2 border-brand-line bg-white pl-8 pr-3 text-lg font-semibold tabular-nums outline-none focus:border-brand"
              value={text}
              onChange={(e) => setText(e.target.value.replace(/[^0-9.]/g, '').slice(0, 9))}
            />
          </span>
        </label>
        <p className="text-sm text-slate-600">An expense cannot change after you log it. To fix one, delete it and log it again.</p>
      </div>
      <div className="border-t border-slate-100 px-4 py-3">
        <button
          disabled={!ok}
          onClick={() => {
            const n = Math.round(amount * 100) / 100
            store.logExpense(title, n)
            onLogged(n)
          }}
          className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
        >
          {label}
        </button>
      </div>
    </Sheet>
  )
}

// ---------- One expense: row and sheet ----------

function ExpenseRow({ e, onOpen }: { e: Expense; onOpen: () => void }) {
  return (
    <li>
      <button onClick={onOpen} className="block w-full py-3 text-left active:bg-brand-soft">
        <div className="flex gap-6">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="font-semibold leading-snug">{e.title}</div>
            <div className="text-sm text-slate-600">by {e.loggedBy}</div>
          </div>
          <div className="shrink-0 space-y-1 text-right">
            <div className="font-bold leading-snug tabular-nums">{peso(e.amount)}</div>
            <div className="text-sm text-slate-600 tabular-nums">{time(e.loggedAt)}</div>
          </div>
        </div>
      </button>
    </li>
  )
}

function ExpenseDetail({ e, onClose, onDelete }: { e: Expense; onClose: () => void; onDelete: () => void }) {
  return (
    <Sheet onClose={onClose}>
      <div className="flex items-start gap-3 px-4 pb-4 pt-3">
        <div className="min-w-0 flex-1">
          <div className="text-2xl font-bold leading-tight">{e.title}</div>
          <div className="mt-1 text-2xl leading-tight text-slate-600 tabular-nums">{peso(e.amount)}</div>
        </div>
        <button className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100" onClick={onClose} aria-label="Close">
          <Icon name="close" className="h-5 w-5" />
        </button>
      </div>
      <dl className="mx-4 divide-y divide-slate-100 border-y border-slate-100">
        <div className="flex gap-3 py-3">
          <dt className="w-24 shrink-0 text-sm text-slate-600">Logged</dt>
          <dd className="min-w-0 flex-1">
            {whenText(e.loggedAt).replace(/^today at /, 'Today at ').replace(/^yesterday/, 'Yesterday').replace(/^on /, '')} by {e.loggedBy}
          </dd>
        </div>
      </dl>
      <div className="space-y-2 px-4 py-4">
        <p className="text-sm text-slate-600">An expense cannot change. To fix it, delete it and log it again.</p>
        <button
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-50 font-semibold text-danger active:bg-red-100"
          onClick={() => {
            if (confirm(`Delete this expense?\n${e.title}, ${peso(e.amount)}\nYou can restore it for 30 days.`)) onDelete()
          }}
        >
          <Icon name="trash" className="h-5 w-5" />
          Delete expense
        </button>
      </div>
    </Sheet>
  )
}

/** A list of expenses whose rows open the expense sheet. */
function ExpenseList({ store, items, toast }: { store: Store; items: Expense[]; toast: (m: string) => void }) {
  const [open, setOpen] = useState<Expense | null>(null)
  return (
    <>
      <List>
        {items.map((e) => (
          <ExpenseRow key={e.id} e={e} onOpen={() => setOpen(e)} />
        ))}
      </List>
      {open && (
        <ExpenseDetail
          e={open}
          onClose={() => setOpen(null)}
          onDelete={() => {
            store.deleteExpense(open.id)
            toast(`Deleted ${open.title}`)
            setOpen(null)
          }}
        />
      )}
    </>
  )
}

function NewExpenseButton({ onClick, secondary }: { onClick: () => void; secondary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl font-bold ${secondary ? 'bg-white text-brand-dark ring-2 ring-brand-line active:bg-brand-soft' : 'bg-brand text-white active:bg-brand-dark'}`}
    >
      <Icon name={secondary ? 'expense' : 'plus'} className="h-5 w-5" />
      {secondary ? 'Log expense' : 'New expense'}
    </button>
  )
}

/** The button and the sheet together, so each variant puts the button where it wants. */
export function LogExpense({ store, toast, secondary }: { store: Store; toast: (m: string) => void; secondary?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <NewExpenseButton secondary={secondary} onClick={() => setOpen(true)} />
      {open && (
        <LogExpenseSheet
          store={store}
          onClose={() => setOpen(false)}
          onLogged={(n) => {
            setOpen(false)
            toast(`Expense logged | ${peso(n)}`)
          }}
        />
      )}
    </>
  )
}

// ---------- EA: the Expenses tab ----------

export function ExpensesTab({ store, toast }: { store: Store; toast: (m: string) => void }) {
  const month = businessDay(Date.now()).slice(0, 7)
  const thisMonth = store.expenses.filter((e) => businessDay(e.loggedAt).startsWith(month))
  const total = thisMonth.reduce((s, e) => s + e.amount, 0)
  const recent = store.expenses.filter((e) => e.loggedAt > Date.now() - 30 * 86_400_000)
  const days: { label: string; list: Expense[] }[] = []
  for (const e of recent) {
    const label = dayLabel(e.loggedAt)
    const last = days[days.length - 1]
    if (last && last.label === label) last.list.push(e)
    else days.push({ label, list: [e] })
  }
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <LogExpense store={store} toast={toast} />
        <div className="flex items-end gap-4 rounded-2xl bg-white p-4 shadow-sm">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-slate-600">Expenses this month</div>
            <div className="mt-1 text-xl font-bold tabular-nums">{peso(total)}</div>
          </div>
          <div className="shrink-0 text-sm text-slate-600">{plural(thisMonth.length, 'expense')}</div>
        </div>
      </section>
      <section className="space-y-3">
        <SectionHeading>Last 30 days</SectionHeading>
        {days.length === 0 && <Note>No expenses in the last 30 days.</Note>}
        <div className="space-y-4">
          {days.map((d) => (
            <div key={d.label} className="space-y-2">
              <DayHeading>{d.label}</DayHeading>
              <ExpenseList store={store} items={d.list} toast={toast} />
            </div>
          ))}
        </div>
        <p className="text-sm text-slate-600">Older expenses are in the Sales report and its export.</p>
      </section>
    </div>
  )
}

// ---------- EB: tiles and a list on the Today tab ----------

export function TodayExpenseTiles({ store, revenue }: { store: Store; revenue: number }) {
  const spent = store.todaysExpenses.reduce((s, e) => s + e.amount, 0)
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="text-sm text-slate-600">Expenses</div>
        <div className="mt-1 text-xl font-bold tabular-nums">{peso(spent)}</div>
        <div className="mt-1 text-sm text-slate-600">{plural(store.todaysExpenses.length, 'expense')}</div>
      </div>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="text-sm text-slate-600">Net income</div>
        <div className={`mt-1 text-xl font-bold tabular-nums ${revenue - spent < 0 ? 'text-danger' : ''}`}>{signedPeso(revenue - spent)}</div>
        <div className="mt-1 text-sm text-slate-600">After expenses</div>
      </div>
    </div>
  )
}

export function TodayExpensesSection({ store, toast }: { store: Store; toast: (m: string) => void }) {
  return (
    <section className="space-y-3">
      <SectionHeading>Expenses</SectionHeading>
      {store.todaysExpenses.length === 0 ? <Note>No expenses yet today.</Note> : <ExpenseList store={store} items={store.todaysExpenses} toast={toast} />}
    </section>
  )
}

// ---------- EC: the Expenses view of Today ----------

export function TodayExpensesPane({ store, revenue, toast }: { store: Store; revenue: number; toast: (m: string) => void }) {
  const spent = store.todaysExpenses.reduce((s, e) => s + e.amount, 0)
  const net = revenue - spent
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex items-end gap-4 rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-white/90">Expenses today</div>
            <div className="mt-1 text-4xl font-bold tabular-nums">{peso(spent)}</div>
          </div>
          <div className="shrink-0 space-y-1 border-l border-white/25 pl-4">
            <div className="text-sm text-white/90">Net income</div>
            <div className="text-xl font-bold tabular-nums">{signedPeso(net)}</div>
          </div>
        </div>
        <LogExpense store={store} toast={toast} />
      </section>
      <section className="space-y-3">
        <SectionHeading>Today's expenses</SectionHeading>
        {store.todaysExpenses.length === 0 ? <Note>No expenses yet today.</Note> : <ExpenseList store={store} items={store.todaysExpenses} toast={toast} />}
      </section>
    </div>
  )
}

// ---------- Sales report page (ticket #14) ----------

const DAYMS = 86_400_000
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAYMS).toISOString().slice(0, 10)
const utc = (d: string) => new Date(`${d}T00:00:00Z`)
const shortFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const rowFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
const yearFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })

type RangeKey = 'today' | 'yesterday' | 'week' | 'lastweek' | 'month' | 'lastmonth' | 'custom'
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'lastweek', label: 'Last week' },
  { key: 'month', label: 'This month' },
  { key: 'lastmonth', label: 'Last month' },
  { key: 'custom', label: 'Custom' },
]

function rangeOf(key: RangeKey, today: string, custom: [string, string]): [string, string] {
  const monday = addDays(today, -((utc(today).getUTCDay() + 6) % 7))
  const monthStart = `${today.slice(0, 8)}01`
  const lastMonthEnd = addDays(monthStart, -1)
  switch (key) {
    case 'today':
      return [today, today]
    case 'yesterday':
      return [addDays(today, -1), addDays(today, -1)]
    case 'week':
      return [monday, today]
    case 'lastweek':
      return [addDays(monday, -7), addDays(monday, -1)]
    case 'month':
      return [monthStart, today]
    case 'lastmonth':
      return [`${lastMonthEnd.slice(0, 8)}01`, lastMonthEnd]
    case 'custom':
      return custom[0] <= custom[1] ? custom : [custom[1], custom[0]]
  }
}

const rangeText = (from: string, to: string) => (from === to ? yearFmt.format(utc(from)) : `${shortFmt.format(utc(from))} to ${yearFmt.format(utc(to))}`)
const stamp = (t: number) => `${businessDay(t)} ${time(t)}`

function exportFile(from: string, to: string, orders: Order[], expenses: Expense[], byDay: { day: string; revenue: number; spent: number }[]) {
  const name = `alzar-${from}-to-${to}.xlsx`
  const wb = XLSX.utils.book_new()
  const days = [...byDay].reverse()
  const rev = days.reduce((s, d) => s + d.revenue, 0)
  const spent = days.reduce((s, d) => s + d.spent, 0)
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([['Date', 'Revenue', 'Expenses', 'Net income'], ...days.map((d) => [d.day, d.revenue, d.spent, d.revenue - d.spent]), ['Total', rev, spent, rev - spent]]),
    'By day',
  )
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Date and time', 'Product', 'Quantity', 'Type', 'Customer', 'Unit price', 'Delivery fee', 'Total', 'Logged by'],
      ...[...orders]
        .sort((a, b) => a.loggedAt - b.loggedAt)
        .map((o) => [
          stamp(o.loggedAt),
          PRODUCTS.find((p) => p.id === o.productId)?.name ?? '',
          o.quantity,
          o.type === 'walk-in' ? 'Walk-in' : 'Delivery',
          CUSTOMERS.find((c) => c.id === o.customerId)?.name ?? '',
          o.unitPrice,
          o.feePerUnit,
          o.total,
          o.loggedBy,
        ]),
    ]),
    'Orders',
  )
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([['Date and time', 'Title', 'Amount', 'Logged by'], ...[...expenses].sort((a, b) => a.loggedAt - b.loggedAt).map((e) => [stamp(e.loggedAt), e.title, e.amount, e.loggedBy])]),
    'Expenses',
  )
  XLSX.writeFile(wb, name)
  return name
}

export function SalesReport({ store, onBack }: { store: Store; toast: (m: string) => void; onBack: () => void }) {
  const today = businessDay(Date.now())
  const [key, setKey] = useState<RangeKey>('month')
  const [custom, setCustom] = useState<[string, string]>([addDays(today, -6), today])
  const [saved, setSaved] = useState<string | null>(null)
  const [from, to] = rangeOf(key, today, custom)
  const chips = useRef<HTMLDivElement>(null)
  // The page opens on This month, which sits off the right edge on a small phone. Scroll it into view.
  useEffect(() => {
    chips.current?.querySelector('[data-on="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [])

  const inRange = (t: number) => {
    const d = businessDay(t)
    return d >= from && d <= to
  }
  const orders = store.allOrders.filter((o) => inRange(o.loggedAt))
  const expenses = store.expenses.filter((e) => inRange(e.loggedAt))
  const sum = (list: Order[]) => list.reduce((s, o) => s + o.total, 0)
  const revenue = sum(orders)
  const spent = expenses.reduce((s, e) => s + e.amount, 0)
  const net = revenue - spent
  const walkins = orders.filter((o) => o.type === 'walk-in')
  const deliveries = orders.filter((o) => o.type === 'delivery')

  const byProduct = PRODUCTS.map((p) => {
    const list = orders.filter((o) => o.productId === p.id)
    return { name: p.name, units: list.reduce((s, o) => s + o.quantity, 0), total: sum(list) }
  })
    .filter((r) => r.units > 0)
    .sort((a, b) => b.total - a.total)

  const byDay: { day: string; revenue: number; spent: number }[] = []
  for (let d = to; d >= from; d = addDays(d, -1)) {
    byDay.push({
      day: d,
      revenue: sum(orders.filter((o) => businessDay(o.loggedAt) === d)),
      spent: expenses.filter((e) => businessDay(e.loggedAt) === d).reduce((s, e) => s + e.amount, 0),
    })
  }

  const syncNote = store.offline
    ? `Offline. This shows what this phone had at ${time(store.lastSync)}. Orders from other phones after that are not in yet.`
    : store.pending
      ? 'Syncing. Orders from other phones may still come in.'
      : 'Up to date with every phone.'

  return (
    <SubPage title="Sales report" subtitle={rangeText(from, to)} onBack={onBack}>
      <div className="space-y-8 pb-40">
        <section className="space-y-3">
          <div ref={chips} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                data-on={key === r.key}
                onClick={() => {
                  setKey(r.key)
                  setSaved(null)
                }}
                className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${key === r.key ? 'bg-brand-dark text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          {key === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              {(['From', 'To'] as const).map((l, i) => (
                <label key={l} className="block space-y-1">
                  <span className="text-sm font-semibold text-slate-700">{l}</span>
                  <input
                    type="date"
                    max={today}
                    value={custom[i]}
                    onChange={(e) => {
                      const v = e.target.value && e.target.value <= today ? e.target.value : today
                      setCustom(i === 0 ? [v, custom[1]] : [custom[0], v])
                      setSaved(null)
                    }}
                    className="h-12 w-full min-w-0 rounded-xl border-2 border-brand-line bg-white px-2 outline-none focus:border-brand"
                  />
                </label>
              ))}
            </div>
          )}
          <p className="text-sm text-slate-600">{syncNote}</p>
        </section>

        <section className="space-y-2">
          <div className="rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
            <div className="text-sm text-white/90">Net income</div>
            <div className="mt-1 text-4xl font-bold tabular-nums">{signedPeso(net)}</div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/25 pt-4">
              <div>
                <div className="text-sm text-white/90">Revenue</div>
                <div className="text-xl font-bold tabular-nums">{peso(revenue)}</div>
              </div>
              <div>
                <div className="text-sm text-white/90">Expenses</div>
                <div className="text-xl font-bold tabular-nums">{peso(spent)}</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Walk-in', list: walkins, dot: 'bg-walkin' },
              { label: 'Delivery', list: deliveries, dot: 'bg-delivery' },
            ].map((t) => (
              <div key={t.label} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <span className={`h-2.5 w-2.5 rounded-full ${t.dot}`} />
                  {t.label}
                </div>
                <div className="mt-1 text-xl font-bold tabular-nums">{peso(sum(t.list))}</div>
                <div className="mt-1 text-sm text-slate-600">{plural(t.list.length, 'order')}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <SectionHeading>By product</SectionHeading>
          {byProduct.length === 0 ? (
            <Note>Nothing sold in this range.</Note>
          ) : (
            <List>
              {byProduct.map((r) => (
                <li key={r.name} className="py-3">
                  <Row name={r.name} detail={`${r.units} sold`} right={<div className="shrink-0 font-bold tabular-nums">{peso(r.total)}</div>} />
                </li>
              ))}
            </List>
          )}
        </section>

        <section className="space-y-3">
          <SectionHeading>By day</SectionHeading>
          <List>
            {byDay.map((d) => (
              <li key={d.day} className="space-y-1 py-3">
                {/* The gray line runs under the amount too, so it fits on one line at 360 px. */}
                <div className="flex items-baseline gap-6">
                  <div className="min-w-0 flex-1 font-semibold leading-snug">{rowFmt.format(utc(d.day))}</div>
                  <div className="shrink-0 tabular-nums">
                    <span className={`font-bold ${d.revenue - d.spent < 0 ? 'text-danger' : ''}`}>{signedPeso(d.revenue - d.spent)}</span>{' '}
                    <span className="text-sm text-slate-600">net</span>
                  </div>
                </div>
                <div className="text-sm text-slate-600 tabular-nums">
                  Revenue {peso(d.revenue)} | Expenses {peso(d.spent)}
                </div>
              </li>
            ))}
          </List>
        </section>
      </div>

      {/* Sits on top of the tab bar, which stays visible under pages that open from More. */}
      <div className="fixed inset-x-0 z-40 border-t border-slate-200 bg-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 65px)' }}>
        <div className="px-safe space-y-2 py-3">
          {saved && <p className="text-sm text-slate-700">Saved {saved}. On Android, open Downloads. On iPhone, open Files, then Downloads.</p>}
          <button
            onClick={() => setSaved(exportFile(from, to, orders, expenses, byDay))}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark"
          >
            <Icon name="download" className="h-5 w-5" />
            Export to Excel file
          </button>
        </div>
      </div>
    </SubPage>
  )
}
