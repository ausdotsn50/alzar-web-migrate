-- Give a login its Staff member name, the name the screens show ("Hi, Mara").
-- Run it in the Supabase SQL editor right after you make the login.
-- Change the email and the name, then run it once for each login.
insert into public.staff (id, name)
select id, 'Mara'
from auth.users
where email = 'mara@example.com';
