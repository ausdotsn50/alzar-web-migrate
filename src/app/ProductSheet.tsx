import { useId, useState } from 'react'
import { parsePeso, peso, pesoField } from '../data/money'
import { missingFromProduct, useSaveProduct, type ProductListing } from '../data/station'
import { lastChangedText } from '../data/when'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

const fieldClass = 'h-12 w-full rounded-xl border-2 border-brand-line bg-white px-3 outline-none focus:border-brand'

/**
 * The New product sheet (no product) or the Edit product sheet. Variant PA on the prototype branch.
 * Both fields are needed. Delete is not here: it lives only on the row's trash icon (#29).
 */
export function ProductSheet({ product, staffId, onClose, onSaved }: { product?: ProductListing; staffId: string; onClose: () => void; onSaved: (name: string) => void }) {
  const [name, setName] = useState(product?.name ?? '')
  const [price, setPrice] = useState(product ? pesoField(product.base_price_centavos) : '')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const save = useSaveProduct(staffId)
  const nameId = useId()
  const priceId = useId()
  const priceHintId = useId()
  const basePriceCentavos = parsePeso(price)
  const missing = missingFromProduct({ name, basePriceCentavos })
  // Saving with nothing changed would write a false "last changed by".
  const unchanged = product !== undefined && name.trim() === product.name && basePriceCentavos === product.base_price_centavos

  return (
    <Sheet
      title={product ? 'Edit product' : 'New product'}
      note={product && sentence(lastChangedText(product.last_changed_by_name, product.last_changed_at))}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={missing !== null || unchanged || saving}
          onClick={async () => {
            setSaving(true)
            setFailed(false)
            try {
              onSaved(await save({ id: product?.id, name, basePriceCentavos }))
            } catch {
              setFailed(true)
            } finally {
              setSaving(false)
            }
          }}
          className="min-h-14 w-full rounded-xl bg-brand px-4 text-xl font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-600"
        >
          {missing ?? (product ? 'Save changes' : 'Add product')}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={nameId} className="font-semibold text-slate-600">
            Name
          </label>
          <input
            id={nameId}
            value={name}
            autoFocus={!product}
            maxLength={60}
            placeholder="For example: Round gallon refill"
            onChange={(e) => setName(e.target.value)}
            className={`${fieldClass} placeholder:text-slate-500`}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={priceId} className="font-semibold text-slate-600">
            Price
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-semibold text-slate-600" aria-hidden>
              ₱
            </span>
            <input
              id={priceId}
              inputMode="decimal"
              aria-describedby={priceHintId}
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, '').slice(0, 8))}
              className={`${fieldClass} pl-8 tabular-nums`}
            />
          </div>
          <p id={priceHintId} className="text-sm text-slate-600">
            {priceHint(product, basePriceCentavos)}
          </p>
        </div>
        {failed && <Notice tone="problem">The product did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}

/** What a new price does: Orders already logged keep the price they saved. */
function priceHint(product: ProductListing | undefined, centavos: number | null): string {
  if (!product || centavos === null || centavos === product.base_price_centavos) return 'Each order keeps the price it had when it was logged.'
  return `Orders logged before now keep ${peso(product.base_price_centavos)}. New orders use ${peso(centavos)}.`
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
