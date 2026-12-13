import { useState } from 'react'
import { useStaffName } from '../data/station'
import { Icon, Logo, type IconName } from '../ui/Icon'
import { Register } from './Register'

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

/** The five tabs, after sign-in and the first download. Register opens first. */
export function Tabs({ staffId }: { staffId: string }) {
  const [tab, setTab] = useState<Tab>('register')
  const name = useStaffName(staffId)

  const { title, subtitle } = TABS.find((t) => t.key === tab)!.heading(name)

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <header className="pt-safe sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="px-safe flex min-h-16 items-center gap-3 py-2">
          <Logo />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl leading-tight font-bold break-words text-brand-dark">{title}</h1>
            <p className="text-sm leading-snug text-slate-600">{subtitle}</p>
          </div>
        </div>
      </header>

      {/* The bottom padding keeps the last tile clear of the fixed tab bar: 64 px for the bar plus 32 px of space. */}
      <main className="px-safe flex-1 pt-4 pb-[calc(env(safe-area-inset-bottom)+96px)]">{tab === 'register' && <Register />}</main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white">
        <div className="px-safe-tight grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.key === tab
            return (
              <button
                key={t.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setTab(t.key)
                  window.scrollTo(0, 0)
                }}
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
