import { useEffect, useRef, useState } from 'react'
import { useCustomers } from '../data/station'
import { EmptyNote, matchesSearch, SearchField } from '../ui/List'

/**
 * The Customer part of the Log order sheet. It shows the chosen Customer or "No customer", and a button that opens
 * a search over the saved Customers by name or address. A tap on a Customer chooses it and closes the search.
 * `required` is true for a Delivery order, which needs a saved Customer.
 */
export function CustomerChoice({ customerId, required, onChange }: { customerId: string | null; required: boolean; onChange: (id: string | null) => void }) {
  const customers = useCustomers()
  const [picking, setPicking] = useState(false)
  const [query, setQuery] = useState('')
  const chosen = customers.find((c) => c.id === customerId) ?? null
  // If the chosen Customer leaves the list, for example after a Delete, the Order no longer has it.
  const seen = useRef(false)
  useEffect(() => {
    if (chosen) seen.current = true
    else if (customerId && seen.current) {
      seen.current = false
      onChange(null)
    }
  }, [chosen, customerId, onChange])
  const found = customers.filter((c) => matchesSearch(query, c.name, c.address))

  const choose = (id: string | null) => {
    onChange(id)
    setPicking(false)
    setQuery('')
  }

  return (
    <section aria-label="Customer" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold text-slate-600">Customer</h3>
        {!required && <span className="text-sm text-slate-600">Optional</span>}
      </div>
      {picking ? (
        <div className="flex flex-col gap-2">
          <SearchField label="Search name or address" value={query} onChange={setQuery} autoFocus />
          <ul className="divide-y divide-slate-200 rounded-xl ring-1 ring-slate-200">
            {!required && chosen && (
              <li>
                <button type="button" onClick={() => choose(null)} className="flex min-h-14 w-full items-center px-3 py-2 text-left text-slate-600 active:bg-brand-soft">
                  No customer
                </button>
              </li>
            )}
            {found.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => choose(c.id)}
                  className={`flex min-h-14 w-full flex-col justify-center gap-1 px-3 py-2 text-left active:bg-brand-soft ${c.id === customerId ? 'bg-brand-soft' : ''}`}
                >
                  <span className="font-semibold leading-snug break-words">{c.name}</span>
                  <span className="text-sm break-words text-slate-600">{c.address}</span>
                </button>
              </li>
            ))}
          </ul>
          {customers.length === 0 ? (
            <EmptyNote>No customers yet. Add one on the Customers tab.</EmptyNote>
          ) : (
            found.length === 0 && <EmptyNote>No customer matches “{query.trim()}”.</EmptyNote>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-6 rounded-xl bg-slate-100 px-3 py-2">
          <div className="flex min-h-10 min-w-0 flex-1 flex-col justify-center gap-1">
            {chosen ? (
              <>
                <span className="font-semibold leading-snug break-words">{chosen.name}</span>
                <span className="text-sm break-words text-slate-600">{chosen.address}</span>
              </>
            ) : (
              <span className="text-slate-600">{required ? 'Needed for a delivery' : 'No customer'}</span>
            )}
          </div>
          <button
            type="button"
            aria-label={chosen ? 'Change customer' : 'Choose customer'}
            onClick={() => setPicking(true)}
            className="h-11 shrink-0 rounded-lg px-3 font-semibold text-brand active:bg-brand-soft"
          >
            {chosen ? 'Change' : 'Choose'}
          </button>
        </div>
      )}
    </section>
  )
}
