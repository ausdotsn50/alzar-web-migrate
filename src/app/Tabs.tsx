import { useEffect, useRef, useState } from 'react'
import { LAST_USE, unusedTooLong, useAccount } from '../data/account'
import { useStaffName, useWaitingChanges, useWaitingChangesOrLoading } from '../data/station'
import { Icon, Logo, type IconName } from '../ui/Icon'
import { Customers } from './Customers'
import { More } from './More'
import { Products } from './Products'
import { OrderNotices } from './OrderNotices'
import { Register } from './Register'
import { Today } from './Today'

type Tab = 'register' | 'today' | 'products' | 'customers' | 'more'

const todayFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric' })

/** The tabs in order. Register greets the Staff member. Other tabs name the tab and say what it holds. */
const TABS: { key: Tab; label: string; icon: IconName; heading: (staffName: string | null) => { title: string; subtitle: string } }[] = [
  { key: 'register', label: 'Register', icon: 'register', heading: (name) => ({ title: name ? `Hi, ${name}` : 'Hi', subtitle: 'Log an order below' }) },
  { key: 'today', label: 'Today', icon: 'today', heading: () => ({ title: 'Today', subtitle: todayFormat.format(new Date()) }) },
  { key: 'products', label: 'Products', icon: 'bottle', heading: () => ({ title: 'Products', subtitle: 'Names and prices' }) },
  { key: 'customers', label: 'Customers', icon: 'person', heading: () => ({ title: 'Customers', subtitle: 'Names and addresses' }) },
  { key: 'more', label: 'More', icon: 'more', heading: () => ({ title: 'More', subtitle: 'Settings and records' }) },
]

/**
 * The five tabs, after sign-in and the first download. Register opens first.
 * `online` is whether the phone can reach the server. The header shows it as Synced or Offline.
 */
export function Tabs({ staffId, online }: { staffId: string; online: boolean }) {
  const [tab, setTab] = useState<Tab>('register')
  const name = useStaffName(staffId)
  useSignOutWhenUnused(online)

  const { title, subtitle } = TABS.find((t) => t.key === tab)!.heading(name)
  const openTab = (t: Tab) => {
    setTab(t)
    window.scrollTo(0, 0)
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

      {/* The bottom padding keeps the last tile clear of the fixed tab bar: 64 px for the bar plus 32 px of space. */}
      <main className="px-safe flex-1 pt-4 pb-[calc(env(safe-area-inset-bottom)+96px)]">
        <OrderNotices staffId={staffId} />
        {tab === 'register' && <Register staffId={staffId} onOpenToday={() => openTab('today')} />}
        {tab === 'today' && <Today staffId={staffId} />}
        {tab === 'products' && <Products staffId={staffId} />}
        {tab === 'customers' && <Customers staffId={staffId} />}
        {tab === 'more' && <More staffId={staffId} online={online} />}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white">
        <div className="px-safe-tight grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.key === tab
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

/**
 * The 30-day sign-out (ticket #5, point 8): Supabase session limits are a paid feature, so the app applies the rule.
 * Each opening and each return to the app counts as use, offline too. Only an online phone applies the rule, and it
 * waits until the upload queue is empty: the queue stays, and no other Staff member uploads this one's changes.
 */
function useSignOutWhenUnused(online: boolean) {
  const { signOut } = useAccount()
  const waiting = useWaitingChangesOrLoading()
  const [returns, setReturns] = useState(0)
  const leaving = useRef(false)
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && setReturns((n) => n + 1)
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])
  useEffect(() => {
    if (leaving.current) return
    if (online && unusedTooLong(localStorage.getItem(LAST_USE), new Date())) {
      if (waiting !== 0) return
      leaving.current = true
      signOut().catch(() => (leaving.current = false))
      return
    }
    localStorage.setItem(LAST_USE, new Date().toISOString())
  }, [online, waiting, returns, signOut])
}
