import { useState } from 'react'
import { useCustomers, type Customer } from '../data/station'
import { lastChangedText } from '../data/when'
import { EmptyNote, ItemList, ItemRow, matchesSearch, NewButton, SearchField } from '../ui/List'
import { useToast } from '../ui/Toast'
import { DeleteItemQuestion } from './DeleteItemQuestion'
import { CustomerSheet } from './CustomerSheet'

/**
 * The Customers tab: variant CA on the prototype branch. A New button and a search above one A to Z list,
 * with an edit icon and a delete icon on each row. Delete is only on the row, not in the edit sheet.
 */
export function Customers({ staffId }: { staffId: string }) {
  const customers = useCustomers()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Customer | null>(null)
  const { show, toast } = useToast()
  const found = customers.filter((c) => matchesSearch(query, c.name, c.address))
  return (
    <div className="flex flex-col gap-4">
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
      {toast}
    </div>
  )
}
