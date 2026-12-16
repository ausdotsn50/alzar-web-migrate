import { PowerSyncContext } from '@powersync/react'
import { createClient } from '@supabase/supabase-js'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { changePasswordWith, signOutWith } from '../backend/auth'
import { AccountContext, LAST_USE, type Account } from '../data/account'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA } from '../test/screens'
import { Tabs } from './Tabs'

const DAY = 24 * 60 * 60 * 1000

async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute("INSERT INTO products (id, name, base_price_centavos) VALUES ('p1', 'Round gallon refill', 2800)")
  await markSynced(db)
  return db
}
type Station = Awaited<ReturnType<typeof station>>

/** Logs one Order on the phone, so one change waits in the upload queue. */
async function queueOneChange(db: Station) {
  await db.execute(
    `INSERT INTO orders (id, product_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at)
     VALUES ('o1', 'p1', 'walk-in', 1, 2800, 0, 2800, ?, '2026-12-14T02:00:00.000Z')`,
    [MARA],
  )
}

function fakeAccount(changePassword: Account['changePassword'] = async () => null) {
  const account = { changePassword: vi.fn(changePassword), signOut: vi.fn(async () => {}) }
  return account
}

function openApp(db: Station, account: Account, online = true) {
  return renderWithLocalCopy(
    <AccountContext.Provider value={account}>
      <Tabs staffId={MARA} online={online} />
    </AccountContext.Provider>,
    db,
  )
}

async function openMore(db: Station, account: Account, online = true) {
  openApp(db, account, online)
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  return screen.findByRole('region', { name: 'Account' })
}

afterEach(() => {
  localStorage.clear()
})

describe('Account group', () => {
  it('shows Change password and Sign out', async () => {
    const group = await openMore(await station(), fakeAccount())

    expect(within(group).getByRole('button', { name: 'Change password For your login only' })).toBeInTheDocument()
    expect(await within(group).findByRole('button', { name: 'Sign out Signed in as Mara' })).toBeInTheDocument()
  })
})

describe('Change password', () => {
  async function openSheet(account: Account, online = true) {
    const group = await openMore(await station(), account, online)
    await userEvent.click(within(group).getByRole('button', { name: /^Change password/ }))
    return screen.getByRole('dialog', { name: 'Change password' })
  }

  it('takes the new password twice, at least 8 characters', async () => {
    const account = fakeAccount()
    const sheet = await openSheet(account)
    const save = () => within(sheet).getByRole('button', { name: /password|twice/ })

    expect(save()).toHaveTextContent('Enter a new password')
    expect(save()).toBeDisabled()

    await userEvent.type(within(sheet).getByLabelText('New password'), 'short7!')
    expect(within(sheet).getByText('Use 8 characters or more.')).toBeInTheDocument()
    expect(save()).toBeDisabled()

    await userEvent.type(within(sheet).getByLabelText('New password'), '8')
    await userEvent.type(within(sheet).getByLabelText('New password again'), 'short7!9')
    expect(within(sheet).getByText('The two passwords are not the same.')).toBeInTheDocument()
    expect(save()).toHaveTextContent('Type it the same twice')
    expect(save()).toBeDisabled()

    await userEvent.clear(within(sheet).getByLabelText('New password again'))
    await userEvent.type(within(sheet).getByLabelText('New password again'), 'short7!8')
    expect(save()).toHaveTextContent('Save new password')
    await userEvent.click(save())

    expect(account.changePassword).toHaveBeenCalledWith('short7!8')
    expect(await screen.findByText('Password changed')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Change password' })).toBeNull()
  })

  it('works online only', async () => {
    const sheet = await openSheet(fakeAccount(), false)

    expect(within(sheet).getByText('You are offline. Connect to the internet to change your password.')).toBeInTheDocument()
    await userEvent.type(within(sheet).getByLabelText('New password'), 'long enough')
    await userEvent.type(within(sheet).getByLabelText('New password again'), 'long enough')
    expect(within(sheet).getByRole('button', { name: 'Needs internet' })).toBeDisabled()
  })

  it('says what the server answered, and keeps the sheet open', async () => {
    const sheet = await openSheet(fakeAccount(async () => 'Use a password that is not your old one.'))
    await userEvent.type(within(sheet).getByLabelText('New password'), 'long enough')
    await userEvent.type(within(sheet).getByLabelText('New password again'), 'long enough')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save new password' }))

    expect(await within(sheet).findByText('Use a password that is not your old one.')).toBeInTheDocument()
  })

  it('turns the server answers into words, and sends no email', async () => {
    // The answers Supabase Auth gives to PUT /user.
    const answer = (status: number, body: object) => {
      const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
      // A signed-in session, kept where Supabase keeps it, valid for another hour.
      const session = { access_token: 't', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: MARA } }
      const kept = new Map([['sb-test-auth-token', JSON.stringify(session)]])
      const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
      const client = createClient('https://test.supabase.co', 'sb_publishable_test', { auth: { persistSession: true, autoRefreshToken: false, storage }, global: { fetch } })
      return { fetch, change: changePasswordWith(client) }
    }

    const same = answer(422, { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' })
    expect(await same.change('long enough')).toBe('Use a password that is not your old one.')
    const weak = answer(422, { code: 422, error_code: 'weak_password', msg: 'Password is known to be weak and easy to guess' })
    expect(await weak.change('password')).toBe('This password is too easy to guess. Choose another.')
    const down = answer(503, { code: 503, msg: 'down' })
    expect(await down.change('long enough')).toBe('The password did not change. Try again.')

    const ok = answer(200, { id: MARA, email: 'mara@station.ph' })
    expect(await ok.change('long enough')).toBeNull()
    const [url, init] = ok.fetch.mock.calls.at(-1)!
    expect(String(url)).toBe('https://test.supabase.co/auth/v1/user')
    expect(init?.method).toBe('PUT')
    const body = JSON.parse(String(init?.body))
    expect(body.password).toBe('long enough')
    // No email change and no reauthentication code, so Supabase sends no email.
    expect(body).not.toHaveProperty('email')
    expect(body).not.toHaveProperty('nonce')
  })
})

describe('Sign out', () => {
  async function openSheet(db: Station, account: Account, online = true) {
    const group = await openMore(db, account, online)
    await userEvent.click(await within(group).findByRole('button', { name: /^Sign out/ }))
    return screen.getByRole('dialog', { name: 'Sign out?' })
  }

  it('signs out at once when nothing waits to sync', async () => {
    const account = fakeAccount()
    const sheet = await openSheet(await station(), account)

    expect(within(sheet).getByText('To sign in again on this phone, you need your email and password.')).toBeInTheDocument()
    // The button stays off until the phone has counted the changes that wait to sync.
    const signOut = within(sheet).getByRole('button', { name: 'Sign out' })
    await waitFor(() => expect(signOut).toBeEnabled())
    await userEvent.click(signOut)
    expect(account.signOut).toHaveBeenCalledOnce()
  })

  it('waits until the upload queue is empty, and says how many changes wait', async () => {
    const db = await station()
    await queueOneChange(db)
    const account = fakeAccount()
    const sheet = await openSheet(db, account, false)

    expect(await within(sheet).findByText('1 change waits on this phone to sync. Sign out waits for it, so nothing is lost.')).toBeInTheDocument()
    expect(within(sheet).getByText('Connect to the internet so it can sync.')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sign out' }))

    expect(within(sheet).getByRole('button', { name: 'Waiting for 1 change to sync' })).toBeDisabled()
    expect(account.signOut).not.toHaveBeenCalled()

    await act(() => markSynced(db))
    await vi.waitFor(() => expect(account.signOut).toHaveBeenCalledOnce())
  })
})

describe('30-day sign-out', () => {
  const lastUsed = (daysAgo: number) => localStorage.setItem(LAST_USE, new Date(Date.now() - daysAgo * DAY).toISOString())

  it('signs out an online phone unused for 30 days', async () => {
    lastUsed(31)
    const account = fakeAccount()
    openApp(await station(), account)

    await vi.waitFor(() => expect(account.signOut).toHaveBeenCalledOnce())
  })

  it('keeps a phone used within 30 days, and counts this opening as use', async () => {
    lastUsed(29)
    const account = fakeAccount()
    openApp(await station(), account)

    await vi.waitFor(() => expect(Date.now() - Date.parse(localStorage.getItem(LAST_USE)!)).toBeLessThan(DAY))
    expect(account.signOut).not.toHaveBeenCalled()
  })

  it('does not apply the rule offline, and signs out at the next online moment', async () => {
    lastUsed(45)
    const account = fakeAccount()
    const db = await station()
    const app = openApp(db, account, false)

    await screen.findByRole('button', { name: 'More' })
    await new Promise((r) => setTimeout(r, 300))
    expect(account.signOut).not.toHaveBeenCalled()
    // Using the phone offline after the 30 days does not start them again.
    expect(Date.now() - Date.parse(localStorage.getItem(LAST_USE)!)).toBeGreaterThan(44 * DAY)

    app.rerender(
      <PowerSyncContext.Provider value={db}>
        <AccountContext.Provider value={account}>
          <Tabs staffId={MARA} online />
        </AccountContext.Provider>
      </PowerSyncContext.Provider>,
    )
    await vi.waitFor(() => expect(account.signOut).toHaveBeenCalledOnce())
  })

  it('waits for the upload queue, so the queue stays and no other Staff member uploads it', async () => {
    lastUsed(31)
    const db = await station()
    await queueOneChange(db)
    const account = fakeAccount()
    openApp(db, account)

    await screen.findByRole('button', { name: 'More' })
    await new Promise((r) => setTimeout(r, 300))
    expect(account.signOut).not.toHaveBeenCalled()
    expect(await db.getAll('SELECT id FROM ps_crud')).toHaveLength(1)

    await act(() => markSynced(db))
    await vi.waitFor(() => expect(account.signOut).toHaveBeenCalledOnce())
  })
})

describe('Sign out on the phone', () => {
  /** A Supabase client signed in as Mara, whose network edge answers with `respond`. */
  function signedIn(respond: () => Promise<Response>) {
    const session = { access_token: 't', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: MARA } }
    const kept = new Map([['sb-test-auth-token', JSON.stringify(session)]])
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
    const client = createClient('https://test.supabase.co', 'sb_publishable_test', {
      auth: { persistSession: true, autoRefreshToken: false, storage },
      global: { fetch: vi.fn<typeof globalThis.fetch>(() => respond()) },
    })
    return { client, signedIn: () => kept.has('sb-test-auth-token') }
  }
  const connector = { fetchCredentials: async () => null, uploadData: async () => {} }

  it('refuses while a change waits, and keeps the change and the session', async () => {
    const db = await station()
    await queueOneChange(db)
    const { client, signedIn: still } = signedIn(() => Promise.reject(new TypeError('Failed to fetch')))

    await expect(signOutWith(client, db, connector)()).rejects.toThrow()
    expect(await db.getAll('SELECT id FROM ps_crud')).toHaveLength(1)
    expect(still()).toBe(true)
  })

  it('signs out offline, and clears the local copy and the last use', async () => {
    const db = await station()
    localStorage.setItem(LAST_USE, new Date().toISOString())
    const { client, signedIn: still } = signedIn(() => Promise.reject(new TypeError('Failed to fetch')))

    await signOutWith(client, db, connector)()
    expect(still()).toBe(false)
    expect(await db.getAll('SELECT id FROM staff')).toEqual([])
    expect(localStorage.getItem(LAST_USE)).toBeNull()
  })
})
