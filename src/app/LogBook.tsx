import { useState, type ReactNode } from 'react'
import { dayName, useDay, type DayFigures } from '../data/day'
import { deliveryCountHeadline, type DeliveryCountLine } from '../data/deliveries'
import { peso, signedPeso } from '../data/money'
import { useToday, type OrderLine } from '../data/sales'
import { useDeleteRecord } from '../data/station'
import { useSwitch } from '../data/switch'
import { useNewUtangOfDay, useOldUtangPaidOfDay, type UtangEntry } from '../data/utang'
import { addDays, businessDay, clockTime, hourText, loggedForDayText, storedTime } from '../data/when'
import { plural } from '../data/words'
import { Icon } from '../ui/Icon'
import { AmountRow, EmptyNote, ItemList } from '../ui/List'
import { SectionHeading } from '../ui/Section'
import { Fading, Spinner } from '../ui/Spinner'
import { useToast } from '../ui/Toast'
import { DeliveryUtangSheet } from './DeliveryUtangSheet'
import { FixedRecordSheet } from './FixedRecordSheet'
import { LogDeliveredSheet } from './LogDeliveredSheet'
import { LogDeliveryUtangSheet } from './LogDeliveryUtangSheet'
import { LogExpenseSheet } from './LogExpenseSheet'
import { LogPaymentSheet } from './LogPaymentSheet'
import { OrderSheet, orderHeadline } from './OrderSheet'
import { SwitchTools } from './SwitchTools'
import { TypeDot } from './TypeTile'
import { UtangMoneySheet } from './UtangMoneySheet'

/**
 * The Log book tab (#95, variant C of the prototype): one page for each day, in the order of the paper. It opens on
 * today. If midnight passes while it is open, the page keeps its day, and only the name of the day changes.
 *
 * A tap on an arrow changes the whole page in one step, name included, once the rows of the new day load (#120). If
 * that takes more than about 1 second, the new name shows with a spinner, and the figures and lists fade until then.
 */
export function LogBook({ staffId }: { staffId: string }) {
  const today = useToday()
  // The day asked for with the arrows, and the day the page shows, which follows once its rows are ready.
  const [wanted, setWanted] = useState(today)
  const asked = useDay(wanted)
  const page = useSwitch(wanted, asked.answered, asked)
  const day = page.key
  const { figures, walkIns, deliveries, deliveryCounts, expenses } = page.value
  // The day that the day bar names. Add puts an entry under it.
  const named = page.late ? wanted : day
  const newUtang = useNewUtangOfDay(day)
  const oldUtangPaid = useOldUtangPaidOfDay(day)
  const [openOrderId, setOpenOrderId] = useState<string | null>(null)
  const [openExpenseId, setOpenExpenseId] = useState<string | null>(null)
  const [openCountId, setOpenCountId] = useState<string | null>(null)
  const [openUtangId, setOpenUtangId] = useState<string | null>(null)
  const [openPaid, setOpenPaid] = useState<UtangEntry | null>(null)
  // The day of an open Add sheet, kept from the tap, so a page that changes under the sheet does not move the entry.
  const [addingExpenseFor, setAddingExpenseFor] = useState<string | null>(null)
  const [addingDeliveredFor, setAddingDeliveredFor] = useState<string | null>(null)
  const [addingUtangFor, setAddingUtangFor] = useState<string | null>(null)
  const [addingPaymentFor, setAddingPaymentFor] = useState<string | null>(null)
  const deleteExpense = useDeleteRecord('expenses', staffId)
  const deleteCount = useDeleteRecord('delivery_counts', staffId)
  const { show, toast } = useToast()
  const openOrder = [...deliveries, ...walkIns].find((o) => o.id === openOrderId)
  const openExpense = expenses.find((e) => e.id === openExpenseId)
  const openCount = deliveryCounts.find((c) => c.id === openCountId)
  const isToday = day === today

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <DayBar
          name={dayName(named, today)}
          loading={page.late}
          canGoAfter={wanted < today}
          onBefore={() => setWanted((d) => addDays(d, -1))}
          onAfter={() => setWanted((d) => (d < today ? addDays(d, 1) : d))}
        />
        <SwitchTools lastSwitchMs={page.lastSwitchMs} />
        <Fading late={page.late}>
          <NetIncomeCard label={isToday ? 'Net income today' : 'Net income of the day'} figures={figures} />
        </Fading>
      </div>

      <Fading late={page.late} className="flex flex-col gap-8">
        {/* A Delivery count goes under the day of the page, so Add shows on every day (#98). */}
        <Part
          id="delivered"
          title="Delivered"
          total={peso(figures.delivered.centavos)}
          add={{ label: 'Add delivery count', onClick: () => setAddingDeliveredFor(named) }}
          note="Type the day's total from the paper."
        >
          <DeliveredRows day={day} counts={deliveryCounts} orders={deliveries} onOpenCount={setOpenCountId} onOpenOrder={setOpenOrderId} />
        </Part>

        {/* An Expense goes under the day of the page, so Add shows on every day (#97). */}
        <Part id="expenses" title="Expenses" total={peso(figures.expensesCentavos)} add={{ label: 'Add expense', onClick: () => setAddingExpenseFor(named) }}>
          {expenses.length === 0 ? (
            <EmptyNote>No expenses typed yet.</EmptyNote>
          ) : (
            <ItemList label="Expenses">
              {expenses.map((e) => (
                <AmountRow
                  key={e.id}
                  headline={e.title}
                  detail={e.logged_by_name ? `by ${e.logged_by_name}` : ''}
                  amount={peso(e.amount_centavos)}
                  meta={clockTime(storedTime(e.logged_at))}
                  onOpen={() => setOpenExpenseId(e.id)}
                />
              ))}
            </ItemList>
          )}
        </Part>

        {/* A delivery Utang goes under the day of the page, so Add shows on every day (#100). */}
        <Part
          id="new-utang"
          title="New utang"
          add={{ label: 'Add utang', onClick: () => setAddingUtangFor(named) }}
          note="These units already count in Revenue. Net income stays the same."
        >
          <NewUtangRows entries={newUtang} onOpenOrder={setOpenOrderId} onOpenUtang={setOpenUtangId} />
        </Part>

        {/* An Utang payment goes under the day of the page, so Add shows on every day (#101). Write-offs show here too. */}
        <Part
          id="old-utang-paid"
          title="Old utang paid"
          add={{ label: 'Add payment', onClick: () => setAddingPaymentFor(named) }}
          note="Lowers what the customer owes. Net income stays the same."
        >
          <OldUtangPaidRows entries={oldUtangPaid} onOpen={setOpenPaid} />
        </Part>

        <Part id="walk-ins" title="Walk-in orders" total={peso(figures.walkIn.centavos)}>
          <WalkInsByHour orders={walkIns} onOpen={setOpenOrderId} />
        </Part>
      </Fading>

      {addingDeliveredFor && (
        <LogDeliveredSheet
          staffId={staffId}
          day={addingDeliveredFor}
          onClose={() => setAddingDeliveredFor(null)}
          onLogged={({ units, centavos }) => {
            setAddingDeliveredFor(null)
            show(`${units} delivered | ${peso(centavos)}`)
          }}
        />
      )}
      {addingUtangFor && (
        <LogDeliveryUtangSheet
          staffId={staffId}
          day={addingUtangFor}
          onClose={() => setAddingUtangFor(null)}
          onLogged={(total) => {
            setAddingUtangFor(null)
            show(`Utang logged | ${peso(total)}`)
          }}
        />
      )}
      {addingPaymentFor && (
        <LogPaymentSheet
          staffId={staffId}
          day={addingPaymentFor}
          onClose={() => setAddingPaymentFor(null)}
          onLogged={(paid) => {
            setAddingPaymentFor(null)
            show(`Payment logged | ${peso(paid)}`)
          }}
        />
      )}
      {openPaid && (
        <UtangMoneySheet
          table={openPaid.kind === 'payment' ? 'utang_payments' : 'write_offs'}
          id={openPaid.id}
          staffId={staffId}
          onClose={() => setOpenPaid(null)}
          onDeleted={(kind) => {
            setOpenPaid(null)
            show(`Deleted ${kind}`)
          }}
        />
      )}
      {openUtangId && (
        <DeliveryUtangSheet
          id={openUtangId}
          staffId={staffId}
          onClose={() => setOpenUtangId(null)}
          onDeleted={(headline) => {
            setOpenUtangId(null)
            show(`Deleted ${headline}`)
          }}
        />
      )}
      {openCount && (
        <FixedRecordSheet
          kind="delivery count"
          title={deliveryCountHeadline(openCount)}
          amountCentavos={openCount.total_centavos}
          details={[
            ['Day', dayName(openCount.business_day, today)],
            ['Price', `${peso(openCount.unit_price_centavos)} each + ${peso(openCount.delivery_fee_centavos)} delivery fee`],
            ['Logged', loggedForDayText(openCount.logged_at, openCount.logged_by_name, openCount.business_day)],
          ]}
          effect="It stops counting in Revenue."
          onDelete={() => deleteCount(openCount.id)}
          onClose={() => setOpenCountId(null)}
          onDeleted={() => {
            setOpenCountId(null)
            show(`Deleted ${deliveryCountHeadline(openCount)}`)
          }}
        />
      )}
      {addingExpenseFor && (
        <LogExpenseSheet
          staffId={staffId}
          day={addingExpenseFor}
          onClose={() => setAddingExpenseFor(null)}
          onLogged={(amount) => {
            setAddingExpenseFor(null)
            show(`Expense logged | ${peso(amount)}`)
          }}
        />
      )}
      {openOrder && (
        <OrderSheet
          order={openOrder}
          staffId={staffId}
          onClose={() => setOpenOrderId(null)}
          onDeleted={(headline) => {
            setOpenOrderId(null)
            show(`Deleted ${headline}`)
          }}
        />
      )}
      {openExpense && (
        <FixedRecordSheet
          kind="expense"
          title={openExpense.title}
          amountCentavos={openExpense.amount_centavos}
          details={[
            ['Day', dayName(openExpense.business_day, today)],
            ['Logged', loggedForDayText(openExpense.logged_at, openExpense.logged_by_name, openExpense.business_day)],
          ]}
          onDelete={() => deleteExpense(openExpense.id)}
          onClose={() => setOpenExpenseId(null)}
          onDeleted={() => {
            setOpenExpenseId(null)
            show(`Deleted ${openExpense.title}`)
          }}
        />
      )}
      {toast}
    </div>
  )
}

/** The name of the day between the arrows to the day before and the day after, with a spinner while it loads. */
function DayBar({ name, loading, canGoAfter, onBefore, onAfter }: { name: string; loading: boolean; canGoAfter: boolean; onBefore: () => void; onAfter: () => void }) {
  const arrow = 'grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-brand active:bg-brand-soft disabled:text-slate-300'
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <button type="button" aria-label="Day before" onClick={onBefore} className={arrow}>
        <Icon name="back" />
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
        <h2 className="min-w-0 text-center font-bold text-brand-dark">{name}</h2>
        {loading && <Spinner label="Loading the day" />}
      </div>
      <button type="button" aria-label="Day after" disabled={!canGoAfter} onClick={onAfter} className={arrow}>
        <Icon name="chevron" />
      </button>
    </div>
  )
}

/** Net income as the main number, with Revenue and Expenses under it. */
function NetIncomeCard({ label, figures }: { label: string; figures: DayFigures }) {
  return (
    <section aria-label={label} className="rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
      <p className="text-sm text-white">{label}</p>
      <p className="mt-1 text-4xl font-bold tabular-nums">{signedPeso(figures.netCentavos)}</p>
      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/30 pt-4">
        <div>
          <p className="text-sm text-white">Revenue</p>
          <p className="text-xl font-bold tabular-nums">{peso(figures.revenueCentavos)}</p>
        </div>
        <div>
          <p className="text-sm text-white">Expenses</p>
          <p className="text-xl font-bold tabular-nums">{peso(figures.expensesCentavos)}</p>
        </div>
      </div>
    </section>
  )
}

/**
 * One part of the paper: its name, its total in pesos if it counts in Net income, Add if staff can type into it, and a
 * note under it if the part needs one.
 */
function Part({ id, title, total, add, note, children }: { id: string; title: string; total?: string; add?: { label: string; onClick: () => void }; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center gap-3">
        <div className="min-w-0 flex-1">
          <SectionHeading id={id}>{title}</SectionHeading>
        </div>
        {total && <span className="shrink-0 font-bold tabular-nums">{total}</span>}
        {add && (
          <button type="button" aria-label={add.label} onClick={add.onClick} className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-brand px-3 font-bold text-white active:bg-brand-dark">
            <Icon name="plus" className="h-5 w-5" />
            Add
          </button>
        )}
      </div>
      {children}
      {note && <p className="text-sm text-slate-600">{note}</p>}
    </section>
  )
}

/**
 * The Delivered part: the Delivery counts of the day and its late Delivery orders, newest first. A Delivery count shows
 * its delivered price, and the time only when staff typed it on its own day. A late Delivery order, from an old phone,
 * shows its Customer. A tap opens the sheet of either one, with Delete.
 */
function DeliveredRows({
  day,
  counts,
  orders,
  onOpenCount,
  onOpenOrder,
}: {
  day: string
  counts: DeliveryCountLine[]
  orders: OrderLine[]
  onOpenCount: (id: string) => void
  onOpenOrder: (id: string) => void
}) {
  if (counts.length === 0 && orders.length === 0) return <EmptyNote>No deliveries typed yet.</EmptyNote>
  const entries = [...counts.map((c) => ({ kind: 'count' as const, c })), ...orders.map((o) => ({ kind: 'order' as const, o }))]
  const time = (e: (typeof entries)[number]) => storedTime(e.kind === 'count' ? e.c.logged_at : e.o.logged_at).getTime()
  entries.sort((a, b) => time(b) - time(a))
  return (
    <ItemList label="Delivered">
      {entries.map((e) => {
        if (e.kind === 'order') {
          const o = e.o
          return (
            <AmountRow
              key={o.id}
              headline={orderHeadline(o)}
              detail={o.customer_name ?? 'No customer'}
              amount={peso(o.total_centavos)}
              meta={clockTime(storedTime(o.logged_at))}
              onOpen={() => onOpenOrder(o.id)}
            />
          )
        }
        const c = e.c
        const at = storedTime(c.logged_at)
        return (
          <AmountRow
            key={c.id}
            headline={deliveryCountHeadline(c)}
            detail={`${peso(c.unit_price_centavos + c.delivery_fee_centavos)} each`}
            amount={peso(c.total_centavos)}
            meta={businessDay(at) === day ? clockTime(at) : undefined}
            onOpen={() => onOpenCount(c.id)}
          />
        )
      })}
    </ItemList>
  )
}

/**
 * The New utang part: the Utang of the day, newest first, with the Customer first. A walk-in Utang says so, and a tap
 * opens its Order. A tap on a delivery Utang opens its own sheet. Both have Delete.
 */
function NewUtangRows({ entries, onOpenOrder, onOpenUtang }: { entries: UtangEntry[]; onOpenOrder: (id: string) => void; onOpenUtang: (id: string) => void }) {
  if (entries.length === 0) return <EmptyNote>No new utang.</EmptyNote>
  return (
    <ItemList label="New utang">
      {entries.map((u) => (
        <AmountRow
          key={u.id}
          headline={u.customerName}
          detail={u.kind === 'walk-in utang' ? `${u.headline} | Walk-in` : u.headline}
          amount={peso(u.changeCentavos)}
          onOpen={() => (u.kind === 'walk-in utang' ? onOpenOrder(u.id) : onOpenUtang(u.id))}
        />
      ))}
    </ItemList>
  )
}

/**
 * The Old utang paid part: the Utang payments and Write-offs of the day, newest first, with the Customer first. A tap
 * opens the sheet of either one, with Delete.
 */
function OldUtangPaidRows({ entries, onOpen }: { entries: UtangEntry[]; onOpen: (entry: UtangEntry) => void }) {
  if (entries.length === 0) return <EmptyNote>No payments.</EmptyNote>
  return (
    <ItemList label="Old utang paid">
      {entries.map((e) => (
        <AmountRow key={e.id} headline={e.customerName} detail={e.headline} amount={peso(-e.changeCentavos)} onOpen={() => onOpen(e)} />
      ))}
    </ItemList>
  )
}

/** The Walk-in orders of the day grouped by hour, newest first. A tap opens the sheet, which says who logged it. */
function WalkInsByHour({ orders, onOpen }: { orders: OrderLine[]; onOpen: (id: string) => void }) {
  if (orders.length === 0) return <EmptyNote>No walk-in orders.</EmptyNote>
  const groups: { hour: string; list: OrderLine[] }[] = []
  for (const o of orders) {
    const hour = hourText(storedTime(o.logged_at))
    const last = groups[groups.length - 1]
    if (last?.hour === hour) last.list.push(o)
    else groups.push({ hour, list: [o] })
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.hour} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-600">{g.hour}</h3>
            <div className="h-px flex-1 bg-slate-300" />
          </div>
          <ItemList label={g.hour}>
            {g.list.map((o) => (
              <AmountRow
                key={o.id}
                headline={orderHeadline(o)}
                onOpen={() => onOpen(o.id)}
                amount={peso(o.total_centavos)}
                meta={clockTime(storedTime(o.logged_at))}
                detail={
                  <span className="flex items-start gap-2">
                    <span className="flex h-5 items-center">
                      <TypeDot type={o.type} />
                    </span>
                    <span>{[o.customer_name ?? 'No customer', o.is_utang && 'Utang'].filter(Boolean).join(' | ')}</span>
                  </span>
                }
              />
            ))}
          </ItemList>
        </div>
      ))}
    </div>
  )
}

/** The strip on the Walk-in tab: today's Revenue and order count. A tap opens the Log book at today. */
export function TodayStrip({ onOpen }: { onOpen: () => void }) {
  const { figures } = useDay(useToday())
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 active:bg-brand-soft">
      <span className="text-sm text-slate-600">Today</span>{' '}
      <span className="font-bold text-brand-dark tabular-nums">{peso(figures.revenueCentavos)}</span>{' '}
      <span className="ml-auto text-sm text-slate-600">{plural(figures.orderCount, 'order')}</span>
      <Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-500" />
    </button>
  )
}
