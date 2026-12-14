import { useState } from 'react'
import { peso } from '../data/money'
import { useDeliveryFee } from '../data/station'
import { MenuGroup, MenuRow } from '../ui/Menu'
import { useToast } from '../ui/Toast'
import { DeliveryFeeSheet } from './DeliveryFeeSheet'

/**
 * The More tab: variant MA on the prototype branch, a short menu in two groups, Station and Account.
 * Later tickets add Sales report (#35), Change log (#32), Deleted items (#33), and the Account group
 * with Change password and Sign out (#38).
 */
export function More({ staffId }: { staffId: string }) {
  const fee = useDeliveryFee()
  const [sheet, setSheet] = useState<'fee' | null>(null)
  const { show, toast } = useToast()
  return (
    <div className="flex flex-col gap-8">
      {fee && (
        <MenuGroup title="Station">
          <MenuRow icon="truck" name="Delivery fee" detail={`${peso(fee.centavos)} for each unit`} onClick={() => setSheet('fee')} />
        </MenuGroup>
      )}
      {sheet === 'fee' && fee && (
        <DeliveryFeeSheet
          fee={fee}
          staffId={staffId}
          onClose={() => setSheet(null)}
          onSaved={(centavos) => {
            show(`Delivery fee is now ${peso(centavos)}`)
            setSheet(null)
          }}
        />
      )}
      {toast}
    </div>
  )
}
