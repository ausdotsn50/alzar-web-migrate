// PROTOTYPE: three variants of the More tab inside D, switchable with ?variant=MA|MB|MC.
// Question: how do staff reach the Delivery fee, the Change log, Deleted items, and Sign out?
// MA: a short menu. Each row opens its own page (the fee opens a sheet).
// MB: one page with every part in a section, short previews, and "See all" pages.
// MC: a switch at the top between Change log, Deleted, and Settings. No pages under it.
// The owner chose MA. D's More tab uses it by default.
// All follow docs/design-principles.md. The pieces (fee sheet, log list, deleted list, sign out) are shared.
// Rules from the glossary and ADR 0002: Restore works only online and brings back the Orders its Delete took.
// A Wipe removes a deleted item 30 days after the Delete. A new Delivery fee applies only to new Orders.
import { useEffect, useState, type ReactNode } from 'react'
import { peso, STAFF, time, whenText, WIPE_DAYS, type LogLine, type Store } from '../data'
import { Icon } from '../shared'
import { SalesReport } from './ExpenseVariants'

type Props = { store: Store; toast: (m: string) => void }
type Deleted = Store['deleted'][number]

export function MoreScreen({ variant, ...props }: Props & { variant: string }) {
  if (variant === 'B') return <MoreB {...props} />
  if (variant === 'C') return <MoreC {...props} />
  return <MoreA {...props} />
}

const DAY = 86_400_000
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function useLockScroll() {
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])
}

/** "Today", "Yesterday", "Friday", or "Dec 4", for day headings. */
export function dayLabel(t: number) {
  const w = whenText(t)
  if (w.startsWith('today')) return 'Today'
  if (w === 'yesterday') return 'Yesterday'
  return w.replace(/^on /, '')
}

// ---------- Shared pieces ----------

export function SectionHeading({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base font-bold uppercase tracking-wider text-brand-dark">{children}</h2>
      {right}
    </div>
  )
}

export function DayHeading({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <h3 className="text-sm font-semibold text-slate-600">{children}</h3>
      <div className="h-px flex-1 bg-slate-300" />
    </div>
  )
}

/** Headline, one gray line, and a right column. */
export function Row({ name, detail, right }: { name: ReactNode; detail: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-6">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="font-semibold leading-snug">{name}</div>
        <div className="text-sm text-slate-600">{detail}</div>
      </div>
      {right}
    </div>
  )
}

function IconButton({ icon, label, onClick, disabled }: { icon: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-brand active:bg-brand-soft disabled:text-slate-300"
      aria-label={label}
      onClick={onClick}
    >
      <Icon name={icon} className="h-5 w-5" />
    </button>
  )
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">{children}</ul>
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-white p-4 text-slate-600">{children}</p>
}

function SeeAll({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex h-12 w-full items-center justify-between font-semibold text-brand active:bg-brand-soft">
        {label}
        <Icon name="chevron" className="h-5 w-5" />
      </button>
    </li>
  )
}

/** A full page over the tabs, with a back button. */
export function SubPage({ title, subtitle, onBack, children }: { title: string; subtitle: string; onBack: () => void; children: ReactNode }) {
  useLockScroll()
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-slate-100">
      <header className="pt-safe border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-2 py-2">
          <button className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-slate-100" onClick={onBack} aria-label="Back">
            <Icon name="back" className="h-6 w-6 text-brand-dark" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold leading-tight text-brand-dark">{title}</div>
            <div className="text-sm text-slate-600">{subtitle}</div>
          </div>
        </div>
      </header>
      <div className="px-safe flex-1 overflow-y-auto pb-8 pt-4">{children}</div>
    </div>
  )
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useLockScroll()
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="pb-safe relative max-h-[92dvh] overflow-y-auto rounded-t-3xl bg-white shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" />
        {children}
      </div>
    </div>
  )
}

export function SheetHeader({ title, sub, onClose }: { title: ReactNode; sub?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start gap-3 px-4 pb-4 pt-3">
      <div className="min-w-0 flex-1">
        <div className="text-2xl font-bold leading-tight">{title}</div>
        {sub && <div className="mt-1 text-sm text-slate-600">{sub}</div>}
      </div>
      <button className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100" onClick={onClose} aria-label="Close">
        <Icon name="close" className="h-5 w-5" />
      </button>
    </div>
  )
}

// ---------- Delivery fee ----------

function FeeSheet({ store, onClose, toast }: Props & { onClose: () => void }) {
  const [text, setText] = useState(store.deliveryFee.toFixed(2))
  const n = Number(text)
  const valid = text.trim() !== '' && Number.isFinite(n) && n >= 0
  const same = valid && Math.round(n * 100) === Math.round(store.deliveryFee * 100)
  const label = !valid ? 'Enter a fee' : same ? 'No change to save' : 'Save delivery fee'
  return (
    <Sheet onClose={onClose}>
      <SheetHeader
        title="Delivery fee"
        sub={
          <>
            Changed by {store.feeChange.by} {whenText(store.feeChange.at)}
          </>
        }
        onClose={onClose}
      />
      <div className="space-y-4 px-4 pb-4">
        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Fee for each unit of a delivery order</span>
          <span className="relative block">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-slate-500">₱</span>
            <input
              inputMode="decimal"
              className="h-14 w-full rounded-xl border-2 border-brand-line bg-white pl-8 pr-3 text-lg font-semibold tabular-nums outline-none focus:border-brand"
              value={text}
              onChange={(e) => setText(e.target.value.replace(/[^0-9.]/g, '').slice(0, 7))}
            />
          </span>
        </label>
        {valid && !same && (
          <p className="text-sm text-slate-600">
            Orders logged before now keep {peso(store.deliveryFee)}. New delivery orders use {peso(n)} for each unit.
          </p>
        )}
      </div>
      <div className="border-t border-slate-100 px-4 py-3">
        <button
          disabled={!valid || same}
          onClick={() => {
            store.setDeliveryFee(Math.round(n * 100) / 100)
            toast(`Delivery fee is now ${peso(n)}`)
            onClose()
          }}
          className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
        >
          {label}
        </button>
      </div>
    </Sheet>
  )
}

// ---------- Change log ----------

/** What changed, in a few words. The headline names the record. */
function logDetail(l: LogLine) {
  const what =
    l.kind === 'fee'
      ? `${l.from} to ${l.to}`
      : l.kind === 'expense'
        ? `${l.to} expense ${l.action === 'create' ? 'logged' : l.action === 'delete' ? 'deleted' : 'restored'}`
      : l.action === 'create'
        ? l.kind === 'order'
          ? 'Order logged'
          : `New ${l.kind}`
        : l.action === 'edit'
          ? l.field === 'name'
            ? `Name was ${l.from}`
            : l.field === 'address'
              ? `Address was ${l.from}`
              : `Price ${l.from} to ${l.to}`
          : `${l.kind === 'order' ? 'Order' : l.kind === 'product' ? 'Product' : 'Customer'} ${l.action === 'delete' ? 'deleted' : 'restored'}${l.orders ? ` with ${plural(l.orders, 'order')}` : ''}`
  return `${what} | ${l.by}`
}

const LOG_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'product', label: 'Products' },
  { key: 'customer', label: 'Customers' },
  { key: 'order', label: 'Orders' },
  { key: 'expense', label: 'Expenses' },
  { key: 'fee', label: 'Fee' },
] as const

const PAGE = 50

function ChangeLog({ store, limit }: { store: Store; limit?: number }) {
  const [filter, setFilter] = useState<(typeof LOG_FILTERS)[number]['key']>('all')
  const [shown, setShown] = useState(PAGE)
  // Ticket #17: the Change log loads only online, like Deleted items. It loads by itself when the internet comes back.
  if (store.offline) return <Note>You are offline. Connect to the internet to see the Change log.</Note>
  // The server writes a line only when the change syncs, so lines still waiting on this phone are not here yet.
  const all = store.log.filter((l) => l.synced !== false && (filter === 'all' || l.kind === filter))
  const lines = all.slice(0, limit ?? shown)
  const waiting = store.pending
  const days: { label: string; lines: LogLine[] }[] = []
  for (const l of lines) {
    const label = dayLabel(l.at)
    const last = days[days.length - 1]
    if (last && last.label === label) last.lines.push(l)
    else days.push({ label, lines: [l] })
  }
  return (
    <div className="space-y-4">
      {!limit && waiting > 0 && (
        <p className="text-sm text-slate-600">
          {waiting === 1 ? '1 change on this phone is still syncing. It shows here after it syncs.' : `${waiting} changes on this phone are still syncing. They show here after they sync.`}
        </p>
      )}
      {!limit && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {LOG_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`h-9 shrink-0 rounded-full px-4 text-xs font-semibold ${filter === f.key ? 'bg-brand text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      {days.length === 0 && <Note>{filter === 'all' ? 'No changes yet.' : `No changes to ${LOG_FILTERS.find((f) => f.key === filter)!.label.toLowerCase()}.`}</Note>}
      {days.map((d) => (
        <div key={d.label} className="space-y-2">
          <DayHeading>{d.label}</DayHeading>
          <List>
            {d.lines.map((l) => (
              <li key={l.id} className="py-3">
                <Row name={l.record} detail={logDetail(l)} right={<div className="shrink-0 text-sm text-slate-600">{time(l.at)}</div>} />
              </li>
            ))}
          </List>
        </div>
      ))}
      {!limit && all.length > lines.length && (
        <button onClick={() => setShown((n) => n + PAGE)} className="h-12 w-full rounded-xl bg-white font-semibold text-brand shadow-sm active:bg-brand-soft">
          Show more
        </button>
      )}
    </div>
  )
}

// ---------- Deleted items ----------

const daysLeft = (d: Deleted) => Math.max(1, WIPE_DAYS - Math.floor((Date.now() - d.at) / DAY))

function deletedDetail(d: Deleted) {
  const kind = d.kind === 'order' ? 'Order' : d.kind === 'expense' ? `${peso(d.total ?? 0)} expense` : d.kind === 'product' ? 'Product' : 'Customer'
  return `${kind}${d.orders ? ` and ${plural(d.orders, 'order')}` : ''} | ${plural(daysLeft(d), 'day')} left`
}

function DeletedRows({ store, items, onRestore }: { store: Store; items: Deleted[]; onRestore: (d: Deleted) => void }) {
  return (
    <>
      {items.map((d) => (
        <li key={d.kind + d.id} className="py-3">
          <Row name={d.name} detail={deletedDetail(d)} right={<IconButton icon="restore" label={`Restore ${d.name}`} disabled={store.offline} onClick={() => onRestore(d)} />} />
        </li>
      ))}
    </>
  )
}

function DeletedList({ store, onRestore, limit, onSeeAll }: { store: Store; onRestore: (d: Deleted) => void; limit?: number; onSeeAll?: () => void }) {
  // ADR 0002: the sync filter keeps deleted items off the phone, so this list needs internet.
  if (store.offline) return <Note>Deleted items need internet. They show here when you are back online.</Note>
  if (store.deleted.length === 0) return <Note>Nothing deleted in the last 30 days.</Note>
  const items = store.deleted.slice(0, limit)
  return (
    <List>
      <DeletedRows store={store} items={items} onRestore={onRestore} />
      {onSeeAll && store.deleted.length > items.length && <SeeAll label={`See all ${store.deleted.length}`} onClick={onSeeAll} />}
    </List>
  )
}

function ConfirmRestore({ item, store, onCancel, onDone }: { item: Deleted; store: Store; onCancel: () => void; onDone: (m: string) => void }) {
  useLockScroll()
  const with_ = store.allOrdersDeletedWith(item.id)
  const total = with_.reduce((s, o) => s + o.total, 0)
  const kind = item.kind
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="pb-safe relative space-y-4 rounded-t-3xl bg-white px-4 pt-6 shadow-2xl">
        <div className="space-y-2">
          <div className="text-xl font-bold leading-tight">Restore {item.name}?</div>
          <p>
            {kind === 'expense'
              ? `This ${peso(item.total ?? 0)} expense counts in net income again on the day it was logged.`
              : kind === 'order'
              ? `This order counts in revenue again on the day it was logged.`
              : with_.length
                ? `This also brings back the ${plural(with_.length, 'order')} that went with it, worth ${peso(total)}. ${with_.length === 1 ? 'It counts' : 'They count'} in revenue again.`
                : `No orders went with this ${kind}.`}
          </p>
          <p className="text-sm text-slate-600">
            Deleted by {item.by} {whenText(item.at)}.
          </p>
        </div>
        <div className="space-y-2 pb-4">
          <button
            className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark"
            onClick={() => {
              store.restore(kind, item.id)
              onDone(`Restored ${item.name}`)
            }}
          >
            {kind !== 'order' && with_.length ? `Restore ${kind} and ${plural(with_.length, 'order')}` : `Restore ${kind}`}
          </button>
          <button className="h-12 w-full rounded-xl bg-slate-100 font-semibold text-slate-700" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------- Change password (ticket #16) ----------

function PasswordSheet({ store, onClose, toast }: Props & { onClose: () => void }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const short = a.length > 0 && a.length < 8
  const differ = b.length > 0 && a !== b
  const ok = a.length >= 8 && a === b && !store.offline
  const label = store.offline ? 'Needs internet' : a.length < 8 ? 'Enter a new password' : a !== b ? 'Type it the same twice' : 'Save new password'
  const field = 'h-14 w-full rounded-xl border-2 border-brand-line bg-white px-3 text-lg outline-none focus:border-brand'
  return (
    <Sheet onClose={onClose}>
      <SheetHeader title="Change password" sub={`For ${STAFF} on every phone`} onClose={onClose} />
      <div className="space-y-4 px-4 pb-4">
        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">New password</span>
          <input type="password" autoComplete="new-password" className={field} value={a} onChange={(e) => setA(e.target.value)} />
          {short && <span className="block text-sm text-slate-600">Use 8 characters or more.</span>}
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">New password again</span>
          <input type="password" autoComplete="new-password" className={field} value={b} onChange={(e) => setB(e.target.value)} />
          {differ && <span className="block text-sm text-danger">The two passwords are not the same.</span>}
        </label>
        {store.offline && <p className="text-sm text-slate-600">You are offline. Connect to the internet to change your password.</p>}
      </div>
      <div className="border-t border-slate-100 px-4 py-3">
        <button
          disabled={!ok}
          onClick={() => {
            toast('Password changed')
            onClose()
          }}
          className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
        >
          {label}
        </button>
      </div>
    </Sheet>
  )
}

// ---------- Sign out ----------

function SignOutSheet({ store, onClose, toast }: Props & { onClose: () => void }) {
  const waiting = store.pending
  return (
    <Sheet onClose={onClose}>
      <SheetHeader title="Sign out?" sub={`Signed in as ${STAFF}`} onClose={onClose} />
      <div className="space-y-4 px-4 pb-4">
        {waiting ? (
          <p>
            {waiting === 1 ? '1 change has' : `${waiting} changes have`} not synced yet. If you sign out now, {waiting === 1 ? 'it is' : 'they are'} lost. Connect to the internet and wait for
            “Synced” first.
          </p>
        ) : (
          <p>To sign in again on this phone, you need your email and password.</p>
        )}
      </div>
      <div className="space-y-2 border-t border-slate-100 px-4 py-3">
        <button
          disabled={waiting > 0}
          onClick={() => {
            toast('Signed out (prototype: nothing happens)')
            onClose()
          }}
          className="h-14 w-full rounded-xl bg-danger text-lg font-bold text-white active:opacity-90 disabled:bg-slate-200 disabled:text-slate-500"
        >
          {waiting ? 'Sync first to sign out' : 'Sign out'}
        </button>
        <button className="h-12 w-full rounded-xl bg-slate-100 font-semibold text-slate-700" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  )
}

/** Holds the sheets every variant opens. */
function useMoreSheets(store: Store, toast: (m: string) => void) {
  const [sheet, setSheet] = useState<'fee' | 'signout' | null>(null)
  const [restoring, setRestoring] = useState<Deleted | null>(null)
  const nodes = (
    <>
      {sheet === 'fee' && <FeeSheet store={store} toast={toast} onClose={() => setSheet(null)} />}
      {sheet === 'signout' && <SignOutSheet store={store} toast={toast} onClose={() => setSheet(null)} />}
      {restoring && (
        <ConfirmRestore
          item={restoring}
          store={store}
          onCancel={() => setRestoring(null)}
          onDone={(m) => {
            setRestoring(null)
            toast(m)
          }}
        />
      )}
    </>
  )
  return { setSheet, setRestoring, nodes }
}

const lastChange = (store: Store) => (store.offline ? 'Needs internet' : store.log[0] ? `Last: ${store.log[0].by}, ${whenText(store.log[0].at)}` : 'No changes yet')
const deletedSummary = (store: Store) =>
  store.offline ? 'Needs internet' : store.deleted.length ? `${plural(store.deleted.length, 'item')} | kept ${WIPE_DAYS} days` : 'Nothing deleted'

// ---------- MA: a short menu, each row opens its own page ----------

function MenuRow({ icon, name, detail, onClick, danger }: { icon: string; name: string; detail: string; onClick: () => void; danger?: boolean }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-4 py-3 text-left active:bg-brand-soft">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${danger ? 'bg-red-50 text-danger' : 'bg-brand-soft text-brand-dark'}`}>
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <Row name={<span className={danger ? 'text-danger' : ''}>{name}</span>} detail={detail} right={<Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-400" />} />
        </div>
      </button>
    </li>
  )
}

function MoreA({ store, toast }: Props) {
  const [page, setPage] = useState<'log' | 'deleted' | 'report' | null>(null)
  const [password, setPassword] = useState(false)
  const { setSheet, setRestoring, nodes } = useMoreSheets(store, toast)
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <SectionHeading>Station</SectionHeading>
        <List>
          <MenuRow icon="report" name="Sales report" detail="Revenue, expenses, and net income" onClick={() => setPage('report')} />
          <MenuRow icon="fee" name="Delivery fee" detail={`${peso(store.deliveryFee)} for each unit`} onClick={() => setSheet('fee')} />
          <MenuRow icon="log" name="Change log" detail={lastChange(store)} onClick={() => setPage('log')} />
          <MenuRow icon="restore" name="Deleted items" detail={deletedSummary(store)} onClick={() => setPage('deleted')} />
        </List>
      </section>
      <section className="space-y-3">
        <SectionHeading>Account</SectionHeading>
        <List>
          <MenuRow icon="key" name="Change password" detail="For your login only" onClick={() => setPassword(true)} />
          <MenuRow icon="person" name="Sign out" detail={`Signed in as ${STAFF}`} onClick={() => setSheet('signout')} danger />
        </List>
      </section>
      {page === 'report' && <SalesReport store={store} toast={toast} onBack={() => setPage(null)} />}
      {password && <PasswordSheet store={store} toast={toast} onClose={() => setPassword(false)} />}
      {page === 'log' && (
        <SubPage title="Change log" subtitle="Every change, newest first" onBack={() => setPage(null)}>
          <ChangeLog store={store} />
        </SubPage>
      )}
      {page === 'deleted' && (
        <SubPage title="Deleted items" subtitle={`Restore within ${WIPE_DAYS} days`} onBack={() => setPage(null)}>
          <DeletedList store={store} onRestore={setRestoring} />
        </SubPage>
      )}
      {nodes}
    </div>
  )
}

// ---------- MB: one page, every part in a section with a preview ----------

function MoreB({ store, toast }: Props) {
  const [page, setPage] = useState<'log' | 'deleted' | null>(null)
  const { setSheet, setRestoring, nodes } = useMoreSheets(store, toast)
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <SectionHeading>Delivery fee</SectionHeading>
        <List>
          <li className="py-3">
            <Row
              name={`${peso(store.deliveryFee)} for each unit`}
              detail={`Changed by ${store.feeChange.by} ${whenText(store.feeChange.at)}`}
              right={<IconButton icon="pencil" label="Edit delivery fee" onClick={() => setSheet('fee')} />}
            />
          </li>
        </List>
      </section>
      <section className="space-y-3">
        <SectionHeading>Deleted items</SectionHeading>
        <DeletedList store={store} onRestore={setRestoring} limit={3} onSeeAll={() => setPage('deleted')} />
      </section>
      <section className="space-y-3">
        <SectionHeading right={<button className="h-11 px-1 font-semibold text-brand" onClick={() => setPage('log')}>See all</button>}>Change log</SectionHeading>
        <ChangeLog store={store} limit={4} />
      </section>
      <section className="space-y-3">
        <SectionHeading>Account</SectionHeading>
        <List>
          <li className="py-3">
            <Row
              name={STAFF}
              detail="Signed in on this phone"
              right={
                <button onClick={() => setSheet('signout')} className="h-11 shrink-0 rounded-xl bg-red-50 px-4 font-semibold text-danger active:bg-red-100">
                  Sign out
                </button>
              }
            />
          </li>
        </List>
      </section>
      {page === 'log' && (
        <SubPage title="Change log" subtitle="Every change, newest first" onBack={() => setPage(null)}>
          <ChangeLog store={store} />
        </SubPage>
      )}
      {page === 'deleted' && (
        <SubPage title="Deleted items" subtitle={`Restore within ${WIPE_DAYS} days`} onBack={() => setPage(null)}>
          <DeletedList store={store} onRestore={setRestoring} />
        </SubPage>
      )}
      {nodes}
    </div>
  )
}

// ---------- MC: a switch at the top, no pages under it ----------

function MoreC({ store, toast }: Props) {
  const [pane, setPane] = useState<'log' | 'deleted' | 'settings'>('log')
  const { setSheet, setRestoring, nodes } = useMoreSheets(store, toast)
  const panes = [
    { key: 'log', label: 'Change log' },
    { key: 'deleted', label: store.offline || !store.deleted.length ? 'Deleted' : `Deleted (${store.deleted.length})` },
    { key: 'settings', label: 'Settings' },
  ] as const
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1">
        {panes.map((p) => (
          <button
            key={p.key}
            onClick={() => setPane(p.key)}
            className={`h-11 rounded-lg px-1 text-sm font-semibold ${pane === p.key ? 'bg-white text-brand-dark shadow-sm' : 'text-slate-700'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {pane === 'log' && <ChangeLog store={store} />}
      {pane === 'deleted' && (
        <div className="space-y-3">
          {!store.offline && store.deleted.length > 0 && <p className="text-sm text-slate-600">Each item is kept {WIPE_DAYS} days after its delete, then wiped for good.</p>}
          <DeletedList store={store} onRestore={setRestoring} />
        </div>
      )}
      {pane === 'settings' && (
        <List>
          <li className="py-3">
            <Row
              name={`Delivery fee: ${peso(store.deliveryFee)}`}
              detail={`For each unit | changed by ${store.feeChange.by} ${whenText(store.feeChange.at)}`}
              right={<IconButton icon="pencil" label="Edit delivery fee" onClick={() => setSheet('fee')} />}
            />
          </li>
          <li className="py-3">
            <Row
              name={STAFF}
              detail="Signed in on this phone"
              right={
                <button onClick={() => setSheet('signout')} className="h-11 shrink-0 rounded-xl bg-red-50 px-4 font-semibold text-danger active:bg-red-100">
                  Sign out
                </button>
              }
            />
          </li>
        </List>
      )}
      {nodes}
    </div>
  )
}
