-- Ticket #103: the Delete of a Customer or a Product takes all of its entries, as it takes Orders (ticket #29).
-- - The Delete of a Customer takes their Orders, Utang, Utang payments, and Write-offs.
-- - The Delete of a Product takes its Orders, Delivery counts, and Utang. Utang payments and Write-offs stay, because
--   they belong to a Customer, never to a Product.
-- Each entry records which Delete took it (deleted_with). A Restore brings back only those. An entry whose other item is
-- still deleted joins the Delete of that item instead. An entry that arrives for a deleted item joins that Delete, and the
-- Staff member who logged it gets the message that Orders have (ticket #30). An entry for a wiped item is dropped.
-- This only adds to the database or loosens a rule:
-- - The message table gets a field for the kind of entry, and loses the rule that its id is an Order. Its present
--   fields stay, so the old version can still read it.
-- - The Change log gets four fields, the count of each new kind of entry that went with a Delete or a Restore.
-- - Deleted items gets the same four counts as added fields. The live version calls it with no argument and gets the
--   same rows as before.
-- - The answer of a Restore stays the number of Orders that came back.

-- The message for an entry that joined a Delete. The id was the id of an Order. Now it is the id of the entry, of any
-- of the five kinds. The Wipe removes the message with its entry, so the rule that deleted it with its Order goes.
alter table public.order_notices drop constraint order_notices_id_fkey;
alter table public.order_notices add column entry_kind text not null default 'order'
  check (entry_kind in ('order', 'delivery_count', 'utang', 'utang_payment', 'write_off'));

-- How many of each new kind of entry went with a Delete or came back with a Restore of a Product or Customer. Null for
-- every other line, and for a kind that cannot belong to the item.
alter table public.change_log
  add column delivery_counts_count integer,
  add column utangs_count integer,
  add column utang_payments_count integer,
  add column write_offs_count integer;

-- Writes one line, now also with the counts above. A new parameter needs a new function, so the old one goes. It had
-- no grants of its own, and the new one has none either. Triggers and server functions call it with their owner's rights.
drop function private.add_change_log_line(timestamptz, uuid, text, text, text, text, text, text, text, integer);

create function private.add_change_log_line(
  changed_at timestamptz, staff uuid, kind text, record_id text, record_name text, action text,
  field text default null, old_value text default null, new_value text default null, orders_count integer default null,
  delivery_counts_count integer default null, utangs_count integer default null,
  utang_payments_count integer default null, write_offs_count integer default null
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.change_log (
    changed_at, staff_id, staff_name, record_kind, record_id, record_name, action, field, old_value, new_value, orders_count,
    delivery_counts_count, utangs_count, utang_payments_count, write_offs_count
  )
  values (
    changed_at, staff, (select s.name from public.staff s where s.id = staff), kind, record_id, record_name, action, field,
    old_value, new_value, orders_count, delivery_counts_count, utangs_count, utang_payments_count, write_offs_count
  );
$$;

-- Runs after a Customer's or a Product's Delete: deletes its entries that are not yet deleted, with the same time and
-- "deleted by", and records on each one the Delete it went with. The trigger's argument names the column that points at
-- the item. An entry deleted on its own before keeps its own Delete. Everything of ticket #29 stays. The function runs
-- with the rights of the login that deleted the item, as before.
create or replace function private.delete_orders_with_item() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  entry_table text;
begin
  if old.deleted_at is null and new.deleted_at is not null then
    perform set_config('alzar.deleting_with', new.id::text, true);
    foreach entry_table in array case tg_argv[0]
      when 'product_id' then array['orders', 'delivery_counts', 'utangs']
      else array['orders', 'utangs', 'utang_payments', 'write_offs']
    end loop
      execute format(
        'update public.%I set deleted_at = $1, deleted_by = $2, deleted_with = $3 where %I = $3 and deleted_at is null',
        entry_table, tg_argv[0]
      ) using new.deleted_at, new.deleted_by, new.id;
    end loop;
    perform set_config('alzar.deleting_with', '', true);
  end if;
  return null;
end;
$$;

-- Creates and Deletes of a Product or Customer. The line of a Delete counts each kind of entry that went with it. It
-- stays one line. Everything of ticket #32 stays.
create or replace function private.log_item_create_or_delete() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_product boolean := tg_argv[0] = 'product';
begin
  if tg_op = 'INSERT' then
    perform private.add_change_log_line(new.created_at, new.created_by, tg_argv[0], new.id::text, new.name, 'create');
  elsif old.deleted_at is null and new.deleted_at is not null then
    perform private.add_change_log_line(
      new.deleted_at, new.deleted_by, tg_argv[0], new.id::text, new.name, 'delete',
      orders_count => (select count(*)::integer from public.orders o where o.deleted_with = new.id),
      delivery_counts_count => case when is_product then
        (select count(*)::integer from public.delivery_counts d where d.deleted_with = new.id) end,
      utangs_count => (select count(*)::integer from public.utangs u where u.deleted_with = new.id),
      utang_payments_count => case when not is_product then
        (select count(*)::integer from public.utang_payments y where y.deleted_with = new.id) end,
      write_offs_count => case when not is_product then
        (select count(*)::integer from public.write_offs w where w.deleted_with = new.id) end
    );
  end if;
  return null;
end;
$$;

-- A Delivery count. Everything of ticket #98 stays, with two rules of an Order added:
-- - One that arrives for a deleted Product joins that Delete. It arrives deleted, with the Product's Delete time and
--   "deleted by", and a Restore of the Product brings it back.
-- - A Delete that staff made on it before its Product's Delete took it, but that arrived after: it stays deleted on its
--   own, so a Restore of the Product does not bring it back.
create or replace function private.guard_delivery_count() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
  item_deleted_at timestamptz;
  item_deleted_by uuid;
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at', 'deleted_with'];
begin
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(writer, new.logged_by);
    if writer is not null then
      new.deleted_with := null;
    end if;
    if new.deleted_at is null then
      select p.deleted_at, p.deleted_by into item_deleted_at, item_deleted_by
      from public.products p where p.id = new.product_id and p.deleted_at is not null;
      if found then
        new.deleted_with := new.product_id;
        new.deleted_at := item_deleted_at;
        new.deleted_by := item_deleted_by;
        return new;
      end if;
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
  if writer is not null and not cascading and old.deleted_with is not null and new.deleted_at < old.deleted_at then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'A Delivery count cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    new.deleted_with := null;
    new.deleted_by := writer;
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

-- An Utang. Everything of ticket #100 stays, with the two rules above. It joins the Delete of its Product first, else
-- of its Customer, as an Order does.
create or replace function private.guard_utang() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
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
    if new.deleted_at is null then
      select p.deleted_at, p.deleted_by into item_deleted_at, item_deleted_by
      from public.products p where p.id = new.product_id and p.deleted_at is not null;
      if found then
        joined := true;
        new.deleted_with := new.product_id;
      else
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
  if restoring then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'An Utang cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if writer is not null and not cascading and old.deleted_with is not null and new.deleted_at < old.deleted_at then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception 'An Utang cannot change. Delete it and log it again.' using errcode = 'check_violation';
    end if;
    new.deleted_with := null;
    new.deleted_by := writer;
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

-- An Utang payment or a Write-off. Everything of ticket #101 stays, with the two rules above, for its Customer.
create or replace function private.guard_utang_money() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  cascading boolean := coalesce(current_setting('alzar.deleting_with', true), '') <> '';
  restoring boolean := coalesce(current_setting('alzar.restoring', true), '') <> '';
  item_deleted_at timestamptz;
  item_deleted_by uuid;
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at', 'deleted_with'];
  refusal text := tg_argv[0];
begin
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(writer, new.logged_by);
    if writer is not null then
      new.deleted_with := null;
    end if;
    if new.deleted_at is null then
      select c.deleted_at, c.deleted_by into item_deleted_at, item_deleted_by
      from public.customers c where c.id = new.customer_id and c.deleted_at is not null;
      if found then
        new.deleted_with := new.customer_id;
        new.deleted_at := item_deleted_at;
        new.deleted_by := item_deleted_by;
        return new;
      end if;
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
  if writer is not null and not cascading and old.deleted_with is not null and new.deleted_at < old.deleted_at then
    if to_jsonb(new) - stamped is distinct from to_jsonb(old) - stamped then
      raise exception '%', refusal using errcode = 'check_violation';
    end if;
    new.deleted_with := null;
    new.deleted_by := writer;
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

-- Runs after an entry arrives. Only an entry that joined a Delete on arrival makes a message, as for an Order (ticket
-- #30). The message keeps the names as they were. Its headline is the units and the Product, or "Utang payment" or
-- "Write-off", and its amount is the total of the entry. Its argument is the kind of entry. It runs with its owner's
-- rights, because staff logins cannot write messages themselves.
create function private.note_entry_joined_delete() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry jsonb := to_jsonb(new);
  kind text := tg_argv[0];
  entry_product uuid := (entry ->> 'product_id')::uuid;
  entry_customer uuid := (entry ->> 'customer_id')::uuid;
  headline text;
  kind_of_item text;
  name_of_item text;
begin
  if new.deleted_with is null or new.logged_by is null then
    return null;
  end if;
  if entry_product is not null then
    select (entry ->> 'units') || ' × ' || p.name into headline from public.products p where p.id = entry_product;
  else
    headline := case kind when 'utang_payment' then 'Utang payment' else 'Write-off' end;
  end if;
  if new.deleted_with = entry_product then
    kind_of_item := 'product';
    select p.name into name_of_item from public.products p where p.id = entry_product;
  else
    kind_of_item := 'customer';
    select c.name into name_of_item from public.customers c where c.id = entry_customer;
  end if;
  insert into public.order_notices (id, staff_id, headline, total_centavos, logged_at, item_kind, item_name, entry_kind)
  values (
    new.id, new.logged_by, headline, coalesce((entry ->> 'total_centavos')::bigint, (entry ->> 'amount_centavos')::bigint),
    new.logged_at, kind_of_item, name_of_item, kind
  )
  on conflict (id) do nothing;
  return null;
end;
$$;

create trigger note_entry_joined_delete
after insert on public.delivery_counts
for each row execute function private.note_entry_joined_delete('delivery_count');

create trigger note_entry_joined_delete
after insert on public.utangs
for each row execute function private.note_entry_joined_delete('utang');

create trigger note_entry_joined_delete
after insert on public.utang_payments
for each row execute function private.note_entry_joined_delete('utang_payment');

create trigger note_entry_joined_delete
after insert on public.write_offs
for each row execute function private.note_entry_joined_delete('write_off');

-- A phone that was offline for more than 30 days can upload an entry for a Customer or a Product that the Wipe removed.
-- The entry would have joined the Delete and gone with the Wipe. Refusing it would block that phone's upload queue for
-- good, so the server drops it without an error, as for an Order (ticket #34). An entry with no Customer or Product is
-- not dropped here: the rules of its table refuse it.
create function private.drop_entry_for_wiped_item() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry jsonb := to_jsonb(new);
begin
  if (entry ->> 'product_id' is not null
      and not exists (select 1 from public.products p where p.id = (entry ->> 'product_id')::uuid))
    or (entry ->> 'customer_id' is not null
      and not exists (select 1 from public.customers c where c.id = (entry ->> 'customer_id')::uuid)) then
    return null;
  end if;
  return new;
end;
$$;

-- Named to run before the guard of each table, which reads the Product and Customer.
create trigger drop_entry_for_wiped_item
before insert on public.delivery_counts
for each row execute function private.drop_entry_for_wiped_item();

create trigger drop_entry_for_wiped_item
before insert on public.utangs
for each row execute function private.drop_entry_for_wiped_item();

create trigger drop_entry_for_wiped_item
before insert on public.utang_payments
for each row execute function private.drop_entry_for_wiped_item();

create trigger drop_entry_for_wiped_item
before insert on public.write_offs
for each row execute function private.drop_entry_for_wiped_item();

-- The deleted items of the last 30 days, newest Delete first. Everything of ticket #102 stays. A Product or Customer
-- also has the count of each new kind of entry that its Restore brings back: an entry whose other item is also deleted
-- stays with that item's Delete. A kind that cannot belong to the item has null. A new field of a return table needs a
-- new function, so the old one goes.
drop function public.deleted_items(boolean);

create function public.deleted_items(with_entries boolean default false)
returns table (
  kind text, id uuid, name text, amount_centavos bigint, orders_count integer, deleted_at timestamptz, deleted_by_name text,
  -- The Customer of an Utang, an Utang payment, or a Write-off, and the Business day of an entry. Else null.
  customer_name text, business_day date,
  -- The entries that come back with a Product or Customer. Else null.
  delivery_counts_count integer, utangs_count integer, utang_payments_count integer, write_offs_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'product', p.id, p.name, coalesce(sum(o.total_centavos), 0)::bigint, count(o.id)::integer, p.deleted_at, s.name,
    null::text, null::date,
    (select count(*)::integer from public.delivery_counts d where d.deleted_with = p.id),
    (select count(*)::integer from public.utangs u where u.deleted_with = p.id
      and not exists (select 1 from public.customers c where c.id = u.customer_id and c.deleted_at is not null)),
    null::integer, null::integer
  from public.products p
  left join public.staff s on s.id = p.deleted_by
  left join public.orders o on o.deleted_with = p.id
    and not exists (select 1 from public.customers c where c.id = o.customer_id and c.deleted_at is not null)
  where p.deleted_at > now() - interval '30 days'
  group by p.id, s.name
  union all
  select 'customer', c.id, c.name, coalesce(sum(o.total_centavos), 0)::bigint, count(o.id)::integer, c.deleted_at, s.name,
    null, null,
    null,
    (select count(*)::integer from public.utangs u where u.deleted_with = c.id
      and not exists (select 1 from public.products p where p.id = u.product_id and p.deleted_at is not null)),
    (select count(*)::integer from public.utang_payments y where y.deleted_with = c.id),
    (select count(*)::integer from public.write_offs w where w.deleted_with = c.id)
  from public.customers c
  left join public.staff s on s.id = c.deleted_by
  left join public.orders o on o.deleted_with = c.id
    and not exists (select 1 from public.products p where p.id = o.product_id and p.deleted_at is not null)
  where c.deleted_at > now() - interval '30 days'
  group by c.id, s.name
  union all
  select 'order', o.id, o.quantity || ' × ' || p.name, o.total_centavos::bigint, null, o.deleted_at, s.name, null, null,
    null, null, null, null
  from public.orders o
  join public.products p on p.id = o.product_id
  left join public.staff s on s.id = o.deleted_by
  where o.deleted_with is null and o.deleted_at > now() - interval '30 days'
  union all
  select 'expense', e.id, e.title, e.amount_centavos::bigint, null, e.deleted_at, s.name, null, null,
    null, null, null, null
  from public.expenses e
  left join public.staff s on s.id = e.deleted_by
  where e.deleted_at > now() - interval '30 days'
  union all
  select 'delivery_count', d.id, d.units || ' × ' || p.name, d.total_centavos, null, d.deleted_at, s.name, null, d.business_day,
    null, null, null, null
  from public.delivery_counts d
  join public.products p on p.id = d.product_id
  left join public.staff s on s.id = d.deleted_by
  where with_entries and d.deleted_with is null and d.deleted_at > now() - interval '30 days'
  union all
  select 'utang', u.id, u.units || ' × ' || p.name, u.total_centavos, null, u.deleted_at, s.name, c.name, u.business_day,
    null, null, null, null
  from public.utangs u
  join public.products p on p.id = u.product_id
  join public.customers c on c.id = u.customer_id
  left join public.staff s on s.id = u.deleted_by
  where with_entries and u.deleted_with is null and u.deleted_at > now() - interval '30 days'
  union all
  select 'utang_payment', y.id, 'Utang payment', y.amount_centavos, null, y.deleted_at, s.name, c.name, y.business_day,
    null, null, null, null
  from public.utang_payments y
  join public.customers c on c.id = y.customer_id
  left join public.staff s on s.id = y.deleted_by
  where with_entries and y.deleted_with is null and y.deleted_at > now() - interval '30 days'
  union all
  select 'write_off', w.id, 'Write-off', w.amount_centavos, null, w.deleted_at, s.name, c.name, w.business_day,
    null, null, null, null
  from public.write_offs w
  join public.customers c on c.id = w.customer_id
  left join public.staff s on s.id = w.deleted_by
  where with_entries and w.deleted_with is null and w.deleted_at > now() - interval '30 days'
  order by 6 desc, 2;
$$;

revoke all on function public.deleted_items(boolean) from public, anon;
grant execute on function public.deleted_items(boolean) to authenticated;

-- Restores one deleted item within 30 days of its Delete, and writes its Change log line. Everything of ticket #102
-- stays. A Product or Customer now also brings back the Delivery counts, Utang, Utang payments, and Write-offs that its
-- own Delete took. An Utang whose other item is still deleted joins that Delete instead, as an Order does. The line
-- counts each kind that came back. The answer stays the number of Orders that came back.
create or replace function public.restore_deleted(kind text, item_id uuid) returns integer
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
  counts_back integer;
  utangs_back integer;
  payments_back integer;
  write_offs_back integer;
  -- The kind in the words of the messages, for example "delivery count" and "An utang payment".
  noun text := case kind when 'write_off' then 'write-off' else replace(kind, '_', ' ') end;
  a_noun text := case when kind in ('order', 'expense', 'utang', 'utang_payment') then 'An ' else 'A ' end
    || case kind when 'write_off' then 'write-off' else replace(kind, '_', ' ') end;
begin
  if writer is null then
    raise exception 'Sign in to restore.' using errcode = 'insufficient_privilege';
  end if;
  if kind not in ('product', 'customer', 'order', 'expense', 'delivery_count', 'utang', 'utang_payment', 'write_off') then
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
  elsif kind = 'delivery_count' then
    select d.deleted_at, d.units || ' × ' || p.name, d.total_centavos,
      case when p.deleted_at is not null then 'product ' || p.name end
    into item_deleted_at, item_name, amount, blocker
    from public.delivery_counts d
    join public.products p on p.id = d.product_id
    where d.id = item_id
    for update of d;
  elsif kind = 'utang' then
    select u.deleted_at, u.units || ' × ' || p.name, u.total_centavos,
      case when p.deleted_at is not null then 'product ' || p.name when c.deleted_at is not null then 'customer ' || c.name end
    into item_deleted_at, item_name, amount, blocker
    from public.utangs u
    join public.products p on p.id = u.product_id
    join public.customers c on c.id = u.customer_id
    where u.id = item_id
    for update of u;
  elsif kind in ('utang_payment', 'write_off') then
    execute format(
      'select e.deleted_at, e.amount_centavos, case when c.deleted_at is not null then ''customer '' || c.name end
       from public.%I e join public.customers c on c.id = e.customer_id where e.id = $1 for update of e', kind || 's')
    into item_deleted_at, amount, blocker using item_id;
    item_name := case kind when 'utang_payment' then 'Utang payment' else 'Write-off' end;
  else
    execute format('select deleted_at, name from public.%I where id = $1 for update', kind || 's')
    into item_deleted_at, item_name using item_id;
  end if;

  if item_deleted_at is null then
    raise exception 'This % is not deleted.', noun using errcode = 'check_violation';
  end if;
  if item_deleted_at <= now() - interval '30 days' then
    raise exception 'This % was deleted more than 30 days ago.', noun using errcode = 'check_violation';
  end if;
  if blocker is not null then
    raise exception 'Restore the % first. % cannot come back while its % is deleted.', blocker, a_noun, split_part(blocker, ' ', 1)
      using errcode = 'check_violation';
  end if;

  perform set_config('alzar.restoring', 'on', true);
  if kind = 'order' then
    update public.orders set deleted_at = null, deleted_by = null, deleted_with = null where id = item_id;
  elsif kind = 'expense' then
    update public.expenses set deleted_at = null, deleted_by = null where id = item_id;
  elsif kind in ('delivery_count', 'utang', 'utang_payment', 'write_off') then
    execute format('update public.%I set deleted_at = null, deleted_by = null, deleted_with = null where id = $1', kind || 's')
    using item_id;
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

    -- The same for each Utang, which has both a Customer and a Product.
    with moved as (
      update public.utangs u
      set deleted_with = other.id, deleted_at = other.deleted_at, deleted_by = other.deleted_by
      from (
        select u2.id as utang_id,
          coalesce(p.id, c.id) as id,
          coalesce(p.deleted_at, c.deleted_at) as deleted_at,
          coalesce(p.deleted_by, c.deleted_by) as deleted_by
        from public.utangs u2
        left join public.products p on p.id = u2.product_id and p.deleted_at is not null
        left join public.customers c on c.id = u2.customer_id and c.deleted_at is not null
        where u2.deleted_with = item_id
      ) other
      where u.id = other.utang_id
      returning u.deleted_at
    )
    select count(*) filter (where moved.deleted_at is null)::integer into utangs_back from moved;

    -- A Delivery count belongs only to a Product, and an Utang payment and a Write-off only to a Customer, so each one
    -- that this Delete took comes back.
    if kind = 'product' then
      with back as (
        update public.delivery_counts set deleted_at = null, deleted_by = null, deleted_with = null
        where deleted_with = item_id returning 1
      )
      select count(*)::integer into counts_back from back;
    else
      with back as (
        update public.utang_payments set deleted_at = null, deleted_by = null, deleted_with = null
        where deleted_with = item_id returning 1
      )
      select count(*)::integer into payments_back from back;
      with back as (
        update public.write_offs set deleted_at = null, deleted_by = null, deleted_with = null
        where deleted_with = item_id returning 1
      )
      select count(*)::integer into write_offs_back from back;
    end if;
  end if;
  perform set_config('alzar.restoring', '', true);

  perform private.add_change_log_line(now(), writer, kind, item_id::text, item_name, 'restore',
    new_value => amount::text, orders_count => case when kind in ('product', 'customer') then brought_back end,
    delivery_counts_count => counts_back, utangs_count => utangs_back,
    utang_payments_count => payments_back, write_offs_count => write_offs_back);
  return brought_back;
end;
$$;

-- The Wipe. Everything of ticket #102 stays. With the rule that tied a message to its Order gone, the Wipe now removes
-- the message of each entry that it removes, of every kind.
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
  -- payment, or Write-off (only the owner's SQL could make one) is left alone: the Wipe removes nothing that is not
  -- deleted.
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

  -- The same for each new kind of entry: those of a removed item, and any deleted at or before the cutoff.
  select coalesce(array_agg(d.id), '{}') into counts from public.delivery_counts d
  where d.deleted_at is not null and (d.deleted_at <= cutoff or d.product_id = any(items));

  select coalesce(array_agg(u.id), '{}') into utangs from public.utangs u
  where u.deleted_at is not null and (u.deleted_at <= cutoff or u.product_id = any(items) or u.customer_id = any(items));

  select coalesce(array_agg(y.id), '{}') into payments from public.utang_payments y
  where y.deleted_at is not null and (y.deleted_at <= cutoff or y.customer_id = any(items));

  select coalesce(array_agg(w.id), '{}') into write_offs from public.write_offs w
  where w.deleted_at is not null and (w.deleted_at <= cutoff or w.customer_id = any(items));

  delete from public.change_log l
  where l.record_id = any(array(select unnest(items || orders || expenses || counts || utangs || payments || write_offs)::text));
  -- The message to the Staff member who logged an entry goes with the entry.
  delete from public.order_notices n where n.id = any(orders || counts || utangs || payments || write_offs);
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
