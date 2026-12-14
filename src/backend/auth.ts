import { isAuthApiError, type SupabaseClient } from '@supabase/supabase-js'

/** Signs in with email and password. Resolves to null on success, or to the words to show the Staff member. */
export type SignIn = (email: string, password: string) => Promise<string | null>

export function signInWith(client: SupabaseClient): SignIn {
  return async (email, password) => {
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return null
    if (isAuthApiError(error) && error.code === 'invalid_credentials') return 'The email or the password is wrong.'
    if (isAuthApiError(error)) return 'Sign-in did not work. Ask the owner to check your login.'
    return 'Could not reach the server. Try again.'
  }
}
