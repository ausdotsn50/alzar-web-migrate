import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { inject } from 'vitest'

const { url, publishableKey, secretKey } = inject('supabase')

const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

/** A client with no login, as a stranger who finds the address would have. */
export function signedOut(): SupabaseClient {
  return createClient(url, publishableKey, noSession)
}

/** A client with the secret key, as the owner's server jobs have: it passes every rule and may run the Wipe. */
export function asOwner(): SupabaseClient {
  return createClient(url, secretKey, noSession)
}

export type TestStaff = { id: string; email: string; name: string; client: SupabaseClient }

/**
 * Makes a login and its Staff member row the way the owner does in the dashboard,
 * then signs in with email and password, the same path as the app.
 */
export async function newStaffMember(name: string): Promise<TestStaff> {
  const serviceClient = asOwner()
  const email = `${name.toLowerCase()}-${randomUUID()}@test.alzar`
  const password = randomUUID()
  const { data, error } = await serviceClient.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  const id = data.user.id
  const { error: staffError } = await serviceClient.from('staff').insert({ id, name })
  if (staffError) throw staffError

  const client = createClient(url, publishableKey, noSession)
  const { error: signInError } = await client.auth.signInWithPassword({ email, password })
  if (signInError) throw signInError
  return { id, email, name, client }
}
