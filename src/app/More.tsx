import { useCallback, useEffect, useState } from 'react'
import { useChangeLogReader, type ChangeLine } from '../data/changeLog'
import { peso } from '../data/money'
import { useDeliveryFee } from '../data/station'
import { storedTime, whenText } from '../data/when'
import { MenuGroup, MenuRow } from '../ui/Menu'
import { Page } from '../ui/Page'
import { useToast } from '../ui/Toast'
import { ChangeLog } from './ChangeLog'
import { DeliveryFeeSheet } from './DeliveryFeeSheet'

/**
 * The More tab: variant MA on the prototype branch, a short menu in two groups, Station and Account.
 * Later tickets add Sales report (#35), Deleted items (#33), and the Account group with Change password and
 * Sign out (#38).
 */
export function More({ staffId, online }: { staffId: string; online: boolean }) {
  const fee = useDeliveryFee()
  const [sheet, setSheet] = useState<'fee' | null>(null)
  const [page, setPage] = useState<'log' | null>(null)
  const lastChange = useLastChange(online && page === null)
  const { show, toast } = useToast()
  const closePage = useCallback(() => setPage(null), [])
  return (
    <div className="flex flex-col gap-8">
      <MenuGroup title="Station">
        {fee && <MenuRow icon="truck" name="Delivery fee" detail={`${peso(fee.centavos)} for each unit`} onClick={() => setSheet('fee')} />}
        <MenuRow icon="log" name="Change log" detail={online ? lastChangeText(lastChange) : undefined} onClick={() => setPage('log')} />
      </MenuGroup>
      {page === 'log' && (
        <Page title="Change log" subtitle="Every change, newest first" onBack={closePage}>
          <ChangeLog online={online} />
        </Page>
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

/**
 * The newest Change log line while `active`: undefined until it loads or when it does not, null when the log is empty.
 * It loads again each time it becomes active, so it is new after the Change log page closes.
 */
function useLastChange(active: boolean): ChangeLine | null | undefined {
  const read = useChangeLogReader()
  const [last, setLast] = useState<ChangeLine | null | undefined>(undefined)
  useEffect(() => {
    if (!active) return
    let current = true
    read({ kind: 'all', limit: 1 }).then(
      (rows) => current && setLast(rows[0] ?? null),
      () => current && setLast(undefined),
    )
    return () => {
      current = false
    }
  }, [active, read])
  return last
}

/** "Last: Ben, today at 9:30 AM", or nothing until the newest line loads. */
function lastChangeText(last: ChangeLine | null | undefined): string | undefined {
  if (last === undefined) return undefined
  if (last === null) return 'No changes yet'
  const when = whenText(storedTime(last.changed_at))
  return last.staff_name ? `Last: ${last.staff_name}, ${when}` : `Last: ${when}`
}
