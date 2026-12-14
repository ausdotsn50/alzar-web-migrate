import { useEffect, useState, type ReactNode } from 'react'
import { FullScreen, ScreenTitle } from '../ui/Screen'
import { Moved } from './Moved'
import { SectionHeading } from '../ui/Section'

/** What the gate needs to know about the browser. */
export type Browser = {
  /** The app runs from its icon, not in a browser tab. */
  installed: boolean
  userAgent: string
  /** An iPad says it is a Mac, and an Android tablet can say it is a Linux computer. Touch points tell them apart. */
  touchPoints: number
  /** The address to type, for example "app.alzar.workers.dev". */
  address: string
  /** Local development goes past the screen. The live build never does. */
  skip: boolean
}

type OpenIn = 'Safari' | 'Chrome'
type Opened = { kind: 'app' } | { kind: 'iphone' | 'android' | 'computer' } | { kind: 'elsewhere'; openIn: OpenIn }

// A browser tab has the display mode "browser". An installed app has another one, whatever the manifest asks for.
const TAB = '(display-mode: browser)'

/** The browser this page runs in. In development, "?install" in the address shows the screen. */
export function thisBrowser(): Browser {
  return {
    installed: !matchMedia(TAB).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    address: location.host,
    skip: import.meta.env.DEV && !new URLSearchParams(location.search).has('install'),
  }
}

/** The browser, read again when its display mode changes: desktop Chrome moves an installed tab into an app window. */
export function useThisBrowser(): Browser {
  const [browser, setBrowser] = useState(thisBrowser)
  useEffect(() => {
    const tab = matchMedia(TAB)
    const reread = () => setBrowser(thisBrowser())
    tab.addEventListener('change', reread)
    return () => tab.removeEventListener('change', reread)
  }, [])
  return browser
}

// Apps' built-in browsers: Messenger, Facebook, Instagram, LINE, WeChat, TikTok, the Google app, Snapchat, LinkedIn,
// KakaoTalk. "; wv)" marks any Android web view. None of them can add an app to the Home Screen.
const BUILT_IN_BROWSER = /FBAN|FBAV|FB_IAB|Messenger|Instagram|\bLine\/|MicroMessenger|musical_ly|BytedanceWebview|\bGSA\/|Snapchat|LinkedInApp|KAKAOTALK|; wv\)/i
// Browsers on an iPhone other than Safari. The setup checklist uses Safari.
const OTHER_IPHONE_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS/
// Browsers on Android other than Chrome. The setup checklist uses Chrome.
const OTHER_ANDROID_BROWSER = /SamsungBrowser|Firefox|EdgA|OPR\/|UCBrowser|MiuiBrowser|HuaweiBrowser|YaBrowser/

function opened({ installed, userAgent, touchPoints, skip }: Browser): Opened {
  if (installed || skip) return { kind: 'app' }
  const iphone = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
  // An Android tablet, or "Desktop site" on a phone, sends a Linux computer's user agent.
  const android = /Android/.test(userAgent) || (/X11; Linux/.test(userAgent) && touchPoints > 1)
  if (iphone && (BUILT_IN_BROWSER.test(userAgent) || OTHER_IPHONE_BROWSER.test(userAgent))) return { kind: 'elsewhere', openIn: 'Safari' }
  if (android && (BUILT_IN_BROWSER.test(userAgent) || OTHER_ANDROID_BROWSER.test(userAgent))) return { kind: 'elsewhere', openIn: 'Chrome' }
  if (iphone) return { kind: 'iphone' }
  if (android) return { kind: 'android' }
  return { kind: 'computer' }
}

/**
 * Alzar runs only as an installed app (ticket #16). In a browser tab it shows only "Install Alzar", with the steps for
 * that phone, so no Order lands in a tab that can lose its data. The app behind it, `children`, does not load in a tab.
 */
export function InstallGate({ browser, movedTo, children }: { browser: Browser; movedTo?: string | null; children: ReactNode }) {
  const where = opened(browser)
  if (where.kind === 'app') return children
  // At an old address, a tab must not install the old app.
  if (movedTo) return <Moved movedTo={movedTo} />
  return (
    <FullScreen>
      <div className="flex flex-col gap-8">
        <ScreenTitle>Install Alzar</ScreenTitle>
        <p>Alzar works only from its icon on the Home Screen. Orders logged in a browser tab can be lost.</p>
        {where.kind === 'elsewhere' ? <OpenElsewhere openIn={where.openIn} address={browser.address} /> : <Steps kind={where.kind} />}
      </div>
    </FullScreen>
  )
}

const STEPS = {
  iphone: {
    title: 'Steps in Safari',
    steps: ['Tap the Share button, then "Add to Home Screen".', 'If you see "Open as Web App", make sure that it is on. Then tap Add.', 'Close Safari and open Alzar from the Home Screen icon.'],
    already: 'Did Alzar open here from its icon? Delete that icon, then add Alzar again with "Open as Web App" on.',
  },
  android: {
    title: 'Steps in Chrome',
    steps: ['Tap the menu (three dots), then "Add to Home screen" or "Install app".', 'Tap Install.', 'Open Alzar from the new icon.'],
    already: 'Already installed? Close this tab and open Alzar from its icon.',
  },
  computer: {
    title: 'Steps on a computer',
    steps: ['In Chrome or Edge, click Install in the address bar.', 'In Safari on a Mac, choose File, then Add to Dock.'],
    already: 'Already installed? Close this tab and open Alzar from its icon.',
  },
}

function Steps({ kind }: { kind: keyof typeof STEPS }) {
  const { title, steps, already } = STEPS[kind]
  return (
    <section className="flex flex-col gap-4">
      <SectionHeading>{title}</SectionHeading>
      <ol className="flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={step} className="flex items-start gap-3">
            <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand font-semibold text-white">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="rounded-xl bg-amber-50 p-4 text-amber-900">{already}</p>
    </section>
  )
}

function OpenElsewhere({ openIn, address }: { openIn: OpenIn; address: string }) {
  return (
    <section className="flex flex-col gap-4">
      <SectionHeading>Open this link in {openIn}</SectionHeading>
      <p>This browser cannot add Alzar to the Home Screen. Open the menu and choose "Open in {openIn}" or "Open in browser". Or type this address in {openIn}:</p>
      <p className="rounded-xl bg-white p-4 text-center font-semibold break-all select-all text-brand-dark">{address}</p>
    </section>
  )
}
