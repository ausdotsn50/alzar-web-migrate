import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { SectionHeading } from './Section'

/** A group of menu rows on More, under a section heading. */
export function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <SectionHeading>{title}</SectionHeading>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white px-4 shadow-sm ring-1 ring-slate-200">{children}</ul>
    </section>
  )
}

/**
 * A menu row: an icon, the name in bold, one gray line if there is something to say, and a chevron, because the row
 * opens a page or a sheet.
 */
export function MenuRow({ icon, name, detail, onClick }: { icon: IconName; name: string; detail?: string; onClick: () => void }) {
  return (
    <li>
      {/* The button reaches across the group's 16 px side padding. The press is gray, so the blue icon tile stays in view. */}
      <button type="button" onClick={onClick} className="-mx-4 flex w-[calc(100%+2rem)] items-center gap-4 px-4 py-3 text-left active:bg-slate-100">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-dark">
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-6">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-semibold leading-snug break-words">{name}</span>
            {detail && (
              <>
                {' '}
                <span className="text-sm text-slate-600">{detail}</span>
              </>
            )}
          </span>
          <Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-500" />
        </span>
      </button>
    </li>
  )
}
