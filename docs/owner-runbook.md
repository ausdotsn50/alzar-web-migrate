# Owner runbook

This runbook holds every task that only the owner does. Each task is a list of numbered steps. The saved queries are in `supabase/queries`. You run them in the Supabase SQL editor. To open it, open the project in the Supabase dashboard, then open SQL Editor.

No password or key goes into this file or into the repo. Keep them in your password manager.

The live app is at `alzar-wrs.ausdotsn50.workers.dev`. The live Supabase project and the live PowerSync instance hold the real data. The test project `alzar-wrs-test` and the test PowerSync instance serve the preview links.

## Make a login and set up a phone

Do the dashboard part before you visit the phone.

1. In the Supabase dashboard, open Authentication, then Users.
2. Click Add user, then Create new user.
3. Enter the Staff member's email and a temporary password of 8 characters or more.
4. Tick "Auto confirm user", then create the user.
5. Open `supabase/queries/add-staff-member.sql` in the SQL editor.
6. Change the email and the name, then run it. The screens show this name, for example "Hi, Mara".

On an iPhone, in Safari:

1. Type `alzar-wrs.ausdotsn50.workers.dev` and open it. The "Install Alzar" screen shows.
2. Tap the Share button, then "Add to Home Screen".
3. If you see "Open as Web App", make sure that it is on.
4. Tap Add.
5. Close Safari, and open Alzar from the Home Screen icon.

On an Android phone, in Chrome:

1. Type `alzar-wrs.ausdotsn50.workers.dev` and open it.
2. Tap the menu (three dots), then "Add to Home screen" or "Install app".
3. Tap Install.
4. Open Alzar from the new icon.

On both phones, from the icon:

1. Connect the phone to the internet.
2. Give the phone to the Staff member. They sign in with the email and the temporary password.
3. Wait until "Getting the station's data" ends.
4. Ask the Staff member to open More, then "Change password". They type a new password two times.
5. Log one test Order.
6. Make sure that the Order shows on another phone, then Delete it.

For a Staff member's new phone, do only the phone part. The Staff member signs in with the same login. If the old phone was lost, first sign out its sessions: do step 3 of "Disable a login". Do not ban the login.

## Disable a login

When a Staff member leaves, use this task. The login stays, so the Change log keeps the person's name.

1. In the Supabase dashboard, open Authentication, then Users.
2. Open the login, then ban it.
3. Open `supabase/queries/sign-out-login.sql` in the SQL editor.
4. Change the email, then run it.

A ban alone does not sign out a phone that is already signed in. The query removes the sessions of the login. Within 1 hour, the sign-in token of the phone runs out, and the phone stops syncing. Changes that the phone did not sync stay on that phone.

## Delete an Order or an Expense from an earlier Business day

The screens allow a Delete only on the day of the Order or the Expense. The saved query writes the Delete line in the Change log. A Restore can bring the item back within 30 days.

1. Open `supabase/queries/delete-from-earlier-day.sql` in the SQL editor.
2. In step 1 of the query, change the date to the Business day, in two places.
3. Select only step 1, and run it.
4. Find the Order or the Expense in the list, and copy its id.
5. In step 2, find the statement for its kind. Paste the id into it.
6. In the same statement, type the email of the login that the Change log names, in two places. You can use your own.
7. Select only that statement, and run it. It says "1 row affected".

If it says 0 rows, the id or the email is wrong, or the item is already deleted.

## Make sure that the nightly Wipe runs

The Wipe removes deleted items 30 days after their Delete. It runs every night at 3:30 AM Philippine time, with pg_cron inside Supabase.

1. Open `supabase/queries/wipe-check.sql` in the SQL editor.
2. Select the first two queries, and run them.
3. Make sure that the job "wipe" shows, and that its last runs say "succeeded".
4. If no job shows, do the steps at the end of the file.

Do this task once after launch. Do it again after a Rebuild from backup.

## Release a database change

If a pull request adds or changes a file in `supabase/migrations` or `powersync/sync-config.yaml`, do this task to release it. Every merge to `main` goes live at once, so the live database and the sync rules must change before the merge.

Do not start until these three things are true:

- Both checks on the pull request pass. The database tests then show that the new database still accepts what old phones send.
- The change only adds to the database or loosens a rule. The live version of the app keeps running on it until the last phone updates.
- The owner approved every changed screen on real phones.

First, change the live database:

1. In `alzar-wrs-backups` on GitHub, open Actions, then Backup. Click "Run workflow". Wait until the run ends with success.
2. Open the step "Count the records" in that run. Make sure that the counts are what you expect.
3. Open a terminal in the repo folder. Run `gh pr checkout <number>`, with the number of the pull request.
4. Run `npx supabase link --project-ref <live ref>`. The live ref is `SUPABASE_LIVE_PROJECT_REF` in `.env.local`.
5. Run `npm run db:push -- --dry-run`. Make sure that it prints `Target: project <live ref>`, and lists only the new migrations.
6. Run `npm run db:push`.
7. Link the folder to the test project again, with `npx supabase link --project-ref <test ref>`. The test ref is `SUPABASE_TEST_PROJECT_REF` in `.env.local`.

Then release the sync rules and the app:

1. If `powersync/sync-config.yaml` changed, open the live instance in the PowerSync dashboard, then Sync Streams. Paste the file, and click Deploy. Wait until the initial replication is done.
2. Merge the pull request. Wait until the Cloudflare build of `main` ends with success.
3. In the repo folder, run `git switch main`, then `git pull`.
4. Run `npm run backend:check`. Make sure that every line starts with ✓.
5. Open the new version on one phone. Make sure that the changed screens work and that the phone syncs.
6. If the old version can now show wrong numbers or log something twice, do the task "Raise the minimum version" on the same day.

If the new version fails, go back to the old version:

1. If you raised the minimum version, set the older version again first. Otherwise every phone stops on "Update needed".
2. In the Cloudflare dashboard, open the Worker `alzar-wrs`, then Deployments. Roll back to the version before the release.
3. Leave the database and the sync rules as they are. New entries stay in the database, but the old version does not show them.

## Raise the minimum version

If a server change does not work with older versions of the app, do this task. Do not do it for other changes. Phones below the minimum version show "Update needed" until they reload.

1. Never copy a version from a preview link. Use a phone with the new live version.
2. On that phone, open More, and read the version at the bottom, for example `2026.12.13-2`.
3. In the Supabase dashboard, open Table Editor, then `station_settings`.
4. Set `minimum_version` to that version, and save.

If you set the version too high, every phone stops on "Update needed". To undo it, set the older version again.

## Redeploy PowerSync after a closure of more than 7 days

PowerSync Free stops after 7 days without a phone connecting. Changes that wait on the phones are not lost. They upload after the redeploy.

1. In the PowerSync dashboard, open the live instance, and deploy it again.
2. Wait until the instance shows as running. The phones then download the data again by themselves.
3. Open `supabase/queries/powersync-replication-slots.sql` in the SQL editor of the live project.
4. Select step 1, and run it.
5. Find the slot that is not active. That is the old slot of PowerSync.
6. Never remove the active slot, because sync then stops. In step 2, paste the name of the old slot.
7. Select step 2, and run it.

The old slot keeps old changes, and it can fill the 500 MB disk of Supabase Free.

## When a Backup fails

The Backup job in `alzar-wrs-backups` runs every night at about 2:17 AM Philippine time. GitHub sends you an email when it fails. One failed night loses no data, because the next night tries again. Several failed nights in a row mean that no new Backup exists, and Supabase can pause the live project.

1. Open the link in the email. It shows the run of the Backup job.
2. Find the step with ✗. Read its last lines.
3. If they say "password authentication failed", the database password of the live project changed. Change the secret with the steps below this list.
4. If they say that the project is paused, open the live project in the Supabase dashboard. Click "Restore project".
5. Click "Re-run jobs". Make sure that the run ends with success.

If you reset the database password of the live project, use letters and digits only. Then change the secret:

1. In the Supabase dashboard, open the live project. Click Connect.
2. Set the method to Session pooler. Copy the connection string.
3. Put the new password in place of `[YOUR-DATABASE-PASSWORD]`.
4. In `alzar-wrs-backups` on GitHub, open Settings, then Secrets and variables, then Actions.
5. Edit `SUPABASE_DB_URL`. Paste the connection string. Save it.
6. Open Actions, then Backup. Click "Run workflow". Make sure that the run ends with success.

## Rebuild from backup

If the live Supabase project is lost or its data is damaged, use this task. The nightly Backup runs in the private repo `alzar-wrs-backups`. Orders that reached Supabase after the last Backup are lost, and staff log them again. Orders that still wait on a phone upload to the new database.

You need `psql` on your computer, and the database password of the new project.

1. In the Supabase dashboard, pause the test project `alzar-wrs-test`. Supabase Free allows only 2 active projects.
2. Make a new Supabase project. Use a database password of letters and digits only, so that it fits in the connection string as it is. Keep it in your password manager.
3. In the new project, open Database, then Extensions, and turn on pg_cron.
4. In `alzar-wrs-backups` on GitHub, open the newest successful run of the Backup job.
5. Under Artifacts, download the Backup. Unzip it. It holds three files: `roles.sql`, `schema.sql`, and `data.sql`.
6. In the new project, click Connect. Set the method to Session pooler. Copy the connection string. Put the database password in place of `[YOUR-DATABASE-PASSWORD]`.
7. Open a terminal in the folder with the three files, and run this command. Put the connection string between the quotes.

   ```sh
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --dbname "the-session-pooler-connection-string"
   ```

8. In the new project, open Authentication, then Sign In / Providers.
9. Turn off sign-ups, and set the minimum password length to 8.
10. Open `supabase/queries/powersync-role.sql` in the SQL editor of the new project. Do its steps 1 to 3.
11. Do the task "Make sure that the nightly Wipe runs" in this runbook.

Then move the app to the new project:

1. In the PowerSync dashboard, open the live instance, then its database connection.
2. Change the connection to the new project, with `powersync_role` and its new password. The PowerSync address stays the same.
3. Open Client Auth. Make sure that Use Supabase Auth is on, then click Save and Deploy. PowerSync then reads the signing key of the new project. Without it, every phone shows Offline.
4. In the Supabase dashboard, pause the old project. Its data stays, so you can look at it later. Phones on the old version cannot upload into the damaged database. Their changes wait on the phone.
5. In the Cloudflare dashboard, open the Worker `alzar-wrs`, then Settings, then Builds, then Variables and secrets.
6. On the Production tab, put in the address and the public key of the new project.
7. Build `main` again. To do this, open Deployments in Cloudflare and retry the latest build. Or push a new commit to `main`.
8. When the build ends, open a terminal in the repo folder and run `npm run backend:check`. Make sure that every line starts with ✓. A line with ✗ says what to fix.
9. Each phone gets the new version the next time it is open and online. Each Staff member then signs in again with the same email and password. The waiting changes then upload to the new database.
10. Compare the counts of Orders, Customers, Products, and logins with what you expect. The query in "Test a Rebuild from backup" gives them.

## Test a Rebuild from backup

Do this before launch, and then every 3 months. The test project gives its slot to a spare project, so the live app does not change. The spare is a new, empty project, because the load stops on the tables that `alzar-wrs-test` already has.

1. In `alzar-wrs-backups` on GitHub, open the Backup job, and click "Run workflow".
2. Wait until the run ends with success.
3. In the Supabase dashboard, pause `alzar-wrs-test`. Its data stays.
4. Make a new Supabase project with the name `alzar-wrs-spare`.
5. In `alzar-wrs-spare`, do steps 3 to 7 of "Rebuild from backup".
6. Run this query in the SQL editor of `alzar-wrs-spare`, and then in the SQL editor of the live project:

   ```sql
   select (select count(*) from public.orders) as orders, (select count(*) from public.customers) as customers,
     (select count(*) from public.products) as products, (select count(*) from auth.users) as logins;
   ```

7. Make sure that the two results are the same. Orders logged after the Backup make the live count larger.
8. Delete `alzar-wrs-spare`. It holds a copy of the live data.
9. Open `alzar-wrs-test`, and click "Restore project". Wait until it is active.

## Move to a new address

No move is planned. If a change of address is forced, do this task. For example, Cloudflare can end its free service. The installed app and its waiting changes belong to the old address. They do not follow by themselves. Never rename the Worker in the Cloudflare dashboard to move, because the old address then stops at once and cannot show the notice.

1. Put the app live at the new address.
2. Make sure that the app works on one phone at the new address.
3. At the old address, build one last version. Set the build variable `VITE_MOVED_TO` to the new address, for example `https://alzar.web.app`. That version shows only "Alzar has moved", with the new link and a Sign out button. Nobody can log new Orders in it.
4. Ask each Staff member to open Alzar and tap Sign out. Sign out waits until every change on the phone syncs.
5. Ask each Staff member to install Alzar from the new address, sign in, and delete the old icon.
6. Keep the old address until every phone moves. Then delete the old Worker.

## Wake the test project before a preview test

The test project and the test PowerSync instance stop after a week without use.

1. In the Supabase dashboard, open `alzar-wrs-test`. If it is paused, click "Restore project".
2. Wait until the project is active.
3. In the PowerSync dashboard, open the test instance. If it is stopped, deploy it again.
4. Wait until the instance is running.
5. Open the preview link on the phone. The app needs one sync before it shows the tabs.

The nightly Backup also keeps the live project awake. It does not wake the test project.
