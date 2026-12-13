// PROTOTYPE: three variants of the Customers tab inside D, switchable with ?variant=CA|CB|CC.
// Question: how do staff find a customer, add one, fix a name or address, and delete one?
// CA: search and an A to Z list with edit and delete icons on each row, like Products.
// CB: search and a list that shows each customer's last order. A tap opens a customer page with their orders.
// CC: search, recent customers first, then everyone A to Z under letter headings. A tap opens the edit sheet.
// All follow docs/design-principles.md. The edit sheet and the delete dialog are shared.
import { useEffect, useState, type ReactNode } from 'react'
import { businessDay, peso, productOf, time, whenText, type Customer, type Order, type Store } from '../data'
import { Icon } from '../shared'

type Props = { store: Store; toast: (m: string) => void }

export function CustomersScreen({ variant, ...props }: Props & { variant: string }) {
  if (variant === 'B') return <CustomersB {...props} />
  if (variant === 'C') return <CustomersC {...props} />
  return <CustomersA {...props} />
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const byName = (a: Customer, b: Customer) => a.name.localeCompare(b.name)
const DAY = 86_400_000

function ordersOf(store: Store, id: string) {
  return store.allOrders.filter((o) => o.customerId === id).sort((a, b) => b.loggedAt - a.loggedAt)
}

/** Short day for the right column: the time today, else "Yesterday", a weekday, or a date. */
function shortWhen(t: number) {
  const w = whenText(t)
  if (w.startsWith('today')) return time(t)
  if (w === 'yesterday') return 'Yesterday'
  return w.replace(/^on /, '')
}

function matches(c: Customer, q: string) {
  return `${c.name} ${c.address}`.toLowerCase().includes(q.trim().toLowerCase())
}

function useLockScroll() {
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])
}

// ---------- Shared pieces ----------

function SectionHeading({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base font-bold uppercase tracking-wider text-brand-dark">{children}</h2>
      {right}
    </div>
  )
}

function Search({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  return (
    <label className="relative block">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
      <input
        type="search"
        placeholder="Search name or address"
        className="h-12 w-full rounded-xl border-2 border-brand-line bg-white pl-10 pr-3 outline-none focus:border-brand"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
    </label>
  )
}

function NewButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-bold text-white active:bg-brand-dark">
      <Icon name="plus" className="h-5 w-5" />
      New customer
    </button>
  )
}

function NoMatch({ q }: { q: string }) {
  return <p className="rounded-2xl bg-white p-4 text-slate-600">No customer matches “{q}”.</p>
}

/** Headline, one gray line, and a right column (amount over its time, or icons). */
function Row({ name, detail, right }: { name: string; detail: ReactNode; right?: ReactNode }) {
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

function LastOrder({ store, id }: { store: Store; id: string }) {
  const last = ordersOf(store, id)[0]
  if (!last) return <div className="shrink-0 text-sm text-slate-600">No orders yet</div>
  return (
    <div className="shrink-0 space-y-1 text-right">
      <div className="font-bold leading-snug tabular-nums">{peso(last.total)}</div>
      <div className="text-sm text-slate-600">{shortWhen(last.loggedAt)}</div>
    </div>
  )
}

const fieldClass = 'w-full rounded-xl border-2 border-brand-line bg-white px-3 outline-none focus:border-brand'

/** New or edit. Name and address are both required (data model, kept from the old app). */
export function CustomerSheet({
  customer,
  store,
  onClose,
  onDone,
  onDelete,
}: {
  customer?: Customer
  store: Store
  onClose: () => void
  onDone: (m: string) => void
  onDelete?: () => void
}) {
  useLockScroll()
  const [name, setName] = useState(customer?.name ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const n = name.trim()
  const a = address.trim()
  const missing = !n ? 'Enter a name' : !a ? 'Enter an address' : null
  // Two customers can have the same name, so say so and point at the address.
  const twin = n ? store.customers.find((c) => c.id !== customer?.id && c.name.toLowerCase() === n.toLowerCase()) : undefined
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="pb-safe relative flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" />
        <div className="flex items-start gap-3 px-4 pb-4 pt-3">
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-bold leading-tight">{customer ? 'Edit customer' : 'New customer'}</div>
            {customer && (
              <div className="mt-1 text-sm text-slate-600">
                Changed by {customer.changedBy} {whenText(customer.changedAt)}
              </div>
            )}
          </div>
          <button className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100" onClick={onClose} aria-label="Close">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Name</span>
            <input className={`${fieldClass} h-12`} value={name} autoFocus={!customer} onChange={(e) => setName(e.target.value.slice(0, 60))} />
            {twin && (
              <span className="block text-sm text-slate-600">
                Another customer has this name ({twin.address}). The address tells them apart.
              </span>
            )}
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-700">Address</span>
            <textarea
              rows={2}
              className={`${fieldClass} resize-none py-2.5 leading-snug`}
              value={address}
              placeholder="For example: Purok 4, house with the blue gate"
              onChange={(e) => setAddress(e.target.value.replace(/\n/g, ' ').slice(0, 120))}
            />
          </label>
          {customer && onDelete && (
            <button className="flex h-12 items-center gap-2 font-semibold text-danger" onClick={onDelete}>
              <Icon name="trash" className="h-5 w-5" />
              Delete this customer
            </button>
          )}
        </div>
        <div className="border-t border-slate-100 px-4 py-3">
          <button
            disabled={!!missing}
            onClick={() => {
              store.saveCustomer({ id: customer?.id, name: n, address: a })
              onDone(`${customer ? 'Saved' : 'Added'} ${n}`)
            }}
            className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
          >
            {missing ?? (customer ? 'Save changes' : 'Add customer')}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Asks before a Delete, and says how many orders go with it (data model rule 1). */
export function ConfirmDeleteCustomer({ customer, store, onCancel, onDeleted }: { customer: Customer; store: Store; onCancel: () => void; onDeleted: () => void }) {
  useLockScroll()
  const list = ordersOf(store, customer.id)
  const total = list.reduce((s, o) => s + o.total, 0)
  const today = list.filter((o) => businessDay(o.loggedAt) === businessDay(Date.now())).length
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="pb-safe relative space-y-4 rounded-t-3xl bg-white px-4 pt-6 shadow-2xl">
        <div className="space-y-2">
          <div className="text-xl font-bold leading-tight">Delete {customer.name}?</div>
          <p>
            {list.length
              ? `This also deletes this customer's ${plural(list.length, 'order')}, worth ${peso(total)}. ${list.length === 1 ? 'It stops' : 'They stop'} counting in revenue.${today ? ` ${today} of them ${today === 1 ? 'is' : 'are'} from today.` : ''}`
              : 'This customer has no orders.'}
          </p>
          <p className="text-sm text-slate-600">You can restore the customer{list.length ? ' and the orders' : ''} for 30 days, from More, then Deleted items.</p>
        </div>
        <div className="space-y-2 pb-4">
          <button
            className="h-14 w-full rounded-xl bg-danger text-lg font-bold text-white active:opacity-90"
            onClick={() => {
              store.deleteCustomer(customer.id)
              onDeleted()
            }}
          >
            {list.length ? `Delete customer and ${plural(list.length, 'order')}` : 'Delete customer'}
          </button>
          <button className="h-12 w-full rounded-xl bg-slate-100 font-semibold text-slate-700" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

/** Holds the sheet and dialog state that every variant needs. */
function useCustomerActions(store: Store, toast: (m: string) => void) {
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Customer | null>(null)
  const nodes = (
    <>
      {editing && (
        <CustomerSheet
          customer={editing === 'new' ? undefined : editing}
          store={store}
          onClose={() => setEditing(null)}
          onDone={(m) => {
            setEditing(null)
            toast(m)
          }}
          onDelete={editing === 'new' ? undefined : () => setDeleting(editing)}
        />
      )}
      {deleting && (
        <ConfirmDeleteCustomer
          customer={deleting}
          store={store}
          onCancel={() => setDeleting(null)}
          onDeleted={() => {
            toast(`Deleted ${deleting.name}`)
            setDeleting(null)
            setEditing(null)
          }}
        />
      )}
    </>
  )
  return { setEditing, setDeleting, nodes }
}

// ---------- CA: search, A to Z list, edit and delete icons ----------

function CustomersA({ store, toast }: Props) {
  const [q, setQ] = useState('')
  const { setEditing, setDeleting, nodes } = useCustomerActions(store, toast)
  const list = store.customers.filter((c) => matches(c, q)).sort(byName)
  return (
    <div className="space-y-4">
      <NewButton onClick={() => setEditing('new')} />
      <Search q={q} setQ={setQ} />
      {list.length === 0 ? (
        <NoMatch q={q} />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
          {list.map((c) => (
            <li key={c.id} className="flex items-center gap-2 py-3">
              <button onClick={() => setEditing(c)} className="min-w-0 flex-1 text-left">
                <Row name={c.name} detail={c.address} />
              </button>
              <div className="-mr-2 flex shrink-0">
                <button className="grid h-11 w-11 place-items-center rounded-full text-brand active:bg-brand-soft" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
                  <Icon name="pencil" className="h-5 w-5" />
                </button>
                <button className="grid h-11 w-11 place-items-center rounded-full text-slate-500 active:bg-red-50 active:text-danger" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}>
                  <Icon name="trash" className="h-5 w-5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {nodes}
    </div>
  )
}

// ---------- CB: list with each customer's last order, a tap opens a customer page ----------

function CustomersB({ store, toast }: Props) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Customer | null>(null)
  const { setEditing, setDeleting, nodes } = useCustomerActions(store, toast)
  const list = store.customers.filter((c) => matches(c, q)).sort(byName)
  // If the open customer was deleted, close the page.
  const live = open && store.customers.find((c) => c.id === open.id)
  return (
    <div className="space-y-4">
      <NewButton onClick={() => setEditing('new')} />
      <Search q={q} setQ={setQ} />
      {list.length === 0 ? (
        <NoMatch q={q} />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
          {list.map((c) => (
            <li key={c.id}>
              <button onClick={() => setOpen(c)} className="block w-full py-3 text-left active:bg-brand-soft">
                <Row name={c.name} detail={c.address} right={<LastOrder store={store} id={c.id} />} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {live && <CustomerPage customer={live} store={store} onBack={() => setOpen(null)} onEdit={() => setEditing(live)} onDelete={() => setDeleting(live)} />}
      {nodes}
    </div>
  )
}

function CustomerPage({ customer, store, onBack, onEdit, onDelete }: { customer: Customer; store: Store; onBack: () => void; onEdit: () => void; onDelete: () => void }) {
  useLockScroll()
  const list = ordersOf(store, customer.id)
  const month = list.filter((o) => o.loggedAt > Date.now() - 30 * DAY)
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-slate-100">
      <header className="pt-safe border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-2 py-2">
          <button className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-slate-100" onClick={onBack} aria-label="Back">
            <Icon name="back" className="h-6 w-6 text-brand-dark" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold leading-tight text-brand-dark">{customer.name}</div>
            <div className="text-sm text-slate-600">{customer.address}</div>
          </div>
        </div>
      </header>
      <div className="px-safe flex-1 space-y-8 overflow-y-auto pb-8 pt-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="text-sm text-slate-600">Last 30 days</div>
          <div className="mt-1 text-xl font-bold tabular-nums">{peso(month.reduce((s, o) => s + o.total, 0))}</div>
          <div className="mt-1 text-sm text-slate-600">{plural(month.length, 'order')}</div>
        </div>
        <section className="space-y-3">
          <SectionHeading>Orders</SectionHeading>
          {list.length === 0 ? (
            <p className="rounded-2xl bg-white p-4 text-slate-600">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
              {list.map((o) => (
                <li key={o.id} className="py-3">
                  <OrderRow order={o} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onEdit} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-soft font-semibold text-brand-dark active:bg-brand-line">
            <Icon name="pencil" className="h-5 w-5" />
            Edit
          </button>
          <button onClick={onDelete} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-red-50 font-semibold text-danger active:bg-red-100">
            <Icon name="trash" className="h-5 w-5" />
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

function OrderRow({ order }: { order: Order }) {
  const p = productOf(order)
  return (
    <Row
      name={`${order.quantity} × ${p.name}`}
      detail={
        <span className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${order.type === 'walk-in' ? 'bg-walkin' : 'bg-delivery'}`} />
          {order.type === 'walk-in' ? 'Walk-in' : 'Delivery'} | by {order.loggedBy}
        </span>
      }
      right={
        <div className="shrink-0 space-y-1 text-right">
          <div className="font-bold leading-snug tabular-nums">{peso(order.total)}</div>
          <div className="text-sm text-slate-600">{shortWhen(order.loggedAt)}</div>
        </div>
      }
    />
  )
}

// ---------- CC: recent customers first, then A to Z under letter headings ----------

function CustomersC({ store, toast }: Props) {
  const [q, setQ] = useState('')
  const { setEditing, nodes } = useCustomerActions(store, toast)
  const searching = q.trim() !== ''

  const recent = store.customers
    .map((c) => ({ c, last: ordersOf(store, c.id)[0] }))
    .filter((x) => x.last && x.last.loggedAt > Date.now() - 7 * DAY)
    .sort((a, b) => b.last!.loggedAt - a.last!.loggedAt)

  const all = store.customers.filter((c) => matches(c, q)).sort(byName)
  const letters: { letter: string; list: Customer[] }[] = []
  for (const c of all) {
    const l = c.name[0].toUpperCase()
    const last = letters[letters.length - 1]
    if (last && last.letter === l) last.list.push(c)
    else letters.push({ letter: l, list: [c] })
  }

  const rowButton = (c: Customer, right?: ReactNode) => (
    <li key={c.id}>
      <button onClick={() => setEditing(c)} className="block w-full py-3 text-left active:bg-brand-soft">
        <Row name={c.name} detail={c.address} right={right} />
      </button>
    </li>
  )

  return (
    <div className="space-y-4">
      <NewButton onClick={() => setEditing('new')} />
      <Search q={q} setQ={setQ} />
      <div className="space-y-8 pt-4">
        {!searching && recent.length > 0 && (
          <section className="space-y-3">
            <SectionHeading>Recent</SectionHeading>
            <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">{recent.map(({ c }) => rowButton(c, <LastOrder store={store} id={c.id} />))}</ul>
          </section>
        )}
        <section className="space-y-3">
          <SectionHeading>{searching ? `${all.length} ${all.length === 1 ? 'match' : 'matches'}` : 'All customers'}</SectionHeading>
          {all.length === 0 ? (
            <NoMatch q={q} />
          ) : (
            <div className="space-y-4">
              {letters.map((g) => (
                <div key={g.letter} className="space-y-2">
                  <div className="flex items-center gap-3">
                    <h3 className="text-sm font-semibold text-slate-600">{g.letter}</h3>
                    <div className="h-px flex-1 bg-slate-300" />
                  </div>
                  <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">{g.list.map((c) => rowButton(c))}</ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      {nodes}
    </div>
  )
}
