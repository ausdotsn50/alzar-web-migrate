import { useId, useState } from 'react'
import { peso } from '../data/money'
import { missingFromOrder, orderPrice, useDeliveryFee, useLogOrder, type OrderType, type Product } from '../data/station'
import { Icon } from '../ui/Icon'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'
import { CustomerChoice } from './CustomerChoice'

const QUICK_QUANTITIES = [1, 2, 3, 5, 10]

/**
 * The Log order sheet for one Product. Variant D on the prototype branch.
 * Walk-in or Delivery. A Delivery order needs a saved Customer and adds the Delivery fee to each unit.
 * A Walk-in order can have a Customer if staff choose one.
 */
export function LogOrder({ product, staffId, onClose, onLogged }: { product: Product; staffId: string; onClose: () => void; onLogged: (totalCentavos: number) => void }) {
  const [type, setType] = useState<OrderType>('walk-in')
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const logOrder = useLogOrder(staffId)
  const fee = useDeliveryFee()
  const deliveryFeeCentavos = fee?.centavos ?? 0
  const missing = missingFromOrder({ type, customerId, quantity })
  const total = orderPrice({ product, type, quantity, deliveryFeeCentavos }).totalCentavos

  return (
    <Sheet
      title={product.name}
      detail={
        <>
          {peso(product.base_price_centavos)} each
          {type === 'delivery' && <p className="mt-1 text-base">+ {peso(deliveryFeeCentavos)} delivery fee each</p>}
        </>
      }
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={missing !== null || saving}
          onClick={async () => {
            setSaving(true)
            setFailed(false)
            try {
              onLogged(await logOrder({ product, type, customerId, quantity, deliveryFeeCentavos }))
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
              <span>Log order</span>{' '}
              <span className="tabular-nums">{peso(total)}</span>
            </>
          )}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <TypeSwitch value={type} onChange={setType} deliveryReady={fee !== null} />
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
        <CustomerChoice customerId={customerId} required={type === 'delivery'} onChange={setCustomerId} />
        {failed && <Notice tone="problem">The order did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}

/** Walk-in or Delivery, as two big radio buttons. Delivery waits until the Delivery fee has synced. */
function TypeSwitch({ value, onChange, deliveryReady }: { value: OrderType; onChange: (t: OrderType) => void; deliveryReady: boolean }) {
  const options: { type: OrderType; label: string }[] = [
    { type: 'walk-in', label: 'Walk-in' },
    { type: 'delivery', label: 'Delivery' },
  ]
  return (
    <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-2">
      {options.map((o) => (
        <button
          key={o.type}
          type="button"
          role="radio"
          aria-checked={value === o.type}
          disabled={o.type === 'delivery' && !deliveryReady}
          onClick={() => onChange(o.type)}
          className={`h-12 rounded-xl border-2 font-bold ${value === o.type ? 'border-brand bg-brand text-white' : 'border-slate-300 text-slate-700'} disabled:opacity-50`}
        >
          {o.label}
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
