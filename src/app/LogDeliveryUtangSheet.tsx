import { useId, useState } from 'react'
import { dayName } from '../data/day'
import { deliveredPrice, unitsFrom, useProductsByDelivered } from '../data/deliveries'
import { peso } from '../data/money'
import { useToday } from '../data/sales'
import { useDeliveryFee, type Product } from '../data/station'
import { missingFromDeliveryUtang, useLogDeliveryUtang } from '../data/utang'
import { SaveButton, useSave } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'
import { CustomerChoice } from './CustomerChoice'

/**
 * The Delivery utang sheet (#100, variant C of the prototype): who did not pay, the units not paid, and the Product,
 * at its delivered price. The most delivered Product of the last 30 days is chosen already. It logs one delivery Utang
 * under `day`. From the Log book, that is the day of the page, and staff choose the Customer, or add a new one from the
 * search. From the page of a Customer, the Customer is fixed and the day is today. Staff never choose a day here.
 * It stays off until the Delivery fee is on the phone, because a price without it would be wrong.
 */
export function LogDeliveryUtangSheet({
  staffId,
  day,
  customer,
  onClose,
  onLogged,
}: {
  staffId: string
  day: string
  /** The Customer of the page that opened the sheet, if any. */
  customer?: { id: string; name: string }
  onClose: () => void
  onLogged: (totalCentavos: number) => void
}) {
  const today = useToday()
  const products = useProductsByDelivered(today)
  const fee = useDeliveryFee()
  const [customerId, setCustomerId] = useState<string | null>(customer?.id ?? null)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [units, setUnits] = useState(0)
  // Until staff choose one, the most delivered Product. It follows the order when the counts of the last 30 days load.
  const product = products.find((p) => p.id === (chosenId ?? products[0]?.id)) ?? null
  const draft = { day, customerId, product, units }
  const missing = missingFromDeliveryUtang(draft)
  const total = fee && product ? deliveredPrice(product, fee.centavos) * units : 0
  const logUtang = useLogDeliveryUtang(staffId)
  const { saving, failed, run } = useSave(() => logUtang({ ...draft, feeCentavos: fee!.centavos }), onLogged)

  const label = !fee ? 'Waiting for the delivery fee' : (missing ?? `Log utang | ${peso(total)}`)
  return (
    <Sheet
      title="Delivery utang"
      detail={customer?.name}
      note={`For ${dayName(day, today)} | already in the delivered units`}
      onClose={onClose}
      footer={<SaveButton label={label} disabled={!fee || missing !== null || saving} onClick={run} />}
    >
      <div className="flex flex-col gap-6">
        {!fee ? (
          <Notice tone="warning">The delivery fee is not on this phone yet. Connect to the internet, and wait for it to sync.</Notice>
        ) : (
          <>
            {!customer && <CustomerChoice staffId={staffId} customerId={customerId} required="Who did not pay?" onChange={setCustomerId} />}
            <UnitsField units={units} onChange={setUnits} autoFocus={!!customer} />
            <ProductChoice products={products} chosenId={product?.id ?? null} feeCentavos={fee.centavos} onChange={setChosenId} />
          </>
        )}
        {failed && <Notice tone="problem">The utang did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}

/** "Units not paid", one large field for whole numbers. */
function UnitsField({ units, onChange, autoFocus }: { units: number; onChange: (units: number) => void; autoFocus: boolean }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold text-slate-600">
        Units not paid
      </label>
      <input
        id={id}
        inputMode="numeric"
        pattern="[0-9]*"
        autoFocus={autoFocus}
        value={units || ''}
        onChange={(e) => onChange(unitsFrom(e.target.value))}
        className="h-16 w-full rounded-xl border-2 border-brand-line bg-white text-center text-4xl font-bold tabular-nums outline-none focus:border-brand"
      />
    </div>
  )
}

/** The Products as one choice, each at its delivered price: the base price plus the Delivery fee. */
function ProductChoice({ products, chosenId, feeCentavos, onChange }: { products: Product[]; chosenId: string | null; feeCentavos: number; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold text-slate-600">Product</p>
      <div role="radiogroup" aria-label="Product" className="divide-y divide-slate-200 overflow-hidden rounded-xl ring-1 ring-slate-200">
        {products.map((p) => {
          const on = p.id === chosenId
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(p.id)}
              className={`flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left ${on ? 'bg-brand-soft' : 'bg-white'}`}
            >
              <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-brand' : 'border-slate-400'}`}>
                {on && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
              </span>
              <span className={`min-w-0 flex-1 leading-snug break-words ${on ? 'font-semibold' : ''}`}>{p.name}</span>{' '}
              <span className="shrink-0 pl-3 text-sm text-slate-600 tabular-nums">{peso(deliveredPrice(p, feeCentavos))}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
