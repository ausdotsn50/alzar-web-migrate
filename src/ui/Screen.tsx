import type { ReactNode } from 'react'
import { Logo } from './Icon'

/** A full screen before the tabs, such as sign-in. Its content sits in the middle and pads for safe-area insets. */
export function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col bg-slate-100">
      <main className="px-safe mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">{children}</main>
    </div>
  )
}

const noticeTone = {
  warning: 'bg-amber-50 text-amber-900',
  problem: 'bg-red-50 text-red-800',
}

/** A short message in a colored box. A problem is read out at once by screen readers. */
export function Notice({ tone, children }: { tone: keyof typeof noticeTone; children: ReactNode }) {
  return (
    <p role={tone === 'problem' ? 'alert' : 'status'} className={`rounded-xl p-4 ${noticeTone[tone]}`}>
      {children}
    </p>
  )
}

/** The logo and the title at the top of a full screen. */
export function ScreenTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Logo />
      <h1 className="text-xl font-bold text-brand-dark">{children}</h1>
    </div>
  )
}
