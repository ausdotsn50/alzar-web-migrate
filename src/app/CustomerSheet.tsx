import { useId, useState } from 'react'
import { missingFromCustomer, useSaveCustomer, type Customer } from '../data/station'
import { lastChangedText } from '../data/when'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

const fieldClass = 'w-full rounded-xl border-2 border-brand-line bg-white px-3 outline-none focus:border-brand'

/**
 * The New customer sheet (no customer) or the Edit customer sheet. Variant CA on the prototype branch.
 * Both fields are needed. Two Customers can share a name, so the sheet points at the address to tell them apart.
 * Delete is not here: it lives only on the row's trash icon (#29).
 */
export function CustomerSheet({
  customer,
  customers,
  staffId,
  onClose,
  onSaved,
}: {
  customer?: Customer
  /** The saved Customers, to spot a shared name. */
  customers: Customer[]
  staffId: string
  onClose: () => void
  onSaved: (name: string) => void
}) {
  const [name, setName] = useState(customer?.name ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const save = useSaveCustomer(staffId)
  const nameId = useId()
  const addressId = useId()
  const missing = missingFromCustomer({ name, address })
  // Saving with nothing changed would write a false "last changed by".
  const unchanged = customer !== undefined && name.trim() === customer.name && address.trim() === customer.address
  const typed = name.trim().toLowerCase()
  const twin = typed ? customers.find((c) => c.id !== customer?.id && c.name.trim().toLowerCase() === typed) : undefined

  return (
    <Sheet
      title={customer ? 'Edit customer' : 'New customer'}
      note={customer && capitalize(lastChangedText(customer.last_changed_by_name, customer.last_changed_at))}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={missing !== null || unchanged || saving}
          onClick={async () => {
            setSaving(true)
            setFailed(false)
            try {
              onSaved(await save({ id: customer?.id, name, address }))
            } catch {
              setFailed(true)
            } finally {
              setSaving(false)
            }
          }}
          className="min-h-14 w-full rounded-xl bg-brand px-4 text-xl font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-600"
        >
          {missing ?? (customer ? 'Save changes' : 'Add customer')}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={nameId} className="font-semibold text-slate-600">
            Name
          </label>
          <input id={nameId} value={name} autoFocus={!customer} maxLength={60} onChange={(e) => setName(e.target.value)} className={`${fieldClass} h-12`} />
          {twin && <p className="text-sm break-words text-slate-600">Another customer has this name ({twin.address}). The address tells them apart.</p>}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={addressId} className="font-semibold text-slate-600">
            Address
          </label>
          <textarea
            id={addressId}
            rows={2}
            maxLength={120}
            value={address}
            placeholder="For example: Purok 4, house with the blue gate"
            onChange={(e) => setAddress(e.target.value.replace(/\n/g, ' '))}
            className={`${fieldClass} resize-none py-3 leading-snug placeholder:text-slate-500`}
          />
        </div>
        {failed && <Notice tone="problem">The customer did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
