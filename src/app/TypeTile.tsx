import { peso } from '../data/money'
import type { TypeTotal } from '../data/sales'
import { typeLabel, type OrderType } from '../data/station'
import { plural } from '../data/words'

export function TypeDot({ type }: { type: OrderType }) {
  return <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${type === 'walk-in' ? 'bg-walkin' : 'bg-delivery'}`} />
}

/** A tile with the type, its total, and its order count, in the same order as the Revenue card. */
export function TypeTile({ type, total }: { type: OrderType; total: TypeTotal }) {
  return (
    <section aria-label={typeLabel(type)} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <TypeDot type={type} />
        {typeLabel(type)}
      </p>
      <p className="mt-1 text-xl font-bold tabular-nums">{peso(total.centavos)}</p>
      <p className="mt-1 text-sm text-slate-600">{plural(total.count, 'order')}</p>
    </section>
  )
}
