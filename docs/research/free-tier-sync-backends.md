# Free-tier backends for a shared database with offline sync

Ticket: [#3](https://github.com/ausdotsn50/alzar-web-migrate/issues/3). Map: [#1](https://github.com/ausdotsn50/alzar-web-migrate/issues/1).
Checked on 2026-12-13 against official pricing pages, official docs and vendor GitHub repos. Free tiers change often, so check the linked pages again before you build.

## The question

Which free-tier backends give a shared online database for a web app (PWA)? Two or more phones must use it. Offline writes must sync later.

## Our load

- 2 or more phones (iPhone and a small Android) log 50 to 200 **Orders** a day.
- An **Order** is one row: one **Product**, one quantity, one **Customer**, one time ([GLOSSARY.md](../../GLOSSARY.md)).
- 200 Orders a day is about 73,000 rows a year. Small rows like these fit well inside 500 MB for years. This is an estimate, not a measurement.
- So every free tier below has enough storage and write quota. The real differences are offline writes, conflicts, pausing, sign-in and lock-in.

## Summary table

"Pause" means the service stops or deletes your instance after a period without use.

| Option | Still offered? | Free limits that matter | Pause or idle rule | Offline writes in the browser | Conflicts | Sign-in included | Lock-in and export |
| - | - | - | - | - | - | - | - |
| **Supabase** (alone) | Yes | 500 MB DB per project, 5 GB egress, 2 active projects, unlimited API requests [1] | Paused after 1 week of inactivity [1] | None built in. Needs PowerSync or RxDB [10] | Not applicable alone | Yes, 50,000 MAU [1] | Low. Plain Postgres. Export with `supabase db dump` [8] |
| **Firebase Firestore** | Yes | 1 GiB stored, 50K reads/day, 20K writes/day, 20K deletes/day, 10 GiB egress/month [11] | None listed. Daily quotas reset at midnight Pacific [13] | Built in, but off by default on web [12] | Last write wins per document [12] | Yes, 50K MAU [11] | High. Managed export needs the paid Blaze plan [16] |
| **Cloudflare D1 + Workers** | Yes | D1: 5M rows read/day, 100K rows written/day, 500 MB per DB, 5 GB total [17][18]. Workers: 100K requests/day [20] | None listed. Daily limits reset 00:00 UTC [17] | None built in. You write your own queue and sync | You design it | No | Low. `wrangler d1 export` gives a SQL file [21] |
| **Cloudflare Durable Objects** | Yes | 100K requests/day, 5M rows read/day, 100K rows written/day, 5 GB [19] | None listed | None built in | You design it | No | Medium. Data lives inside your Worker code's objects |
| **PocketBase** on a free host | Software yes. Free host: weak | Depends on host. No good free host found (see notes) | Render free spins down after 15 min and loses local files [26] | None built in [22] | Not applicable | Yes: password, OTP, OAuth2, MFA [24] | Low. One SQLite file in `pb_data` [23] |
| **Turso** | Yes | 5 GB, 500M rows read/month, 10M rows written/month, 3 GB syncs/month [27] | None listed on pricing page [27] | Turso Sync, **beta** [28]. Browser WASM example exists [30] | "Last push wins" [29] | No. JWKS with Clerk or Auth0 only during beta [31] | Low. SQLite |
| **PowerSync** (sync layer) | Yes | 2 GB synced/month, 50 peak concurrent clients, 500 MB hosted, 2 instances [32] | Deprovisioned after 7 days with no deploys or client connections [33] | Yes. Local SQLite plus an upload queue [34][35] | Your backend decides. Simple backend gives per-field last write wins [34] | Uses your backend's auth, for example Supabase Auth [36] | Low. Data stays in your Postgres. Service is open source (Apache-2.0) [37] |
| **RxDB** (client library) | Yes, Apache-2.0 [42] | Library is free. Dexie storage is free. IndexedDB and OPFS storages are paid (Pro, $99/month) [39] | None (runs in the browser) | Yes. Local writes, push and pull later [38] | Client-side handler. Default: server state wins [38] | Uses the backend's auth | Low. Plugins for Supabase, Firestore, HTTP and more [38][40] |
| **ElectricSQL** | Yes (moved to electric.ax) | Pay-as-you-go. Usage under $5/month waived. No card to start [43] | Not stated | No. Electric syncs reads only. Writes are your job [44] | You design it | No | Low. Data stays in your Postgres |
| **Replicache** | Maintenance mode [45] | Free and open source [45] | Not applicable | Yes, but no new features | Not applicable | No | Low |
| **Zero** | Yes, 1.0 since March 2026 [46] | Self-hosted `zero-cache` server [47] | Not applicable | **No. Writes are rejected while offline** [48] | Not applicable | No | Low. Postgres |
| **InstantDB** | **Cloud closing.** New signups closed. Cloud apps shut down 2027-08-31 [49] | Not applicable | Not applicable | Not checked further | Not applicable | Not applicable | Open source, self-host only [49] |

## Per-option notes

### Supabase

- **Limits.** The Free plan gives 500 MB of database per project and 2 active projects. It includes 5 GB egress and 1 GB file storage. Auth allows 50,000 monthly active users. Realtime allows 200 peak connections and 2 million messages [1]. All plans include unlimited API requests [1].
- **Pause.** "Free projects are paused after 1 week of inactivity" [1]. The production checklist repeats this: Free projects with low activity over 7 days get paused [2]. You restore a paused project from the dashboard. You have a 1-year window for a one-click restore [3]. Paused projects do not count toward the 2-project limit [4].
- **Over quota.** Supabase notifies you. If you stay over, "service restrictions will apply" [5]. The FAQ describes restrictions for Free, not charges [5].
- **Offline writes.** Supabase docs describe no offline write queue for the web client. A search of the full Supabase docs found no such feature [10]. You need a sync layer: PowerSync [36] or RxDB's Supabase plugin [40].
- **Sign-in.** Supabase Auth supports email and password, magic links, one-time passwords, social sign-in and SSO. It works with Row Level Security (RLS), which limits each user's access row by row [6]. Free plan includes 50,000 MAU [1].
- **Lock-in and export.** The database is Postgres. Free projects get no automatic daily backups. Supabase tells Free users to export regularly with `supabase db dump` [8]. Free plan backups are not downloadable [2].

### Firebase (Cloud Firestore)

- **Limits.** Spark (no-cost) plan, Standard edition: 1 GiB stored, 10 GiB egress a month, 50K document reads a day, 20K writes a day, 20K deletes a day [11]. One free database per project [13]. Quotas reset around midnight Pacific time [13].
- **Fit for our load.** 200 Orders a day uses far less than 20K writes. Reads need more care: Firestore counts each document a query returns. A report that scans many months of Orders uses thousands of reads in one go. This is an estimate from the quota model, not a test.
- **Offline writes.** Built in. On web, persistence is **off by default**. You turn it on with `persistentLocalCache` in `initializeFirestore`. Use `persistentMultipleTabManager()` for more than one tab [12]. Web persistence works only in Chrome, Safari and Firefox [12]. When the device is back online, Firestore sends the local changes to the server [12].
- **Offline limits.** Transactions fail offline. Batched writes still work offline [14]. Offline queries only see cached documents [12]. The offline page does not say outright that pending writes survive a page reload. Test this on an iPhone before relying on it.
- **Conflicts.** For many changes to the same document, the last write wins [12]. You cannot plug in your own rule without extra tooling such as RxDB's Firestore plugin [41].
- **Sign-in.** Firebase Authentication on Spark includes 50K MAU [11]. Email and password, Google and anonymous sign-in work on web [15]. The pricing page lists phone sign-in as "Not applicable" on Spark [11].
- **Lock-in and export.** Highest of the shortlist. Data is in Google's document format. The managed export service needs the Blaze plan (billing on). Its output is LevelDB log format, not CSV or SQL [16]. On Spark you export with your own code.

### Cloudflare (D1, Workers, Durable Objects)

- **D1 limits (Workers Free).** You get 5 million rows read and 100,000 rows written a day [17]. You get 10 databases of up to 500 MB each, and 5 GB per account [18]. Daily limits reset at 00:00 UTC [17]. 7-day point-in-time recovery [18].
- **Workers limits.** 100,000 requests a day and 10 ms CPU per request. Static asset requests are free and unlimited [20]. So Cloudflare can also host the PWA files.
- **Durable Objects limits.** 100,000 requests a day, 13,000 GB-s a day, 5M SQLite rows read, 100K rows written, 5 GB stored. Free plan can only use SQLite-backed Durable Objects [19].
- **Pause.** None of these pages lists a pause after inactivity [17][19][20].
- **Offline writes.** Cloudflare gives no browser offline client. You write an IndexedDB queue and a sync API in a Worker yourself, or use RxDB's HTTP replication against a Worker [38].
- **Conflicts.** You design the rule.
- **Sign-in.** None of the D1, Workers or Durable Objects pages lists a user sign-in service [17][19][20]. You build it or bring another provider.
- **Lock-in and export.** Low for D1. `wrangler d1 export <db> --remote --output=./database.sql` writes a SQL file. An export blocks other requests while it runs [21].

### PocketBase on a free host

- **What it is.** One executable with SQLite, realtime subscriptions, built-in auth and an admin UI [22]. The docs show v0.43.1 [22].
- **Maturity.** "Full backward compatibility is not guaranteed before reaching v1.0.0" [25]. The docs say it is "NOT recommended for production critical applications yet" [22].
- **Offline writes.** The docs describe no offline sync in the JS SDK [22]. You add your own queue or RxDB.
- **Sign-in.** Built in: password, email OTP, OAuth2 and MFA [24].
- **Export.** Copy the `pb_data` folder, or use the built-in backups to local disk or S3 [23].
- **Free hosting is the problem.** PocketBase needs a persistent disk [23].
  - PocketHost lists only paid plans now, from $9.99 per instance a month [50].
  - Render free web services spin down after 15 minutes idle, take about a minute to wake, and **lose local files** on restart. They cannot attach disks [26]. That loses the database.
  - Fly.io has a Free plan with "$5 of usage every month once you add a card". A card is required [51]. The smallest machine is $2.19 a month and volumes are $0.15 per GB a month [51]. That fits under $5, but the page does not say what happens above $5. It is "free" only with a card on file.
  - Google Cloud's free e2-micro VM runs only in 3 US regions and needs a billing account [52].
  - The Oracle Cloud free page blocked our fetch (HTTP 403). Not verified.

### Turso

- **Limits.** The Free plan gives 100 databases and 5 GB [27]. Each month you get 500 million rows read, 10 million rows written and 3 GB of syncs. Point-in-time restore covers 1 day [27]. The pricing page lists no pause rule [27].
- **Offline writes.** Turso Sync keeps a local database file. Reads and writes are local. You call `push()` and `pull()` to sync. "All changes are safely stored in the local database file until they can be synced" [28]. Turso lists Turso Sync as **beta** (page updated 2026-11-29) [53]. A browser (WASM) example with two-way sync exists in the official repo [30].
- **Conflicts.** "Last push wins." On pull, unpushed local changes are rolled back, remote changes applied, then local changes replayed [29].
- **Sign-in.** No user sign-in. SDKs need an auth token. Your auth provider can issue tokens through JWKS, but "during the Turso Beta, we only support Clerk & Auth0" [31].
- **Lock-in.** Low. SQLite, MIT licence [54].

### PowerSync (sync layer)

- **Limits (PowerSync Cloud Free).** You get 2 GB synced a month and 50 peak concurrent clients. It hosts up to 500 MB. You get up to 2 instances, each with 1 source database [32]. Supports Postgres, MongoDB, MySQL and SQL Server [32].
- **Idle rule.** Free instances "that have had no deploys or client connections for over 7 days will be deprovisioned". You restart by redeploying, which re-syncs data to devices [33]. The pricing page also mentions 2 weeks in one place. The docs say 7 days [32][33].
- **Offline writes.** The app writes to local SQLite in the browser. Each change goes into an ordered upload queue. The SDK calls your `uploadData()` to send it to your backend. Failed uploads stay in the queue and retry [35]. On web, `vfs: 'auto'` picks OPFS storage. PowerSync suggests `OPFSCoopSyncVFS` for apps with many Safari users, because of a known Safari issue [55].
- **Conflicts.** Server-authoritative. Your backend decides. A simple backend gives per-field last write wins. PowerSync recommends "deletes always win" and lets the server reject writes, for example to a completed Order [34]. Rejected writes are rolled back on the device after sync [35].
- **Sign-in.** PowerSync does not authenticate writes. Your write endpoint must do it [35]. It has an official Supabase guide, including Supabase Auth [36].
- **Watch out.** On Supabase Free, WAL (Postgres's change log) can fill the small disk while PowerSync is connected. The guide gives settings to cap it [36].
- **Lock-in.** Low. Data stays in your own Postgres. A free self-hosted Open Edition exists [32]. The service repo is Apache-2.0 [37].

### RxDB (client library)

- **Cost.** The core is free (Apache-2.0). The free tier includes the Dexie (IndexedDB) storage. The faster IndexedDB and OPFS storages are in Pro at $99 a month, billed yearly [39]. The premium page lists some storages in both columns, so check with RxDB [39].
- **Offline writes.** While offline, the app reads and writes locally. When online, it resumes replication [38].
- **Conflicts.** Resolved on the client. By default the server state wins, so a phone that was offline a long time does not overwrite newer changes. You can write your own handler [38].
- **Backends.** Plugins include Supabase, Firestore, CouchDB, GraphQL, HTTP and WebSocket [38]. The Supabase and Firestore plugins are in the open-source repo [42].
- **Supabase plugin rules.** Text primary keys, a `_modified` timestamp column, a `_deleted` flag instead of hard deletes, and the table added to Supabase Realtime [40].

### ElectricSQL

- Moved from electric-sql.com to electric.ax [43].
- Pay-as-you-go. Usage under $5 a month is waived. No card to start [43].
- "Electric does read-path sync." It syncs data out of Postgres. Offline writes need one of four patterns that you build [44]. You still need a Postgres host.

### Replicache and Zero

- Replicache is "now in maintenance mode". It is free and open source. It tells existing users to move to Zero [45].
- Zero reached 1.0 in March 2026 [46]. It needs Postgres and a `zero-cache` server [47]. Zero **does not support offline writes**: writes are rejected while disconnected [48]. That rules it out for this app.

### InstantDB

- The Instant team joined OpenAI. "New signups are closed." Cloud apps shut down on 2027-08-31. Backups stay until 2028-08-31 [49].
- Instant stays open source for self-hosting [49]. Not a fit for a free hosted backend.

## Cross-cutting: storage on iPhone

- Safari deletes a website's script-written storage (IndexedDB, LocalStorage, service worker data) after 7 days of Safari use without visits. Home Screen web apps "have their own counter of days of use", so daily use keeps data [56].
- Without persistent mode, browser storage is best-effort and can be evicted. Apps can ask with `navigator.storage.persist()`. WebKit decides, and being a Home Screen web app helps [57].
- So every option above: install the PWA to the Home Screen, ask for persistent storage, and sync often. Unsynced Orders live only on the phone until they upload.

## What this means for the decision

Trade-offs:

- **Built-in offline vs. bolt-on.** Only Firestore has offline writes built into its own web SDK. Supabase, Cloudflare, PocketBase and Turso need a sync layer or custom code. Turso Sync is still beta.
- **Conflict control.** Firestore uses last write wins per document, with no hook. PowerSync and RxDB let you set rules, such as "deletes win" or "reject edits to a completed Order". This matters for the open map question about an offline Order whose Customer was deleted.
- **Pause risk.** Supabase pauses after 1 week of inactivity. PowerSync Free deprovisions after 7 days without connections. Daily use avoids both. A long closure, for example a holiday week, can trigger them. Firestore and Cloudflare list no pause.
- **Lock-in.** Postgres (Supabase), SQLite (D1, Turso, PocketBase) and PowerSync are easy to leave. Firestore is the hardest to export on the free plan.
- **Sign-in.** Supabase, Firebase and PocketBase include it. Cloudflare and Turso do not.
- **Card on file.** Supabase, Firebase Spark, Cloudflare Free and Turso Free did not show a card requirement on the pages we read. Fly.io (for PocketBase) needs a card.

Shortlist for the decision ticket:

1. **Supabase + PowerSync Cloud.** Postgres, built-in auth with RLS, real offline queue, server-side conflict rules. Cost: two services, each with a 7-day idle rule, and more setup.
2. **Firebase Firestore alone.** One vendor, built-in offline and auth, least code. Cost: last write wins only, no offline transactions, highest lock-in, read quota to watch for reports.
3. **Supabase + RxDB (free Dexie storage).** One hosted service. Client-side conflict handler. Cost: more schema rules (`_modified`, `_deleted`) and more code than PowerSync. The best storages are paid.

Dropped:

- Zero: no offline writes.
- InstantDB: cloud closing.
- Replicache: maintenance mode.
- ElectricSQL: writes are DIY, and it still needs Postgres.
- PocketBase: no solid free host without a card. Still pre-1.0.
- Turso: Sync is beta. Auth works only with Clerk or Auth0.
- Cloudflare D1 alone: generous and no pause, but offline sync and auth are all custom. Keep Cloudflare in mind as a host for the PWA files.

## Not confirmed

- Whether Firestore's web pending writes survive a full page reload or app close. The offline page does not say so directly [12].
- What counts as "activity" for the Supabase pause, and whether PowerSync's replication connection keeps a project awake.
- Cloudflare Zero Trust (Access) free user count. The plans page did not render for our fetch.
- Oracle Cloud Always Free terms (page returned HTTP 403).
- Dexie Cloud pricing (page timed out). It is another offline-first option not in the ticket list.
- Fly.io's action above the $5 Free plan allowance.
- Whether the RxDB Supabase plugin needs a premium licence. It is in the open-source repo [42], but its page does not say.

## Sources

- [1] Supabase pricing: https://supabase.com/pricing
- [2] Supabase production checklist: https://supabase.com/docs/guides/deployment/going-into-prod
- [3] Supabase upgrading (paused project restore window): https://supabase.com/docs/guides/platform/upgrading
- [4] Supabase billing: https://supabase.com/docs/guides/platform/billing-on-supabase
- [5] Supabase billing FAQ: https://supabase.com/docs/guides/platform/billing-faq
- [6] Supabase Auth: https://supabase.com/docs/guides/auth
- [8] Supabase backups: https://supabase.com/docs/guides/platform/backups
- [10] Supabase full docs text (searched for "offline"): https://supabase.com/llms-full.txt
- [11] Firebase pricing: https://firebase.google.com/pricing
- [12] Firestore offline data: https://firebase.google.com/docs/firestore/manage-data/enable-offline
- [13] Firestore quotas: https://firebase.google.com/docs/firestore/quotas
- [14] Firestore transactions and batched writes: https://firebase.google.com/docs/firestore/manage-data/transactions
- [15] Firebase Auth for web: https://firebase.google.com/docs/auth/web/start
- [16] Firestore export and import: https://firebase.google.com/docs/firestore/manage-data/export-import
- [17] Cloudflare D1 pricing: https://developers.cloudflare.com/d1/platform/pricing/
- [18] Cloudflare D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- [19] Cloudflare Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- [20] Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- [21] Cloudflare D1 import and export: https://developers.cloudflare.com/d1/best-practices/import-export-data/
- [22] PocketBase docs: https://pocketbase.io/docs/
- [23] PocketBase going to production: https://pocketbase.io/docs/going-to-production/
- [24] PocketBase authentication: https://pocketbase.io/docs/authentication/
- [25] PocketBase README: https://github.com/pocketbase/pocketbase
- [26] Render free instances: https://render.com/docs/free
- [27] Turso pricing: https://turso.tech/pricing
- [28] Turso Sync usage: https://docs.turso.tech/sync/usage
- [29] Turso Sync conflict resolution: https://docs.turso.tech/sync/conflict-resolution
- [30] Turso browser sync example: https://github.com/tursodatabase/turso/tree/main/examples/javascript/sync-wasm-vite
- [31] Turso JWKS auth providers: https://docs.turso.tech/sdk/authorization/jwks
- [32] PowerSync pricing: https://www.powersync.com/pricing
- [33] PowerSync usage and billing (inactive instances): https://docs.powersync.com/resources/usage-and-billing#inactive-instances
- [34] PowerSync handling update conflicts: https://docs.powersync.com/handling-writes/handling-update-conflicts
- [35] PowerSync write path concepts: https://docs.powersync.com/handling-writes/write-path/concepts
- [36] PowerSync Supabase guide: https://docs.powersync.com/integrations/supabase/guide
- [37] PowerSync service repo: https://github.com/powersync-ja/powersync-service
- [38] RxDB replication: https://rxdb.info/replication.html
- [39] RxDB premium: https://rxdb.info/premium/
- [40] RxDB Supabase replication: https://rxdb.info/replication-supabase.html
- [41] RxDB Firestore replication: https://rxdb.info/replication-firestore.html
- [42] RxDB repo (plugins folder): https://github.com/pubkey/rxdb/tree/master/src/plugins
- [43] Electric pricing: https://electric.ax/pricing
- [44] Electric writes guide: https://electric.ax/docs/sync/guides/writes
- [45] Replicache: https://replicache.dev/
- [46] Zero status: https://zero.rocicorp.dev/docs/status
- [47] Zero docs index: https://zero.rocicorp.dev/llms.txt
- [48] Zero connection status (offline): https://zero.rocicorp.dev/docs/connection#offline
- [49] Instant team joins OpenAI: https://instantdb.com/essays/instant_team_joins_openai
- [50] PocketHost pricing: https://pockethost.io/pricing
- [51] Fly.io pricing: https://docs.fly.io/about/pricing
- [52] Google Cloud free tier: https://docs.cloud.google.com/free/docs/free-cloud-features
- [53] Turso feature status: https://docs.turso.tech/feature-status
- [54] Turso repo: https://github.com/tursodatabase/turso
- [55] PowerSync web storage (VFS): https://docs.powersync.com/client-sdks/reference/javascript-web-storage
- [56] WebKit, 7-day storage cap and Home Screen apps: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- [57] WebKit, storage policy update: https://webkit.org/blog/14403/updates-to-storage-policy/
