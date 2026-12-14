import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@powersync/react'
import { isBelowMinimum, useUpdate } from '../data/update'
import { useSomethingOpen } from '../ui/holds'
import { FullScreen, ScreenTitle } from '../ui/Screen'

/** How long a Reload may take before the app says it did not finish. */
const RELOAD_WAIT_MS = 15_000

/** Reload, which says so when the page does not reload in time, so a tap can try again. */
function useReload() {
  const { reload } = useUpdate()
  const [reloading, setReloading] = useState(false)
  const [stuck, setStuck] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const start = () => {
    setReloading(true)
    setStuck(false)
    const giveUp = () => {
      setReloading(false)
      setStuck(true)
    }
    timer.current = setTimeout(giveUp, RELOAD_WAIT_MS)
    reload().catch(() => {
      clearTimeout(timer.current)
      giveUp()
    })
  }
  return { reloading, stuck, start }
}

function ReloadButton({ reloading, onClick, big = false }: { reloading: boolean; onClick: () => void; big?: boolean }) {
  return (
    <button
      type="button"
      disabled={reloading}
      onClick={onClick}
      className={`${big ? 'min-h-14 w-full text-lg' : 'min-h-11 shrink-0 px-4'} rounded-xl bg-brand font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-600`}
    >
      {reloading ? 'Reloading…' : 'Reload'}
    </button>
  )
}

/**
 * "New version ready", above the tab bar (ticket #15). It waits while a sheet, question, or page is open, and it has no
 * close button: it stays until someone taps Reload. A reload keeps the upload queue, so no change is lost.
 */
export function UpdateBanner() {
  const { ready } = useUpdate()
  const held = useSomethingOpen()
  const { reloading, stuck, start } = useReload()
  if (!ready || held) return null
  return (
    <div role="status" aria-label="New version ready" className="px-safe flex flex-col gap-2 border-b border-slate-200 bg-brand-soft py-3">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 font-semibold text-brand-dark">New version ready</p>
        <ReloadButton reloading={reloading} onClick={start} />
      </div>
      {stuck && <p className="text-sm text-slate-700">The new version did not load. Try again.</p>}
    </div>
  )
}

/** Whether the banner shows now, so the page can keep its last row clear of it. */
export function useBannerShows(): boolean {
  const { ready } = useUpdate()
  const held = useSomethingOpen()
  return ready && !held
}

/**
 * "Update needed" (ticket #15): a phone below the minimum version in the Station setting cannot log until it updates.
 * Its queued changes stay on the phone, and they sync after the update.
 */
export function UpdateNeededGate({ children }: { children: ReactNode }) {
  const { version } = useUpdate()
  const { data } = useQuery<{ minimum_version: string | null }>("SELECT minimum_version FROM station_settings WHERE id = 'station'")
  const { reloading, stuck, start } = useReload()
  if (!isBelowMinimum(version, data[0]?.minimum_version)) return children
  return (
    <FullScreen>
      <div className="flex flex-col gap-8">
        <ScreenTitle>Update needed</ScreenTitle>
        <div className="flex flex-col gap-4">
          <p>This version of Alzar is too old to log orders. Reload to get the new version. It needs internet.</p>
          <p className="text-slate-600">Changes on this phone stay, and they sync after the update.</p>
        </div>
        <ReloadButton reloading={reloading} onClick={start} big />
        {stuck && <p className="text-slate-700">The new version did not load. Connect to the internet and try again.</p>}
      </div>
    </FullScreen>
  )
}
