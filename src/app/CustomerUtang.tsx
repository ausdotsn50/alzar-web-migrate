import { useState } from 'react'
import { peso, signedPeso } from '../data/money'
import { useOrder, useToday } from '../data/sales'
import type { Customer } from '../data/station'
import { useCustomerUtang, useLogUtangMoney, type CustomerBalance, type UtangEntry, type UtangKind } from '../data/utang'
import { dayLabel } from '../data/when'
import { useSave } from '../ui/Form'
import { AmountRow, EmptyNote, ItemList, NewButton, WideButton } from '../ui/List'
import { Page } from '../ui/Page'
import { Question } from '../ui/Question'
import { Notice } from '../ui/Screen'
import { SectionHeading } from '../ui/Section'
import { DeliveryUtangSheet } from './DeliveryUtangSheet'
import { LogDeliveryUtangSheet } from './LogDeliveryUtangSheet'
import { LogPaymentSheet } from './LogPaymentSheet'
import { OrderSheet } from './OrderSheet'
import { UtangMoneySheet } from './UtangMoneySheet'

/** What an entry shows on the page of a Customer before its day: "Walk-in | Wed, Dec 16", or only the day. */
const KIND_WORDS: Record<UtangKind, string> = { 'walk-in utang': 'Walk-in | ', 'delivery utang': '', payment: '', 'write-off': '' }

/** "Last utang: Wed, Dec 16", "Last paid: …", or "Written off: …", the newest entry of a Customer in "Who owes". */
const LAST_WORDS: Record<UtangKind, string> = { 'walk-in utang': 'Last utang', 'delivery utang': 'Last utang', payment: 'Last paid', 'write-off': 'Written off' }
const lastText = (e: UtangEntry) => `${LAST_WORDS[e.kind]}: ${dayLabel(e.day)}`

/**
 * "Who owes", at the top of the Customers tab (#99, variant C of the prototype): the total, then each Customer with a
 * Balance that is not zero, the largest first, with their last entry and its day. A tap opens the page of that Customer.
 */
export function WhoOwes({ owing, totalCentavos, onOpen }: { owing: CustomerBalance[]; totalCentavos: number; onOpen: (customerId: string) => void }) {
  return (
    <section aria-labelledby="who-owes" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-6">
        <SectionHeading id="who-owes">Who owes</SectionHeading>
        <span className="text-sm text-slate-600">
          Total <span className="text-base font-bold text-slate-900 tabular-nums">{signedPeso(totalCentavos)}</span>
        </span>
      </div>
      <ItemList label="Who owes">
        {owing.map((b) => (
          <AmountRow key={b.customerId} headline={b.name} detail={lastText(b.last)} amount={signedPeso(b.balanceCentavos)} onOpen={() => onOpen(b.customerId)} />
        ))}
      </ItemList>
    </section>
  )
}

/**
 * The page of one Customer: the Balance as the main number, "Log payment" while they owe, "New delivery utang", then the
 * entries, newest first, each with what was left after it, and "Write off the balance" while they owe. A Customer who
 * paid too much shows as "Overpaid". An entry from this page has this Customer and goes under today (#100, #101). A
 * Write-off saves the Balance that the page shows. A tap on an entry opens its sheet, with Delete. It works offline.
 * `onDone` shows a message, such as after a Delete.
 */
export function CustomerPage({ customer, staffId, onBack, onDone }: { customer: Customer; staffId: string; onBack: () => void; onDone: (message: string) => void }) {
  const { balanceCentavos, entries } = useCustomerUtang(customer.id)
  const today = useToday()
  const [openId, setOpenId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'utang' | 'payment' | 'write-off' | null>(null)
  const open = entries.find((e) => e.id === openId)
  const deleted = (headline: string) => {
    setOpenId(null)
    onDone(`Deleted ${headline}`)
  }
  const done = (message: string) => {
    setSheet(null)
    onDone(message)
  }
  const owes = balanceCentavos > 0
  return (
    <Page title={customer.name} subtitle={customer.address || 'No address'} onBack={onBack}>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          <section aria-label="Balance" className="rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
            <p className="text-sm text-white">{balanceCentavos < 0 ? 'Overpaid' : 'Owes'}</p>
            <p className="mt-1 text-4xl font-bold tabular-nums">{peso(Math.abs(balanceCentavos))}</p>
          </section>
          <div className="flex flex-col gap-2">
            {owes && <NewButton label="Log payment" onClick={() => setSheet('payment')} />}
            <WideButton onClick={() => setSheet('utang')}>New delivery utang</WideButton>
          </div>
        </div>
        <section aria-labelledby="entries" className="flex flex-col gap-3">
          <SectionHeading id="entries">Utang and payments</SectionHeading>
          {entries.length === 0 ? (
            <EmptyNote>No utang yet.</EmptyNote>
          ) : (
            <ItemList label="Utang and payments">
              {entries.map((e) => (
                <AmountRow
                  key={e.id}
                  headline={e.headline}
                  detail={`${KIND_WORDS[e.kind]}${dayLabel(e.day)}`}
                  amount={e.changeCentavos > 0 ? `+${peso(e.changeCentavos)}` : signedPeso(e.changeCentavos)}
                  meta={`${signedPeso(e.leftCentavos)} left`}
                  onOpen={() => setOpenId(e.id)}
                />
              ))}
            </ItemList>
          )}
        </section>
        {owes && (
          <button type="button" onClick={() => setSheet('write-off')} className="min-h-11 self-center px-4 text-sm font-semibold text-slate-600 underline">
            Will not pay? Write off the balance
          </button>
        )}
      </div>
      {open?.kind === 'walk-in utang' && <OpenOrder id={open.id} staffId={staffId} onClose={() => setOpenId(null)} onDeleted={deleted} />}
      {open?.kind === 'delivery utang' && <DeliveryUtangSheet id={open.id} staffId={staffId} onClose={() => setOpenId(null)} onDeleted={deleted} />}
      {open?.kind === 'payment' && <UtangMoneySheet table="utang_payments" id={open.id} staffId={staffId} onClose={() => setOpenId(null)} onDeleted={deleted} />}
      {open?.kind === 'write-off' && <UtangMoneySheet table="write_offs" id={open.id} staffId={staffId} onClose={() => setOpenId(null)} onDeleted={deleted} />}
      {sheet === 'utang' && (
        <LogDeliveryUtangSheet
          staffId={staffId}
          day={today}
          customer={customer}
          onClose={() => setSheet(null)}
          onLogged={(total) => done(`Utang logged | ${peso(total)}`)}
        />
      )}
      {sheet === 'payment' && (
        <LogPaymentSheet staffId={staffId} day={today} customer={customer} onClose={() => setSheet(null)} onLogged={(paid) => done(`Payment logged | ${peso(paid)}`)} />
      )}
      {sheet === 'write-off' && (
        <WriteOffQuestion
          staffId={staffId}
          day={today}
          customer={customer}
          balanceCentavos={balanceCentavos}
          onCancel={() => setSheet(null)}
          onDone={(amount) => done(`Wrote off ${peso(amount)}`)}
        />
      )}
    </Page>
  )
}

/**
 * The question before a Write-off. It names the Balance that the page shows, and the Write-off saves that amount under
 * today. Revenue and Net income stay the same.
 */
function WriteOffQuestion({
  staffId,
  day,
  customer,
  balanceCentavos,
  onCancel,
  onDone,
}: {
  staffId: string
  day: string
  customer: Customer
  balanceCentavos: number
  onCancel: () => void
  onDone: (centavos: number) => void
}) {
  // The amount stays as the question named it, even if the Balance changes while the question is open.
  const [amount] = useState(balanceCentavos)
  const writeOff = useLogUtangMoney('write_offs', staffId)
  const { saving, failed, run } = useSave(() => writeOff({ day, customerId: customer.id, centavos: amount }), onDone)
  return (
    <Question
      title={`Write off ${peso(amount)}?`}
      note="To bring the balance back, delete the write-off from this page."
      confirmLabel={`Write off ${peso(amount)}`}
      busy={saving}
      onCancel={onCancel}
      onConfirm={run}
    >
      <p>{customer.name} will owe nothing. Revenue and net income stay the same.</p>
      {failed && <Notice tone="problem">The write-off did not save on this phone. Try again.</Notice>}
    </Question>
  )
}

/** The sheet of the Order behind a walk-in Utang, once it loads. */
function OpenOrder({ id, staffId, onClose, onDeleted }: { id: string; staffId: string; onClose: () => void; onDeleted: (headline: string) => void }) {
  const order = useOrder(id)
  if (!order) return null
  return <OrderSheet order={order} staffId={staffId} onClose={onClose} onDeleted={onDeleted} />
}
