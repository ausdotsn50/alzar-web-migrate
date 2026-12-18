// Tools for the owner's check on the phones (#120): they show on a preview link and on this computer, never in the live
// app. A preview link has the address of a branch, for example "one-step-day-switch-alzar-wrs.ausdotsn50.workers.dev".
import { useSyncExternalStore } from 'react'

const LIVE_HOST = 'alzar-wrs.ausdotsn50.workers.dev'

/** True on a preview link and on this computer. False at the live address and at any other address. */
export function isPreviewHost(hostname: string): boolean {
  return hostname.endsWith(`-${LIVE_HOST}`) || hostname === 'localhost' || hostname === '127.0.0.1'
}

export const onPreview = () => typeof location !== 'undefined' && isPreviewHost(location.hostname)

/** How long a slow switch waits on purpose, so that the spinner and the fade show for a moment. */
export const SLOW_SWITCH_MS = 3000

const SLOW_KEY = 'alzar.slowSwitch'
const listeners = new Set<() => void>()

function slowSwitchOn(): boolean {
  try {
    return onPreview() && localStorage.getItem(SLOW_KEY) === 'on'
  } catch {
    return false
  }
}

/** Turns the slow switch on or off. The phone keeps the choice until it changes. */
export function setSlowSwitch(on: boolean) {
  try {
    if (on) localStorage.setItem(SLOW_KEY, 'on')
    else localStorage.removeItem(SLOW_KEY)
  } catch {
    // Private mode can refuse storage. The switch then stays as it was.
  }
  for (const listener of listeners) listener()
}

/** The extra wait of a switch of day or range, in milliseconds: 0 unless the slow switch is on, on a preview link. */
export function useSlowSwitchMs(): number {
  const on = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    slowSwitchOn,
  )
  return on ? SLOW_SWITCH_MS : 0
}
