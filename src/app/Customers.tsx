import { useState } from 'react'
import { useCustomers, type Customer } from '../data/station'
import { useWhoOwes } from '../data/utang'
import { lastChangedText } from '../data/when'
import { EmptyNote, ItemList, ItemRow, matchesSearch, NewButton, SearchField } from '../ui/List'
import { SectionHeading } from '../ui/Section'
import { useToast } from '../ui/Toast'
import { DeleteItemQuestion } from './DeleteItemQuestion'
import { CustomerSheet } from './CustomerSheet'
import { CustomerPage, WhoOwes } from './CustomerUtang'

/**
 * The Customers tab: variant CA on the prototype branch. A New button and a search above one A to Z list,
 * with an edit icon and a delete icon on each row. Delete is only on the row, not in the edit sheet.
 * "Who owes" comes first (#99, variant C of the prototype). It leaves the screen when nobody owes, and while staff search.
 */
export function Customers({ staffId }: { staffId: string }) {
  const customers = useCustomers()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Customer | null>(null)
  const { show, toast } = useToast()
  const found = customers.filter((c) => matchesSearch(query, c.name, c.address))
  const { owing, totalCentavos } = useWhoOwes()
  const [openId, setOpenId] = useState<string | null>(null)
  // A Customer deleted on this phone leaves the list, and their page closes.
  const open = customers.find((c) => c.id === openId)
  const showOwing = owing.length > 0 && !query.trim()
  return (
    <div className="flex flex-col gap-4">
      {showOwing && (
        <>
          <div className="mb-4">
            <WhoOwes owing={owing} totalCentavos={totalCentavos} onOpen={setOpenId} />
          </div>
          <SectionHeading>All customers</SectionHeading>
        </>
      )}
      <NewButton label="New customer" onClick={() => setEditing('new')} />
      <SearchField label="Search name or address" value={query} onChange={setQuery} />
      {customers.length === 0 ? (
        <EmptyNote>No customers yet. Add one with New customer.</EmptyNote>
      ) : found.length === 0 ? (
        <EmptyNote>No customer matches “{query.trim()}”.</EmptyNote>
      ) : (
        <ItemList label="Customers">
          {found.map((c) => (
            <ItemRow key={c.id} name={c.name} onEdit={() => setEditing(c)} onDelete={() => setDeleting(c)}>
              {c.address ? <span className="leading-snug break-words text-slate-800">{c.address}</span> : <span className="text-slate-600">No address</span>}
              <span className="text-sm text-slate-600">{lastChangedText(c)}</span>
            </ItemRow>
          ))}
        </ItemList>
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
      {deleting && (
        <DeleteItemQuestion
          kind="customer"
          item={deleting}
          staffId={staffId}
          onCancel={() => setDeleting(null)}
          onDeleted={(name) => {
            setDeleting(null)
            show(`Deleted ${name}`)
          }}
        />
      )}
      {open && <CustomerPage customer={open} staffId={staffId} onBack={() => setOpenId(null)} onDeleted={show} />}
      {toast}
    </div>
  )
}
