-- Ticket #30: an offline Order that joins a Delete.
-- A phone logs an Order offline for a Customer or Product that another phone deleted. When it uploads, the server
-- stores it as deleted and joined to that Delete. The answer to the upload carries "the Delete it went with", so
-- the phone that logged it can tell the Staff member (src/backend/connector.ts).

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
        new.deleted_with := new.product_id;
      elsif new.customer_id is not null then
        select c.deleted_at, c.deleted_by into item_deleted_at, item_deleted_by
        from public.customers c where c.id = new.customer_id and c.deleted_at is not null;
        if found then
          new.deleted_with := new.customer_id;
        end if;
      end if;
      if new.deleted_with is not null then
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
