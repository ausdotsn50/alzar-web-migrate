import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useAreaAboveKeyboard, useOverlay } from './overlays'

/** How far, in px, the Staff member drags the top of a sheet down before it closes on release. */
const CLOSE_DISTANCE = 80

/**
 * A sheet that slides up from the bottom over a dimmed screen. The title sits at the top at 20 px:
 * the name in bold, the detail under it in regular gray. A note, if any, sits under them at 14 px gray.
 *
 * It closes when the Staff member drags its top down, taps the dimmed part, or presses Escape.
 * It has no visible X, so a long name keeps the full width. A Close button stays for screen readers.
 */
export function Sheet({
  title,
  detail,
  note,
  onClose,
  children,
  footer,
}: {
  title: string
  detail?: ReactNode
  note?: ReactNode
  onClose: () => void
  children: ReactNode
  footer: ReactNode
}) {
  const titleId = useId()
  const dragStart = useRef<number | null>(null)
  const [dragged, setDragged] = useState(0)
  const [dragging, setDragging] = useState(false)

  useOverlay()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // The sheet stands on the keyboard, so its button stays in view. The field with the cursor stays in view too.
  const area = useAreaAboveKeyboard()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const field = document.activeElement
    if (area && field && panel.current?.contains(field)) field.scrollIntoView({ block: 'nearest' })
  }, [area?.top, area?.height])

  const drag = {
    onPointerDown: (e: PointerEvent) => {
      dragStart.current = e.clientY
      setDragging(true)
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e: PointerEvent) => {
      if (dragStart.current !== null) setDragged(Math.max(0, e.clientY - dragStart.current))
    },
    onPointerUp: (e: PointerEvent) => {
      if (dragStart.current === null) return
      const distance = e.clientY - dragStart.current
      dragStart.current = null
      setDragging(false)
      if (distance >= CLOSE_DISTANCE) onClose()
      else setDragged(0)
    },
    onPointerCancel: () => {
      dragStart.current = null
      setDragging(false)
      setDragged(0)
    },
  }

  return (
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 flex flex-col justify-end" style={area ?? { top: 0, height: '100%' }}>
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          // No transform at rest: it would trap a question inside the sheet, which must cover the whole screen.
          style={{ transform: dragged ? `translateY(${dragged}px)` : undefined }}
          className={`${area ? '' : 'pb-safe'} pointer-events-auto relative flex max-h-[92%] flex-col rounded-t-3xl bg-white shadow-2xl ${dragging ? '' : 'transition-transform'}`}
        >
          {/* The handle and the title are the place to drag the sheet down. */}
          <div {...drag} className="touch-none select-none">
            <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" aria-hidden />
            <div className="px-safe pt-3 pb-4">
              <h2 id={titleId} className="text-xl leading-tight font-bold break-words">
                {title}
              </h2>
              {detail && <div className="mt-1 text-xl leading-tight text-slate-600 tabular-nums">{detail}</div>}
              {note && <p className="mt-1 text-sm text-slate-600">{note}</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="sr-only">
            Close
          </button>
          <div className="px-safe flex-1 overflow-y-auto overscroll-contain pb-4">{children}</div>
          <div className="px-safe border-t border-slate-200 pt-3 pb-3">{footer}</div>
          {/* White below the bottom edge, so the screen behind never shows under the sheet while the keyboard moves. */}
          <div aria-hidden className="absolute inset-x-0 top-full h-dvh bg-white" />
        </div>
      </div>
    </div>
  )
}
