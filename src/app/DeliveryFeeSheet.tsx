import { useId, useState } from 'react'
import { parsePesoOrZero, peso, pesoField } from '../data/money'
import { isValidDeliveryFee, useSetDeliveryFee, type DeliveryFee } from '../data/station'
import { lastChangedSentence } from '../data/when'
import { fieldClass, SaveButton, useSave } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/** The Delivery fee sheet from More. A new fee applies only to Orders logged after it. ₱0 is a valid fee. */
export function DeliveryFeeSheet({ fee, staffId, onClose, onSaved }: { fee: DeliveryFee; staffId: string; onClose: () => void; onSaved: (centavos: number) => void }) {
  const [text, setText] = useState(pesoField(fee.centavos))
  const centavos = parsePesoOrZero(text)
  const setDeliveryFee = useSetDeliveryFee(staffId)
  const { saving, failed, run } = useSave(async () => {
    await setDeliveryFee(centavos!)
    return centavos!
  }, onSaved)
  const fieldId = useId()
  const valid = isValidDeliveryFee(centavos)
  const same = valid && centavos === fee.centavos
  return (
    <Sheet
      title="Delivery fee"
      note={lastChangedSentence(fee)}
      onClose={onClose}
      footer={<SaveButton label={!valid ? 'Enter a fee' : same ? 'No change to save' : 'Save delivery fee'} disabled={!valid || same || saving} onClick={run} />}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={fieldId} className="font-semibold text-slate-600">
            Fee for each unit of a delivery order
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-semibold text-slate-600" aria-hidden>
              ₱
            </span>
            <input
              id={fieldId}
              inputMode="decimal"
              value={text}
              onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, '').slice(0, 8))}
              className={`${fieldClass} h-12 pl-8 tabular-nums`}
            />
          </div>
          {valid && !same && (
            <p className="text-sm text-slate-600">
              Orders logged before now keep {peso(fee.centavos)}. New delivery orders use {peso(centavos)} for each unit.
            </p>
          )}
        </div>
        {failed && <Notice tone="problem">The fee did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}
