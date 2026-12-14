import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/** A short message at the top of the screen that goes away by itself, for example after an Order is logged. */
export function useToast(): { show: (message: string) => void; toast: ReactNode } {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 2500)
    return () => window.clearTimeout(timer)
  }, [message])

  const show = useCallback((m: string) => setMessage(m), [])

  const toast = (
    <div role="status" className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4" style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}>
      {message && (
        <p className="flex items-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-base font-semibold text-white shadow-lg">
          <Icon name="check" className="h-5 w-5 text-emerald-400" />
          {message}
        </p>
      )}
    </div>
  )
  return { show, toast }
}
