import { useState } from 'react'
import { peso } from '../data/money'
import { useProducts, type Product } from '../data/station'
import { Icon } from '../ui/Icon'
import { useToast } from '../ui/Toast'
import { LogOrder } from './LogOrder'
import { TodayStrip } from './LogBook'

/**
 * The Walk-in tab: the Today strip, then a tile for each Product, two columns. Icon and name at the top, price at the
 * bottom of every tile. A tap opens the Log order sheet. A tap on the strip opens the Log book at today.
 */
export function WalkIn({ staffId, onOpenLogBook }: { staffId: string; onOpenLogBook: () => void }) {
  const products = useProducts()
  const [ordering, setOrdering] = useState<Product | null>(null)
  const { show, toast } = useToast()
  return (
    <div className="flex flex-col gap-4">
      <TodayStrip onOpen={onOpenLogBook} />
      <div className="grid grid-cols-2 gap-2">
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOrdering(p)}
            className="flex min-h-32 flex-col items-start justify-between gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 active:bg-brand-soft"
          >
            <span className="flex flex-col gap-3">
              <Icon name="bottle" className="h-7 w-7 text-brand" />
              <span className="font-semibold leading-snug break-words">{p.name}</span>
            </span>
            <span className="tabular-nums text-slate-600">{peso(p.base_price_centavos)}</span>
          </button>
        ))}
      </div>
      {ordering && (
        <LogOrder
          product={ordering}
          staffId={staffId}
          onClose={() => setOrdering(null)}
          onLogged={(total, utang) => {
            setOrdering(null)
            show(`${utang ? 'Utang logged' : 'Order logged'} | ${peso(total)}`)
          }}
        />
      )}
      {toast}
    </div>
  )
}
