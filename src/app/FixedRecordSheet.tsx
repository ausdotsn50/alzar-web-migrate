import { useState } from 'react'
import { peso } from '../data/money'
import { useSave } from '../ui/Form'
import { Icon } from '../ui/Icon'
import { Question } from '../ui/Question'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

const CANNOT_CHANGE = {
  order: 'An order cannot change. To fix it, delete it and log it again.',
  expense: 'An expense cannot change. To fix it, delete it and log it again.',
  'delivery count': 'A delivery count cannot change. To fix it, delete it and log it again.',
  utang: 'An utang cannot change. To fix it, delete it and log it again.',
  payment: 'A payment cannot change. To fix it, delete it and log it again.',
  'write-off': 'A write-off cannot change. To fix it, delete it and log it again.',
}

/**
 * The sheet of a record that cannot change after staff log it: an Order, an Expense, a Delivery count, a delivery
 * Utang, an Utang payment, or a Write-off. It shows the details its row leaves out and "Delete <kind>", which asks first. After the Delete, onDeleted
 * closes the sheet, the question with it.
 */
export function FixedRecordSheet({
  kind,
  title,
  amountCentavos,
  details,
  effect,
  onDelete,
  onClose,
  onDeleted,
}: {
  kind: keyof typeof CANNOT_CHANGE
  title: string
  amountCentavos: number
  /** The rows of the sheet: a term and its value. */
  details: [string, string][]
  /** What the Delete does to the figures, after the name and amount in the question, if the approved words say it. */
  effect?: string
  onDelete: () => Promise<void>
  onClose: () => void
  onDeleted: () => void
}) {
  const [asking, setAsking] = useState(false)
  const { saving, failed, run } = useSave(onDelete, onDeleted)
  return (
    <Sheet
      title={title}
      detail={peso(amountCentavos)}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <p className="text-sm text-slate-600">{CANNOT_CHANGE[kind]}</p>
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 font-bold text-red-800 active:bg-red-100"
          >
            <Icon name="trash" className="h-5 w-5" />
            Delete {kind}
          </button>
        </div>
      }
    >
      <dl className="divide-y divide-slate-200 border-y border-slate-200">
        {details.map(([term, value]) => (
          <div key={term} className="flex gap-3 py-3">
            <dt className="w-24 shrink-0 text-sm text-slate-600">{term}</dt>
            <dd className="min-w-0 flex-1 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {asking && (
        <Question
          title={`Delete this ${kind}?`}
          note="You can restore it for 30 days, from More, then Deleted items."
          confirmLabel={`Delete ${kind}`}
          busy={saving}
          onCancel={() => setAsking(false)}
          onConfirm={run}
        >
          <p>
            {title}, {peso(amountCentavos)}.{effect && ` ${effect}`}
          </p>
          {failed && <Notice tone="problem">The {kind} did not delete on this phone. Try again.</Notice>}
        </Question>
      )}
    </Sheet>
  )
}
