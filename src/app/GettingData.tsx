import { Logo } from '../ui/Icon'
import { FullScreen, Notice } from '../ui/Screen'

/** Shows until the first full download ends. PowerSync continues a dropped download by itself. */
export function GettingData({ connected, downloadedFraction }: { connected: boolean; downloadedFraction: number | null }) {
  const percent = Math.round((downloadedFraction ?? 0) * 100)
  return (
    <FullScreen>
      <div className="flex flex-col gap-4">
        <Logo />
        <h1 className="text-xl font-bold text-brand-dark">Getting the station's data</h1>
        <div
          role="progressbar"
          aria-label="Download"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-3 w-full overflow-hidden rounded-full bg-slate-200"
        >
          <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        {connected ? (
          <p className="text-slate-600">Keep the app open. You can log orders when the download ends.</p>
        ) : (
          <Notice tone="warning">The connection dropped. The download continues by itself when the phone is back online.</Notice>
        )}
      </div>
    </FullScreen>
  )
}
