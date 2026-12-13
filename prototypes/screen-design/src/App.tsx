// PROTOTYPE: three variants of the app frame, Home, and Log order, switchable via ?variant=A|B|C.
import { useEffect, useState } from 'react'
import { useStore } from './data'
import { PrototypeSwitcher } from './PrototypeSwitcher'
import { VariantA } from './variants/VariantA'
import { VariantB } from './variants/VariantB'
import { VariantC } from './variants/VariantC'

const VARIANTS = [
  { key: 'A', name: 'Tabs and form' },
  { key: 'B', name: 'Register' },
  { key: 'C', name: 'List with steps' },
]

const readVariant = () => new URLSearchParams(location.search).get('variant')?.toUpperCase() ?? 'A'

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
