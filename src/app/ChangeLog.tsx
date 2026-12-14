import { useEffect, useRef, useState } from 'react'
import { CHANGE_FILTERS, changeText, type ChangeFilter, type ChangeLine } from '../data/changeLog'
import { useServer } from '../data/server'
import { useWaitingChanges } from '../data/station'
import { clockTime, dayHeading, storedTime } from '../data/when'
import { Chip } from '../ui/Chip'
import { EmptyNote, ItemList } from '../ui/List'
import { Notice } from '../ui/Screen'

/** Lines in one page of the Change log. */
export const PAGE_SIZE = 50

type Loaded = { lines: ChangeLine[]; more: boolean; status: 'loading' | 'ready' | 'failed' }

/**
 * The Change log page: variant MA on the prototype branch, with the rules of ticket #17. It reads from the server, so
 * it works only online, and loads by itself when the internet comes back. The newest 50 lines by phone time come
 * first, then "Show more". A filter asks the server. While this phone still has changes to upload, a note says so,
 * and the page loads again when they are all uploaded.
 */
export function ChangeLog({ online }: { online: boolean }) {
  const read = useServer().readChangeLog
  const waiting = useWaitingChanges()
  const [filter, setFilter] = useState<ChangeFilter>('all')
  const [loaded, setLoaded] = useState<Loaded>({ lines: [], more: false, status: 'loading' })
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const [reloads, setReloads] = useState(0)
  // Each first-page load gets a number, so an answer to an older load or its "Show more" cannot land on a newer one.
  const loadNumber = useRef(0)

  // The server writes a line only when a change arrives. When the upload queue empties, the new lines are there.
  const waitedBefore = useRef(waiting)
  useEffect(() => {
    if (waitedBefore.current > 0 && waiting === 0) setReloads((n) => n + 1)
    waitedBefore.current = waiting
  }, [waiting])

  useEffect(() => {
    if (!online) return
    const number = ++loadNumber.current
    // Lines already shown stay while the first page loads again, but "Show more" waits for the new first page.
    setLoaded((l) => ({ ...l, more: false, status: 'loading' }))
    setMoreState('idle')
    read({ kind: filter, limit: PAGE_SIZE + 1 }).then(
      (rows) => number === loadNumber.current && setLoaded({ lines: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE, status: 'ready' }),
      () => number === loadNumber.current && setLoaded((l) => ({ ...l, status: 'failed' })),
    )
  }, [online, filter, reloads, read])

  if (!online) return <EmptyNote>You are offline. Connect to the internet to see the Change log.</EmptyNote>

  const showMore = async () => {
    const number = loadNumber.current
    const last = loaded.lines[loaded.lines.length - 1]
    setMoreState('loading')
    try {
      const rows = await read({ kind: filter, after: { changed_at: last.changed_at, id: last.id }, limit: PAGE_SIZE + 1 })
      if (number !== loadNumber.current) return
      setLoaded((l) => ({ lines: [...l.lines, ...rows.slice(0, PAGE_SIZE)], more: rows.length > PAGE_SIZE, status: 'ready' }))
      setMoreState('idle')
    } catch {
      if (number === loadNumber.current) setMoreState('failed')
    }
  }

  const days: { heading: string; lines: ChangeLine[] }[] = []
  for (const line of loaded.lines) {
    const heading = dayHeading(storedTime(line.changed_at))
    const last = days[days.length - 1]
    if (last?.heading === heading) last.lines.push(line)
    else days.push({ heading, lines: [line] })
  }

  return (
    <div className="flex flex-col gap-4">
      {waiting > 0 && (
        <p className="text-sm text-slate-600">
          {waiting === 1 ? '1 change on this phone is still syncing. It shows here after it syncs.' : `${waiting} changes on this phone are still syncing. They show here after they sync.`}
        </p>
      )}
      <div role="group" aria-label="Show changes to" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {CHANGE_FILTERS.map((f) => (
          <Chip
            key={f.kind}
            pressed={filter === f.kind}
            onClick={() => {
              if (f.kind === filter) return
              setLoaded({ lines: [], more: false, status: 'loading' })
              setFilter(f.kind)
            }}
          >
            {f.label}
          </Chip>
        ))}
      </div>

      {loaded.status === 'failed' && (
        <div className="flex flex-col gap-2">
          <Notice tone="problem">The Change log did not load. Check the internet, then try again.</Notice>
          <PageButton onClick={() => setReloads((n) => n + 1)}>Try again</PageButton>
        </div>
      )}
      {loaded.status === 'loading' && loaded.lines.length === 0 && <EmptyNote>Loading the Change log…</EmptyNote>}
      {loaded.status === 'ready' && loaded.lines.length === 0 && <EmptyNote>{CHANGE_FILTERS.find((f) => f.kind === filter)!.empty}</EmptyNote>}

      {days.map((d) => (
        <section key={d.heading} aria-label={d.heading} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-600">{d.heading}</h3>
            <div className="h-px flex-1 bg-slate-300" />
          </div>
          <ItemList label={d.heading}>
            {d.lines.map((l) => (
              <li key={l.id} className="flex items-center gap-6 py-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="leading-snug font-semibold break-words">{l.record_name}</span>
                  <span className="text-sm break-words text-slate-600">{changeText(l)}</span>
                </div>
                <span className="shrink-0 text-sm text-slate-600">{clockTime(storedTime(l.changed_at))}</span>
              </li>
            ))}
          </ItemList>
        </section>
      ))}

      {moreState === 'failed' && <Notice tone="problem">More lines did not load. Check the internet, then try again.</Notice>}
      {loaded.more && (
        <PageButton onClick={showMore} disabled={moreState === 'loading'}>
          {moreState === 'loading' ? 'Loading…' : 'Show more'}
        </PageButton>
      )}
    </div>
  )
}

function PageButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: string }) {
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
