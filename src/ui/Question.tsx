import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useHoldsUpdateBanner } from './holds'

/**
 * The question that the app asks before a Delete or a Restore: prototype D's delete question. It slides up from the
 * bottom over the screen and any sheet. The title is 20 px bold, then the effect, then a gray note, then a big button
 * (red for a Delete, the brand color for a Restore) and Cancel. Cancel has the focus, so Enter does not delete. Escape and a tap on the dimmed part also cancel.
 *
 * onConfirm runs once at a time, so a fast double tap does not delete twice. While it runs (busy), nothing cancels,
 * because the step goes ahead anyway.
 */
export function Question({
  title,
  children,
  note,
  confirmLabel,
  busy = false,
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  title: string
  children: ReactNode
  note?: ReactNode
  confirmLabel: string
  busy?: boolean
  tone?: 'danger' | 'brand'
  onConfirm: () => Promise<void> | void
  onCancel: () => void
}) {
  const titleId = useId()
  const bodyId = useId()
  const running = useRef(false)

  useHoldsUpdateBanner()
  useEffect(() => {
    // Capture Escape first, so the sheet under the question stays open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        if (!busy) onCancel()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel, busy])

  const confirm = async () => {
    if (running.current) return
    running.current = true
    try {
      await onConfirm()
    } finally {
      running.current = false
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={busy ? undefined : onCancel} aria-hidden />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="pb-safe px-safe relative flex flex-col gap-4 rounded-t-3xl bg-white pt-6 shadow-2xl"
      >
        <div id={bodyId} className="flex flex-col gap-2 break-words">
          <h2 id={titleId} className="text-xl leading-tight font-bold">
            {title}
          </h2>
          {children}
          {note && <p className="text-sm text-slate-600">{note}</p>}
        </div>
        <div className="flex flex-col gap-2 pb-4">
          <button
            type="button"
            disabled={busy}
            onClick={confirm}
            className={`min-h-14 w-full rounded-xl px-4 text-lg font-bold text-white disabled:bg-slate-200 disabled:text-slate-600 ${tone === 'danger' ? 'bg-red-700 active:bg-red-800' : 'bg-brand active:bg-brand-dark'}`}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onCancel}
            className="min-h-12 w-full rounded-xl bg-slate-100 px-4 font-semibold text-slate-700 active:bg-slate-200 disabled:text-slate-500"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
