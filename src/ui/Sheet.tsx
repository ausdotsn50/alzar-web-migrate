import { useEffect, useId, type ReactNode } from 'react'
import { Icon } from './Icon'

/**
 * A sheet that slides up from the bottom over a dimmed screen. A tap on the dimmed part or on Close closes it.
 * The title sits at the top at 24 px: the name in bold, the detail under it in regular gray.
 */
export function Sheet({ title, detail, onClose, children, footer }: { title: string; detail: ReactNode; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const titleId = useId()

  useEffect(() => {
    // The page behind the sheet must not scroll while the sheet is open.
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="pb-safe relative flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" aria-hidden />
        <div className="px-safe flex items-start gap-3 pt-3 pb-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-2xl leading-tight font-bold break-words">
              {title}
            </h2>
            <div className="mt-1 text-2xl leading-tight text-slate-600 tabular-nums">{detail}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid h-12 w-12 shrink-0 place-items-center rounded-full bg-slate-100">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className="px-safe flex-1 overflow-y-auto pb-4">{children}</div>
        <div className="px-safe border-t border-slate-200 pt-3 pb-3">{footer}</div>
      </div>
    </div>
  )
}
