import { useCallback, useId, useState } from 'react'
import { peso } from '../data/money'
import { missingFromOrder, useLogOrder, walkInPrice, type Product } from '../data/station'
import { Icon } from '../ui/Icon'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'
import { CustomerChoice } from './CustomerChoice'

const QUICK_QUANTITIES = [1, 2, 3, 5, 10]

/**
 * The Log order sheet for one Product (variant C of the prototype for #99). It logs only Walk-in orders, at the base
 * price. A Walk-in order can have a Customer if staff choose one. Then a choice between Paid and Utang shows. It starts
 * at Paid, and goes back to Paid when the order has no Customer again, because Utang needs one.
 */
export function LogOrder({ product, staffId, onClose, onLogged }: { product: Product; staffId: string; onClose: () => void; onLogged: (totalCentavos: number, utang: boolean) => void }) {
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [utang, setUtang] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const logOrder = useLogOrder(staffId)
  const missing = missingFromOrder({ customerId, quantity, utang })
  const total = walkInPrice({ product, quantity }).totalCentavos
  const chooseCustomer = useCallback((id: string | null) => {
    setCustomerId(id)
    if (!id) setUtang(false)
  }, [])

  return (
    <Sheet
      title={product.name}
      detail={`${peso(product.base_price_centavos)} each`}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={missing !== null || saving}
          onClick={async () => {
            setSaving(true)
            setFailed(false)
            try {
              onLogged(await logOrder({ product, customerId, quantity, utang }), utang)
            } catch {
              setFailed(true)
            } finally {
              setSaving(false)
            }
          }}
          className="flex min-h-14 w-full items-center justify-between gap-4 rounded-xl bg-brand px-4 text-xl font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-600"
        >
          {missing ?? (
            <>
              <span>{utang ? 'Log as utang' : 'Log walk-in'}</span>{' '}
              <span className="tabular-nums">{peso(total)}</span>
            </>
          )}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <Stepper value={quantity} onChange={setQuantity} />
        <div role="group" aria-label="Quick quantity" className="flex gap-2">
          {QUICK_QUANTITIES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={quantity === n}
              onClick={() => setQuantity(n)}
              className={`h-12 flex-1 rounded-xl font-semibold tabular-nums ${quantity === n ? 'bg-brand-soft text-brand-dark ring-2 ring-brand' : 'bg-slate-100 text-slate-700'}`}
            >
              {n}
            </button>
          ))}
        </div>
        <CustomerChoice staffId={staffId} customerId={customerId} onChange={chooseCustomer} />
        {customerId && <PaidOrUtang utang={utang} onChange={setUtang} />}
        {failed && <Notice tone="problem">The order did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}

/** Paid or Utang, as two halves of one control. It shows only once the order has a Customer, because Utang needs one. */
function PaidOrUtang({ utang, onChange }: { utang: boolean; onChange: (utang: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label="Paid or utang" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200 p-1">
      {[false, true].map((u) => (
        <button
          key={String(u)}
          type="button"
          role="radio"
          aria-checked={utang === u}
          onClick={() => onChange(u)}
          className={`h-11 rounded-lg font-semibold ${utang === u ? 'bg-white text-brand-dark shadow-sm' : 'text-slate-700'}`}
        >
          {u ? 'Utang' : 'Paid'}
        </button>
      ))}
    </div>
  )
}

/** A visible Quantity label over minus, the quantity, and plus. The quantity is a whole number. Minus stops at 1. */
function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const inputId = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="font-semibold text-slate-600">
        Quantity
      </label>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="One less"
          disabled={value <= 1}
          onClick={() => onChange(Math.max(1, value - 1))}
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-2 border-brand-line text-brand active:bg-brand-soft disabled:border-slate-300 disabled:text-slate-500"
        >
          <Icon name="minus" className="h-7 w-7" />
        </button>
        <input
          id={inputId}
          inputMode="numeric"
          pattern="[0-9]*"
          value={value || ''}
          onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 4)))}
          className="h-16 w-full min-w-0 rounded-xl border-2 border-brand-line bg-white text-center text-4xl font-bold tabular-nums outline-none focus:border-brand"
        />
        <button
          type="button"
          aria-label="One more"
          onClick={() => onChange(value + 1)}
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-brand text-white active:bg-brand-dark"
        >
          <Icon name="plus" className="h-7 w-7" />
        </button>
      </div>
    </div>
  )
}
