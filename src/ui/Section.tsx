import type { ReactNode } from 'react'

/**
 * A section heading: 16 px, bold, all capitals by style, wide letter spacing. The words stay in sentence case
 * in the code, so screen readers read them as words.
 */
export function SectionHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-base font-bold tracking-wider text-brand-dark uppercase">
      {children}
    </h2>
  )
}
