import { useState } from 'react'
import { parsePesoOrZero, peso, pesoField } from '../data/money'
import { isValidDeliveryFee, useSetDeliveryFee, type DeliveryFee } from '../data/station'
import { lastChangedSentence } from '../data/when'
import { PesoField, SaveButton, useSave } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/** The Delivery fee sheet from More. A new fee applies only to Delivery counts logged after it (#98). ₱0 is a valid fee. */
export function DeliveryFeeSheet({ fee, staffId, onClose, onSaved }: { fee: DeliveryFee; staffId: string; onClose: () => void; onSaved: (centavos: number) => void }) {
  const [text, setText] = useState(pesoField(fee.centavos))
  const centavos = parsePesoOrZero(text)
  const setDeliveryFee = useSetDeliveryFee(staffId)
  const { saving, failed, run } = useSave(async () => {
    await setDeliveryFee(centavos!)
    return centavos!
  }, onSaved)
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
        <PesoField
          label="Fee for each unit of a delivery count"
          value={text}
          onChange={setText}
          hint={valid && !same ? `Delivery counts logged before now keep ${peso(fee.centavos)}. New delivery counts use ${peso(centavos)} for each unit.` : undefined}
        />
        {failed && <Notice tone="problem">The fee did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}
