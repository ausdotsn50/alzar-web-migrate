-- Ticket #98: the Delivery count. The owners copy the units delivered on one Business day from the paper, one Delivery
-- count for each Product. It counts in Revenue on its Business day. It has no employee and no Customer.
-- This only adds to the database: a new table, and two looser rules for the Change log and the Wipe. The old version
-- of the app never sends a Delivery count.

-- The phone makes the id (a UUID). Money is in centavos. The prices are the ones the phone used at logging, so a later
-- change of a base price or of the Delivery fee does not change past Revenue. The unit price and the Delivery fee per
-- unit are separate fields, because the Excel file shows both.
-- logged_at is the phone time of logging. logged_by comes from the login.
-- The server never refuses a future Business day or a second Delivery count for the same day and Product: a refused
-- change stops that phone from sending anything after it. Only the app keeps to today and earlier days.
create table public.delivery_counts (
  id uuid primary key,
  business_day date not null,
  product_id uuid not null references public.products (id),
  units integer not null check (units > 0),
  unit_price_centavos integer not null check (unit_price_centavos >= 0),
  delivery_fee_centavos integer not null check (delivery_fee_centavos >= 0),
  total_centavos bigint not null,
  logged_by uuid not null references auth.users (id),
  logged_at timestamptz not null,
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz,
  -- The id of the Product whose Delete took this Delivery count, if any. Only the server sets it (spec #93).
  deleted_with uuid,
  constraint total_is_price_and_fee_times_units
    check (total_centavos = (unit_price_centavos::bigint + delivery_fee_centavos) * units)
);

create index delivery_counts_business_day on public.delivery_counts (business_day);
create index delivery_counts_product_id on public.delivery_counts (product_id);

-- Runs before every write of a Delivery count, with the rules of an Order:
-- - sets "logged by" and "deleted by" from the login. A write with no login (the owner in the SQL editor) keeps the values it gives.
-- - ignores "the Delete it went with" from a login.
-- - refuses any change except its Delete. The same upload sent two times changes nothing, so it passes.
-- - a second Delete, for example from another phone that was offline, keeps the first one.
-- - lets a server function through that sets alzar.restoring or alzar.deleting_with, as for Orders.
create function private.guard_delivery_count() returns trigger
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
      raise exception 'A Delivery count cannot change. Delete it and log it again.' using errcode = 'check_violation';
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
    raise exception 'A Delivery count cannot change. Delete it and log it again.' using errcode = 'check_violation';
  end if;

  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := coalesce(writer, new.deleted_by);
  else
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;

create trigger guard_delivery_count
before insert or update on public.delivery_counts
for each row execute function private.guard_delivery_count();

alter table public.delivery_counts enable row level security;
revoke all on public.delivery_counts from anon;
revoke all on public.delivery_counts from authenticated;
grant select, insert, update on public.delivery_counts to authenticated;

create policy "Signed-in logins read Delivery counts"
on public.delivery_counts for select to authenticated using (true);

create policy "Signed-in logins log Delivery counts"
on public.delivery_counts for insert to authenticated with check (true);

-- The only change the trigger above lets through is a Delete.
create policy "Signed-in logins Delete Delivery counts"
on public.delivery_counts for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication (see the Products migration).
do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.delivery_counts;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.delivery_counts to powersync_role;
  end if;
end;
$$;

-- The Change log gets a new kind of line. This loosens the rule: every kind of before stays.
alter table public.change_log drop constraint change_log_record_kind_check;
alter table public.change_log add constraint change_log_record_kind_check
  check (record_kind in ('product', 'customer', 'order', 'expense', 'fee', 'delivery_count'));

-- A Delivery count: logged, or deleted on its own. The line names its units and Product, "110 × Round gallon refill",
-- and holds its total as the new value. One that a Product's Delete takes has no line of its own: that Delete's line
-- counts it (ticket #103). A Delivery count that arrives deleted gets its create line and a delete line.
create function private.log_delivery_count() returns trigger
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
    perform private.add_change_log_line(new.logged_at, new.logged_by, 'delivery_count', new.id::text, name, 'create', new_value => amount);
    if new.deleted_at is not null then
      perform private.add_change_log_line(new.logged_at, new.deleted_by, 'delivery_count', new.id::text, name, 'delete', new_value => amount);
    end if;
  elsif old.deleted_at is null and new.deleted_at is not null and new.deleted_with is null then
    perform private.add_change_log_line(new.deleted_at, new.deleted_by, 'delivery_count', new.id::text, name, 'delete', new_value => amount);
  end if;
  return null;
end;
$$;

create trigger log_change
after insert or update on public.delivery_counts
for each row execute function private.log_delivery_count();

-- A line about a Delivery count names its Business day when that is not the day of the change, as for an Expense
-- (ticket #97).
create or replace function private.name_business_day_in_line() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  entry_day date;
begin
  if new.business_day is null and new.record_kind in ('expense', 'delivery_count') then
    if new.record_kind = 'expense' then
      select e.business_day into entry_day from public.expenses e where e.id = new.record_id::uuid;
    else
      select d.business_day into entry_day from public.delivery_counts d where d.id = new.record_id::uuid;
    end if;
    if entry_day is distinct from (new.changed_at at time zone 'Asia/Manila')::date then
      new.business_day := entry_day;
    end if;
  end if;
  return new;
end;
$$;

-- The Wipe must not fail on a Product that a Delivery count points at. It leaves alone a Product that still has a
-- Delivery count that is not deleted, as it does for a live Order: the Wipe removes nothing that is not deleted. With a
-- Product that it removes, it removes that Product's deleted Delivery counts and their Change log lines.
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
begin
  -- A Product or Customer deleted at or before the cutoff. One that still has a live Order or a live Delivery count
  -- (only the owner's SQL could make one) is left alone: the Wipe removes nothing that is not deleted.
  select coalesce(array_agg(i.id), '{}') into items from (
    select p.id from public.products p
    where p.deleted_at <= cutoff
      and not exists (select 1 from public.orders o where o.product_id = p.id and o.deleted_at is null)
      and not exists (select 1 from public.delivery_counts d where d.product_id = p.id and d.deleted_at is null)
    union all
    select c.id from public.customers c
    where c.deleted_at <= cutoff and not exists (select 1 from public.orders o where o.customer_id = c.id and o.deleted_at is null)
  ) i;

  -- Its deleted Orders, and any Order deleted on its own at or before the cutoff.
  select coalesce(array_agg(o.id), '{}') into orders from public.orders o
  where o.deleted_at is not null
    and (o.deleted_at <= cutoff or o.product_id = any(items) or o.customer_id = any(items));

  select coalesce(array_agg(e.id), '{}') into expenses from public.expenses e where e.deleted_at <= cutoff;

  select coalesce(array_agg(d.id), '{}') into counts from public.delivery_counts d
  where d.deleted_at is not null and d.product_id = any(items);

  delete from public.change_log l
  where l.record_id = any(array(select unnest(items || orders || expenses || counts)::text));
  -- An Order's message to the Staff member who logged it goes with it (on delete cascade).
  delete from public.orders o where o.id = any(orders);
  delete from public.delivery_counts d where d.id = any(counts);
  delete from public.products p where p.id = any(items);
  delete from public.customers c where c.id = any(items);
  delete from public.expenses e where e.id = any(expenses);

  return cardinality(items) + cardinality(orders) + cardinality(expenses) + cardinality(counts);
end;
$$;
