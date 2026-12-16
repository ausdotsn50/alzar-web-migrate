import { useEffect, useSyncExternalStore } from 'react'

// How many sheets, questions, and pages are open. The "New version ready" banner waits while any is, so it never
// covers a half-entered Order.
let openCount = 0
const listeners = new Set<() => void>()
const notify = () => {
  lockPage(openCount > 0)
  listeners.forEach((listener) => listener())
}

/**
 * Holds the screen behind still while any overlay is open. One place decides this for all of them, so a sheet that
 * closes over an open page does not unlock the tab behind that page.
 */
function lockPage(locked: boolean) {
  document.body.style.overflow = locked ? 'hidden' : ''
  if (locked) document.addEventListener('touchmove', keepStill, { passive: false })
  else document.removeEventListener('touchmove', keepStill)
}

/** iOS can still drag the screen behind, past the hidden overflow. Only a swipe inside a box that scrolls may move. */
function keepStill(e: TouchEvent) {
  if (e.touches.length > 1 || !e.cancelable) return
  for (let el = e.target as Element | null; el && el !== document.body; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el)
    if (/auto|scroll/.test(overflowY) && el.scrollHeight > el.clientHeight) return
    if (/auto|scroll/.test(overflowX) && el.scrollWidth > el.clientWidth) return
  }
  e.preventDefault()
}

/** Counts the calling sheet, question, or page as open while it is mounted. */
export function useOverlay() {
  useEffect(() => {
    openCount++
    notify()
    return () => {
      openCount--
      notify()
    }
  }, [])
}

/** Whether a sheet, question, or page is open. */
export function useOverlayOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => openCount > 0,
  )
}

/** Less than this, in px, is a browser bar that slides away, not a keyboard. */
const KEYBOARD_MIN = 120

function keyboardArea(): string {
  const v = window.visualViewport
  if (!v || Math.abs(v.scale - 1) > 0.01 || window.innerHeight - v.height < KEYBOARD_MIN) return ''
  return `${Math.round(v.offsetTop)},${Math.round(v.height)}`
}

/** The part of the screen that the phone keyboard leaves free, in px, or null while no keyboard shows. */
export function useAreaAboveKeyboard(): { top: number; height: number } | null {
  const area = useSyncExternalStore((listener) => {
    const v = window.visualViewport
    v?.addEventListener('resize', listener)
    v?.addEventListener('scroll', listener)
    return () => {
      v?.removeEventListener('resize', listener)
      v?.removeEventListener('scroll', listener)
    }
  }, keyboardArea)
  if (!area) return null
  const [top, height] = area.split(',').map(Number)
  return { top, height }
}
