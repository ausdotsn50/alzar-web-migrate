import { createClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import recorded from '../test/fixtures/sign-in-response.json'
import { signInWith } from './auth'
import { watchStaffSession, type StaffSession } from './session'

// A sign-in response recorded from the local Supabase stack. Its tokens are signed with the stack's public demo secret.
const SIGNED_IN_AT = (recorded.expires_at - recorded.expires_in) * 1000
const HOUR = 60 * 60 * 1000

/** The phone's storage, which outlives each opening of the app. */
const storage = new Map<string, string>()

/** Opens the app: a new Supabase client on the same storage, with `respond` at its network edge. */
function openApp(respond: () => Promise<Response>) {
  return createClient('https://test.supabase.co', 'sb_publishable_test', {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      storageKey: 'alzar-auth',
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => void storage.set(key, value),
        removeItem: (key) => void storage.delete(key),
      },
    },
    global: { fetch: vi.fn<typeof fetch>(() => respond()) },
  })
}

const json = (status: number, body: unknown) => async () =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const offline = () => Promise.reject(new TypeError('Failed to fetch'))

/** Opens the app with `client` and checks who it shows as signed in, once that has settled. */
async function expectSignedIn(client: ReturnType<typeof openApp>, expected: StaffSession | null) {
  const seen: (StaffSession | null)[] = []
  const stop = watchStaffSession(client, (session) => seen.push(session))
  await vi.waitFor(() => expect(seen.at(-1)).toEqual(expected))
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(seen.at(-1)).toEqual(expected)
  stop()
}

async function signInOnline() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(SIGNED_IN_AT)
  // The app watches the session while the Staff member signs in, as App does.
  const client = openApp(json(200, recorded))
  const seen: (StaffSession | null)[] = []
  const stop = watchStaffSession(client, (session) => seen.push(session))
  expect(await signInWith(client)('mara@station.ph', 'her-password')).toBeNull()
  await vi.waitFor(() => expect(seen.at(-1)).toEqual({ staffId: recorded.user.id }))
  stop()
}

afterEach(() => {
  storage.clear()
  localStorage.clear()
  vi.useRealTimers()
})

describe('Kept sign-in', () => {
  it('opens signed out on a phone that never signed in', async () => {
    await expectSignedIn(openApp(offline), null)
  })

  it('opens signed in after sign-in', async () => {
    await signInOnline()

    await expectSignedIn(openApp(offline), { staffId: recorded.user.id })
  })

  it('opens signed in offline, without the password, after the sign-in token expired', async () => {
    await signInOnline()
    vi.setSystemTime(SIGNED_IN_AT + 3 * HOUR)

    await expectSignedIn(openApp(offline), { staffId: recorded.user.id })
  })

  it('signs the phone out once the server refuses the login, for example after the owner disabled it', async () => {
    await signInOnline()
    vi.setSystemTime(SIGNED_IN_AT + 3 * HOUR)

    // The response the local Supabase stack gives when a disabled login refreshes its token.
    const refused = json(400, { code: 400, error_code: 'user_banned', msg: 'Invalid Refresh Token: User Banned' })
    await expectSignedIn(openApp(refused), null)
  })
})
