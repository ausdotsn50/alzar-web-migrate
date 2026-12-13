// PROTOTYPE switcher. Not part of the design being judged. Hidden in production builds.
import { useEffect, useState } from 'react'

type Props = {
  variants: { key: string; name: string }[]
  current: string
  onChange: (key: string) => void
  offline: boolean
  onToggleOffline: () => void
}

export function PrototypeSwitcher({ variants, current, onChange, offline, onToggleOffline }: Props) {
  const [hidden, setHidden] = useState(false)
  const i = Math.max(0, variants.findIndex((v) => v.key === current))
  const go = (d: number) => onChange(variants[(i + d + variants.length) % variants.length].key)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!import.meta.env.DEV) return null

  const pos = { bottom: 'calc(env(safe-area-inset-bottom) + 88px)' }

  if (hidden)
    return (
      <button
        onClick={() => setHidden(false)}
        style={pos}
        className="fixed right-2 z-[100] h-9 w-9 rounded-full bg-fuchsia-700 text-sm font-bold text-white shadow-lg ring-2 ring-white"
        aria-label="Show prototype bar"
      >
        {current}
      </button>
    )

  return (
    <div
      style={pos}
      className="fixed left-1/2 z-[100] flex -translate-x-1/2 items-center gap-1 rounded-full bg-fuchsia-800 p-1 text-sm text-white shadow-xl ring-2 ring-white"
    >
      <button className="h-9 w-9 rounded-full hover:bg-white/15" onClick={() => go(-1)} aria-label="Previous variant">
        ◀
      </button>
      <span className="whitespace-nowrap px-1 font-semibold">
        {variants[i].key} · {variants[i].name}
      </span>
      <button className="h-9 w-9 rounded-full hover:bg-white/15" onClick={() => go(1)} aria-label="Next variant">
        ▶
      </button>
      <button
        className={`h-9 rounded-full px-2 text-xs font-semibold ${offline ? 'bg-amber-400 text-black' : 'bg-white/15'}`}
        onClick={onToggleOffline}
      >
        {offline ? 'Offline' : 'Online'}
      </button>
      <button className="h-9 w-7 rounded-full text-white/70" onClick={() => setHidden(true)} aria-label="Hide prototype bar">
        ✕
      </button>
    </div>
  )
}
