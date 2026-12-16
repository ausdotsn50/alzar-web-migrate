import { useId, useState } from 'react'
import { CUSTOMER_NAME_MAX, missingFromCustomer, useSaveCustomer, type Customer } from '../data/station'
import { lastChangedSentence } from '../data/when'
import { fieldClass, SaveButton, useSave } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/**
 * The New customer sheet (no customer) or the Edit customer sheet. Variant CA on the prototype branch.
 * Only the name is needed. The address is optional, because the paper often has none (#96). Two Customers can share
 * a name, so the sheet points at an address to tell them apart. That note never stops a save.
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
  const saveCustomer = useSaveCustomer(staffId)
  const { saving, failed, run } = useSave(
    () => saveCustomer({ id: customer?.id, name, address }),
    (saved) => onSaved(saved.name),
  )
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
      note={customer && lastChangedSentence(customer)}
      onClose={onClose}
      footer={<SaveButton label={missing ?? (customer ? 'Save changes' : 'Add customer')} disabled={missing !== null || unchanged || saving} onClick={run} />}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={nameId} className="font-semibold text-slate-600">
            Name
          </label>
          <input id={nameId} value={name} autoFocus={!customer} maxLength={CUSTOMER_NAME_MAX} onChange={(e) => setName(e.target.value)} className={`${fieldClass} h-12`} />
          {twin && <p className="text-sm break-words text-slate-600">Another customer has this name{twin.address && ` (${twin.address})`}. An address tells them apart.</p>}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={addressId} className="font-semibold text-slate-600">
            Address <span className="font-normal">(optional)</span>
          </label>
          <textarea
            id={addressId}
            rows={2}
            maxLength={120}
            value={address}
            placeholder="For example: Purok 4, house with the blue gate"
            onChange={(e) => setAddress(e.target.value.replace(/\n/g, ' '))}
            className={`${fieldClass} resize-none py-3 leading-snug`}
          />
        </div>
        {failed && <Notice tone="problem">The customer did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}
