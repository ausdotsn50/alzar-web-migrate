import { useEffect, useId, type ReactNode } from 'react'

/**
 * A question that the app asks before a step that staff cannot simply undo, such as a Delete. It sits over the
 * screen and any sheet. Cancel has the focus, so a stray tap or Enter does not delete. Escape also cancels.
 */
export function Question({
  title,
  children,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const titleId = useId()
  const bodyId = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onCancel} aria-hidden />
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} className="relative w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl">
        <h2 id={titleId} className="text-xl leading-tight font-bold">
          {title}
        </h2>
        <div id={bodyId} className="mt-2 flex flex-col gap-1 break-words">
          {children}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-12 w-full rounded-xl bg-red-700 px-4 font-bold text-white active:bg-red-800 disabled:bg-slate-200 disabled:text-slate-600"
          >
            {confirmLabel}
          </button>
          {/* Cancel takes the focus when the question opens. */}
          <button type="button" autoFocus onClick={onCancel} className="min-h-12 w-full rounded-xl bg-white px-4 font-bold text-slate-800 ring-1 ring-slate-300 active:bg-slate-100">
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
