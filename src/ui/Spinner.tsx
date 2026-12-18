import type { ReactNode } from 'react'

/** A small turning ring beside a name that is still loading (#120). It stays still when the phone asks for less motion. */
export function Spinner({ label }: { label: string }) {
  return <span role="status" aria-label={label} className="inline-block h-5 w-5 shrink-0 rounded-full border-2 border-slate-300 border-t-brand motion-safe:animate-spin" />
}

/** Figures and lists that wait for new rows: light gray while `late`, and marked busy for screen readers (#120). */
export function Fading({ late, className = '', children }: { late: boolean; className?: string; children: ReactNode }) {
  return (
    <div aria-busy={late} className={`${className} transition-opacity ${late ? 'opacity-40 grayscale' : ''}`}>
      {children}
    </div>
  )
}
