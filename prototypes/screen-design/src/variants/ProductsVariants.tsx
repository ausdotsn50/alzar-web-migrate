// PROTOTYPE: three variants of the Products tab inside the approved D frame, switchable with ?variant=PA|PB|PC.
// Question: how do staff see the price list, add a product, change a price, and delete a product?
// PA (chosen): list with edit and delete icons on each row. Edit opens a sheet. Delete asks first.
// PB: one card per product with today's sales and visible Edit and Delete buttons. Edit opens a full page. New product is the last card.
// PC: compact price list with an Edit mode that turns every row into fields at once.
// All follow docs/design-principles.md. The delete dialog is shared, because the rule it shows is the same.
import { useEffect, useState, type ReactNode } from 'react'
import { peso, whenText, type Product, type ProductDraft, type Store } from '../data'
import { Icon } from '../shared'

type Props = { store: Store; toast: (m: string) => void }

export function ProductsScreen({ variant, ...props }: Props & { variant: string }) {
  if (variant === 'B') return <ProductsB {...props} />
  if (variant === 'C') return <ProductsC {...props} />
  return <ProductsA {...props} />
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function lastChanged(p: Product) {
  return `Changed by ${p.changedBy} ${whenText(p.changedAt)}`
}

function soldToday(store: Store, id: string) {
  const list = store.orders.filter((o) => o.productId === id)
  return { units: list.reduce((s, o) => s + o.quantity, 0), total: list.reduce((s, o) => s + o.total, 0) }
}

/** Parse a price field. Returns 0 when it is not a number above 0. */
const parsePrice = (v: string) => {
  const n = Number(v.replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0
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

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="block text-sm text-slate-600">{hint}</span>}
    </label>
  )
}

const inputClass = 'h-12 w-full rounded-xl border-2 border-brand-line bg-white px-3 outline-none focus:border-brand'

function PriceInput({ value, onChange, autoFocus = false }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-slate-600">₱</span>
      <input
        inputMode="decimal"
        aria-label="Price"
        autoFocus={autoFocus}
        className={`${inputClass} pl-8 tabular-nums`}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, '').slice(0, 8))}
      />
    </div>
  )
}

/** What the new price does. Rule 10 of the data model: past orders keep their price. */
function priceHint(old: Product | undefined, price: number) {
  if (!old || !price || price === old.price) return 'Each order keeps the price it had when staff logged it.'
  return `Orders logged before now keep ${peso(old.price)}. New orders use ${peso(price)}.`
}

/** The form both PA (sheet) and PB (page) use: name, price, and the save button. */
function useProductForm(product: Product | undefined) {
  const [name, setName] = useState(product?.name ?? '')
  const [price, setPrice] = useState(product ? String(product.price) : '')
  const draft: ProductDraft = { id: product?.id, name: name.trim(), price: parsePrice(price) }
  const missing = !draft.name ? 'Enter a name' : !draft.price ? 'Enter a price' : null
  const fields = (
    <div className="space-y-4">
      <Field label="Name">
        <input className={inputClass} value={name} autoFocus={!product} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="For example: Round gallon refill" />
      </Field>
      <Field label="Price" hint={priceHint(product, draft.price)}>
        <PriceInput value={price} onChange={setPrice} />
      </Field>
    </div>
  )
  return { draft, missing, fields }
}

function SaveButton({ missing, isNew, onSave }: { missing: string | null; isNew: boolean; onSave: () => void }) {
  return (
    <button
      disabled={!!missing}
      onClick={onSave}
      className="h-14 w-full rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
    >
      {missing ?? (isNew ? 'Add product' : 'Save changes')}
    </button>
  )
}

/** Asks before a Delete, and says how many orders go with it. */
export function ConfirmDelete({ product, store, onCancel, onDeleted }: { product: Product; store: Store; onCancel: () => void; onDeleted: () => void }) {
  useLockScroll()
  const list = store.allOrders.filter((o) => o.productId === product.id)
  const total = list.reduce((s, o) => s + o.total, 0)
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="pb-safe relative space-y-4 rounded-t-3xl bg-white px-4 pt-6 shadow-2xl">
        <div className="space-y-2">
          <div className="text-xl font-bold leading-tight">Delete {product.name}?</div>
          <p>
            {list.length
              ? `This also deletes its ${plural(list.length, 'order')}, worth ${peso(total)}. ${list.length === 1 ? 'It stops' : 'They stop'} counting in revenue.`
              : 'It has no orders.'}
          </p>
          <p className="text-sm text-slate-600">You can restore it{list.length ? ' and its orders' : ''} for 30 days, from More, then Deleted items.</p>
        </div>
        <div className="space-y-2 pb-4">
          <button
            className="h-14 w-full rounded-xl bg-danger text-lg font-bold text-white active:opacity-90"
            onClick={() => {
              store.deleteProduct(product.id)
              onDeleted()
            }}
          >
            {list.length ? `Delete product and ${plural(list.length, 'order')}` : 'Delete product'}
          </button>
          <button className="h-12 w-full rounded-xl bg-slate-100 font-semibold text-slate-700" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------- PA: list, a tap opens an edit sheet ----------

function ProductsA({ store, toast }: Props) {
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  return (
    <div className="space-y-4">
      <button onClick={() => setEditing('new')} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-bold text-white active:bg-brand-dark">
        <Icon name="plus" className="h-5 w-5" />
        New product
      </button>
      <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
        {store.products.map((p) => (
          <li key={p.id} className="flex items-center gap-2 py-3">
            {/* The name, price, and changed line also open the edit sheet, for a bigger target. */}
            <button onClick={() => setEditing(p)} className="min-w-0 flex-1 space-y-1 text-left">
              <div className="font-semibold leading-snug">{p.name}</div>
              <div className="font-bold tabular-nums">{peso(p.price)}</div>
              <div className="text-sm text-slate-600">{lastChanged(p)}</div>
            </button>
            <div className="-mr-2 flex shrink-0">
              <button className="grid h-11 w-11 place-items-center rounded-full text-brand active:bg-brand-soft" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                <Icon name="pencil" className="h-5 w-5" />
              </button>
              <button className="grid h-11 w-11 place-items-center rounded-full text-slate-500 active:bg-red-50 active:text-danger" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}>
                <Icon name="trash" className="h-5 w-5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editing && (
        <EditSheet
          product={editing === 'new' ? undefined : editing}
          store={store}
          onClose={() => setEditing(null)}
          onDone={(m) => {
            setEditing(null)
            toast(m)
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          product={deleting}
          store={store}
          onCancel={() => setDeleting(null)}
          onDeleted={() => {
            toast(`Deleted ${deleting.name}`)
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

export function EditSheet({ product, store, onClose, onDone }: { product?: Product; store: Store; onClose: () => void; onDone: (m: string) => void }) {
  useLockScroll()
  const { draft, missing, fields } = useProductForm(product)
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="pb-safe relative flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" />
        <div className="flex items-start gap-3 px-4 pb-4 pt-3">
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-bold leading-tight">{product ? 'Edit product' : 'New product'}</div>
            {product && <div className="mt-1 text-sm text-slate-600">{lastChanged(product)}</div>}
          </div>
          <button className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100" onClick={onClose} aria-label="Close">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
          {fields}
          {product && (
            <button className="flex h-12 items-center gap-2 font-semibold text-danger" onClick={() => setConfirming(true)}>
              <Icon name="trash" className="h-5 w-5" />
              Delete this product
            </button>
          )}
        </div>
        <div className="border-t border-slate-100 px-4 py-3">
          <SaveButton
            missing={missing}
            isNew={!product}
            onSave={() => {
              store.saveProduct(draft)
              onDone(`${product ? 'Saved' : 'Added'} ${draft.name} | ${peso(draft.price)}`)
            }}
          />
        </div>
      </div>
      {confirming && product && <ConfirmDelete product={product} store={store} onCancel={() => setConfirming(false)} onDeleted={() => onDone(`Deleted ${product.name}`)} />}
    </div>
  )
}

// ---------- PB: cards with today's sales and visible buttons, edit on a full page ----------

function ProductsB({ store, toast }: Props) {
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  return (
    <>
      <ul className="space-y-2">
        {store.products.map((p) => {
          const sold = soldToday(store, p.id)
          return (
            <li key={p.id} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-semibold leading-snug">{p.name}</div>
                  <div className="text-sm text-slate-600">{sold.units ? `Today: ${sold.units} sold | ${peso(sold.total)}` : 'Not sold yet today'}</div>
                  <div className="text-sm text-slate-600">{lastChanged(p)}</div>
                </div>
                <div className="font-bold leading-snug tabular-nums">{peso(p.price)}</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setEditing(p)} className="h-11 rounded-xl bg-brand-soft font-semibold text-brand-dark active:bg-brand-line">
                  Edit
                </button>
                <button onClick={() => setDeleting(p)} className="h-11 rounded-xl bg-red-50 font-semibold text-danger active:bg-red-100">
                  Delete
                </button>
              </div>
            </li>
          )
        })}
        <li>
          <button
            onClick={() => setEditing('new')}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-line font-bold text-brand-dark active:bg-brand-soft"
          >
            <Icon name="plus" className="h-5 w-5" />
            New product
          </button>
        </li>
      </ul>
      {editing && (
        <EditPage
          product={editing === 'new' ? undefined : editing}
          store={store}
          onClose={() => setEditing(null)}
          onDone={(m) => {
            setEditing(null)
            toast(m)
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          product={deleting}
          store={store}
          onCancel={() => setDeleting(null)}
          onDeleted={() => {
            toast(`Deleted ${deleting.name}`)
            setDeleting(null)
          }}
        />
      )}
    </>
  )
}

function EditPage({ product, store, onClose, onDone }: { product?: Product; store: Store; onClose: () => void; onDone: (m: string) => void }) {
  useLockScroll()
  const { draft, missing, fields } = useProductForm(product)
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-100">
      <header className="pt-safe border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-2 py-2">
          <button className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-slate-100" onClick={onClose} aria-label="Back">
            <Icon name="back" className="h-6 w-6 text-brand-dark" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold leading-tight text-brand-dark">{product ? 'Edit product' : 'New product'}</div>
            {product && <div className="text-sm text-slate-600">{lastChanged(product)}</div>}
          </div>
        </div>
      </header>
      <div className="px-safe flex-1 overflow-y-auto pt-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm">{fields}</div>
      </div>
      <div className="pb-safe px-safe border-t border-slate-200 bg-white pt-3">
        <div className="pb-3">
          <SaveButton
            missing={missing}
            isNew={!product}
            onSave={() => {
              store.saveProduct(draft)
              onDone(`${product ? 'Saved' : 'Added'} ${draft.name} | ${peso(draft.price)}`)
            }}
          />
        </div>
      </div>
    </div>
  )
}

// ---------- PC: compact price list, Edit mode changes every row at once ----------

type Row = { id?: string; key: string; name: string; price: string }

function ProductsC({ store, toast }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const editing = rows !== null

  const start = () => setRows(store.products.map((p) => ({ id: p.id, key: p.id, name: p.name, price: String(p.price) })))
  const update = (key: string, patch: Partial<Row>) => setRows((r) => r!.map((x) => (x.key === key ? { ...x, ...patch } : x)))

  const changed = (rows ?? []).filter((r) => {
    const p = store.products.find((x) => x.id === r.id)
    return !p || p.name !== r.name.trim() || p.price !== parsePrice(r.price)
  })
  const invalid = (rows ?? []).some((r) => !r.name.trim() || !parsePrice(r.price))

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold uppercase tracking-wider text-brand-dark">{plural(store.products.length, 'product')}</h2>
        {!editing && (
          <button onClick={start} className="h-11 rounded-full bg-white px-4 font-semibold text-brand-dark ring-1 ring-slate-200 active:bg-brand-soft">
            Edit prices
          </button>
        )}
      </div>

      {!editing ? (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-4 shadow-sm">
          {store.products.map((p) => (
            <li key={p.id} className="flex items-baseline gap-3 py-3">
              <span className="min-w-0 flex-1 font-semibold leading-snug">{p.name}</span>
              <span className="font-bold tabular-nums">{peso(p.price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <ul className="space-y-2">
            {rows!.map((r) => {
              const p = store.products.find((x) => x.id === r.id)
              return (
                <li key={r.key} className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
                  <textarea
                    aria-label="Name"
                    rows={r.name.length > 26 ? 2 : 1} // fallback where field-sizing is not supported
                    className="field-sizing-content w-full resize-none rounded-xl border-2 border-brand-line bg-white px-3 py-2.5 leading-snug outline-none focus:border-brand"
                    value={r.name}
                    placeholder="Name"
                    onChange={(e) => update(r.key, { name: e.target.value.replace(/\n/g, ' ').slice(0, 60) })}
                  />
                  <div className="flex items-center gap-2">
                    <div className="w-32 shrink-0">
                      <PriceInput value={r.price} onChange={(v) => update(r.key, { price: v })} />
                    </div>
                    <span className="min-w-0 flex-1 text-sm text-slate-600">{p ? lastChanged(p) : 'New product'}</span>
                    <button
                      className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 active:bg-red-50 active:text-danger"
                      aria-label={p ? `Delete ${p.name}` : 'Remove this new row'}
                      onClick={() => (p ? setDeleting(p) : setRows((x) => x!.filter((y) => y.key !== r.key)))}
                    >
                      <Icon name="trash" className="h-5 w-5" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          <button
            onClick={() => setRows((r) => [...r!, { key: `new${Date.now()}`, name: '', price: '' }])}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-line font-semibold text-brand-dark"
          >
            <Icon name="plus" className="h-5 w-5" />
            Add a product
          </button>
          <p className="px-1 text-sm text-slate-600">Each order keeps the price it had when staff logged it. New prices apply to orders logged after you save.</p>
          <div className="h-20" aria-hidden />
          <div className="pb-safe fixed inset-x-0 z-30 border-t border-slate-200 bg-white px-4 py-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 64px)' }}>
            <div className="grid grid-cols-3 gap-2">
              <button className="h-14 rounded-xl bg-slate-100 font-semibold text-slate-700" onClick={() => setRows(null)}>
                Cancel
              </button>
              <button
                disabled={invalid || changed.length === 0}
                className="col-span-2 h-14 rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-500"
                onClick={() => {
                  for (const r of changed) store.saveProduct({ id: r.id, name: r.name.trim(), price: parsePrice(r.price) })
                  toast(`Saved ${plural(changed.length, 'change')}`)
                  setRows(null)
                }}
              >
                {invalid ? 'Fill in every row' : changed.length ? `Save ${plural(changed.length, 'change')}` : 'No changes yet'}
              </button>
            </div>
          </div>
        </>
      )}

      {deleting && (
        <ConfirmDelete
          product={deleting}
          store={store}
          onCancel={() => setDeleting(null)}
          onDeleted={() => {
            toast(`Deleted ${deleting.name}`)
            setRows((r) => r && r.filter((x) => x.id !== deleting.id))
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}
