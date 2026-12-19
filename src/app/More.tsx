import { useCallback, useEffect, useState } from 'react'
import type { ChangeLine } from '../data/changeLog'
import { KEPT_DAYS, type DeletedItem } from '../data/deleted'
import { peso } from '../data/money'
import { useServer } from '../data/server'
import { useUpdate } from '../data/update'
import { useDeliveryFee, useStaffName } from '../data/station'
import { storedTime, whenText } from '../data/when'
import { plural } from '../data/words'
import { MenuGroup, MenuRow } from '../ui/Menu'
import { Page } from '../ui/Page'
import { useToast } from '../ui/Toast'
import { ChangePasswordSheet, SignOutSheet } from './AccountSheets'
import { ChangeLog } from './ChangeLog'
import { DeletedItems } from './DeletedItems'
import { DeliveryFeeSheet } from './DeliveryFeeSheet'
import { SalesReport } from './SalesReport'

/** Keeps the space of the gray line of a row until the server answers, also after a failed read, so the rows under it do not move (#122). */
const KEEP_LINE = '\u00a0'

/**
 * The More tab: variant MA on the prototype branch, a short menu in two groups, Station and Account.
 * The Change log and Deleted items rows say something under their name only online, because both read the server.
 */
export function More({ staffId, online }: { staffId: string; online: boolean }) {
  const fee = useDeliveryFee()
  const server = useServer()
  const name = useStaffName(staffId)
  const { version } = useUpdate()
  const [sheet, setSheet] = useState<'fee' | 'password' | 'signout' | null>(null)
  const [page, setPage] = useState<'report' | 'log' | 'deleted' | null>(null)
  // The rows read again each time the tab shows them, so they are new after a page closes.
  const reading = online && page === null
  const lastChange = useServerRead(reading, useCallback(() => server.readChangeLog({ kind: 'all', limit: 1 }).then((rows) => rows[0] ?? null), [server]))
  const deleted = useServerRead(reading, server.readDeleted)
  const { show, toast } = useToast()
  const closePage = useCallback(() => setPage(null), [])
  return (
    <div className="flex flex-col gap-8">
      {/* A page covers the menu. Leaving the menu out keeps screen readers on the page. */}
      {page === null && (
        <>
          <MenuGroup title="Station">
            <MenuRow icon="report" name="Sales report" detail="Revenue, expenses, and net income" onClick={() => setPage('report')} />
            {fee && <MenuRow icon="truck" name="Delivery fee" detail={`${peso(fee.centavos)} for each unit`} onClick={() => setSheet('fee')} />}
            <MenuRow icon="log" name="Change log" detail={online ? (lastChangeText(lastChange) ?? KEEP_LINE) : undefined} onClick={() => setPage('log')} />
            <MenuRow icon="restore" name="Deleted items" detail={online ? (deletedText(deleted) ?? KEEP_LINE) : undefined} onClick={() => setPage('deleted')} />
          </MenuGroup>
          <MenuGroup title="Account">
            <MenuRow icon="key" name="Change password" detail="For your login only" onClick={() => setSheet('password')} />
            <MenuRow icon="person" name="Sign out" detail={name ? `Signed in as ${name}` : undefined} onClick={() => setSheet('signout')} />
          </MenuGroup>
          <p className="text-center text-sm text-slate-600">Version {version}</p>
        </>
      )}
      {page === 'report' && <SalesReport onBack={closePage} />}
      {page === 'log' && (
        <Page title="Change log" subtitle="Every change, newest first" onBack={closePage}>
          <ChangeLog online={online} />
        </Page>
      )}
      {page === 'deleted' && (
        <Page title="Deleted items" subtitle={`Restore within ${KEPT_DAYS} days`} onBack={closePage}>
          <DeletedItems online={online} />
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
      {sheet === 'password' && (
        <ChangePasswordSheet
          name={name}
          online={online}
          onClose={() => setSheet(null)}
          onSaved={() => {
            show('Password changed')
            setSheet(null)
          }}
        />
      )}
      {sheet === 'signout' && <SignOutSheet name={name} online={online} onClose={() => setSheet(null)} />}
      {toast}
    </div>
  )
}

/** The answer of one server read while `active`: undefined until it loads, or when it does not. */
function useServerRead<T>(active: boolean, read: () => Promise<T>): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined)
  useEffect(() => {
    if (!active) return
    let current = true
    read().then(
      (v) => current && setValue(() => v),
      () => current && setValue(undefined),
    )
    return () => {
      current = false
    }
  }, [active, read])
  return value
}

/** "Last: Ben, today at 9:30 AM", or nothing until the newest line loads. */
function lastChangeText(last: ChangeLine | null | undefined): string | undefined {
  if (last === undefined) return undefined
  if (last === null) return 'No changes yet'
  const when = whenText(storedTime(last.changed_at))
  return last.staff_name ? `Last: ${last.staff_name}, ${when}` : `Last: ${when}`
}

/** "3 items | kept 30 days", or nothing until the list loads. */
function deletedText(items: DeletedItem[] | undefined): string | undefined {
  if (items === undefined) return undefined
  return items.length ? `${plural(items.length, 'item')} | kept ${KEPT_DAYS} days` : 'Nothing deleted'
}
