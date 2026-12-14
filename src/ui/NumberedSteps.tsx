import type { ReactNode } from 'react'

/** Steps in order, each with its number in a brand circle, as on "Install Alzar" and "Alzar has moved". */
export function NumberedSteps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((step, i) => (
        <li key={i} className="flex items-start gap-3">
          <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand font-semibold text-white">
            {i + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}
