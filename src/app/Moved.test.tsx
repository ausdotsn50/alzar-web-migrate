import { createClient } from '@supabase/supabase-js'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { signInWith } from '../backend/auth'
import { AccountContext } from '../data/account'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { MARA } from '../test/screens'
import { Shell, type ShellState } from './Shell'

const signIn = signInWith(createClient('https://test.supabase.co', 'sb_publishable_test', { auth: { persistSession: false, autoRefreshToken: false } }))
const NEW = 'https://alzar.web.app'
const synced: ShellState = { session: { staffId: MARA }, online: true, sync: { hasSynced: true, downloadedFraction: null, cannotReachServer: false }, movedTo: NEW }

async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await markSynced(db)
  return db
}

describe('Alzar has moved', () => {
  it('shows only the notice with the new link and Sign out, so nobody logs new orders', async () => {
    const account = { changePassword: vi.fn(), signOut: vi.fn(async () => {}) }
    renderWithLocalCopy(
      <AccountContext.Provider value={account}>
        <Shell state={synced} signIn={signIn} />
      </AccountContext.Provider>,
      await station(),
    )

    expect(screen.getByRole('heading', { name: 'Alzar has moved' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'alzar.web.app' })).toHaveAttribute('href', NEW)
    expect(screen.queryByRole('button', { name: 'Register' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    const sheet = screen.getByRole('dialog', { name: 'Sign out?' })
    // The button stays off until the phone has counted the changes that wait to sync.
    const signOut = within(sheet).getByRole('button', { name: 'Sign out' })
    await waitFor(() => expect(signOut).toBeEnabled())
    await userEvent.click(signOut)
    expect(account.signOut).toHaveBeenCalledOnce()
  })

  it('shows the notice with no sign-in after Sign out', async () => {
    renderWithLocalCopy(<Shell state={{ ...synced, session: null }} signIn={signIn} />, await station())

    expect(screen.getByRole('heading', { name: 'Alzar has moved' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
  })

})
