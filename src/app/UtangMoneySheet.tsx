import { dayName } from '../data/day'
import { useToday } from '../data/sales'
import { useDeleteRecord } from '../data/station'
import { useUtangMoney, type UtangMoneyTable } from '../data/utang'
import { loggedForDayText } from '../data/when'
import { FixedRecordSheet } from './FixedRecordSheet'

const WORDS = {
  utang_payments: { kind: 'payment', title: 'Utang payment' },
  write_offs: { kind: 'write-off', title: 'Write-off' },
} as const

/**
 * One Utang payment or Write-off (#101), once it loads: its Customer, day, and who logged it, with "Delete payment" or
 * "Delete write-off". The question says that the Balance goes up again. Staff can Delete it on any day. `onDeleted`
 * gets the word for it, "payment" or "write-off".
 */
export function UtangMoneySheet({
  table,
  id,
  staffId,
  onClose,
  onDeleted,
}: {
  table: UtangMoneyTable
  id: string
  staffId: string
  onClose: () => void
  onDeleted: (kind: string) => void
}) {
  const entry = useUtangMoney(table, id)
  const today = useToday()
  const deleteEntry = useDeleteRecord(table, staffId)
  if (!entry) return null
  const { kind, title } = WORDS[table]
  return (
    <FixedRecordSheet
      kind={kind}
      title={title}
      amountCentavos={entry.amount_centavos}
      details={[
        ['Customer', entry.customer_name],
        ['Day', dayName(entry.business_day, today)],
        ['Logged', loggedForDayText(entry.logged_at, entry.logged_by_name, entry.business_day)],
      ]}
      effect="The balance goes up again."
      onDelete={() => deleteEntry(entry.id)}
      onClose={onClose}
      onDeleted={() => onDeleted(kind)}
    />
  )
}
