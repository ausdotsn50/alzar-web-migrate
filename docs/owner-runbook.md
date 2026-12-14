# Owner runbook

This runbook holds every task that only the owner does. Each task is a list of numbered steps. The saved queries are in `supabase/queries`. You run them in the Supabase SQL editor: open the project in the Supabase dashboard, then SQL Editor.

No password or key goes into this file or into the repo. Keep them in your password manager.

The live app is at `app.ausdotsn50.workers.dev`. The live Supabase project and the live PowerSync instance hold the real data. The test project `alzar-test` and the test PowerSync instance serve the preview links.

## Make a login and set up a phone

Do the dashboard part before you visit the phone.

1. In the Supabase dashboard, open Authentication, then Users, then Add user, then Create new user.
2. Enter the Staff member's email and a temporary password of 8 characters or more. Tick "Auto confirm user".
3. Open `supabase/queries/add-staff-member.sql` in the SQL editor. Change the email and the name, then run it. The name is the one the screens show, for example "Hi, Mara".

On an iPhone, in Safari:

1. Type `app.ausdotsn50.workers.dev` and open it. The "Install Alzar" screen shows.
2. Tap the Share button, then "Add to Home Screen".
3. If you see "Open as Web App", make sure that it is on. Then tap Add.
4. Close Safari and open Alzar from the Home Screen icon.

On an Android phone, in Chrome:

1. Type `app.ausdotsn50.workers.dev` and open it.
2. Tap the menu (three dots), then "Add to Home screen" or "Install app", then Install.
3. Open Alzar from the new icon.

On both phones, from the icon:

1. Connect to the internet.
2. The Staff member signs in with the email and the temporary password.
3. Wait until "Getting the station's data" ends.
4. The Staff member opens More, then "Change password", and types a new password twice.
5. Log one test Order. Make sure that it shows on another phone, then Delete it.

For a Staff member's new phone, do only the phone part. If the old phone was lost, first disable the login. Then make a new login.

## Disable a login

Use this when a phone is lost or a Staff member leaves. The login stays, so the Change log keeps the person's name.

1. In the Supabase dashboard, open Authentication, then Users.
2. Open the login, then ban it.
3. Open `supabase/queries/sign-out-login.sql` in the SQL editor. Change the email, then run it.

A ban alone does not sign out a phone that is already signed in. The query removes the login's sessions, so the phone stops syncing within 1 hour, when its sign-in token runs out. Changes that the phone did not sync stay on that phone.

## Delete an Order or an Expense from an earlier Business day

The screens allow a Delete only on the day of the Order or the Expense. The saved query writes the Delete line in the Change log. A Restore can bring the item back within 30 days.

1. Open `supabase/queries/delete-earlier-order.sql` in the SQL editor.
2. In step 1 of the query, change the date to the Business day, in two places. Run only step 1.
3. Find the Order or the Expense in the list, and copy its id.
4. In step 2, paste the id into the line for its kind. Change the email to the login that the Change log names, for example your own.
5. Run only that line. It says "1 row affected". If it says 0 rows, the id is wrong or the item is already deleted.

## Make sure that the nightly Wipe runs

The Wipe removes deleted items 30 days after their Delete, every night at 3:30 AM Philippine time. It runs with pg_cron inside Supabase.

1. Open `supabase/queries/wipe-check.sql` in the SQL editor, and run the first two queries.
2. Make sure that the job "wipe" shows, and that its last runs say "succeeded".
3. If no job shows, open Database, then Extensions, and turn on pg_cron. Then run the last line of the file once.

Do this once after launch, and again after a Rebuild from backup.

## Raise the minimum version

Do this only when a server change does not work with older versions of the app. Phones below the minimum version show "Update needed" until they reload.

1. On a phone with the new live version, open More and read the version at the bottom, for example `2026.12.13-2`. Never copy a version from a preview link.
2. In the Supabase dashboard, open Table Editor, then `station_settings`.
3. Set `minimum_version` to that version, and save.

If you set it too high, every phone stops on "Update needed". Set it back to the older version to undo it.

## Redeploy PowerSync after a closure of more than 7 days

PowerSync Free stops after 7 days without a phone connecting. Changes waiting on the phones are not lost: they upload after the redeploy.

1. In the PowerSync dashboard, open the live instance, and deploy it again.
2. Wait until the instance shows as running. The phones then download the data again by themselves.
3. Open `supabase/queries/powersync-replication-slots.sql` in the SQL editor of the live project. Run step 1.
4. Find the slot that is not active. That is PowerSync's old slot.
5. In step 2, paste its name and run it. Never remove the active slot.

The old slot keeps old changes, and it can fill the 500 MB disk of Supabase Free.

## Rebuild from backup

Use this when the live Supabase project is lost or its data is damaged. The nightly Backup runs in the private repo `alzar-backups`. Orders that reached Supabase after the last Backup are lost, and staff log them again. Orders still waiting on a phone upload to the new database.

You need `psql` on your computer, and the database password of the new project.

1. In the Supabase dashboard, pause the test project `alzar-test`. Supabase Free allows only 2 active projects.
2. Make a new Supabase project. Keep its database password in your password manager.
3. In the new project, open Database, then Extensions, and turn on pg_cron.
4. In `alzar-backups` on GitHub, open the newest successful run of the Backup job. Download its file and unzip it. It holds three files: roles, schema, and data.
5. In the new project, open Connect, and copy the session pooler connection string.
6. In a terminal, in the folder with the three files, run this command. Put the connection string between the quotes, and use the real names of the three files.

   ```sh
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --dbname "the-session-pooler-connection-string"
   ```

7. In the new project, open Authentication, then Sign In / Providers. Turn off sign-ups, and set the minimum password length to 8.
8. Open `supabase/queries/powersync-role.sql` in the SQL editor of the new project. Type a new password in place of the placeholder, in both places, and run it, as the file says.
9. Do the task "Make sure that the nightly Wipe runs" in this runbook.

Then move the app to the new project:

1. In the PowerSync dashboard, open the live instance, then its database connection. Change it to the new project, with `powersync_role` and its new password. The PowerSync address stays the same.
2. In the Supabase dashboard, pause the old project. Its data stays for you to look at later. Phones on the old version can no longer upload into the damaged database. Their changes wait on the phone.
3. In the Cloudflare dashboard, open the Worker `app`, then Settings, then Builds, then Variables and secrets. On the Production tab, put in the new project's address and public key.
4. Build `main` again: in Cloudflare, open Deployments and retry the latest build, or push a new commit to `main`.
5. Each phone gets the new version the next time it is open and online. Each Staff member signs in again with the same email and password. Then the waiting changes upload to the new database.
6. Compare the counts of Orders, Customers, Products, and logins with what you expect.

## Test a Rebuild from backup

Do this before launch, and then every 3 months. The test project `alzar-test` is the spare, so the live app does not change.

1. Make a new Backup: in `alzar-backups` on GitHub, open the Backup job and click "Run workflow". Wait until it ends.
2. In the Supabase dashboard, open `alzar-test`. If it is paused, restore it.
3. Load the Backup into `alzar-test`, as in steps 4 to 6 of "Rebuild from backup". Use the session pooler connection string of `alzar-test`. If the load stops because the tables already exist, make a new test project instead, and pause `alzar-test` first.
4. Compare the counts of Orders, Customers, Products, and logins with the live app. This query gives them:

   ```sql
   select (select count(*) from public.orders) as orders, (select count(*) from public.customers) as customers,
     (select count(*) from public.products) as products, (select count(*) from auth.users) as logins;
   ```

5. Make the test project ready for previews again. Follow the README section "Database and sync changes".

## Move to a new address

No move is planned. Do this only if the address is forced to change, for example if Cloudflare ends its free service. The installed app and its waiting changes belong to the old address and do not follow by themselves.

1. Put the app live at the new address, and make sure that it works on one phone.
2. At the old address, build one last version. Set the build variable `VITE_MOVED_TO` to the new address, for example `https://alzar.web.app`. It shows only "Alzar has moved", with the new link and a Sign out button. Nobody can log new orders there.
3. Each Staff member taps Sign out. It waits until every change on the phone has synced.
4. Each Staff member installs Alzar from the new address, signs in, and deletes the old icon.
5. Keep the old address until every phone has moved. Then delete the old Worker.

## Wake the test project before a preview test

The test project and the test PowerSync instance stop after a week without use.

1. In the Supabase dashboard, open `alzar-test`. If it is paused, restore it, and wait until it is active.
2. In the PowerSync dashboard, open the test instance. If it is stopped, deploy it again, and wait until it is running.
3. Open the preview link on the phone. The app needs one sync before it shows the tabs.

The nightly Backup also keeps the live project awake. It does not wake the test project.
