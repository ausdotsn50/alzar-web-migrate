import { render, screen } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstallGate, useThisBrowser, type Browser } from './InstallGate'

// Real user agents, as each browser sends them.
const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
const IPHONE_MESSENGER =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/470.0.0.36.109;FBBV/612383914;FBDV/iPhone14,7;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/5]'
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const ANDROID_FACEBOOK =
  'Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.48.86;]'
const ANDROID_SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36'
const ANDROID_TABLET_DESKTOP_SITE = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const tab = (userAgent: string, touchPoints = 5): Browser => ({ installed: false, userAgent, touchPoints, address: 'alzar-wrs.ausdotsn50.workers.dev', skip: false })

/** The steps as a screen reader reads them: the circled numbers are hidden from it, and the list numbers them. */
const steps = () => screen.getAllByRole('listitem').map((li) => li.querySelector(':scope > :not([aria-hidden])')?.textContent)

function open(browser: Browser) {
  render(
    <InstallGate browser={browser}>
      <p>Sign in to Alzar</p>
    </InstallGate>,
  )
}

describe('Install Alzar', () => {
  it('opens the app when it runs from the Home Screen icon', () => {
    open({ ...tab(IPHONE_SAFARI), installed: true })

    expect(screen.getByText('Sign in to Alzar')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Install Alzar' })).toBeNull()
  })

  it('shows only the iPhone steps in a Safari tab, with no sign-in', () => {
    open(tab(IPHONE_SAFARI))

    expect(screen.getByRole('heading', { name: 'Install Alzar' })).toBeInTheDocument()
    expect(screen.queryByText('Sign in to Alzar')).toBeNull()
    expect(steps()).toEqual([
      'Tap the Share button, then "Add to Home Screen".',
      'If you see "Open as Web App", make sure that it is on. Then tap Add.',
      'Close Safari and open Alzar from the Home Screen icon.',
    ])
    // An install with "Open as Web App" off opens in Safari and lands here.
    expect(screen.getByText('Did Alzar open here from its icon? Delete that icon, then add Alzar again with "Open as Web App" on.')).toBeInTheDocument()
  })

  it('shows the Android steps in a Chrome tab', () => {
    open(tab(ANDROID_CHROME))

    expect(screen.getByRole('heading', { name: 'Install Alzar' })).toBeInTheDocument()
    expect(steps()).toEqual([
      'Tap the menu (three dots), then "Add to Home screen" or "Install app".',
      'Tap Install.',
      'Open Alzar from the new icon.',
    ])
  })

  it('says to open the link in Safari inside Messenger on an iPhone, or in another iPhone browser', () => {
    open(tab(IPHONE_MESSENGER))
    expect(screen.getByRole('heading', { name: 'Open this link in Safari' })).toBeInTheDocument()
    expect(screen.getByText('alzar-wrs.ausdotsn50.workers.dev')).toBeInTheDocument()
    expect(screen.queryByText('Tap Install.')).toBeNull()
  })

  it('says to open the link in Chrome inside Facebook on Android', () => {
    open(tab(ANDROID_FACEBOOK))
    expect(screen.getByRole('heading', { name: 'Open this link in Chrome' })).toBeInTheDocument()
    expect(screen.getByText('alzar-wrs.ausdotsn50.workers.dev')).toBeInTheDocument()
  })

  it('sends Samsung Internet to Chrome', () => {
    open(tab(ANDROID_SAMSUNG))
    expect(screen.getByRole('heading', { name: 'Open this link in Chrome' })).toBeInTheDocument()
  })

  it('shows the Android steps on an Android tablet that asks for desktop sites', () => {
    open(tab(ANDROID_TABLET_DESKTOP_SITE))
    expect(screen.getByRole('heading', { name: 'Steps in Chrome' })).toBeInTheDocument()
    expect(screen.getByText('Already installed? Close this tab and open Alzar from its icon.')).toBeInTheDocument()
  })

  it('sends Chrome on an iPhone to Safari', () => {
    open(tab(IPHONE_CHROME))
    expect(screen.getByRole('heading', { name: 'Open this link in Safari' })).toBeInTheDocument()
  })

  it('shows the computer steps on a computer', () => {
    open(tab(MAC_CHROME, 0))
    expect(steps()).toEqual([
      'In Chrome or Edge, click Install in the address bar.',
      'In Safari on a Mac, choose File, then Add to Dock.',
    ])
  })

  it('lets local development and the tests past the screen', () => {
    open({ ...tab(ANDROID_CHROME), skip: true })
    expect(screen.getByText('Sign in to Alzar')).toBeInTheDocument()
  })

  describe('in a real browser', () => {
    afterEach(() => vi.unstubAllGlobals())

    /** A browser whose display mode is "browser" (a tab) until `install` runs. */
    function displayMode() {
      let tab = true
      const listeners = new Set<() => void>()
      vi.stubGlobal('matchMedia', (query: string) => ({
        get matches() {
          return query === '(display-mode: browser)' && tab
        },
        addEventListener: (_: string, f: () => void) => listeners.add(f),
        removeEventListener: (_: string, f: () => void) => listeners.delete(f),
      }))
      return { install: () => ((tab = false), listeners.forEach((f) => f())) }
    }

    function LiveGate() {
      return (
        <InstallGate browser={{ ...useThisBrowser(), skip: false }}>
          <p>Sign in to Alzar</p>
        </InstallGate>
      )
    }

    it('opens the app when a tab becomes an app window', () => {
      const mode = displayMode()
      render(<LiveGate />)
      expect(screen.getByRole('heading', { name: 'Install Alzar' })).toBeInTheDocument()

      act(() => mode.install())
      expect(screen.getByText('Sign in to Alzar')).toBeInTheDocument()
    })
  })
})
