import { onPreview, setSlowSwitch, SLOW_SWITCH_MS, useSlowSwitchMs } from '../data/preview'

/**
 * Preview tools for the check on the phones (#120): how long the last switch of day or range took, and a button that
 * slows each switch on purpose, so the spinner and the fade show. It also slows a change of tab, so the gray blocks
 * show (#122). Nothing shows in the live app.
 */
export function SwitchTools({ lastSwitchMs }: { lastSwitchMs: number | null }) {
  const slow = useSlowSwitchMs() > 0
  if (!onPreview()) return null
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-400 px-3 py-2 text-sm text-slate-700">
      <p className="min-w-0 flex-1">
        Preview only | Last switch: {lastSwitchMs === null ? 'none yet' : `${lastSwitchMs} ms`}
      </p>
      <button type="button" onClick={() => setSlowSwitch(!slow)} className="min-h-11 shrink-0 font-semibold text-brand underline">
        Slow switch ({SLOW_SWITCH_MS / 1000} s): {slow ? 'On' : 'Off'}
      </button>
    </div>
  )
}
