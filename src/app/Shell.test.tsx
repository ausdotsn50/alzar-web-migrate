import { createClient } from '@supabase/supabase-js'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { signInWith } from '../backend/auth'
import { openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { Shell, type ShellState } from './Shell'

const MARA = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a10'

/** A Supabase client whose network edge answers with `respond`. */
function fakeServer(respond: () => Promise<Response>) {
  const fetch = vi.fn<typeof globalThis.fetch>(() => respond())
  const client = createClient('https://test.supabase.co', 'sb_publishable_test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  })
  return { fetch, signIn: signInWith(client) }
}

const signedOut: ShellState = { session: null, online: true, sync: { hasSynced: false, downloadedFraction: null, cannotReachServer: false } }

describe('Sign-in', () => {
  it('says that sign-in needs internet and keeps the button off while offline', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('Failed to fetch')))
    renderWithLocalCopy(<Shell state={{ ...signedOut, online: false }} signIn={signIn} />, await openLocalCopy())

    expect(screen.getByText('Sign-in needs internet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
  })

  it('tells a Staff member who forgot the password to ask the owner', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('Failed to fetch')))
    renderWithLocalCopy(<Shell state={signedOut} signIn={signIn} />, await openLocalCopy())

    expect(screen.getByText('Forgot your password? Ask the owner.')).toBeInTheDocument()
  })

  it('takes an email and a password', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('Failed to fetch')))
    renderWithLocalCopy(<Shell state={signedOut} signIn={signIn} />, await openLocalCopy())

    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
  })

  it('says so when the email and password do not match a login', async () => {
    // The response the local Supabase stack gives for a wrong password.
    const { signIn, fetch } = fakeServer(async () =>
      new Response(JSON.stringify({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      }),
    )
    renderWithLocalCopy(<Shell state={signedOut} signIn={signIn} />, await openLocalCopy())

    await userEvent.type(screen.getByLabelText('Email'), 'mara@station.ph')
    await userEvent.type(screen.getByLabelText('Password'), 'not-her-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('The email or the password is wrong.')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledOnce()
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({ email: 'mara@station.ph', password: 'not-her-password' })
  })

  it('says so when the server cannot be reached', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('Failed to fetch')))
    renderWithLocalCopy(<Shell state={signedOut} signIn={signIn} />, await openLocalCopy())

    await userEvent.type(screen.getByLabelText('Email'), 'mara@station.ph')
    await userEvent.type(screen.getByLabelText('Password'), 'her-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Could not reach the server. Try again.')).toBeInTheDocument()
  })
})

describe('Getting the station\'s data', () => {
  const signedIn = { session: { staffId: MARA }, online: true }

  it('shows a progress bar until the first full download ends', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('unused')))
    renderWithLocalCopy(<Shell state={{ ...signedIn, sync: { hasSynced: false, downloadedFraction: 0.4, cannotReachServer: false } }} signIn={signIn} />, await openLocalCopy())

    expect(screen.getByRole('heading', { name: "Getting the station's data" })).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('says that the connection dropped and that it continues by itself', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('unused')))
    renderWithLocalCopy(
      <Shell state={{ ...signedIn, online: false, sync: { hasSynced: false, downloadedFraction: 0.4, cannotReachServer: false } }} signIn={signIn} />,
      await openLocalCopy(),
    )

    expect(screen.getByText('The connection dropped. The download continues by itself when the phone is back online.')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('says that the connection dropped when the phone has a network but cannot reach the server', async () => {
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('unused')))
    renderWithLocalCopy(
      <Shell state={{ ...signedIn, online: true, sync: { hasSynced: false, downloadedFraction: 0.4, cannotReachServer: true } }} signIn={signIn} />,
      await openLocalCopy(),
    )

    expect(screen.getByText('The connection dropped. The download continues by itself when the phone is back online.')).toBeInTheDocument()
  })

  it('opens Register once the first download has ended, even offline', async () => {
    const db = await openLocalCopy()
    await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('unused')))
    renderWithLocalCopy(<Shell state={{ ...signedIn, online: false, sync: { hasSynced: true, downloadedFraction: null, cannotReachServer: false } }} signIn={signIn} />, db)

    expect(await screen.findByRole('heading', { name: 'Hi, Mara' })).toBeInTheDocument()
  })

  it('says Offline in the header when the phone has a network but cannot reach the server', async () => {
    const db = await openLocalCopy()
    await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
    const { signIn } = fakeServer(() => Promise.reject(new TypeError('unused')))
    renderWithLocalCopy(<Shell state={{ ...signedIn, online: true, sync: { hasSynced: true, downloadedFraction: null, cannotReachServer: true } }} signIn={signIn} />, db)

    expect(within(await screen.findByRole('banner')).getByText('Offline')).toBeInTheDocument()
  })
})
