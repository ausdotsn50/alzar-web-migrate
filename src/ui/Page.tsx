import { useEffect, useId, type ReactNode } from 'react'
import { useHoldsUpdateBanner } from './holds'
import { Icon } from './Icon'

/**
 * A full page over a tab, such as the Change log: a white header with Back, the title, and a gray line under it.
 * Back and Escape close it. The tab bar stays in view under it, as in the prototype, and a tap on another tab leaves it.
 */
export function Page({ title, subtitle, onBack, children }: { title: string; subtitle: string; onBack: () => void; children: ReactNode }) {
  const titleId = useId()
  useHoldsUpdateBanner()
  useEffect(() => {
    // The tab behind the page must not scroll while the page is open.
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [onBack])
  return (
    <div role="dialog" aria-labelledby={titleId} className="fixed inset-0 z-30 flex flex-col bg-slate-100">
      <header className="pt-safe border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-2 py-2">
          <button type="button" autoFocus onClick={onBack} aria-label="Back" className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-slate-100">
            <Icon name="back" className="h-6 w-6 text-brand-dark" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-xl leading-tight font-bold break-words text-brand-dark">
              {title}
            </h2>
            <p className="text-sm leading-snug text-slate-600">{subtitle}</p>
          </div>
        </div>
      </header>
      <div className="px-safe flex-1 overflow-y-auto pt-4 pb-[calc(env(safe-area-inset-bottom)+96px)]">{children}</div>
    </div>
  )
}
