-- Ticket #29: Delete a Customer or a Product with its Orders.
-- A Delete of a Customer or Product deletes each of its Orders that is not yet deleted, and records on each one the
-- Delete it went with: the id of the Customer or Product. An Order deleted on its own before keeps its own Delete.
-- An edit to a deleted Customer or Product is kept on the hidden record, and the Delete still wins.

create or replace function private.stamp_writer() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(writer, new.created_by);
    new.last_changed_by := coalesce(writer, new.last_changed_by, new.created_by);
    new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if new.last_changed_at is distinct from old.last_changed_at then
      new.last_changed_by := coalesce(writer, new.last_changed_by);
    else
      new.last_changed_by := old.last_changed_by;
    end if;
    -- The Delete wins: a login's write keeps the first Delete. It cannot bring the item back, and a second Delete
    -- from another phone keeps the first one. A Restore (ticket #33) is a server function.
    if old.deleted_at is not null and writer is not null then
      new.deleted_at := old.deleted_at;
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    else
      new.deleted_by := old.deleted_by;
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.guard_order() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  -- Set only by private.delete_orders_with_item, for the length of its own update.
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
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

-- Runs after a Customer's or a Product's Delete: deletes its Orders with the same time and "deleted by".
-- It runs with the rights of its owner, so it reaches every Order of the item.
create function private.delete_orders_with_item() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    perform set_config('alzar.deleting_with', new.id::text, true);
    if tg_table_name = 'products' then
      update public.orders set deleted_at = new.deleted_at, deleted_by = new.deleted_by, deleted_with = new.id
      where product_id = new.id and deleted_at is null;
    else
      update public.orders set deleted_at = new.deleted_at, deleted_by = new.deleted_by, deleted_with = new.id
      where customer_id = new.id and deleted_at is null;
    end if;
    perform set_config('alzar.deleting_with', '', true);
  end if;
  return null;
end;
$$;

create trigger delete_orders_with_item
after update of deleted_at on public.products
for each row execute function private.delete_orders_with_item();

create trigger delete_orders_with_item
after update of deleted_at on public.customers
for each row execute function private.delete_orders_with_item();
