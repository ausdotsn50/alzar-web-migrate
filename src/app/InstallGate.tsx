import type { ReactNode } from 'react'
import { Logo } from '../ui/Icon'
import { FullScreen } from '../ui/Screen'

/** What the gate needs to know about the browser. */
export type Browser = {
  /** The app runs from its Home Screen icon, not in a browser tab. */
  installed: boolean
  userAgent: string
  /** An iPad says it is a Mac. Touch points tell them apart. */
  touchPoints: number
  /** The address to type, for example "app.alzar.workers.dev". */
  address: string
  /** Local development goes past the screen. The live build never does. */
  skip: boolean
}

type Opened = { kind: 'app' } | { kind: 'iphone' } | { kind: 'android' } | { kind: 'computer' } | { kind: 'elsewhere'; openIn: 'Safari' | 'Chrome' }

/** The browser this page runs in. In development, "?install" in the address shows the screen. */
export function thisBrowser(): Browser {
  return {
    installed: matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    address: location.host,
    skip: import.meta.env.DEV && !new URLSearchParams(location.search).has('install'),
  }
}

// Messenger, Facebook, Instagram, LINE, WeChat, TikTok, and other apps' built-in browsers. "; wv)" marks any
// Android web view. None of them can add an app to the Home Screen.
const BUILT_IN_BROWSER = /FBAN|FBAV|FB_IAB|Messenger|Instagram|\bLine\/|MicroMessenger|musical_ly|BytedanceWebview|; wv\)/i

function opened({ installed, userAgent, touchPoints, skip }: Browser): Opened {
  if (installed || skip) return { kind: 'app' }
  const iphone = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
  const android = /Android/.test(userAgent)
  if (iphone && (BUILT_IN_BROWSER.test(userAgent) || /CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent))) return { kind: 'elsewhere', openIn: 'Safari' }
  if (android && BUILT_IN_BROWSER.test(userAgent)) return { kind: 'elsewhere', openIn: 'Chrome' }
  if (iphone) return { kind: 'iphone' }
  if (android) return { kind: 'android' }
  return { kind: 'computer' }
}

/**
 * Alzar runs only as an installed app (ticket #16). In a browser tab it shows only "Install Alzar", with the steps for
 * that phone, so no Order lands in a tab that can lose its data. The app behind it does not start in a tab.
 */
export function InstallGate({ browser, children }: { browser: Browser; children: ReactNode }) {
  const where = opened(browser)
  if (where.kind === 'app') return children
  return (
    <FullScreen>
      <div className="flex flex-col gap-8">
        <div className="flex items-center gap-3">
          <Logo />
          <h1 className="text-xl font-bold text-brand-dark">Install Alzar</h1>
        </div>
        <p className="text-slate-700">Alzar works only from its icon on the Home Screen. Orders logged in a browser tab can be lost.</p>
        {where.kind === 'elsewhere' ? <OpenElsewhere openIn={where.openIn} address={browser.address} /> : <Steps kind={where.kind} />}
      </div>
    </FullScreen>
  )
}

const STEPS = {
  iphone: {
    title: 'On this iPhone, in Safari:',
    steps: ['Tap the Share button, then "Add to Home Screen".', 'Make sure that "Open as Web App" is on, then tap Add.', 'Close Safari and open Alzar from the Home Screen icon.'],
  },
  android: {
    title: 'On this phone, in Chrome:',
    steps: ['Tap the menu (three dots), then "Add to Home screen" or "Install app".', 'Tap Install.', 'Open Alzar from the new icon.'],
  },
  computer: {
    title: 'On this computer:',
    steps: ['In Chrome or Edge, click Install in the address bar.', 'In Safari on a Mac, choose File, then Add to Dock.'],
  },
}

function Steps({ kind }: { kind: keyof typeof STEPS }) {
  const { title, steps } = STEPS[kind]
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
      <ol className="flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      {kind === 'iphone' && (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">
          Did Alzar open here from its icon? Delete that icon, then add Alzar again with "Open as Web App" on.
        </p>
      )}
    </section>
  )
}

function OpenElsewhere({ openIn, address }: { openIn: 'Safari' | 'Chrome'; address: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Open this link in {openIn}</h2>
      <p className="text-slate-700">This browser cannot add Alzar to the Home Screen. Open the menu and choose "Open in {openIn}" or "Open in browser". Or type this address in {openIn}:</p>
      <p className="rounded-xl bg-white p-4 text-center text-lg font-semibold break-all select-all text-brand-dark">{address}</p>
    </section>
  )
}
