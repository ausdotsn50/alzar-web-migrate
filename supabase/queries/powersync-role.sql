-- Give PowerSync its login to a new Supabase project, after a Rebuild from backup. Run it in the Supabase SQL editor.
-- Type a new password in place of the placeholder, run it, and then type the same password in PowerSync's database
-- connection. Keep the password only in your password manager. Never save it in this file.

-- 1. Make the role. A Backup can bring the role without its password. If it says "already exists", go to step 2.
create role powersync_role with replication bypassrls login password 'type-a-new-password-here';

-- 2. Only if step 1 said "already exists": set its password.
alter role powersync_role with replication bypassrls login password 'type-a-new-password-here';

-- 3. Let it read the tables that sync.
grant select on all tables in schema public to powersync_role;
alter default privileges in schema public grant select on tables to powersync_role;
