import { PowerSyncDatabase } from '@powersync/web'
import { createClient } from '@supabase/supabase-js'
import { AppSchema } from '../data/schema'
import { config } from './config'
import { SupabaseConnector } from './connector'

/** Sign-in. The session stays in the phone's storage, so the app opens offline without the password. */
export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

/** The phone's local SQLite copy of the Station's data. */
export const db = new PowerSyncDatabase({
  schema: AppSchema,
  database: { dbFilename: 'alzar.sqlite' },
})

export const connector = new SupabaseConnector(supabase, config.powerSyncUrl)
