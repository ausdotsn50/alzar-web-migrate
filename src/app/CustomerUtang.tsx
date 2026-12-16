import { useState } from 'react'
import { dayLabel } from '../data/day'
import { peso, signedPeso } from '../data/money'
import { useOrder, useToday } from '../data/sales'
import type { Customer } from '../data/station'
import { useCustomerUtang, type CustomerBalance, type UtangEntry, type UtangKind } from '../data/utang'
import { AmountRow, EmptyNote, ItemList, WideButton } from '../ui/List'
import { Page } from '../ui/Page'
import { SectionHeading } from '../ui/Section'
import { DeliveryUtangSheet } from './DeliveryUtangSheet'
import { LogDeliveryUtangSheet } from './LogDeliveryUtangSheet'
import { OrderSheet } from './OrderSheet'

/** What an entry shows on the page of a Customer before its day: "Walk-in | Wed, Dec 16", or only the day. */
const KIND_WORDS: Record<UtangKind, string> = { 'walk-in utang': 'Walk-in | ', 'delivery utang': '' }

/** "Last utang: Wed, Dec 16", the newest entry of a Customer in "Who owes". */
const lastText = (e: UtangEntry) => `Last utang: ${dayLabel(e.day)}`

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
 * The page of one Customer: the Balance as the main number, "New delivery utang", then the entries, newest first, each
 * with what was left after it. A delivery Utang from this page has this Customer and goes under today (#100). A tap on
 * an entry opens its sheet, with Delete. It works offline. `onDone` shows a message, such as after a Delete.
 */
export function CustomerPage({ customer, staffId, onBack, onDone }: { customer: Customer; staffId: string; onBack: () => void; onDone: (message: string) => void }) {
  const { balanceCentavos, entries } = useCustomerUtang(customer.id)
  const today = useToday()
  const [openId, setOpenId] = useState<string | null>(null)
  const [loggingUtang, setLoggingUtang] = useState(false)
  const open = entries.find((e) => e.id === openId)
  const deleted = (headline: string) => {
    setOpenId(null)
    onDone(`Deleted ${headline}`)
  }
  return (
    <Page title={customer.name} subtitle={customer.address || 'No address'} onBack={onBack}>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          <section aria-label="Balance" className="rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
            <p className="text-sm text-white">{balanceCentavos < 0 ? 'Overpaid' : 'Owes'}</p>
            <p className="mt-1 text-4xl font-bold tabular-nums">{peso(Math.abs(balanceCentavos))}</p>
          </section>
          <WideButton onClick={() => setLoggingUtang(true)}>New delivery utang</WideButton>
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
      </div>
      {open?.kind === 'walk-in utang' && <OpenOrder id={open.id} staffId={staffId} onClose={() => setOpenId(null)} onDeleted={deleted} />}
      {open?.kind === 'delivery utang' && <DeliveryUtangSheet id={open.id} staffId={staffId} onClose={() => setOpenId(null)} onDeleted={deleted} />}
      {loggingUtang && (
        <LogDeliveryUtangSheet
          staffId={staffId}
          day={today}
          customer={customer}
          onClose={() => setLoggingUtang(false)}
          onLogged={(total) => {
            setLoggingUtang(false)
            onDone(`Utang logged | ${peso(total)}`)
          }}
        />
      )}
    </Page>
  )
}

/** The sheet of the Order behind a walk-in Utang, once it loads. */
function OpenOrder({ id, staffId, onClose, onDeleted }: { id: string; staffId: string; onClose: () => void; onDeleted: (headline: string) => void }) {
  const order = useOrder(id)
  if (!order) return null
  return <OrderSheet order={order} staffId={staffId} onClose={onClose} onDeleted={onDeleted} />
}
