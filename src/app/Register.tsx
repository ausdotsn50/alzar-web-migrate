import { peso } from '../data/money'
import { useProducts } from '../data/station'
import { Icon } from '../ui/Icon'

/** Register: a tile for each Product, two columns. Icon and name at the top, price at the bottom of every tile. */
export function Register() {
  const products = useProducts()
  return (
    <div className="grid grid-cols-2 gap-2">
      {products.map((p) => (
        <button
          key={p.id}
          type="button"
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
  )
}
