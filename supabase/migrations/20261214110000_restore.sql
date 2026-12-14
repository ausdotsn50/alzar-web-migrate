-- Ticket #33: Deleted items and Restore.
-- A Restore is a server function, online only. It brings back the item and only the Orders that its own Delete took
-- (ticket #6, rule 2). One Order cannot come back while its Product or Customer is still deleted. A phone write still
-- cannot bring anything back: the guards let a Restore through only while public.restore_deleted runs.

create or replace function private.stamp_writer() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  -- Set only by public.restore_deleted, for the length of its own transaction.
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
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
    -- from another phone keeps the first one. Only public.restore_deleted brings it back.
    if old.deleted_at is not null and writer is not null and not restoring then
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
  -- Set only by public.restore_deleted, for the length of its own transaction.
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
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
  -- A Restore brings the Order back, or moves it to the Delete of its other item, which is still deleted.
  if restoring then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'An Order cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  -- A Delete that staff made on this Order before its Product's or Customer's Delete took it, but that arrived after:
  -- the Order stays deleted on its own, so a Restore of the item does not bring it back (ticket #6, rule 2).
  if writer is not null and not cascading and old.deleted_with is not null and new.deleted_at < old.deleted_at then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'An Order cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    new.deleted_with := null;
    new.deleted_by := writer;
    return new;
  end if;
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

create or replace function private.guard_expense() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at'];
  -- Set only by public.restore_deleted, for the length of its own transaction.
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
begin
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(writer, new.logged_by);
    new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    return new;
  end if;

  new.logged_by := old.logged_by;
  if restoring then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'An Expense cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if old.deleted_at is not null and new.deleted_at is not null then
    new.deleted_at := old.deleted_at;
  end if;
  if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped
    or (new.deleted_at is distinct from old.deleted_at and (old.deleted_at is not null or new.deleted_at is null)) then
    raise exception 'An Expense cannot change. Delete it and log it again.' using errcode = 'check_violation';
  end if;

  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := coalesce(writer, new.deleted_by);
  else
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;

-- The deleted items of the last 30 days, newest Delete first, for the Deleted items page. An Order that went with a
-- Delete shows with its Product or Customer, not on its own. For a Product or Customer, the Orders and their total are
-- those that a Restore brings back: an Order whose other item is also deleted stays with that item's Delete.
create function public.deleted_items()
returns table (kind text, id uuid, name text, amount_centavos bigint, orders_count integer, deleted_at timestamptz, deleted_by_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'product', p.id, p.name, coalesce(sum(o.total_centavos), 0)::bigint, count(o.id)::integer, p.deleted_at, s.name
  from public.products p
  left join public.staff s on s.id = p.deleted_by
  left join public.orders o on o.deleted_with = p.id
    and not exists (select 1 from public.customers c where c.id = o.customer_id and c.deleted_at is not null)
  where p.deleted_at > now() - interval '30 days'
  group by p.id, s.name
  union all
  select 'customer', c.id, c.name, coalesce(sum(o.total_centavos), 0)::bigint, count(o.id)::integer, c.deleted_at, s.name
  from public.customers c
  left join public.staff s on s.id = c.deleted_by
  left join public.orders o on o.deleted_with = c.id
    and not exists (select 1 from public.products p where p.id = o.product_id and p.deleted_at is not null)
  where c.deleted_at > now() - interval '30 days'
  group by c.id, s.name
  union all
  select 'order', o.id, o.quantity || ' × ' || p.name, o.total_centavos::bigint, null, o.deleted_at, s.name
  from public.orders o
  join public.products p on p.id = o.product_id
  left join public.staff s on s.id = o.deleted_by
  where o.deleted_with is null and o.deleted_at > now() - interval '30 days'
  union all
  select 'expense', e.id, e.title, e.amount_centavos::bigint, null, e.deleted_at, s.name
  from public.expenses e
  left join public.staff s on s.id = e.deleted_by
  where e.deleted_at > now() - interval '30 days'
  order by 6 desc, 2;
$$;

revoke all on function public.deleted_items() from public, anon;
grant execute on function public.deleted_items() to authenticated;

-- Restores one deleted item within 30 days of its Delete, and writes its Change log line. Returns how many Orders
-- came back with a Product or Customer. It runs with its owner's rights, to write the Change log line, and acts for
-- the signed-in Staff member, whom the triggers record.
create function public.restore_deleted(kind text, item_id uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  item_deleted_at timestamptz;
  item_name text;
  amount bigint;
  blocker text;
  brought_back integer := 0;
begin
  if writer is null then
    raise exception 'Sign in to restore.' using errcode = 'insufficient_privilege';
  end if;
  if kind not in ('product', 'customer', 'order', 'expense') then
    raise exception 'Nothing to restore.' using errcode = 'invalid_parameter_value';
  end if;

  if kind = 'order' then
    select o.deleted_at, o.quantity || ' × ' || p.name, o.total_centavos,
      case when p.deleted_at is not null then 'product ' || p.name when c.deleted_at is not null then 'customer ' || c.name end
    into item_deleted_at, item_name, amount, blocker
    from public.orders o
    join public.products p on p.id = o.product_id
    left join public.customers c on c.id = o.customer_id
    where o.id = item_id
    for update of o;
  elsif kind = 'expense' then
    select e.deleted_at, e.title, e.amount_centavos into item_deleted_at, item_name, amount
    from public.expenses e where e.id = item_id for update;
  else
    execute format('select deleted_at, name from public.%I where id = $1 for update', kind || 's')
    into item_deleted_at, item_name using item_id;
  end if;

  if item_deleted_at is null then
    raise exception 'This % is not deleted.', kind using errcode = 'check_violation';
  end if;
  if item_deleted_at <= now() - interval '30 days' then
    raise exception 'This % was deleted more than 30 days ago.', kind using errcode = 'check_violation';
  end if;
  if blocker is not null then
    raise exception 'Restore the % first. An order cannot come back while its % is deleted.', blocker, split_part(blocker, ' ', 1)
      using errcode = 'check_violation';
  end if;

  perform set_config('alzar.restoring', 'on', true);
  if kind = 'order' then
    update public.orders set deleted_at = null, deleted_by = null, deleted_with = null where id = item_id;
  elsif kind = 'expense' then
    update public.expenses set deleted_at = null, deleted_by = null where id = item_id;
  else
    execute format('update public.%I set deleted_at = null where id = $1', kind || 's') using item_id;
    -- The Orders that this item's Delete took come back. One whose other item is still deleted joins that Delete
    -- instead, so a Restore of that item brings it back later.
    with moved as (
      update public.orders o
      set deleted_with = other.id, deleted_at = other.deleted_at, deleted_by = other.deleted_by
      from (
        select o2.id as order_id,
          coalesce(p.id, c.id) as id,
          coalesce(p.deleted_at, c.deleted_at) as deleted_at,
          coalesce(p.deleted_by, c.deleted_by) as deleted_by
        from public.orders o2
        left join public.products p on p.id = o2.product_id and p.deleted_at is not null
        left join public.customers c on c.id = o2.customer_id and c.deleted_at is not null
        where o2.deleted_with = item_id
      ) other
      where o.id = other.order_id
      returning o.deleted_at
    )
    select count(*) filter (where moved.deleted_at is null)::integer into brought_back from moved;
  end if;
  perform set_config('alzar.restoring', '', true);

  perform private.add_change_log_line(now(), writer, kind, item_id::text, item_name, 'restore',
    new_value => amount::text, orders_count => case when kind in ('product', 'customer') then brought_back end);
  return brought_back;
end;
$$;

revoke all on function public.restore_deleted(text, uuid) from public, anon;
grant execute on function public.restore_deleted(text, uuid) to authenticated;
