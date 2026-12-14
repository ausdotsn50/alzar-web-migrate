import type { ReactNode } from 'react'

/**
 * A small rounded button: a filter that stays pressed (pressed given), or a choice such as a title used before.
 * The words are 12 px semibold, the Small role, and the tap target is 44 px tall.
 */
export function Chip({ pressed, onClick, children }: { pressed?: boolean; onClick: () => void; children: ReactNode }) {
  const look = pressed ? 'bg-brand-dark text-white' : pressed === false ? 'bg-white text-slate-700 ring-1 ring-slate-200' : 'bg-white text-brand-dark ring-1 ring-brand-line active:bg-brand-soft'
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={`h-11 rounded-full px-4 text-xs font-semibold ${look}`}>
      {children}
    </button>
  )
}
