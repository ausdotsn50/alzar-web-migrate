-- Ticket #101: the Utang payment and the Write-off. A Customer pays any part of the Balance, and the owners log it under
-- the day on the paper. If a Customer will not pay, the owners write off the whole Balance. Neither one changes Revenue
-- or Net income. Each one only lowers the Balance, which the phone works out.
-- This only adds to the database: two new tables, and looser rules for the Change log and the Wipe. The old version of
-- the app never sends either one.

-- The phone makes the id (a UUID). Money is in centavos. logged_at is the phone time of logging. logged_by comes from
-- the login. A Write-off holds the Balance that the phone showed when staff wrote it off.
-- The server never refuses an amount above the Balance, because two offline phones can log the same payment, and never
-- a future Business day: a refused change stops that phone from sending anything after it. Only the app stops both.
create table public.utang_payments (
  id uuid primary key,
  business_day date not null,
  customer_id uuid not null references public.customers (id),
  amount_centavos bigint not null check (amount_centavos > 0),
  logged_by uuid not null references auth.users (id),
  logged_at timestamptz not null,
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz,
  -- The id of the Customer whose Delete took this entry, if any. Only the server sets it (spec #93).
  deleted_with uuid
);

create index utang_payments_business_day on public.utang_payments (business_day);
create index utang_payments_customer_id on public.utang_payments (customer_id);

create table public.write_offs (
  id uuid primary key,
  business_day date not null,
  customer_id uuid not null references public.customers (id),
  amount_centavos bigint not null check (amount_centavos > 0),
  logged_by uuid not null references auth.users (id),
  logged_at timestamptz not null,
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz,
  -- The id of the Customer whose Delete took this entry, if any. Only the server sets it (spec #93).
  deleted_with uuid
);

create index write_offs_business_day on public.write_offs (business_day);
create index write_offs_customer_id on public.write_offs (customer_id);

-- Runs before every write of an Utang payment or a Write-off, with the rules of a Delivery count and an Utang (see
-- private.guard_utang). Its argument is the message for a refused change.
-- - sets "logged by" and "deleted by" from the login. A write with no login (the owner in the SQL editor) keeps the values it gives.
-- - ignores "the Delete it went with" from a login.
-- - refuses any change except its Delete. The same upload sent two times changes nothing, so it passes.
-- - a second Delete, for example from another phone that was offline, keeps the first one.
-- - lets a server function through that sets alzar.restoring or alzar.deleting_with, as for Orders.
create function private.guard_utang_money() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at', 'deleted_with'];
  refusal text := tg_argv[0];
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
      raise exception '%', refusal using errcode = 'check_violation';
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
    raise exception '%', refusal using errcode = 'check_violation';
  end if;

  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := coalesce(writer, new.deleted_by);
  else
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;

create trigger guard_utang_payment
before insert or update on public.utang_payments
for each row execute function private.guard_utang_money('An Utang payment cannot change. Delete it and log it again.');

create trigger guard_write_off
before insert or update on public.write_offs
for each row execute function private.guard_utang_money('A Write-off cannot change. Delete it and log it again.');

alter table public.utang_payments enable row level security;
revoke all on public.utang_payments from anon;
revoke all on public.utang_payments from authenticated;
grant select, insert, update on public.utang_payments to authenticated;

create policy "Signed-in logins read Utang payments"
on public.utang_payments for select to authenticated using (true);

create policy "Signed-in logins log Utang payments"
on public.utang_payments for insert to authenticated with check (true);

-- The only change the trigger above lets through is a Delete.
create policy "Signed-in logins Delete Utang payments"
on public.utang_payments for update to authenticated using (true) with check (true);

alter table public.write_offs enable row level security;
revoke all on public.write_offs from anon;
revoke all on public.write_offs from authenticated;
grant select, insert, update on public.write_offs to authenticated;

create policy "Signed-in logins read Write-offs"
on public.write_offs for select to authenticated using (true);

create policy "Signed-in logins log Write-offs"
on public.write_offs for insert to authenticated with check (true);

-- The only change the trigger above lets through is a Delete.
create policy "Signed-in logins Delete Write-offs"
on public.write_offs for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication (see the Products migration).
do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.utang_payments, public.write_offs;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.utang_payments, public.write_offs to powersync_role;
  end if;
end;
$$;

-- The Change log gets two new kinds of line. This loosens the rule: every kind of before stays.
alter table public.change_log drop constraint change_log_record_kind_check;
alter table public.change_log add constraint change_log_record_kind_check
  check (record_kind in ('product', 'customer', 'order', 'expense', 'fee', 'delivery_count', 'utang', 'utang_payment', 'write_off'));

-- An Utang payment or a Write-off: logged, or deleted on its own. Its arguments are the record kind and the name of the
-- line, "Utang payment" or "Write-off". The line holds the amount as the new value, and names its Customer (see
-- private.add_order_customer_to_line below). One that the Delete of a Customer takes has no line of its own: that
-- Delete's line counts it (ticket #103). One that arrives deleted gets its create line and a delete line.
create function private.log_utang_money() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind text := tg_argv[0];
  name text := tg_argv[1];
  amount text := new.amount_centavos::text;
begin
  if tg_op = 'INSERT' then
    perform private.add_change_log_line(new.logged_at, new.logged_by, kind, new.id::text, name, 'create', new_value => amount);
    if new.deleted_at is not null then
      perform private.add_change_log_line(new.logged_at, new.deleted_by, kind, new.id::text, name, 'delete', new_value => amount);
    end if;
  elsif old.deleted_at is null and new.deleted_at is not null and new.deleted_with is null then
    perform private.add_change_log_line(new.deleted_at, new.deleted_by, kind, new.id::text, name, 'delete', new_value => amount);
  end if;
  return null;
end;
$$;

create trigger log_change
after insert or update on public.utang_payments
for each row execute function private.log_utang_money('utang_payment', 'Utang payment');

create trigger log_change
after insert or update on public.write_offs
for each row execute function private.log_utang_money('write_off', 'Write-off');

-- A line about an Utang payment or a Write-off names its Customer, as a line about an Order or an Utang does. Everything
-- else stays as ticket #100 left it.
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
  elsif new.record_kind = 'utang_payment' then
    select c.name into new.customer_name
    from public.utang_payments y join public.customers c on c.id = y.customer_id
    where y.id = new.record_id::uuid;
  elsif new.record_kind = 'write_off' then
    select c.name into new.customer_name
    from public.write_offs w join public.customers c on c.id = w.customer_id
    where w.id = new.record_id::uuid;
  end if;
  return new;
end;
$$;

-- A line about an Utang payment or a Write-off names its Business day when that is not the day of the change, as for
-- an Expense, a Delivery count, and an Utang.
create or replace function private.name_business_day_in_line() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  entry_day date;
begin
  if new.business_day is null and new.record_kind in ('expense', 'delivery_count', 'utang', 'utang_payment', 'write_off') then
    if new.record_kind = 'expense' then
      select e.business_day into entry_day from public.expenses e where e.id = new.record_id::uuid;
    elsif new.record_kind = 'delivery_count' then
      select d.business_day into entry_day from public.delivery_counts d where d.id = new.record_id::uuid;
    elsif new.record_kind = 'utang' then
      select u.business_day into entry_day from public.utangs u where u.id = new.record_id::uuid;
    elsif new.record_kind = 'utang_payment' then
      select y.business_day into entry_day from public.utang_payments y where y.id = new.record_id::uuid;
    else
      select w.business_day into entry_day from public.write_offs w where w.id = new.record_id::uuid;
    end if;
    if entry_day is distinct from (new.changed_at at time zone 'Asia/Manila')::date then
      new.business_day := entry_day;
    end if;
  end if;
  return new;
end;
$$;

-- The Wipe must not fail on a Customer that an Utang payment or a Write-off points at. It leaves alone a Customer who
-- still has one that is not deleted, as it does for a live Order or Utang: the Wipe removes nothing that is not deleted,
-- and so it never changes a Balance. With a Customer that it removes, it removes their deleted Utang payments and
-- Write-offs and their Change log lines. Everything else stays as ticket #100 left it.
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
  payments uuid[];
  write_offs uuid[];
begin
  -- A Product or Customer deleted at or before the cutoff. One that still has a live Order, Delivery count, Utang, Utang
  -- payment, or Write-off (only the owner's SQL or a late upload could make one) is left alone: the Wipe removes nothing
  -- that is not deleted.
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
      and not exists (select 1 from public.utang_payments y where y.customer_id = c.id and y.deleted_at is null)
      and not exists (select 1 from public.write_offs w where w.customer_id = c.id and w.deleted_at is null)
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

  select coalesce(array_agg(y.id), '{}') into payments from public.utang_payments y
  where y.deleted_at is not null and y.customer_id = any(items);

  select coalesce(array_agg(w.id), '{}') into write_offs from public.write_offs w
  where w.deleted_at is not null and w.customer_id = any(items);

  delete from public.change_log l
  where l.record_id = any(array(select unnest(items || orders || expenses || counts || utangs || payments || write_offs)::text));
  -- An Order's message to the Staff member who logged it goes with it (on delete cascade).
  delete from public.orders o where o.id = any(orders);
  delete from public.delivery_counts d where d.id = any(counts);
  delete from public.utangs u where u.id = any(utangs);
  delete from public.utang_payments y where y.id = any(payments);
  delete from public.write_offs w where w.id = any(write_offs);
  delete from public.products p where p.id = any(items);
  delete from public.customers c where c.id = any(items);
  delete from public.expenses e where e.id = any(expenses);

  return cardinality(items) + cardinality(orders) + cardinality(expenses) + cardinality(counts) + cardinality(utangs)
    + cardinality(payments) + cardinality(write_offs);
end;
$$;
