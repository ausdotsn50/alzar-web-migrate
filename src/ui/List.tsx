import type { ReactNode } from 'react'
import { Icon } from './Icon'

// The parts of a tab that lists saved items, such as Products and Customers (variants PA and CA):
// a New button and a search above one A to Z list with an edit icon on each row.

/** The full-width button that opens the New sheet, for example "New customer". */
export function NewButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-bold text-white active:bg-brand-dark">
      <Icon name="plus" className="h-5 w-5" />
      {label}
    </button>
  )
}

/** A search field. The placeholder is also its name for screen readers. */
export function SearchField({ label, value, onChange, autoFocus = false }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-slate-600" />
      <input
        type="search"
        placeholder={label}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-xl border-2 border-brand-line bg-white pr-3 pl-10 outline-none placeholder:text-slate-500 focus:border-brand"
      />
    </label>
  )
}

/** A search matches a part of any of the texts, in any case. */
export function matchesSearch(query: string, ...texts: string[]): boolean {
  return texts.join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

/** The line in place of the list when it is empty or nothing matches. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-white p-4 break-words text-slate-600 ring-1 ring-slate-200">{children}</p>
}

/** One list for items of one kind, rows split by a thin line. */
export function ItemList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white px-4 shadow-sm ring-1 ring-slate-200">
      {children}
    </ul>
  )
}

/**
 * A list row that shows an amount: a bold headline, one gray line under it, and on the right the amount over its time.
 * The right column keeps 24 px from the text. With onOpen, the whole row is a button.
 */
export function AmountRow({ headline, detail, amount, meta, onOpen }: { headline: string; detail: ReactNode; amount: string; meta?: string; onOpen?: () => void }) {
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold leading-snug break-words">{headline}</span>{' '}
        <span className="text-sm text-slate-600">{detail}</span>
      </span>{' '}
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-bold leading-snug tabular-nums">{amount}</span>
        {meta && (
          <>
            {' '}
            <span className="text-sm text-slate-600 tabular-nums">{meta}</span>
          </>
        )}
      </span>
    </>
  )
  return (
    <li>
      {onOpen ? (
        // The button reaches across ItemList's 16 px side padding, so the whole row width takes the tap.
        <button type="button" onClick={onOpen} className="-mx-4 flex w-[calc(100%+2rem)] gap-6 px-4 py-3 text-left active:bg-brand-soft">
          {body}
        </button>
      ) : (
        <div className="flex gap-6 py-3">{body}</div>
      )}
    </li>
  )
}

/**
 * A row: the bold name, the lines under it, and the edit and delete icons on the right, 24 px from the text.
 * A long name wraps. A tap on the text or on the pencil opens the edit sheet. The bin asks to delete.
 */
export function ItemRow({ name, onEdit, onDelete, children }: { name: string; onEdit: () => void; onDelete: () => void; children: ReactNode }) {
  return (
    <li className="flex items-center gap-6 py-3">
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        <span className="font-semibold leading-snug break-words">{name}</span>{' '}
        {children}
      </button>
      <div className="-mr-2 flex shrink-0">
        <button type="button" aria-label={`Edit ${name}`} onClick={onEdit} className="grid h-11 w-11 place-items-center rounded-full text-brand active:bg-brand-soft">
          <Icon name="pencil" className="h-5 w-5" />
        </button>
        <button type="button" aria-label={`Delete ${name}`} onClick={onDelete} className="grid h-11 w-11 place-items-center rounded-full text-slate-600 active:bg-red-50 active:text-red-800">
          <Icon name="trash" className="h-5 w-5" />
        </button>
      </div>
    </li>
  )
}

/** A full-width white button under a list, such as "Show more" or "Try again". */
export function WideButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="h-12 w-full rounded-xl bg-white font-semibold text-brand shadow-sm ring-1 ring-slate-200 active:bg-brand-soft disabled:text-slate-500"
    >
      {children}
    </button>
  )
}
