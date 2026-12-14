import type { ReactNode } from 'react'

/**
 * A section heading: 16 px, bold, all capitals by style, wide letter spacing. The words stay in sentence case
 * in the code, so screen readers read them as words.
 */
export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-base font-bold tracking-wider text-brand-dark uppercase">{children}</h2>
}

/**
 * The one row layout of a list: a bold headline, one gray line under it, and on the right the amount over its time.
 * The right column keeps 24 px from the text.
 */
export function AmountRow({ headline, detail, amount, meta }: { headline: string; detail: ReactNode; amount: string; meta?: string }) {
  return (
    <div className="flex gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold leading-snug break-words">{headline}</span>
        <span className="text-sm text-slate-600">{detail}</span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-bold leading-snug tabular-nums">{amount}</span>
        {meta && <span className="text-sm text-slate-600 tabular-nums">{meta}</span>}
      </div>
    </div>
  )
}
