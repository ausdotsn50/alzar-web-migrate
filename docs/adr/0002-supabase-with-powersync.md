# Use Supabase with PowerSync for shared data and offline sync

The PWA uses Supabase Free for the shared Postgres database and for sign-in. PowerSync Cloud Free syncs that database with a local SQLite copy on each phone. A phone writes to its local copy and queues each change. When it is online, the queue uploads the change to Supabase under the staff member's own login.

The server enforces every business rule. Database rules refuse anyone who is not signed in. Postgres triggers record who made each change and write the Change log. A pg_cron job runs the Wipe. No phone can skip these rules, because they do not run on the phone.

The cost is two free services that each stop after about 7 days without use. A scheduled ping keeps Supabase awake. After a long closure, the owner redeploys PowerSync once.

## Considered Options

- Firestore alone. It has offline writes built in and needs the least code. Rejected because the free Spark plan has no Cloud Functions and no automatic deletes. So it cannot run the Wipe or write the Change log on the server.
- Supabase with RxDB. One hosted service, so only one idle rule. Rejected because RxDB makes every phone download deleted rows, settles conflicts on each phone instead of the server, and its Supabase plugin license is unclear.
- Zero, InstantDB, Replicache, ElectricSQL, PocketBase, Turso, and Cloudflare D1. Dropped during research: no offline writes, closing, in maintenance mode, read-only sync, no free host, beta sync, or all sync and sign-in built by hand.

## Consequences

- The deleted items screen and Restore work only online, because the sync filter keeps deleted items off the phones.
- The Change log also works only online, because the server writes its lines when a change syncs. A copy on a phone would miss that phone's own unsynced changes.
- Supabase Free's ban does not sign out a phone that is already signed in. To disable a login, the owner bans it and runs a saved query that removes its sessions. Sign-in tokens last 1 hour.
- After PowerSync is redeployed, its old replication slot (its connection to Postgres) stays in Supabase and grows the write log until someone removes it.

Research: [Which free-tier backends give a shared database with offline sync for a web app?](https://github.com/ausdotsn50/alzar-web-migrate/issues/3). Decision: [Choose the backend and sync approach](https://github.com/ausdotsn50/alzar-web-migrate/issues/8).
