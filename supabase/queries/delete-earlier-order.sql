-- Delete an Order or an Expense from an earlier Business day. The screens allow a Delete only on the day it was logged.
-- Run it in the Supabase SQL editor. It writes the Delete line in the Change log, and a Restore can bring the item
-- back within 30 days, the same as a Delete from a phone.

-- 1. Find it. Change the date to the Business day, then run only this part. Copy the id of the one to delete.
select 'order' as kind, o.id, to_char(o.logged_at at time zone 'Asia/Manila', 'HH12:MI AM') as logged, o.quantity || ' × ' || p.name as what,
  (o.total_centavos / 100.0)::numeric(12, 2) as pesos, s.name as logged_by
from public.orders o
join public.products p on p.id = o.product_id
left join public.staff s on s.id = o.logged_by
where o.deleted_at is null and (o.logged_at at time zone 'Asia/Manila')::date = '2026-12-01'
union all
select 'expense', e.id, to_char(e.logged_at at time zone 'Asia/Manila', 'HH12:MI AM'), e.title, (e.amount_centavos / 100.0)::numeric(12, 2), s.name
from public.expenses e
left join public.staff s on s.id = e.logged_by
where e.deleted_at is null and (e.logged_at at time zone 'Asia/Manila')::date = '2026-12-01'
order by logged;

-- 2. Delete it. Paste the id, and the email of the login that the Change log names as the one who deleted it.
--    Run the line for its kind only: an Order or an Expense.
update public.orders set deleted_at = now(), deleted_by = (select id from auth.users where email = 'owner@example.com')
where id = '00000000-0000-0000-0000-000000000000' and deleted_at is null;

update public.expenses set deleted_at = now(), deleted_by = (select id from auth.users where email = 'owner@example.com')
where id = '00000000-0000-0000-0000-000000000000' and deleted_at is null;
