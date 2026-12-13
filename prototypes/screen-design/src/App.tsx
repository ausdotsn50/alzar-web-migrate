// PROTOTYPE: variants of the app frame, Home, and Log order, switchable via ?variant=A..E.
import { useEffect, useState } from 'react'
import { useStore } from './data'
import { PrototypeSwitcher } from './PrototypeSwitcher'
import { VariantA } from './variants/VariantA'
import { VariantB } from './variants/VariantB'
import { VariantC } from './variants/VariantC'
import { VariantD } from './variants/VariantD'
import { VariantD1 } from './variants/VariantD1'
import { VariantD2 } from './variants/VariantD2'
import { VariantD3 } from './variants/VariantD3'

// Decided (ticket #18): the owner chose EC. Do expenses get their own tab or share a tab with sales?
// EA own tab, EB shared on Register and Today, EC a Sales | Expenses switch on Today.
// Older keys (A, B, C, D, D1, D2, D3, E, PA, PB, PC, CA, CB, CC, MA, MB, MC) still open by URL.
const VARIANTS = [
  { key: 'EA', name: 'Expenses tab' },
  { key: 'EB', name: 'Register + Today' },
  { key: 'EC', name: 'Sales | Expenses' },
]

const OLD_VARIANTS = [
  { key: 'A', name: 'Tabs and form' },
  { key: 'B', name: 'Register' },
  { key: 'C', name: 'List with steps' },
  { key: 'D', name: 'Register + Today, v3' },
  { key: 'D2', name: 'Register + Today, v2' },
  { key: 'D1', name: 'Register + Today, first' },
  { key: 'E', name: 'Register + summary card' },
]

const readVariant = () => new URLSearchParams(location.search).get('variant')?.toUpperCase() ?? 'EA'

export default function App() {
  const store = useStore()
  const [variant, setVariant] = useState(readVariant)

  useEffect(() => {
    const onPop = () => setVariant(readVariant())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const change = (key: string) => {
    const url = new URL(location.href)
    url.searchParams.set('variant', key)
    history.replaceState(null, '', url)
    setVariant(key)
    window.scrollTo(0, 0)
  }

  return (
    <>
      {variant === 'A' && <VariantA store={store} />}
      {variant === 'B' && <VariantB store={store} />}
      {variant === 'C' && <VariantC store={store} />}
      {variant === 'D' && <VariantD store={store} />}
      {variant.startsWith('E') && variant.length === 2 && <VariantD key={variant} store={store} expenseVariant={variant.slice(1)} />}
      {variant === 'D3' && <VariantD3 store={store} />}
      {variant.startsWith('M') && variant.length === 2 && <VariantD key={variant} store={store} initialTab="more" moreVariant={variant.slice(1)} />}
      {variant.startsWith('C') && variant.length === 2 && <VariantD key={variant} store={store} initialTab="customers" customersVariant={variant.slice(1)} />}
      {variant.startsWith('P') && <VariantD3 key={variant} store={store} productsVariant={variant.slice(1)} initialTab="products" />}
      {variant === 'D1' && <VariantD1 store={store} />}
      {variant === 'D2' && <VariantD2 store={store} />}
      {variant === 'E' && <VariantB store={store} richHeader />}
      <PrototypeSwitcher
        variants={VARIANTS}
        current={variant}
        onChange={change}
        offline={store.offline}
        onToggleOffline={() => store.setOffline(!store.offline)}
      />
    </>
  )
}
