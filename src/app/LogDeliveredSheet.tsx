import { useEffect, useRef, useState } from 'react'
import { dayName } from '../data/day'
import { deliveredPrice, deliveredTotal, unitsFrom, useLogDeliveryCounts, useProductsByDelivered } from '../data/deliveries'
import { peso } from '../data/money'
import { useToday } from '../data/sales'
import { useDeliveryFee } from '../data/station'
import { SaveButton, useSave } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/**
 * The Delivered sheet (#98, variant C of the prototype): every Product with its own units field and its delivered
 * price, like one line each on the paper. The most delivered Product of the last 30 days is first. It logs one Delivery
 * count for each Product with units, under `day`, the day of the Log book page. Staff never choose a day here.
 * It stays off until the Delivery fee is on the phone, because a price without it would be wrong.
 */
export function LogDeliveredSheet({
  staffId,
  day,
  onClose,
  onLogged,
}: {
  staffId: string
  day: string
  onClose: () => void
  onLogged: (logged: { units: number; centavos: number }) => void
}) {
  const today = useToday()
  const products = useProductsByDelivered(today)
  const fee = useDeliveryFee()
  const [typed, setTyped] = useState<Record<string, number>>({})
  const lines = products.map((product) => ({ product, units: typed[product.id] ?? 0 })).filter((l) => l.units > 0)
  const total = fee ? deliveredTotal(lines, fee.centavos) : null
  const logDeliveryCounts = useLogDeliveryCounts(staffId)
  const { saving, failed, run } = useSave(() => logDeliveryCounts({ day, lines, feeCentavos: fee!.centavos }), onLogged)

  // The rows change order when the counts of the last 30 days load. The cursor goes to the first row after that,
  // until staff type.
  const firstField = useRef<HTMLInputElement>(null)
  const firstId = products[0]?.id
  const started = Object.keys(typed).length > 0
  useEffect(() => {
    if (!started) firstField.current?.focus()
  }, [firstId, started, fee !== null])

  const label = !fee ? 'Waiting for the delivery fee' : !total?.units ? 'Enter the units' : `Log ${total.units} delivered | ${peso(total.centavos)}`
  return (
    <Sheet
      title="Delivered"
      note={`For ${dayName(day, today)} | all units, utang included`}
      onClose={onClose}
      footer={<SaveButton label={label} disabled={!fee || !total?.units || saving} onClick={run} />}
    >
      <div className="flex flex-col gap-4">
        {!fee ? (
          <Notice tone="warning">The delivery fee is not on this phone yet. Connect to the internet, and wait for it to sync.</Notice>
        ) : (
          <ul aria-label="Products" className="divide-y divide-slate-200">
            {products.map((p, i) => (
              <li key={p.id}>
                <label className="flex items-center gap-6 py-3">
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="leading-snug font-semibold break-words">{p.name}</span>{' '}
                    <span className="text-sm text-slate-600 tabular-nums">{peso(deliveredPrice(p, fee.centavos))} each</span>
                  </span>
                  <input
                    ref={i === 0 ? firstField : undefined}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    enterKeyHint={i === products.length - 1 ? 'done' : 'next'}
                    placeholder="0"
                    aria-label={`Units of ${p.name}`}
                    value={typed[p.id] || ''}
                    onChange={(e) => setTyped((t) => ({ ...t, [p.id]: unitsFrom(e.target.value) }))}
                    className="h-14 w-24 shrink-0 rounded-xl border-2 border-brand-line bg-white text-center text-xl font-bold tabular-nums outline-none placeholder:text-slate-500 focus:border-brand"
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
        {failed && <Notice tone="problem">The delivered units did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}
