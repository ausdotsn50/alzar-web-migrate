-- Ticket #34: the Wipe. Thirty days after a Delete, the server removes the deleted item, its deleted Orders, and their
-- Change log lines for good (glossary: Wipe). Lines about items that still exist stay. It takes the current time as
-- an input, so tests can run it with chosen dates, and pg_cron runs it once a day.

-- It runs with its owner's rights, so that it can remove Change log lines, which no login may change.
create function public.wipe(as_of timestamptz) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := as_of - interval '30 days';
  items uuid[];
  orders uuid[];
  expenses uuid[];
begin
  -- A Product or Customer deleted at or before the cutoff. One that still has a live Order (only the owner's SQL could
  -- make one) is left alone: the Wipe removes nothing that is not deleted.
  select coalesce(array_agg(i.id), '{}') into items from (
    select p.id from public.products p
    where p.deleted_at <= cutoff and not exists (select 1 from public.orders o where o.product_id = p.id and o.deleted_at is null)
    union all
    select c.id from public.customers c
    where c.deleted_at <= cutoff and not exists (select 1 from public.orders o where o.customer_id = c.id and o.deleted_at is null)
  ) i;

  -- Its deleted Orders, and any Order deleted on its own at or before the cutoff.
  select coalesce(array_agg(o.id), '{}') into orders from public.orders o
  where o.deleted_at is not null
    and (o.deleted_at <= cutoff or o.product_id = any(items) or o.customer_id = any(items));

  select coalesce(array_agg(e.id), '{}') into expenses from public.expenses e where e.deleted_at <= cutoff;

  delete from public.change_log l
  where l.record_id = any(array(select unnest(items || orders || expenses)::text));
  -- An Order's message to the Staff member who logged it goes with it (on delete cascade).
  delete from public.orders o where o.id = any(orders);
  delete from public.products p where p.id = any(items);
  delete from public.customers c where c.id = any(items);
  delete from public.expenses e where e.id = any(expenses);

  return cardinality(items) + cardinality(orders) + cardinality(expenses);
end;
$$;

revoke all on function public.wipe(timestamptz) from public, anon, authenticated;
grant execute on function public.wipe(timestamptz) to service_role;

-- Once a day at 3:30 AM in Manila (19:30 UTC), when the station is closed.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('wipe', '30 19 * * *', 'select public.wipe(now())');
  else
    raise warning 'pg_cron is not available here, so no daily Wipe is scheduled.';
  end if;
end;
$$;

-- A phone that was offline for more than 30 days can upload an Order for a Product or Customer that the Wipe removed.
-- That Order would have joined the Delete and gone with the Wipe. Refusing it would block that phone's upload queue
-- for good, so the server drops it without an error.
create function private.drop_order_for_wiped_item() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.products p where p.id = new.product_id)
    or (new.customer_id is not null and not exists (select 1 from public.customers c where c.id = new.customer_id)) then
    return null;
  end if;
  return new;
end;
$$;

-- Named to run before the other BEFORE INSERT triggers on orders, which read the Product and Customer.
create trigger drop_order_for_wiped_item
before insert on public.orders
for each row execute function private.drop_order_for_wiped_item();
