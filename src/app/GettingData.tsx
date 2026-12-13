import { Logo } from '../ui/Icon'

/** Shows until the first full download ends. PowerSync continues a dropped download by itself. */
export function GettingData({ online, downloadedFraction }: { online: boolean; downloadedFraction: number | null }) {
  const percent = Math.round((downloadedFraction ?? 0) * 100)
  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col bg-slate-100">
      <main className="px-safe mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 py-8">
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
        {online ? (
          <p className="text-slate-600">Keep the app open. You can log orders when the download ends.</p>
        ) : (
          <p role="status" className="rounded-xl bg-amber-50 p-4 text-amber-900">
            The connection dropped. The download continues by itself when the phone is back online.
          </p>
        )}
      </main>
    </div>
  )
}
