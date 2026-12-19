import type { ReactNode } from 'react'
import type { Tab } from './Tabs'

/**
 * Gray blocks in the shape of a tab, in the place of its content while it takes more than about 1 second to load (#122).
 * The blocks have the sizes and gaps of the real parts, so little moves when the rows arrive. They pulse slowly, and
 * they stay still when the phone asks for less motion.
 */
export function TabPlaceholder({ tab }: { tab: Tab }) {
  return (
    <div role="status" aria-label="Loading the tab" className="motion-safe:animate-pulse">
      {SHAPES[tab]}
    </div>
  )
}

const Block = ({ className }: { className: string }) => <div className={`rounded-2xl bg-slate-200 ${className}`} />

/** A section heading. */
const Heading = ({ className = 'w-32' }: { className?: string }) => <Block className={`h-6 ${className}`} />

/** One list with thin lines between its rows. `row` is the height of a row. */
function Rows({ count, row }: { count: number; row: string }) {
  return (
    <div className="flex flex-col gap-px overflow-hidden rounded-2xl">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`bg-slate-200 ${row}`} />
      ))}
    </div>
  )
}

/** New button, search, and one list, as in Products and Customers. */
function SavedItems({ row }: { row: string }) {
  return (
    <div className="flex flex-col gap-4">
      <Block className="h-12" />
      <Block className="h-12" />
      <Rows count={6} row={row} />
    </div>
  )
}

const SHAPES: Record<Tab, ReactNode> = {
  // The Today strip, then the tiles in two columns.
  'walk-in': (
    <div className="flex flex-col gap-4">
      <Block className="h-14" />
      <div className="grid grid-cols-2 gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Block key={i} className="h-32" />
        ))}
      </div>
    </div>
  ),
  // The day bar and the Net income card, then the parts of the paper, each with its Add button.
  'log-book': (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Block className="h-14" />
        <Block className="h-44" />
      </div>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Heading />
            <Block className="h-11 w-20" />
          </div>
          <Block className="h-16" />
        </div>
      ))}
    </div>
  ),
  products: <SavedItems row="h-18" />,
  customers: <SavedItems row="h-24" />,
  // The Station group and the Account group.
  more: (
    <div className="flex flex-col gap-8">
      {[4, 2].map((count) => (
        <div key={count} className="flex flex-col gap-3">
          <Heading className="w-24" />
          <Rows count={count} row="h-18" />
        </div>
      ))}
    </div>
  ),
}
