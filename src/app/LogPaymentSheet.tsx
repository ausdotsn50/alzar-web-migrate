import { useState } from 'react'
import { dayName } from '../data/day'
import { parsePeso, peso, pesoField } from '../data/money'
import { useToday } from '../data/sales'
import { missingFromPayment, useCustomersWhoOwe, useLogUtangMoney } from '../data/utang'
import { Chip } from '../ui/Chip'
import { PesoField, SaveButton, useSave } from '../ui/Form'
import { EmptyNote } from '../ui/List'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/**
 * The Utang payment sheet (#101, variant C of the prototype): who paid and the amount paid, any amount up to the
 * Balance. One tap fills in the full Balance. Above it, the button says "They owe only ₱60.00" and stays off. It logs
 * one Utang payment under `day`. From the Log book, that is the day of the page, and staff choose from the customers who
 * owe. From the page of a Customer, the Customer is fixed and the day is today. Staff never choose a day here.
 */
export function LogPaymentSheet({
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
  onLogged: (centavos: number) => void
}) {
  const today = useToday()
  const owing = useCustomersWhoOwe()
  const [customerId, setCustomerId] = useState<string | null>(customer?.id ?? null)
  const [amount, setAmount] = useState('')
  const who = owing.find((o) => o.customerId === customerId)
  const balance = who?.balanceCentavos ?? 0
  const centavos = parsePeso(amount)
  const missing = missingFromPayment({ customerId, centavos, balanceCentavos: balance })
  const logPayment = useLogUtangMoney('utang_payments', staffId)
  const { saving, failed, run } = useSave(() => logPayment({ day, customerId: customerId!, centavos: centavos! }), onLogged)

  return (
    <Sheet
      title="Utang payment"
      detail={who ? `${who.name} owes ${peso(balance)}` : customer?.name}
      note={`For ${dayName(day, today)}`}
      onClose={onClose}
      footer={<SaveButton label={missing ?? `Log payment | ${peso(centavos!)}`} disabled={missing !== null || saving} onClick={run} />}
    >
      <div className="flex flex-col gap-6">
        {!customer && <WhoPaid owing={owing} customerId={customerId} onChange={setCustomerId} />}
        {who && (
          <div className="flex flex-col gap-3">
            <PesoField label="Amount paid" value={amount} onChange={setAmount} />
            <div>
              <Chip onClick={() => setAmount(pesoField(balance))}>Paid all | {peso(balance)}</Chip>
            </div>
          </div>
        )}
        {failed && <Notice tone="problem">The payment did not save on this phone. Try again.</Notice>}
      </div>
    </Sheet>
  )
}

/** "Who paid?": the customers who owe, as one choice, each with what they owe. */
function WhoPaid({ owing, customerId, onChange }: { owing: { customerId: string; name: string; balanceCentavos: number }[]; customerId: string | null; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold text-slate-600">Who paid?</p>
      {owing.length === 0 ? (
        <EmptyNote>Nobody owes anything.</EmptyNote>
      ) : (
        <div role="radiogroup" aria-label="Who paid?" className="divide-y divide-slate-200 overflow-hidden rounded-xl ring-1 ring-slate-200">
          {owing.map((o) => {
            const on = o.customerId === customerId
            return (
              <button
                key={o.customerId}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(o.customerId)}
                className={`flex min-h-12 w-full items-center gap-6 px-3 py-2 text-left ${on ? 'bg-brand-soft' : 'bg-white'}`}
              >
                <span className={`min-w-0 flex-1 leading-snug break-words ${on ? 'font-semibold' : ''}`}>{o.name}</span>{' '}
                <span className="shrink-0 text-sm text-slate-600 tabular-nums">owes {peso(o.balanceCentavos)}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
