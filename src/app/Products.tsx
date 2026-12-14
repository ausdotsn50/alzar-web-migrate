import { useState } from 'react'
import { peso } from '../data/money'
import { useProducts, type ProductListing } from '../data/station'
import { lastChangedText } from '../data/when'
import { EmptyNote, ItemList, ItemRow, matchesSearch, NewButton, SearchField } from '../ui/List'
import { useToast } from '../ui/Toast'
import { ProductSheet } from './ProductSheet'

/**
 * The Products tab: variant PA on the prototype branch. A New button and a search above one A to Z list,
 * with an edit icon on each row. The delete icon comes in #29.
 */
export function Products({ staffId }: { staffId: string }) {
  const products = useProducts()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<ProductListing | 'new' | null>(null)
  const { show, toast } = useToast()
  const found = products.filter((p) => matchesSearch(query, p.name))
  return (
    <div className="flex flex-col gap-4">
      <NewButton label="New product" onClick={() => setEditing('new')} />
      <SearchField label="Search products" value={query} onChange={setQuery} />
      {products.length === 0 ? (
        <EmptyNote>No products yet. Add one with New product.</EmptyNote>
      ) : found.length === 0 ? (
        <EmptyNote>No product matches “{query.trim()}”.</EmptyNote>
      ) : (
        <ItemList label="Products">
          {found.map((p) => (
            <ItemRow key={p.id} name={p.name} onEdit={() => setEditing(p)}>
              <span className="text-sm text-slate-600">
                {peso(p.base_price_centavos)}, {lastChangedText(p.last_changed_by_name, p.last_changed_at)}
              </span>
            </ItemRow>
          ))}
        </ItemList>
      )}
      {editing && (
        <ProductSheet
          product={editing === 'new' ? undefined : editing}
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
