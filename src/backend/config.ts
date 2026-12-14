/** The three public build values (see .env.example). */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`The build value ${name} is missing. Copy .env.example to .env.local and fill it in.`)
  return value
}

export const config = {
  supabaseUrl: required('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL),
  supabasePublishableKey: required('VITE_SUPABASE_PUBLISHABLE_KEY', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
  powerSyncUrl: required('VITE_POWERSYNC_URL', import.meta.env.VITE_POWERSYNC_URL),
}
