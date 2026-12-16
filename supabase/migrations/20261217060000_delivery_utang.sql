-- Ticket #100: the delivery Utang. The owners copy the customers who did not pay for a delivery from the paper. Each
-- entry has a Customer, a Product, units, and a Business day. It adds to the Balance of the Customer and nothing to
-- Revenue, because its units are already in the Delivery count. The phone works out the Balance.
-- A walk-in Utang is not here: it is an Order with the Utang mark (ticket #99).
-- This only adds to the database: a new table, and looser rules for the Change log and the Wipe. The old version of the
-- app never sends a delivery Utang.

-- The phone makes the id (a UUID). Money is in centavos. The prices are the ones the phone used at logging, so a later
-- change of a base price or of the Delivery fee does not change a Balance. The unit price and the Delivery fee per unit
-- are separate fields, as for a Delivery count.
-- logged_at is the phone time of logging. logged_by comes from the login.
-- The server never refuses a future Business day: a refused change stops that phone from sending anything after it.
-- Only the app keeps to today and earlier days.
create table public.utangs (
  id uuid primary key,
  business_day date not null,
  customer_id uuid not null references public.customers (id),
  product_id uuid not null references public.products (id),
  units integer not null check (units > 0),
  unit_price_centavos integer not null check (unit_price_centavos >= 0),
  delivery_fee_centavos integer not null check (delivery_fee_centavos >= 0),
  total_centavos bigint not null,
  logged_by uuid not null references auth.users (id),
  logged_at timestamptz not null,
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz,
  -- The id of the Customer or Product whose Delete took this Utang, if any. Only the server sets it (spec #93).
  deleted_with uuid,
  constraint total_is_price_and_fee_times_units
    check (total_centavos = (unit_price_centavos::bigint + delivery_fee_centavos) * units)
);

create index utangs_business_day on public.utangs (business_day);
create index utangs_customer_id on public.utangs (customer_id);
create index utangs_product_id on public.utangs (product_id);

-- Runs before every write of an Utang, with the rules of a Delivery count (see private.guard_delivery_count):
-- - sets "logged by" and "deleted by" from the login. A write with no login (the owner in the SQL editor) keeps the values it gives.
-- - ignores "the Delete it went with" from a login.
-- - refuses any change except its Delete. The same upload sent two times changes nothing, so it passes.
-- - a second Delete, for example from another phone that was offline, keeps the first one.
-- - lets a server function through that sets alzar.restoring or alzar.deleting_with, as for Orders.
create function private.guard_utang() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at', 'deleted_with'];
begin
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(writer, new.logged_by);
    if writer is not null then
      new.deleted_with := null;
    end if;
    new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    return new;
  end if;

  new.logged_by := old.logged_by;
  if restoring then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'An Utang cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if writer is not null and not cascading then
    new.deleted_with := old.deleted_with;
  end if;
  if old.deleted_at is not null and new.deleted_at is not null then
    new.deleted_at := old.deleted_at;
  end if;
  if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped
    or (new.deleted_at is distinct from old.deleted_at and (old.deleted_at is not null or new.deleted_at is null))
    or (new.deleted_with is distinct from old.deleted_with and new.deleted_at is not distinct from old.deleted_at) then
    raise exception 'An Utang cannot change. Delete it and log it again.' using errcode = 'check_violation';
  end if;

  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := coalesce(writer, new.deleted_by);
  else
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;

create trigger guard_utang
before insert or update on public.utangs
for each row execute function private.guard_utang();

alter table public.utangs enable row level security;
revoke all on public.utangs from anon;
revoke all on public.utangs from authenticated;
grant select, insert, update on public.utangs to authenticated;

create policy "Signed-in logins read Utang"
on public.utangs for select to authenticated using (true);

create policy "Signed-in logins log Utang"
on public.utangs for insert to authenticated with check (true);

-- The only change the trigger above lets through is a Delete.
create policy "Signed-in logins Delete Utang"
on public.utangs for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication (see the Products migration).
do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.utangs;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.utangs to powersync_role;
  end if;
end;
$$;

-- The Change log gets a new kind of line. This loosens the rule: every kind of before stays.
alter table public.change_log drop constraint change_log_record_kind_check;
alter table public.change_log add constraint change_log_record_kind_check
  check (record_kind in ('product', 'customer', 'order', 'expense', 'fee', 'delivery_count', 'utang'));

-- An Utang: logged, or deleted on its own. The line names its units and Product, "5 × Round gallon refill", holds its
-- total as the new value, and names its Customer (see private.add_order_customer_to_line below). One that the Delete of
-- a Customer or a Product takes has no line of its own: that Delete's line counts it (ticket #103). An Utang that
-- arrives deleted gets its create line and a delete line.
create function private.log_utang() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  name text;
  amount text := new.total_centavos::text;
begin
  select new.units || ' × ' || p.name into name from public.products p where p.id = new.product_id;
  if tg_op = 'INSERT' then
    perform private.add_change_log_line(new.logged_at, new.logged_by, 'utang', new.id::text, name, 'create', new_value => amount);
    if new.deleted_at is not null then
      perform private.add_change_log_line(new.logged_at, new.deleted_by, 'utang', new.id::text, name, 'delete', new_value => amount);
    end if;
  elsif old.deleted_at is null and new.deleted_at is not null and new.deleted_with is null then
    perform private.add_change_log_line(new.deleted_at, new.deleted_by, 'utang', new.id::text, name, 'delete', new_value => amount);
  end if;
  return null;
end;
$$;

create trigger log_change
after insert or update on public.utangs
for each row execute function private.log_utang();

-- A line about an Utang names its Customer, as a line about an Order does (ticket #99). It runs on the Change log
-- itself, so it covers the lines of a log, a Delete, and a Restore. The mark of a walk-in Utang stays only on lines
-- about an Order.
create or replace function private.add_order_customer_to_line() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.record_kind = 'order' then
    select c.name, o.is_utang into new.customer_name, new.is_utang
    from public.orders o left join public.customers c on c.id = o.customer_id
    where o.id = new.record_id::uuid;
    new.is_utang := coalesce(new.is_utang, false);
  elsif new.record_kind = 'utang' then
    select c.name into new.customer_name
    from public.utangs u join public.customers c on c.id = u.customer_id
    where u.id = new.record_id::uuid;
  end if;
  return new;
end;
$$;

-- A line about an Utang names its Business day when that is not the day of the change, as for an Expense (ticket #97)
-- and a Delivery count (ticket #98).
create or replace function private.name_business_day_in_line() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  entry_day date;
begin
  if new.business_day is null and new.record_kind in ('expense', 'delivery_count', 'utang') then
    if new.record_kind = 'expense' then
      select e.business_day into entry_day from public.expenses e where e.id = new.record_id::uuid;
    elsif new.record_kind = 'delivery_count' then
      select d.business_day into entry_day from public.delivery_counts d where d.id = new.record_id::uuid;
    else
      select u.business_day into entry_day from public.utangs u where u.id = new.record_id::uuid;
    end if;
    if entry_day is distinct from (new.changed_at at time zone 'Asia/Manila')::date then
      new.business_day := entry_day;
    end if;
  end if;
  return new;
end;
$$;

-- The Wipe must not fail on a Customer or a Product that an Utang points at. It leaves alone a Customer or a Product
-- that still has an Utang that is not deleted, as it does for a live Order: the Wipe removes nothing that is not
-- deleted. With a Customer or a Product that it removes, it removes their deleted Utang and its Change log lines.
-- Everything else stays as ticket #98 left it.
create or replace function public.wipe(as_of timestamptz) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := as_of - interval '30 days';
  items uuid[];
  orders uuid[];
  expenses uuid[];
  counts uuid[];
  utangs uuid[];
begin
  -- A Product or Customer deleted at or before the cutoff. One that still has a live Order, a live Delivery count, or a
  -- live Utang (only the owner's SQL or a late upload could make one) is left alone: the Wipe removes nothing that is
  -- not deleted.
  select coalesce(array_agg(i.id), '{}') into items from (
    select p.id from public.products p
    where p.deleted_at <= cutoff
      and not exists (select 1 from public.orders o where o.product_id = p.id and o.deleted_at is null)
      and not exists (select 1 from public.delivery_counts d where d.product_id = p.id and d.deleted_at is null)
      and not exists (select 1 from public.utangs u where u.product_id = p.id and u.deleted_at is null)
    union all
    select c.id from public.customers c
    where c.deleted_at <= cutoff
      and not exists (select 1 from public.orders o where o.customer_id = c.id and o.deleted_at is null)
      and not exists (select 1 from public.utangs u where u.customer_id = c.id and u.deleted_at is null)
  ) i;

  -- Its deleted Orders, and any Order deleted on its own at or before the cutoff.
  select coalesce(array_agg(o.id), '{}') into orders from public.orders o
  where o.deleted_at is not null
    and (o.deleted_at <= cutoff or o.product_id = any(items) or o.customer_id = any(items));

  select coalesce(array_agg(e.id), '{}') into expenses from public.expenses e where e.deleted_at <= cutoff;

  select coalesce(array_agg(d.id), '{}') into counts from public.delivery_counts d
  where d.deleted_at is not null and d.product_id = any(items);

  select coalesce(array_agg(u.id), '{}') into utangs from public.utangs u
  where u.deleted_at is not null and (u.product_id = any(items) or u.customer_id = any(items));

  delete from public.change_log l
  where l.record_id = any(array(select unnest(items || orders || expenses || counts || utangs)::text));
  -- An Order's message to the Staff member who logged it goes with it (on delete cascade).
  delete from public.orders o where o.id = any(orders);
  delete from public.delivery_counts d where d.id = any(counts);
  delete from public.utangs u where u.id = any(utangs);
  delete from public.products p where p.id = any(items);
  delete from public.customers c where c.id = any(items);
  delete from public.expenses e where e.id = any(expenses);

  return cardinality(items) + cardinality(orders) + cardinality(expenses) + cardinality(counts) + cardinality(utangs);
end;
$$;
