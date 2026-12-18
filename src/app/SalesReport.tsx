import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useDeliveryCountsOfDays } from '../data/deliveries'
import { useExpensesOfDays } from '../data/expenses'
import { peso, signedPeso } from '../data/money'
import { dayText, LONGEST_RANGE_DAYS, RANGES, rangeOf, rangeText, salesReport, type DayRange, type RangeKey } from '../data/report'
import { useOrdersBetween, useToday } from '../data/sales'
import { canShareFile, downloadFile, shareFile } from '../backend/saveFile'
import { useSwitch } from '../data/switch'
import { addDays, daysRange } from '../data/when'
import { Chip, ChipRow } from '../ui/Chip'
import { Icon } from '../ui/Icon'
import { fieldClass } from '../ui/Form'
import { AmountRow, EmptyNote, ItemList } from '../ui/List'
import { Page } from '../ui/Page'
import { Notice } from '../ui/Screen'
import { SectionHeading } from '../ui/Section'
import { Fading, Spinner } from '../ui/Spinner'
import { SwitchTools } from './SwitchTools'
import { TypeTile } from './TypeTile'

/**
 * The Sales report page: the prototype's Sales report (tickets #14 and #18, item 14). It opens on This month and works
 * offline from the Orders, Delivery counts, and Expenses on the phone, deleted ones left out. It shows no sync line (ticket #18).
 *
 * A new range changes the page in one step, its name included, once its rows load (#120). If that takes more than about
 * 1 second, the new name shows with a spinner, and the figures fade until then. The chips and the dates change at once.
 */
export function SalesReport({ onBack }: { onBack: () => void }) {
  const today = useToday()
  const [key, setKey] = useState<RangeKey>('month')
  const [custom, setCustom] = useState<DayRange>(() => ({ from: addDays(today, -6), to: today }))
  // The range asked for with the chips and the dates. The page shows it once its rows are ready.
  const { from, to } = rangeOf(key, today, custom)
  const { start, end } = daysRange(from, to)
  const ordersOfRange = useOrdersBetween(start, end)
  const expensesOfRange = useExpensesOfDays(from, to)
  const countsOfRange = useDeliveryCountsOfDays(from, to)
  const askedOrders = ordersOfRange.rows
  const askedExpenses = expensesOfRange.rows
  const askedCounts = countsOfRange.rows
  // Until all three load, they can still hold the old range, so the page and Export wait for them. After an error the
  // page stops waiting, but Export stays off, so a file never misses rows.
  const all = [ordersOfRange, expensesOfRange, countsOfRange]
  const askedPage = useMemo(
    () => ({ range: { from, to }, orders: askedOrders, expenses: askedExpenses, counts: askedCounts, report: salesReport({ from, to }, askedOrders, askedExpenses, askedCounts) }),
    [from, to, askedOrders, askedExpenses, askedCounts],
  )
  const page = useSwitch(`${from}/${to}`, all.every((r) => r.answered), askedPage)
  const { range, orders, expenses, counts, report } = page.value
  const ready = page.ready && all.every((r) => r.ready)
  const chips = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [barHeight, setBarHeight] = useState(0)
  useEffect(() => {
    const el = bar.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setBarHeight(el.offsetHeight))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  // SheetJS is large, so the export loads in its own file when the page opens, not with the app. The tap must start
  // the download at once, without waiting, or an iPhone may block it.
  const [exporter, setExporter] = useState<typeof import('../data/export') | 'failed' | null>(null)
  useEffect(() => {
    import('../data/export').then(setExporter, () => setExporter('failed'))
  }, [])
  const [saved, setSaved] = useState<File | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  // A saved file belongs to its range. A new range needs a new export.
  useEffect(() => {
    setSaved(null)
    setProblem(null)
  }, [from, to])
  const exportReport = () => {
    if (!exporter || exporter === 'failed' || !ready) return
    try {
      const file = exporter.workbookFile(exporter.exportWorkbook(report, orders, expenses, counts), exporter.exportFileName(range))
      downloadFile(file)
      setSaved(file)
      setProblem(null)
    } catch {
      setSaved(null)
      setProblem('The file did not save. Try again.')
    }
  }
  const share = (file: File) => {
    setProblem(null)
    shareFile(file).catch(() => setProblem('The share sheet did not open. Try again.'))
  }

  // This month sits off the right edge on a small phone. Scroll the chosen chip into view.
  useEffect(() => {
    chips.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [key])

  return (
    <Page
      title="Sales report"
      subtitle={
        <span className="flex items-center gap-2">
          {rangeText(page.late ? { from, to } : range)}
          {page.late && <Spinner label="Loading the range" />}
        </span>
      }
      onBack={onBack}
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <ChipRow rowRef={chips} label="Range">
            {RANGES.map((r) => (
              <Chip key={r.key} pressed={key === r.key} onClick={() => setKey(r.key)}>
                {r.label}
              </Chip>
            ))}
          </ChipRow>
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
          <SwitchTools lastSwitchMs={page.lastSwitchMs} />
          <Fading late={page.late} className="flex flex-col gap-2">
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
              <TypeTile type="delivery" total={report.delivered} />
            </div>
          </Fading>
        </div>

        <Fading late={page.late} className="flex flex-col gap-8">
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
        </Fading>
      </div>

      {/* A space as tall as the export bar keeps By day clear of it, whatever the bar shows. */}
      <div style={{ height: barHeight }} />
      {/* The export bar sits on top of the tab bar, which stays in view under pages from More. */}
      <div ref={bar} className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+65px)] border-t border-slate-200 bg-white">
        <div className="px-safe flex flex-col gap-2 py-3">
          {exporter === 'failed' && <Notice tone="problem">The export did not load. Close the Sales report and open it again.</Notice>}
          {problem && <Notice tone="problem">{problem}</Notice>}
          {saved && (
            <div role="status" className="flex flex-col gap-2">
              <p className="text-sm break-words text-slate-700">
                Saved {saved.name}. On Android, open Downloads. On iPhone, open Files, then Downloads.
              </p>
              {canShareFile(saved) && (
                <button type="button" onClick={() => share(saved)} className="min-h-11 self-start text-sm font-semibold text-brand underline">
                  Not there? Share the file instead
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={exportReport}
            disabled={!exporter || exporter === 'failed' || !ready}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-600"
          >
            <Icon name="download" className="h-5 w-5" />
            Export to Excel file
          </button>
        </div>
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
