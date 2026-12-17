import { useId, useRef, useState } from 'react'
import { dayName } from '../data/day'
import { MAX_TITLE_LETTERS, missingFromExpense, titlesToOffer, useLogExpense, usePastTitles } from '../data/expenses'
import { parsePeso, peso } from '../data/money'
import { useToday } from '../data/sales'
import { Chip } from '../ui/Chip'
import { fieldClass, PesoField, SaveButton, useSave } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/**
 * The Log expense sheet: variant EC on the prototype branch (ticket #18). "What was it for?" with the titles used
 * before as chips, and the amount. The button names what is missing, then the amount to log.
 * The Expense goes under `day`, the day of the Log book page (#97, variant C). The sheet names that day and has no day
 * field, so staff never choose one.
 */
export function LogExpenseSheet({
  staffId,
  day,
  onClose,
  onLogged,
}: {
  staffId: string
  day: string
  onClose: () => void
  onLogged: (amountCentavos: number) => void
}) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const titleId = useId()
  const amountRef = useRef<HTMLInputElement>(null)
  const offered = titlesToOffer(usePastTitles(), title)
  const today = useToday()
  const draft = { title, amountCentavos: parsePeso(amount), day }
  const missing = missingFromExpense(draft)
  const logExpense = useLogExpense(staffId)
  const { saving, failed, run } = useSave(() => logExpense(draft), onLogged)
  return (
    <Sheet
      title="Log expense"
      note={`For ${dayName(day, today)}`}
      onClose={onClose}
      footer={<SaveButton label={missing ?? `Log expense | ${peso(draft.amountCentavos!)}`} disabled={missing !== null || saving} onClick={run} />}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor={titleId} className="font-semibold text-slate-600">
              What was it for?
            </label>
            <input
              id={titleId}
              value={title}
              autoFocus
              maxLength={MAX_TITLE_LETTERS}
              enterKeyHint="next"
              placeholder="For example: Electricity"
              onChange={(e) => setTitle([...e.target.value].slice(0, MAX_TITLE_LETTERS).join(''))}
              className={`${fieldClass} h-12`}
            />
          </div>
          {offered.length > 0 && (
            <div role="group" aria-label="Used before" className="flex flex-col gap-2">
              <p className="text-sm text-slate-600" aria-hidden>
                Used before
              </p>
              <div className="flex flex-wrap gap-2">
                {offered.map((t) => (
                  <Chip
                    key={t}
                    onClick={() => {
                      setTitle(t)
                      amountRef.current?.focus()
                    }}
                  >
                    {t}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>
        <PesoField label="Amount" value={amount} onChange={setAmount} inputRef={amountRef} />
        <p className="text-sm text-slate-600">An expense cannot change after you log it. To fix one, delete it and log it again.</p>
        {failed && <Notice tone="problem">The expense did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}
