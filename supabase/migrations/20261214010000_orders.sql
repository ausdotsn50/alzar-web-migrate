-- Ticket #22: the Order record.
-- An Order never changes after a Staff member logs it. To correct one, staff Delete it and log it again.

-- One sale of one Product in a given quantity. The phone makes the id (a UUID).
-- Money is in centavos. The prices are the ones the phone used at logging, so a later price change does not change past Revenue.
-- logged_at is the phone time of logging, as it is. logged_by comes from the login.
create table public.orders (
  id uuid primary key,
  product_id uuid not null references public.products (id),
  -- Blank for most Walk-in orders. Ticket #23 adds the Customer record and its foreign key.
  customer_id uuid,
  type text not null check (type in ('walk-in', 'delivery')),
  quantity integer not null check (quantity > 0),
  unit_price_centavos integer not null check (unit_price_centavos >= 0),
  delivery_fee_centavos integer not null check (delivery_fee_centavos >= 0),
  total_centavos integer not null,
  logged_by uuid not null references auth.users (id),
  logged_at timestamptz not null,
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz,
  -- The id of the Customer or Product whose Delete took this Order, if any (ticket #29).
  deleted_with uuid,
  constraint total_is_price_and_fee_times_quantity
    check (total_centavos = (unit_price_centavos + delivery_fee_centavos) * quantity),
  constraint walk_in_has_no_delivery_fee
    check (type <> 'walk-in' or delivery_fee_centavos = 0)
);

create index orders_product_id on public.orders (product_id);

-- Runs before every write of an Order:
-- - sets "logged by" and "deleted by" from the login. A write with no login (the owner in the SQL editor) keeps the values it gives.
-- - ignores "the Delete it went with" from a login. Only the server sets it, in the cascade of a Customer or Product Delete (ticket #29).
-- - refuses any change except its Delete. The same upload sent twice changes nothing, so it passes.
create function private.guard_order() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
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
  if writer is not null then
    new.deleted_with := old.deleted_with;
  end if;
  if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped
    or (new.deleted_at is distinct from old.deleted_at and (old.deleted_at is not null or new.deleted_at is null))
    or (new.deleted_with is distinct from old.deleted_with and new.deleted_at is not distinct from old.deleted_at) then
    raise exception 'An Order cannot change. Delete it and log it again.' using errcode = 'check_violation';
  end if;

  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := coalesce(writer, new.deleted_by);
  else
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;

create trigger guard_order
before insert or update on public.orders
for each row execute function private.guard_order();

alter table public.orders enable row level security;

revoke all on public.orders from anon;
revoke all on public.orders from authenticated;
grant select, insert, update on public.orders to authenticated;

create policy "Signed-in logins read Orders"
on public.orders for select to authenticated using (true);

create policy "Signed-in logins log Orders"
on public.orders for insert to authenticated with check (true);

-- The only change the trigger above lets through is a Delete.
create policy "Signed-in logins Delete Orders"
on public.orders for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication (see the Products migration).
do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.orders;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.orders to powersync_role;
  end if;
end;
$$;
