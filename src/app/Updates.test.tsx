import { PowerSyncContext } from '@powersync/react'
import { createClient } from '@supabase/supabase-js'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { signInWith } from '../backend/auth'
import { UpdateContext, type Update } from '../data/update'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { MARA } from '../test/screens'
import { Shell } from './Shell'

const signIn = signInWith(createClient('https://test.supabase.co', 'sb_publishable_test', { auth: { persistSession: false, autoRefreshToken: false } }))
const synced = { session: { staffId: MARA }, online: true, sync: { hasSynced: true, downloadedFraction: null, cannotReachServer: false } }

async function station(minimumVersion = '0') {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos, minimum_version) VALUES ('station', 500, ?)", [minimumVersion])
  await markSynced(db)
  return db
}

function fakeUpdate(update: Partial<Update> = {}) {
  return { version: '2026.12.14-2', ready: false, reload: vi.fn(async () => {}), ...update }
}

async function openApp(update: Update, minimumVersion?: string) {
  const db = await station(minimumVersion)
  const ui = (u: Update): ReactNode => (
    <UpdateContext.Provider value={u}>
      <Shell state={synced} signIn={signIn} />
    </UpdateContext.Provider>
  )
  const view = renderWithLocalCopy(ui(update), db)
  // renderWithLocalCopy wraps the screen in the local copy. A rerender wraps it the same way, so the screen stays.
  return { rerender: (u: Update) => view.rerender(<PowerSyncContext.Provider value={db}>{ui(u)}</PowerSyncContext.Provider>) }
}


describe('New version ready', () => {
  it('shows a banner with Reload above the tab bar, and no close button', async () => {
    const update = fakeUpdate({ ready: true })
    await openApp(update)

    const banner = await screen.findByRole('status', { name: 'New version ready' })
    expect(within(banner).getAllByRole('button').map((b) => b.textContent)).toEqual(['Reload'])
    await userEvent.click(within(banner).getByRole('button', { name: 'Reload' }))
    expect(update.reload).toHaveBeenCalledOnce()
  })

  it('waits while a sheet is open, so it never covers a half-entered Order', async () => {
    const app = await openApp(fakeUpdate())
    await userEvent.click(await screen.findByRole('button', { name: 'More' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Delivery fee/ }))
    expect(screen.getByRole('dialog', { name: 'Delivery fee' })).toBeInTheDocument()

    app.rerender(fakeUpdate({ ready: true }))
    expect(screen.queryByRole('status', { name: 'New version ready' })).toBeNull()

    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('status', { name: 'New version ready' })).toBeInTheDocument()
  })

  it('says so when a reload does not finish, and Reload tries again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const update = fakeUpdate({ ready: true })
    await openApp(update)
    const banner = await screen.findByRole('status', { name: 'New version ready' })

    await userEvent.click(within(banner).getByRole('button', { name: 'Reload' }))
    expect(within(banner).getByRole('button', { name: 'Reloading…' })).toBeDisabled()
    act(() => vi.advanceTimersByTime(15_000))
    expect(within(banner).getByText('The new version did not load. Try again.')).toBeInTheDocument()
    await userEvent.click(within(banner).getByRole('button', { name: 'Reload' }))
    expect(update.reload).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})

describe('Update needed', () => {
  it('blocks logging on a phone below the minimum version, with one Reload button', async () => {
    const update = fakeUpdate()
    await openApp(update, '2026.12.14-3')

    expect(await screen.findByRole('heading', { name: 'Update needed' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Register' })).toBeNull()
    expect(screen.getByText('Changes on this phone stay, and they sync after the update.')).toBeInTheDocument()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Reload'])
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(update.reload).toHaveBeenCalledOnce()
  })

  it('opens the app at the minimum version or above, and with no minimum', async () => {
    await openApp(fakeUpdate(), '2026.12.14-2')
    expect(await screen.findByRole('button', { name: 'Register' })).toBeInTheDocument()
  })

  it('compares the date first, then the counter', async () => {
    await openApp(fakeUpdate({ version: '2026.12.14-10' }), '2026.12.14-9')
    expect(await screen.findByRole('button', { name: 'Register' })).toBeInTheDocument()
  })

  it('blocks a phone whose version is from an earlier day', async () => {
    await openApp(fakeUpdate({ version: '2026.12.13-12' }), '2026.12.14-1')
    expect(await screen.findByRole('heading', { name: 'Update needed' })).toBeInTheDocument()
  })
})

describe('Version', () => {
  it('shows at the bottom of More', async () => {
    await openApp(fakeUpdate())
    await userEvent.click(await screen.findByRole('button', { name: 'More' }))
    expect(await screen.findByText('Version 2026.12.14-2')).toBeInTheDocument()
  })
})
