// Runs the PowerSync CLI against the test instance ("Development"), for example `npm run sync:status`.
// It reads PS_ADMIN_TOKEN and the three ids below from the git-ignored .env.local (README, "Database and sync changes").
import { spawnSync } from 'node:child_process'

process.loadEnvFile('.env.local')
const { PS_ADMIN_TOKEN, POWERSYNC_ORG_ID: orgId, POWERSYNC_TEST_PROJECT_ID: projectId, POWERSYNC_TEST_INSTANCE_ID: instanceId } = process.env
if (!PS_ADMIN_TOKEN || !orgId || !projectId || !instanceId) {
  console.error(
    'Add PS_ADMIN_TOKEN, POWERSYNC_ORG_ID, POWERSYNC_TEST_PROJECT_ID, and POWERSYNC_TEST_INSTANCE_ID to .env.local first, with the ids from `npx powersync fetch instances` (README, "Database and sync changes").',
  )
  process.exit(1)
}
// Some commands (status) need all three ids. Others say the org and project ids are a no-op.
const ids = [`--org-id=${orgId}`, `--project-id=${projectId}`, `--instance-id=${instanceId}`]
// npx fetches the CLI on first use. It is not a dependency, because it brings about 440 packages into every `npm ci`.
const run = spawnSync('npx', ['--yes', 'powersync@0.10.7', ...process.argv.slice(2), ...ids], { stdio: 'inherit' })
process.exit(run.status ?? 1)
