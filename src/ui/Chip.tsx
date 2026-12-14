import type { ReactNode } from 'react'

/**
 * A small rounded button: a filter that stays pressed (pressed given), or a choice such as a title used before.
 * 14 px semibold words, 36 px tall: the size the owner approved for chips in ticket #18, under the 44 px of other buttons.
 */
export function Chip({ pressed, onClick, children }: { pressed?: boolean; onClick: () => void; children: ReactNode }) {
  const look = pressed ? 'bg-brand-dark text-white' : pressed === false ? 'bg-white text-slate-700 ring-1 ring-slate-200' : 'bg-white text-brand-dark ring-1 ring-brand-line active:bg-brand-soft'
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={`h-9 shrink-0 rounded-full px-3 text-sm font-semibold whitespace-nowrap ${look}`}>
      {children}
    </button>
  )
}
