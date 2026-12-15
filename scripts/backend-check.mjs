// Checks a deployed backend from outside, with no password: `npm run backend:check -- [app URL]`.
// It reads the three build values from every file of the app, then makes sure that:
//   - every synced table exists in Supabase and is closed to visitors without a login,
//   - the PowerSync instance runs and its Client Auth knows the Supabase project's signing key.
// The default app URL is the live app. A preview link checks the test backend.
// To check a backend before an app uses it, give all three values as flags instead of an app URL:
//   --supabase-url https://<ref>.supabase.co --publishable-key sb_publishable_... --powersync-url https://<id>.powersync.journeyapps.com
// Exit code 0 means every check passed.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const LIVE_APP = 'https://alzar-wrs.ausdotsn50.workers.dev'

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'supabase-url': { type: 'string' },
    'publishable-key': { type: 'string' },
    'powersync-url': { type: 'string' },
  },
})

let failed = false
const pass = (text) => console.log(`✓ ${text}`)
const fail = (text, fix) => {
  failed = true
  console.log(`✗ ${text}`)
  if (fix) console.log(`  ${fix}`)
}

/** fetch with a timeout and three tries: the network to these hosts drops a request now and then. */
async function get(url, init = {}) {
  let last
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
    } catch (error) {
      last = error
    }
  }
  throw new Error(`${url} did not answer after 3 tries (${last?.message})`)
}

/** The app's entry file and every chunk it names. Vite can put the build values in any of them. */
async function appSource(appUrl) {
  const page = await (await get(`${appUrl}/?nocache=${Date.now()}`)).text()
  const entry = page.match(/\/assets\/index-[\w-]+\.js/)?.[0]
  if (!entry) throw new Error(`${appUrl} serves no /assets/index-*.js. Is it the Alzar app?`)
  const main = await (await get(`${appUrl}${entry}`)).text()
  const chunks = [...new Set(main.match(/[\w-]+-[\w-]{8}\.js/g) ?? [])]
  const rest = await Promise.all(chunks.map(async (chunk) => (await get(`${appUrl}/assets/${chunk}`)).text()))
  return [main, ...rest].join('\n')
}

function onlyOne(source, pattern, name) {
  const found = [...new Set(source.match(pattern) ?? [])]
  if (found.length !== 1) throw new Error(`The app holds ${found.length} values that look like ${name}, not 1: ${found.join(', ')}`)
  return found[0]
}

async function buildValues() {
  if (flags['supabase-url'] && flags['publishable-key'] && flags['powersync-url']) {
    return { supabaseUrl: flags['supabase-url'], key: flags['publishable-key'], powerSyncUrl: flags['powersync-url'] }
  }
  const appUrl = (positionals[0] ?? LIVE_APP).replace(/\/$/, '')
  const source = await appSource(appUrl)
  const app = {
    supabaseUrl: onlyOne(source, /https:\/\/[a-z0-9]{20}\.supabase\.co/g, 'a Supabase address'),
    key: onlyOne(source, /sb_publishable_[\w-]+/g, 'a publishable key'),
    powerSyncUrl: onlyOne(source, /https:\/\/[a-z0-9]+\.powersync\.journeyapps\.com/g, 'a PowerSync address'),
  }
  pass(`${appUrl} holds its build values: ${app.supabaseUrl} and ${app.powerSyncUrl}`)
  // A flag replaces the app's value, for example to try another PowerSync instance with the same project.
  return {
    supabaseUrl: flags['supabase-url'] ?? app.supabaseUrl,
    key: flags['publishable-key'] ?? app.key,
    powerSyncUrl: flags['powersync-url'] ?? app.powerSyncUrl,
  }
}

/** The tables that the Sync Streams read. powersync/sync-config.yaml is the one list of them. */
function syncedTables() {
  const config = readFileSync(new URL('../powersync/sync-config.yaml', import.meta.url), 'utf8')
  return [...new Set([...config.matchAll(/\bFROM\s+(\w+)/gi)].map((match) => match[1]))]
}

async function checkTables({ supabaseUrl, key }) {
  for (const table of syncedTables()) {
    const response = await get(`${supabaseUrl}/rest/v1/${table}?select=*&limit=0`, { headers: { apikey: key } })
    const body = await response.json().catch(() => ({}))
    if (body.code === '42501') pass(`Table ${table} exists, and a visitor without a login cannot read it`)
    else if (body.code === 'PGRST205')
      fail(`Table ${table} does not exist in ${supabaseUrl}`, 'Apply the migrations: npx supabase link --project-ref <ref>, then npm run db:push.')
    else if (response.ok) fail(`Table ${table} is open: a visitor without a login can read it`, 'Look at the grants to the anon role.')
    else fail(`Table ${table}: Supabase answered ${response.status} ${body.code ?? ''} ${body.message ?? ''}`)
  }
}

const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

async function checkPowerSync({ supabaseUrl, powerSyncUrl }) {
  const live = await get(`${powerSyncUrl}/probes/liveness`)
  if (!live.ok) {
    fail(`PowerSync at ${powerSyncUrl} answered ${live.status}`, 'In the PowerSync dashboard, make sure that the instance runs. Deploy it again if it stopped.')
    return
  }
  pass(`PowerSync at ${powerSyncUrl} runs`)

  // A token with the project's key id and a fake signature. If Client Auth knows the key, PowerSync finds it and
  // refuses only the signature. If it does not, no key matches, and every phone shows Offline.
  const jwks = await (await get(`${supabaseUrl}/auth/v1/.well-known/jwks.json`)).json()
  const kid = jwks.keys?.[0]?.kid
  if (!kid) {
    console.log('- Client Auth not checked: the Supabase project has no signing key, so it uses the legacy JWT secret.')
    return
  }
  const now = Math.floor(Date.now() / 1000)
  const token = [
    base64url({ alg: jwks.keys[0].alg ?? 'ES256', kid, typ: 'JWT' }),
    base64url({ sub: '00000000-0000-0000-0000-000000000000', aud: 'authenticated', role: 'authenticated', iss: `${supabaseUrl}/auth/v1`, iat: now, exp: now + 600 }),
    'fake-signature',
  ].join('.')
  const response = await get(`${powerSyncUrl}/sync/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Token ${token}` },
    body: '{}',
  })
  const description = (await response.json().catch(() => ({})))?.error?.description ?? `status ${response.status}`
  if (/signature verification failed/i.test(description)) pass(`PowerSync Client Auth knows the signing key of ${supabaseUrl}`)
  else
    fail(
      `PowerSync Client Auth does not know the signing key of ${supabaseUrl} (${description})`,
      'In the PowerSync dashboard, open the instance, then Client Auth. Turn on Use Supabase Auth, then Save and Deploy.',
    )
}

try {
  const values = await buildValues()
  await checkTables(values)
  await checkPowerSync(values)
} catch (error) {
  fail(error.message)
}
process.exit(failed ? 1 : 0)
