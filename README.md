# Alzar-WRS

Alzar-WRS is an offline web app (a PWA) that the Station's staff use to log orders. On the phones, its name is Alzar. The plan is in the spec, issue #19. Terms follow `GLOSSARY.md`, and every screen follows `docs/design-principles.md`.

## Parts

- `src/`: the React app. Screens read the phone's local SQLite copy through `src/data/station.ts`.
- `supabase/migrations/`: the shared Postgres database, its rules, and its triggers.
- `supabase/queries/`: saved queries that the owner runs in the Supabase SQL editor.
- `powersync/sync-config.yaml`: the PowerSync Sync Streams, which say what each phone holds.
- `wrangler.jsonc`: the Cloudflare Workers configuration that serves the build.
- `backups/backup.yml`: the nightly Backup job. It runs in the private repo `alzar-wrs-backups`, never in this repo. `scripts/wizard-42-backups.sh` puts it there (ticket #42). To change the job, change this file and the copy in that repo. To see how many records the live app holds, open the newest run of the job, and read the step "Count the records".

## Run it on your computer

You need Node.js 24 and Docker Desktop.

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in the three build values of the test backend.
3. Run `npm run dev`, then open the `Network:` address on a phone on the same Wi-Fi.

## Tests

The tests use two seams (spec #19, "Testing Decisions").

- `npm test` renders the screens on a local PowerSync SQLite copy that has no sync connection.
- `npm run test:db` signs in to a local Supabase stack through Supabase's API. Start the stack first with `npm run db:start`. If you change a migration, run `npm run db:reset`.
- `npm run test:all` runs both.

GitHub runs the type check and both seams on every pull request and every push to `main` (`.github/workflows/checks.yml`). GitHub refuses a merge into `main` until both jobs pass. `test/db/old-phones.test.ts` holds the uploads of the live version and of the next version, so a migration that breaks old phones fails there.

## Owner tasks

Every task that only the owner does is in [docs/owner-runbook.md](docs/owner-runbook.md): logins, the Wipe, the release of a database change, the first entry of old utang, PowerSync, a failed Backup, Rebuild from backup, and a move.

## Deploy

Cloudflare Workers Builds builds every push of this repo (ADR 0003). The Worker's name in the dashboard must be `alzar-wrs`, the same as in `wrangler.jsonc`. In the Worker's build configuration, use these values:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Preview command: `npx wrangler preview`. It needs the `previews` block in `wrangler.jsonc`.
- Build variables: the three names in `.env.example`, under Settings > Builds > Variables and secrets. The Builds section has two tabs, Production (`main`) and Previews Base (every other branch). A value in one tab does not reach the other, so fill in both. A branch copies Previews Base at its first build and keeps that copy. A branch built before a change to Previews Base does not get the change. Production holds the live values (ticket #41). Previews Base holds the test values.

If a build variable is empty, `npm run build` stops and names it. The build then fails in Cloudflare and on GitHub, so you do not get a blank page.

A push to `main` goes live at `alzar-wrs.ausdotsn50.workers.dev`. Each other branch gets its own preview link.

## Database and sync changes

These steps are for the test project. For the live project, the owner does the task "Release a database change" in [docs/owner-runbook.md](docs/owner-runbook.md). The live database and the sync rules change before the merge, because every merge to `main` goes live at once.

1. Apply the migrations with `npx supabase link --project-ref <ref>`, then `npm run db:push`. It must print `Target: project <ref>`.
2. Deploy `powersync/sync-config.yaml` with `npm run sync:deploy`. To see the change first, add `-- --dry-run`. For the live instance, use the PowerSync dashboard: open the instance, then Sync Streams, paste the file, and click Deploy.
3. Run `npm run sync:status`. Make sure that the active configuration lists every table, and that "Initial replication done" is true.
4. For each login, run `supabase/queries/add-staff-member.sql` in the Supabase SQL editor, with its email and name.
5. Run `npm run backend:check -- <app URL>`, with a preview link for the test backend. Without an address, it checks the live app. Make sure that every line starts with ✓.

The two `sync:` scripts need four values in `.env.local`, as in `.env.example`. The owner makes the token at https://dashboard.powersync.com/account/access-tokens. `npx powersync fetch instances` then shows the three ids. To read the test project without changing it, run `npx supabase db query --remote --read-only "<a select query>"`.
