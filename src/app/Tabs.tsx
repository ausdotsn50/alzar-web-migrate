import { useCallback, useLayoutEffect, useState, type ReactNode } from 'react'
import { useSignOutWhenUnused } from '../data/account'
import { useStaffName, useWaitingChanges } from '../data/station'
import { useSwitch } from '../data/switch'
import { Icon, Logo, type IconName } from '../ui/Icon'
import { Customers } from './Customers'
import { LogBook } from './LogBook'
import { More } from './More'
import { Products } from './Products'
import { OrderNotices } from './OrderNotices'
import { TabPlaceholder } from './TabPlaceholder'
import { UpdateBanner, useBannerShows } from './Updates'
import { WalkIn } from './WalkIn'
import { WhenReady } from './WhenReady'

export type Tab = 'walk-in' | 'log-book' | 'products' | 'customers' | 'more'

/** The tabs in order. Walk-in greets the Staff member. Other tabs name the tab and say what it holds. */
const TABS: { key: Tab; label: string; icon: IconName; heading: (staffName: string | null) => { title: string; subtitle: string } }[] = [
  { key: 'walk-in', label: 'Walk-in', icon: 'register', heading: (name) => ({ title: name ? `Hi, ${name}` : 'Hi', subtitle: 'Log a walk-in sale' }) },
  { key: 'log-book', label: 'Log book', icon: 'log', heading: () => ({ title: 'Log book', subtitle: 'One page for each day' }) },
  { key: 'products', label: 'Products', icon: 'bottle', heading: () => ({ title: 'Products', subtitle: 'Names and prices' }) },
  { key: 'customers', label: 'Customers', icon: 'person', heading: () => ({ title: 'Customers', subtitle: 'Names and addresses' }) },
  { key: 'more', label: 'More', icon: 'more', heading: () => ({ title: 'More', subtitle: 'Settings and records' }) },
]

/**
 * The five tabs, after sign-in and the first download. Walk-in opens first.
 * `online` is whether the phone can reach the server. The header shows it as Synced or Offline.
 *
 * A tap marks the new tab in the tab bar at once. The old tab stays on the screen while the new one loads out of sight,
 * then the header and the content change in one step (#122). If that takes more than about 1 second, the header names
 * the new tab, and gray blocks in the shape of its content show until its rows arrive.
 */
export function Tabs({ staffId, online }: { staffId: string; online: boolean }) {
  // The tab asked for in the tab bar, and the tab that the screen shows, which follows once its rows are ready.
  const [wanted, setWanted] = useState<Tab>('walk-in')
  const [ready, setReady] = useState<Partial<Record<Tab, boolean>>>({})
  const reportReady = useCallback((key: Tab, isReady: boolean) => setReady((r) => ({ ...r, [key]: isReady })), [])
  const page = useSwitch(wanted, ready[wanted] === true, null)
  const tab = page.key
  // The tab that the header names: the old tab, then the new one, as blocks if it is late or with its rows.
  const named = page.late ? wanted : tab
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [named])
  const name = useStaffName(staffId)
  useSignOutWhenUnused(online)
  const banner = useBannerShows()

  const { title, subtitle } = TABS.find((t) => t.key === named)!.heading(name)
  const openTab = (t: Tab) => {
    setWanted(t)
    // A tap on the tab that shows goes back to its top. A new tab, or its blocks, starts at the top when it comes into view.
    if (t === named) window.scrollTo(0, 0)
  }
  const content: Record<Tab, () => ReactNode> = {
    'walk-in': () => <WalkIn staffId={staffId} onOpenLogBook={() => openTab('log-book')} />,
    'log-book': () => <LogBook staffId={staffId} />,
    products: () => <Products staffId={staffId} />,
    customers: () => <Customers staffId={staffId} />,
    more: () => <More staffId={staffId} online={online} />,
  }

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <header className="pt-safe sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-3 py-2">
          <Logo />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl leading-tight font-bold break-words text-brand-dark">{title}</h1>
            <p className="text-sm leading-snug text-slate-600">{subtitle}</p>
          </div>
          <SyncStatus online={online} />
        </div>
        {!online && <WaitingStrip />}
      </header>

      {/* The bottom padding keeps the last tile clear of the fixed tab bar: 64 px for the bar plus 32 px of space, and
          80 px more while the update banner shows: 73 px for the banner and 8 px of space. */}
      <main aria-busy={!page.ready} className={`px-safe flex-1 pt-4 ${banner ? 'pb-[calc(env(safe-area-inset-bottom)+176px)]' : 'pb-[calc(env(safe-area-inset-bottom)+96px)]'}`}>
        <OrderNotices staffId={staffId} />
        {page.late && <TabPlaceholder tab={wanted} />}
        {/* The key keeps a tab that loaded out of sight, with its rows, when it comes into view. The old tab closes when
            the blocks take its place, so a tap back on it opens it fresh. */}
        {TABS.filter(({ key }) => key === wanted || (key === tab && !page.late)).map(({ key }) => (
          <div key={key} hidden={key !== tab || page.late || !ready[key]}>
            <WhenReady onReady={(isReady) => reportReady(key, isReady)}>{content[key]()}</WhenReady>
          </div>
        ))}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white">
        <UpdateBanner />
        <div className="px-safe-tight grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.key === wanted
            return (
              <button
                key={t.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => openTab(t.key)}
                className={`flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-xs font-semibold ${active ? 'text-brand-dark' : 'text-slate-600'}`}
              >
                <span className={`grid h-8 w-12 place-items-center rounded-full ${active ? 'bg-brand-soft text-brand' : ''}`}>
                  <Icon name={t.icon} className="h-5 w-5" />
                </span>
                <span className="leading-tight">{t.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

/** One word, so the greeting keeps its room. While offline, the strip under the header gives the details. */
function SyncStatus({ online }: { online: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${online ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}
    >
      <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden />
      {online ? 'Synced' : 'Offline'}
    </span>
  )
}

/** Says how many changes wait on this phone to sync. */
function WaitingStrip() {
  const waiting = useWaitingChanges()
  const text =
    waiting === 0
      ? 'New orders save on this phone. They sync when you are back online.'
      : waiting === 1
        ? '1 change waits on this phone. It syncs when you are back online.'
        : `${waiting} changes wait on this phone. They sync when you are back online.`
  return <p className="px-safe border-t border-amber-200 bg-amber-50 py-2 text-sm text-amber-900">{text}</p>
}
