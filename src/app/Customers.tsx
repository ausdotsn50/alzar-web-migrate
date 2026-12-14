import { useState } from 'react'
import { useCustomers, type Customer } from '../data/station'
import { lastChangedText } from '../data/when'
import { Icon } from '../ui/Icon'
import { useToast } from '../ui/Toast'
import { CustomerSheet } from './CustomerSheet'

/**
 * The Customers tab: variant CA on the prototype branch. A New button and a search above one A to Z list,
 * with an edit icon on each row. The delete icon comes in #29.
 */
export function Customers({ staffId }: { staffId: string }) {
  const customers = useCustomers()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const { show, toast } = useToast()
  const found = customers.filter((c) => matches(c, query))
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => setEditing('new')}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-bold text-white active:bg-brand-dark"
      >
        <Icon name="plus" className="h-5 w-5" />
        New customer
      </button>
      <Search value={query} onChange={setQuery} />
      {customers.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-slate-600 ring-1 ring-slate-200">No customers yet. Add one with New customer.</p>
      ) : found.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 break-words text-slate-600 ring-1 ring-slate-200">No customer matches “{query.trim()}”.</p>
      ) : (
        <ul aria-label="Customers" className="divide-y divide-slate-200 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-slate-200">
          {found.map((c) => (
            <CustomerRow key={c.id} customer={c} onEdit={() => setEditing(c)} />
          ))}
        </ul>
      )}
      {editing && (
        <CustomerSheet
          customer={editing === 'new' ? undefined : editing}
          customers={customers}
          staffId={staffId}
          onClose={() => setEditing(null)}
          onSaved={(name) => {
            show(`${editing === 'new' ? 'Added' : 'Saved'} ${name}`)
            setEditing(null)
          }}
        />
      )}
      {toast}
    </div>
  )
}

/** A search matches a part of the name or the address, in any case. */
function matches(c: Customer, query: string): boolean {
  const q = query.trim().toLowerCase()
  return `${c.name} ${c.address}`.toLowerCase().includes(q)
}

function Search({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative block">
      <span className="sr-only">Search name or address</span>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-slate-600" />
      <input
        type="search"
        placeholder="Search name or address"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-xl border-2 border-brand-line bg-white pr-3 pl-10 outline-none placeholder:text-slate-500 focus:border-brand"
      />
    </label>
  )
}

/** A bold name, the address, and the last change. A long name or address wraps. A tap on the text or the pencil opens the edit sheet. */
function CustomerRow({ customer: c, onEdit }: { customer: Customer; onEdit: () => void }) {
  return (
    <li className="flex items-center gap-6 py-3">
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        <span className="font-semibold leading-snug break-words">{c.name}</span>
        <span className="leading-snug break-words text-slate-800">{c.address}</span>
        <span className="text-sm text-slate-600">{lastChangedText(c.last_changed_by_name, c.last_changed_at)}</span>
      </button>
      <button type="button" aria-label={`Edit ${c.name}`} onClick={onEdit} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-brand active:bg-brand-soft">
        <Icon name="pencil" className="h-5 w-5" />
      </button>
    </li>
  )
}
