import { useEffect, useRef, useState } from 'react'
import { CUSTOMER_NAME_MAX, useCustomers, useSaveCustomer } from '../data/station'
import { Icon } from '../ui/Icon'
import { EmptyNote, matchesSearch, SearchField } from '../ui/List'
import { Notice } from '../ui/Screen'

/**
 * The Customer part of the Log order sheet and the Delivery utang sheet. It shows the chosen Customer or "No customer", and a button that opens
 * a search over the saved Customers by name or address. A tap on a Customer chooses it and closes the search.
 * If no saved name matches the typed name, whatever its capital letters, the search offers to add it as a new Customer
 * with no address, and then chooses it (#96). It saves on the phone, so it works offline. A Customer is optional,
 * unless `required` gives the words to show before one is chosen, such as "Who did not pay?" for a delivery Utang
 * (#100). Then the search has no "No customer".
 */
export function CustomerChoice({
  staffId,
  customerId,
  required,
  onChange,
}: {
  staffId: string
  customerId: string | null
  required?: string
  onChange: (id: string | null) => void
}) {
  const customers = useCustomers()
  const saveCustomer = useSaveCustomer(staffId)
  const [picking, setPicking] = useState(false)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [addFailed, setAddFailed] = useState(false)
  const chosen = customers.find((c) => c.id === customerId) ?? null
  // If the chosen Customer leaves the list, for example after a Delete, the Order no longer has it. A Customer just
  // added from the search is not in the list yet, so only a Customer that the list has shown can leave it.
  const seen = useRef<string | null>(null)
  useEffect(() => {
    if (chosen) seen.current = chosen.id
    else if (customerId && seen.current === customerId) {
      seen.current = null
      onChange(null)
    }
  }, [chosen, customerId, onChange])
  const found = customers.filter((c) => matchesSearch(query, c.name, c.address))
  const typed = query.trim()
  const saved = customers.some((c) => c.name.trim().toLowerCase() === typed.toLowerCase())
  // The same limit as the name field of the Customer sheet.
  const canAdd = typed !== '' && typed.length <= CUSTOMER_NAME_MAX && !saved

  const choose = (id: string | null) => {
    onChange(id)
    setPicking(false)
    setQuery('')
    setAddFailed(false)
  }

  const addTyped = async () => {
    setAdding(true)
    setAddFailed(false)
    try {
      const { id } = await saveCustomer({ name: typed, address: '' })
      choose(id)
    } catch {
      setAddFailed(true)
    } finally {
      setAdding(false)
    }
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
                  <span className="text-sm break-words text-slate-600">{c.address || 'No address'}</span>
                </button>
              </li>
            ))}
            {canAdd && (
              <li>
                <button
                  type="button"
                  disabled={adding}
                  onClick={addTyped}
                  className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left font-semibold text-brand active:bg-brand-soft disabled:opacity-50"
                >
                  <Icon name="plus" className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 break-words">Add “{typed}” as a new customer</span>
                </button>
              </li>
            )}
          </ul>
          {customers.length === 0 && !typed && <EmptyNote>No customers yet. Type a name to add one.</EmptyNote>}
          {/* Only a name longer than the Customer sheet takes gets here with nothing to show. */}
          {typed && found.length === 0 && !canAdd && <EmptyNote>No customer matches “{typed}”.</EmptyNote>}
          {addFailed && <Notice tone="problem">The customer did not save on this phone. Try again.</Notice>}
        </div>
      ) : (
        <div className="flex items-center gap-6 rounded-xl bg-slate-100 px-3 py-2">
          <div className="flex min-h-10 min-w-0 flex-1 flex-col justify-center gap-1">
            {chosen ? (
              <>
                <span className="font-semibold leading-snug break-words">{chosen.name}</span>
                <span className="text-sm break-words text-slate-600">{chosen.address || 'No address'}</span>
              </>
            ) : (
              <span className="text-slate-600">{required ?? 'No customer'}</span>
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
