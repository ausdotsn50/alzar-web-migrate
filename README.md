# Alzar

Alzar is an offline web app (a PWA) that the Station's staff use to log orders. The plan is in the spec, issue #19. Terms follow `GLOSSARY.md`, and every screen follows `docs/design-principles.md`.

## Parts

- `src/`: the React app. Screens read the phone's local SQLite copy through `src/data/station.ts`.
- `supabase/migrations/`: the shared Postgres database, its rules, and its triggers.
- `supabase/queries/`: saved queries that the owner runs in the Supabase SQL editor.
- `powersync/sync-config.yaml`: the PowerSync Sync Streams, which say what each phone holds.
- `wrangler.jsonc`: the Cloudflare Workers configuration that serves the build.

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
