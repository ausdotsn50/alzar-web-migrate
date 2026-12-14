-- Ticket #30: an offline Order that joins a Delete.
-- A phone logs an Order offline for a Customer or Product that another phone deleted. When it uploads, the server
-- stores it as deleted and joined to that Delete, and keeps a message for the Staff member who logged it. The message
-- syncs only to that Staff member's phones, until they tap OK.

create or replace function private.guard_order() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  -- Set only by private.delete_orders_with_item, for the length of its own update.
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
  item_deleted_at timestamptz;
  item_deleted_by uuid;
  joined boolean := false;
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at', 'deleted_with'];
begin
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(writer, new.logged_by);
    if writer is not null then
      new.deleted_with := null;
    end if;
    -- An Order for a Product or Customer that is already deleted joins that Delete (ticket #6, rule 9). It arrives
    -- deleted, with the item's Delete time and "deleted by", and a Restore of the item brings it back.
    if new.deleted_at is null then
      select p.deleted_at, p.deleted_by into item_deleted_at, item_deleted_by
      from public.products p where p.id = new.product_id and p.deleted_at is not null;
      if found then
        joined := true;
        new.deleted_with := new.product_id;
      elsif new.customer_id is not null then
        select c.deleted_at, c.deleted_by into item_deleted_at, item_deleted_by
        from public.customers c where c.id = new.customer_id and c.deleted_at is not null;
        if found then
          joined := true;
          new.deleted_with := new.customer_id;
        end if;
      end if;
      if joined then
        new.deleted_at := item_deleted_at;
        new.deleted_by := item_deleted_by;
        return new;
      end if;
    end if;
    new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    return new;
  end if;

  new.logged_by := old.logged_by;
  if writer is not null and not cascading then
    new.deleted_with := old.deleted_with;
  end if;
  -- A second Delete of an Order that is already deleted keeps the first one. Two phones can both delete the same
  -- Order while offline. Refusing the second upload would block that phone's upload queue for good.
  if old.deleted_at is not null and new.deleted_at is not null then
    new.deleted_at := old.deleted_at;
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

-- A message for the Staff member who logged an Order that joined a Delete on arrival. It keeps the names as they were,
-- so it reads the same after a rename. The id is the Order's id, so the same Order makes one message at most.
create table public.order_notices (
  id uuid primary key references public.orders (id) on delete cascade,
  staff_id uuid not null references auth.users (id),
  headline text not null,
  total_centavos bigint not null,
  logged_at timestamptz not null,
  item_kind text not null check (item_kind in ('product', 'customer')),
  item_name text not null,
  created_at timestamptz not null default now(),
  -- When the Staff member tapped OK. The message then leaves their phones.
  dismissed_at timestamptz
);

alter table public.order_notices enable row level security;
revoke all on public.order_notices from anon;
revoke all on public.order_notices from authenticated;
grant select, update (dismissed_at) on public.order_notices to authenticated;

create policy "Staff members read their own messages"
on public.order_notices for select to authenticated using (staff_id = auth.uid());

create policy "Staff members dismiss their own messages"
on public.order_notices for update to authenticated using (staff_id = auth.uid()) with check (staff_id = auth.uid());

-- Runs after an Order arrives. Only an Order that joined a Delete on arrival makes a message: an Order that a later
-- Delete takes with it (a cascade) is an update, not an insert, and makes none. It runs with its owner's rights,
-- because staff logins cannot write messages themselves.
create function private.note_order_joined_delete() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  product_name text;
  item_name text;
  kind text;
begin
  if new.deleted_with is null or new.logged_by is null then
    return null;
  end if;
  select p.name into product_name from public.products p where p.id = new.product_id;
  if new.deleted_with = new.product_id then
    kind := 'product';
    item_name := product_name;
  else
    kind := 'customer';
    select c.name into item_name from public.customers c where c.id = new.customer_id;
  end if;
  insert into public.order_notices (id, staff_id, headline, total_centavos, logged_at, item_kind, item_name)
  values (new.id, new.logged_by, new.quantity || ' × ' || product_name, new.total_centavos, new.logged_at, kind, item_name)
  on conflict (id) do nothing;
  return null;
end;
$$;

create trigger note_order_joined_delete
after insert on public.orders
for each row execute function private.note_order_joined_delete();

do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.order_notices;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.order_notices to powersync_role;
  end if;
end;
$$;
