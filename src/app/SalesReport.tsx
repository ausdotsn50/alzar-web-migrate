import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useExpensesBetween } from '../data/expenses'
import { peso, signedPeso } from '../data/money'
import { addDays, dayText, LONGEST_RANGE_DAYS, RANGES, rangeOf, rangeText, salesReport, type DayRange, type RangeKey } from '../data/report'
import { useOrdersBetween, useToday } from '../data/sales'
import { daysRange } from '../data/when'
import { Chip } from '../ui/Chip'
import { fieldClass } from '../ui/Form'
import { AmountRow, EmptyNote, ItemList } from '../ui/List'
import { Page } from '../ui/Page'
import { SectionHeading } from '../ui/Section'
import { TypeTile } from './TypeTile'

/**
 * The Sales report page: the prototype's Sales report (tickets #14 and #18, item 14). It opens on This month and works
 * offline from the Orders and Expenses on the phone, deleted ones left out. It shows no sync line (ticket #18).
 */
export function SalesReport({ onBack }: { onBack: () => void }) {
  const today = useToday()
  const [key, setKey] = useState<RangeKey>('month')
  const [custom, setCustom] = useState<DayRange>(() => ({ from: addDays(today, -6), to: today }))
  const { from, to } = rangeOf(key, today, custom)
  const range = { from, to }
  const { start, end } = daysRange(from, to)
  const orders = useOrdersBetween(start, end)
  const expenses = useExpensesBetween(start, end)
  const report = useMemo(() => salesReport({ from, to }, orders, expenses), [from, to, orders, expenses])
  const chips = useRef<HTMLDivElement>(null)

  // This month sits off the right edge on a small phone. Scroll the chosen chip into view.
  useEffect(() => {
    chips.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [key])

  return (
    <Page title="Sales report" subtitle={rangeText(range)} onBack={onBack}>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <div ref={chips} role="group" aria-label="Range" className="-mx-4 flex gap-2 overflow-x-auto px-4">
            {RANGES.map((r) => (
              <Chip key={r.key} pressed={key === r.key} onClick={() => setKey(r.key)}>
                {r.label}
              </Chip>
            ))}
          </div>
          {key === 'custom' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <DateField label="From" value={custom.from} max={today} onChange={(day) => setCustom((c) => ({ ...c, from: day }))} />
                <DateField label="To" value={custom.to} max={today} onChange={(day) => setCustom((c) => ({ ...c, to: day }))} />
              </div>
              {from !== (custom.from <= custom.to ? custom.from : custom.to) && from !== today && (
                <p className="text-sm text-slate-600">
                  A range covers {LONGEST_RANGE_DAYS} days at most, so it starts on {rangeText({ from, to: from })}.
                </p>
              )}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <section aria-label="Net income" className="rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
              <p className="text-sm text-white">Net income</p>
              <p className="mt-1 text-4xl font-bold tabular-nums">{signedPeso(report.netCentavos)}</p>
              <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/30 pt-4">
                <div>
                  <p className="text-sm text-white">Revenue</p>
                  <p className="text-xl font-bold tabular-nums">{peso(report.revenueCentavos)}</p>
                </div>
                <div>
                  <p className="text-sm text-white">Expenses</p>
                  <p className="text-xl font-bold tabular-nums">{peso(report.expensesCentavos)}</p>
                </div>
              </div>
            </section>
            <div className="grid grid-cols-2 gap-2">
              <TypeTile type="walk-in" total={report.walkIn} />
              <TypeTile type="delivery" total={report.delivery} />
            </div>
          </div>
        </div>

        <section aria-labelledby="report-by-product" className="flex flex-col gap-3">
          <SectionHeading id="report-by-product">By product</SectionHeading>
          {report.byProduct.length === 0 ? (
            <EmptyNote>Nothing sold in this range.</EmptyNote>
          ) : (
            <ItemList label="By product">
              {report.byProduct.map((r) => (
                <AmountRow key={r.productId} headline={r.name} detail={`${r.units} sold`} amount={peso(r.centavos)} />
              ))}
            </ItemList>
          )}
        </section>

        <section aria-labelledby="report-by-day" className="flex flex-col gap-3">
          <SectionHeading id="report-by-day">By day</SectionHeading>
          <ItemList label="By day">
            {report.byDay.map((d) => (
              <li key={d.day} className="flex flex-col gap-1 py-3">
                <div className="flex items-baseline gap-6">
                  <span className="min-w-0 flex-1 leading-snug font-semibold">{dayText(d.day)}</span>
                  <span className={`shrink-0 font-bold tabular-nums ${d.netCentavos < 0 ? 'text-red-700' : ''}`}>{signedPeso(d.netCentavos)}</span>
                </div>
                {/* The gray line runs under the amount too, so it fits on one line at 360 px. */}
                <span className="text-sm text-slate-600 tabular-nums">
                  Rev: {peso(d.revenueCentavos)} | Exp: {peso(d.expensesCentavos)}
                </span>
              </li>
            ))}
          </ItemList>
        </section>
      </div>
    </Page>
  )
}

/**
 * A date field of the Custom range. A date after today becomes today: a range cannot end after today. A cleared field
 * keeps its date, because a range needs both ends.
 */
function DateField({ label, value, max, onChange }: { label: string; value: string; max: string; onChange: (day: string) => void }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-slate-600">
        {label}
      </label>
      <input
        id={id}
        type="date"
        max={max}
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value <= max ? e.target.value : max)}
        className={`${fieldClass} h-12 min-w-0 px-2`}
      />
    </div>
  )
}
