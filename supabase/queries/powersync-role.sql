-- Give PowerSync its login to a new Supabase project, after a Rebuild from backup. Run it in the Supabase SQL editor.
-- Keep the password only in your password manager. Never save it in this file.

-- 1. Make the role. Type a new password in place of the placeholder. Then run only this statement.
--    A Backup can bring the role without its password. If the statement says "already exists", do step 2.
create role powersync_role with replication bypassrls login password 'type-a-new-password-here';

-- 2. Only if step 1 said "already exists": type the new password here, and run only this statement.
alter role powersync_role with replication bypassrls login password 'type-a-new-password-here';

-- 3. Let the role read the tables that sync. Run these two statements.
grant select on all tables in schema public to powersync_role;
alter default privileges in schema public grant select on tables to powersync_role;

-- 4. Type the same password in PowerSync's database connection.
