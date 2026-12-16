-- Ticket #102: Restore and Wipe a Delivery count, an Utang, an Utang payment, or a Write-off. Staff see each one that
-- they deleted in Deleted items for 30 days and can restore it there. After 30 days, the Wipe removes it.
-- This only adds to the database or loosens a rule:
-- - Deleted items gets two added fields, the Customer and the Business day of an entry. It lists the four new kinds
--   only when the app asks for them, so the live version gets the same rows as before.
-- - A Restore accepts four more kinds. Its answer stays the number of Orders that came back.
-- - The Wipe also removes each of the four kinds 30 days after its own Delete.

-- The deleted items of the last 30 days, newest Delete first, for the Deleted items page. Everything of ticket #33
-- stays. With with_entries, it also lists each Delivery count, Utang, Utang payment, and Write-off that staff deleted
-- on its own. One that went with the Delete of a Customer or a Product shows with that item, not on its own (#103).
-- The live version calls it with no argument. A new field of a return table needs a new function, so the old one goes.
drop function public.deleted_items();

create function public.deleted_items(with_entries boolean default false)
returns table (
  kind text, id uuid, name text, amount_centavos bigint, orders_count integer, deleted_at timestamptz, deleted_by_name text,
  -- The Customer of an Utang, an Utang payment, or a Write-off, and the Business day of an entry. Else null.
  customer_name text, business_day date
)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'product', p.id, p.name, coalesce(sum(o.total_centavos), 0)::bigint, count(o.id)::integer, p.deleted_at, s.name,
    null::text, null::date
  from public.products p
  left join public.staff s on s.id = p.deleted_by
  left join public.orders o on o.deleted_with = p.id
    and not exists (select 1 from public.customers c where c.id = o.customer_id and c.deleted_at is not null)
  where p.deleted_at > now() - interval '30 days'
  group by p.id, s.name
  union all
  select 'customer', c.id, c.name, coalesce(sum(o.total_centavos), 0)::bigint, count(o.id)::integer, c.deleted_at, s.name,
    null, null
  from public.customers c
  left join public.staff s on s.id = c.deleted_by
  left join public.orders o on o.deleted_with = c.id
    and not exists (select 1 from public.products p where p.id = o.product_id and p.deleted_at is not null)
  where c.deleted_at > now() - interval '30 days'
  group by c.id, s.name
  union all
  select 'order', o.id, o.quantity || ' × ' || p.name, o.total_centavos::bigint, null, o.deleted_at, s.name, null, null
  from public.orders o
  join public.products p on p.id = o.product_id
  left join public.staff s on s.id = o.deleted_by
  where o.deleted_with is null and o.deleted_at > now() - interval '30 days'
  union all
  select 'expense', e.id, e.title, e.amount_centavos::bigint, null, e.deleted_at, s.name, null, null
  from public.expenses e
  left join public.staff s on s.id = e.deleted_by
  where e.deleted_at > now() - interval '30 days'
  union all
  select 'delivery_count', d.id, d.units || ' × ' || p.name, d.total_centavos, null, d.deleted_at, s.name, null, d.business_day
  from public.delivery_counts d
  join public.products p on p.id = d.product_id
  left join public.staff s on s.id = d.deleted_by
  where with_entries and d.deleted_with is null and d.deleted_at > now() - interval '30 days'
  union all
  select 'utang', u.id, u.units || ' × ' || p.name, u.total_centavos, null, u.deleted_at, s.name, c.name, u.business_day
  from public.utangs u
  join public.products p on p.id = u.product_id
  join public.customers c on c.id = u.customer_id
  left join public.staff s on s.id = u.deleted_by
  where with_entries and u.deleted_with is null and u.deleted_at > now() - interval '30 days'
  union all
  select 'utang_payment', y.id, 'Utang payment', y.amount_centavos, null, y.deleted_at, s.name, c.name, y.business_day
  from public.utang_payments y
  join public.customers c on c.id = y.customer_id
  left join public.staff s on s.id = y.deleted_by
  where with_entries and y.deleted_with is null and y.deleted_at > now() - interval '30 days'
  union all
  select 'write_off', w.id, 'Write-off', w.amount_centavos, null, w.deleted_at, s.name, c.name, w.business_day
  from public.write_offs w
  join public.customers c on c.id = w.customer_id
  left join public.staff s on s.id = w.deleted_by
  where with_entries and w.deleted_with is null and w.deleted_at > now() - interval '30 days'
  order by 6 desc, 2;
$$;

revoke all on function public.deleted_items(boolean) from public, anon;
grant execute on function public.deleted_items(boolean) to authenticated;

-- Restores one deleted item within 30 days of its Delete, and writes its Change log line. Everything of ticket #33
-- stays. It also restores a Delivery count, an Utang, an Utang payment, or a Write-off. Such an entry cannot come back
-- while its Customer or Product is deleted, as for an Order, and the message says which one to restore first. The line
-- holds the amount. A trigger on the Change log adds the Customer and the Business day (tickets #99 to #101).
-- It returns how many Orders came back with a Product or Customer, so 0 for the new kinds.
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
  end if;
  perform set_config('alzar.restoring', '', true);

  perform private.add_change_log_line(now(), writer, kind, item_id::text, item_name, 'restore',
    new_value => amount::text, orders_count => case when kind in ('product', 'customer') then brought_back end);
  return brought_back;
end;
$$;

-- The Wipe also removes a Delivery count, an Utang, an Utang payment, or a Write-off 30 days after its own Delete, with
-- its Change log lines, as it does for an Order. It removes only entries that are deleted, so it never changes a
-- Balance. Everything else stays as ticket #101 left it.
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
