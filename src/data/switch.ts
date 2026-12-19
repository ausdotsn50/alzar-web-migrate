// A change of day in the Log book, of range in the Sales report (#120), or of tab (#122), in one step. The page reads
// several queries. When their values change, each query keeps its old rows until its new rows load, and they load at
// different times. The queries of a new tab start with no rows. So the page keeps what it showed, name included, until
// all of them are ready, then changes in one step.
import { useEffect, useRef, useState } from 'react'
import { useSlowSwitchMs } from './preview'

/** How long a switch can wait before the page shows that it is loading. Under 1 second, the result is the feedback. */
const LATE_MS = 1000

export type Switch<V, K extends string = string> = {
  /** The key of what the page shows: the key asked for once its queries answered, else the last key that showed. */
  key: K
  /** What the page shows, which belongs to `key`. */
  value: V
  /** True when the queries answered for the key asked for, so `key` is that key. */
  ready: boolean
  /** True when the page has waited more than LATE_MS for the rows of the key asked for. */
  late: boolean
  /** How long the last switch took, in milliseconds, from the change of key until the page showed it. Null before one. */
  lastSwitchMs: number | null
}

/**
 * The page of `key`, such as a Business day or a tab, once `answered` is true for it. `value` is what the page shows for
 * the key, worked out from the rows of its queries, and `answered` is true when all of them answered for the key (Rows). After
 * an error the page stops waiting, as before #120, so the spinner never turns without end. Each change of key
 * counts, so after fast taps the page goes straight to the last key. On a preview link, the slow switch adds a wait.
 */
export function useSwitch<V, K extends string = string>(key: K, answered: boolean, value: V): Switch<V, K> {
  const slowMs = useSlowSwitchMs()
  const [slowPassedFor, setSlowPassedFor] = useState(key)
  useEffect(() => {
    if (!slowMs) {
      setSlowPassedFor(key)
      return
    }
    const timer = window.setTimeout(() => setSlowPassedFor(key), slowMs)
    return () => window.clearTimeout(timer)
  }, [key, slowMs])
  const settled = answered && (!slowMs || slowPassedFor === key)

  // What the page showed last. Rows that are ready answer for their key, so a render that React drops does no harm.
  const shown = useRef({ key, value })
  if (settled) shown.current = { key, value }

  const waiting = !settled
  const [late, setLate] = useState(false)
  useEffect(() => {
    setLate(false)
    if (!waiting) return
    const timer = window.setTimeout(() => setLate(true), LATE_MS)
    return () => window.clearTimeout(timer)
  }, [waiting])

  // The time of a switch runs from the first render of the new key until the page shows it.
  const started = useRef<{ key: K; at: number; done: boolean }>({ key, at: 0, done: true })
  if (started.current.key !== key) started.current = { key, at: performance.now(), done: false }
  const [lastSwitchMs, setLastSwitchMs] = useState<number | null>(null)
  useEffect(() => {
    if (!settled || started.current.done) return
    started.current.done = true
    setLastSwitchMs(Math.round(performance.now() - started.current.at))
  }, [settled, key])

  return { key: shown.current.key, value: shown.current.value, ready: settled, late: late && waiting, lastSwitchMs }
}
