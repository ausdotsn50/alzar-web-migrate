# Checks for wizard stages

A check that reads the result ends each wizard stage. An exit code of 0 or the owner's Enter does not prove it. In ticket #41, four stages passed without a change: `supabase db push` exited 0 against the local stack, the project went to the wrong region, PowerSync deployed its example Sync Streams, and Client Auth stayed off.

| Stage changes | Check that reads the result |
|---|---|
| A new Supabase project | `npx supabase projects list -o json`: the project's `region` is `ap-southeast-1` (Singapore). |
| Migrations on a remote project | `npm run db:push` prints `Target: project <ref>`. Then `npm run backend:check` with the three flags: each table exists. |
| PowerSync Client Auth | `npm run backend:check`: "Client Auth knows the signing key". |
| Build values in Cloudflare | `npm run backend:check -- <app URL>`: the app holds the expected addresses. Vite can put them in any chunk, so the script reads every file. |
| Sync Streams on the test instance | `npm run sync:status`: the active configuration lists every table. |

Before a build uses the backend, give `backend:check` the values as flags: `--supabase-url`, `--publishable-key`, and `--powersync-url`.

For a check that a script cannot do, the stage asks the owner one yes or no question about one thing on the screen. For example: "Does the Sync Streams editor start with `# PowerSync Sync Streams`?"
