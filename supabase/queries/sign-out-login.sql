-- Sign out every phone of one login, after you ban the login in the dashboard (Authentication, then Users).
-- A ban alone does not sign out a phone that is already signed in. Run this in the Supabase SQL editor.
-- The login stays, so the Change log keeps the person's name. Change the email, then run it.
delete from auth.sessions
where user_id = (select id from auth.users where email = 'mara@example.com');

-- The phone stops syncing within 1 hour, when its sign-in token runs out. Its unsynced changes stay on that phone.
