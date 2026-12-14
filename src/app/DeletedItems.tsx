import { useEffect, useRef, useState } from 'react'
import { deletedDetail, KEPT_DAYS, restoreWords, RestoreRefused, type DeletedItem } from '../data/deleted'
import { useServer } from '../data/server'
import { Icon } from '../ui/Icon'
import { EmptyNote, ItemList, WideButton } from '../ui/List'
import { Question } from '../ui/Question'
import { Notice } from '../ui/Screen'
import { useToast } from '../ui/Toast'

type Loaded = { items: DeletedItem[]; status: 'loading' | 'ready' | 'failed' }

/**
 * The Deleted items page: variant MA on the prototype branch, with the rules of ticket #17. Deleted items are not on
 * the phone (the sync leaves them out), so the page reads the server, works only online, and loads by itself when
 * the internet comes back. Each row has a Restore button that asks first and says what comes back.
 */
export function DeletedItems({ online }: { online: boolean }) {
  const server = useServer()
  const [loaded, setLoaded] = useState<Loaded>({ items: [], status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const [restoring, setRestoring] = useState<DeletedItem | null>(null)
  const { show, toast } = useToast()
  const loadNumber = useRef(0)

  useEffect(() => {
    if (!online) return
    const number = ++loadNumber.current
    setLoaded((l) => ({ ...l, status: 'loading' }))
    server.readDeleted().then(
      (items) => number === loadNumber.current && setLoaded({ items, status: 'ready' }),
      () => number === loadNumber.current && setLoaded((l) => ({ ...l, status: 'failed' })),
    )
  }, [online, reloads, server])

  // Offline, the question goes with the list. It must not come back by itself with the internet.
  useEffect(() => {
    if (!online) setRestoring(null)
  }, [online])

  if (!online) return <EmptyNote>You are offline. Connect to the internet to see Deleted items.</EmptyNote>

  const now = new Date()
  return (
    <div className="flex flex-col gap-4">
      {loaded.status === 'failed' && (
        <div className="flex flex-col gap-2">
          <Notice tone="problem">Deleted items did not load. Check the internet, then try again.</Notice>
          <WideButton onClick={() => setReloads((n) => n + 1)}>Try again</WideButton>
        </div>
      )}
      {loaded.status === 'loading' && loaded.items.length === 0 && <EmptyNote>Loading deleted items…</EmptyNote>}
      {loaded.status === 'ready' && loaded.items.length === 0 && <EmptyNote>Nothing deleted in the last {KEPT_DAYS} days.</EmptyNote>}
      {loaded.items.length > 0 && (
        <ItemList label="Deleted items">
          {loaded.items.map((item) => (
            <li key={`${item.kind}-${item.id}`} className="flex items-center gap-6 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="leading-snug font-semibold break-words">{item.name}</span>
                <span className="text-sm text-slate-600">{deletedDetail(item, now)}</span>
              </div>
              <button
                type="button"
                aria-label={`Restore ${item.name}`}
                onClick={() => setRestoring(item)}
                className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-brand active:bg-brand-soft"
              >
                <Icon name="restore" className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ItemList>
      )}
      {restoring && (
        <RestoreQuestion
          item={restoring}
          onCancel={() => setRestoring(null)}
          // A refusal can mean the list is old, for example another phone restored the item already.
          onRefused={() => setReloads((n) => n + 1)}
          onRestored={() => {
            setRestoring(null)
            show(`Restored ${restoring.name}`)
            setReloads((n) => n + 1)
          }}
        />
      )}
      {toast}
    </div>
  )
}

function RestoreQuestion({ item, onCancel, onRefused, onRestored }: { item: DeletedItem; onCancel: () => void; onRefused: () => void; onRestored: () => void }) {
  const server = useServer()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const words = restoreWords(item)
  const restore = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await server.restore(item)
    } catch (e) {
      setProblem(e instanceof RestoreRefused ? e.message : 'The restore did not go through. Check the internet, then try again.')
      setBusy(false)
      if (e instanceof RestoreRefused) onRefused()
      return
    }
    onRestored()
  }
  return (
    <Question title={`Restore ${item.name}?`} note={words.note} confirmLabel={words.confirmLabel} tone="brand" busy={busy} onConfirm={restore} onCancel={onCancel}>
      <p>{words.body}</p>
      {problem && <Notice tone="problem">{problem}</Notice>}
    </Question>
  )
}
