-- Ticket #32: the Change log.
-- One line for each create, edit, Delete, and Restore of a Product, Customer, Order, or Expense, and for each change of
-- the Delivery fee. Every change gets a normal line, a change that lost included (ticket #9, item 4). The lines do not
-- sync to the phones: the app reads them from Supabase, online only (ticket #17, ADR 0002).

create table public.change_log (
  id bigint generated always as identity primary key,
  -- The phone time of the change. The page sorts by it, so the newest line matches the current value.
  changed_at timestamptz not null,
  -- The server time at which the change arrived.
  arrived_at timestamptz not null default now(),
  staff_id uuid references auth.users (id),
  -- The Staff member's name and the record's name as they were, so the page needs no joins and old lines keep them.
  staff_name text,
  record_kind text not null check (record_kind in ('product', 'customer', 'order', 'expense', 'fee')),
  record_id text not null,
  record_name text not null,
  action text not null check (action in ('create', 'edit', 'delete', 'restore')),
  field text,
  old_value text,
  new_value text,
  -- How many Orders went with a Delete or a Restore of a Product or Customer.
  orders_count integer
);

create index change_log_newest on public.change_log (changed_at desc, id desc);
create index change_log_kind_newest on public.change_log (record_kind, changed_at desc, id desc);
create index change_log_of_record on public.change_log (record_id, field, changed_at);

alter table public.change_log enable row level security;
revoke all on public.change_log from anon;
revoke all on public.change_log from authenticated;
grant select on public.change_log to authenticated;

create policy "Signed-in logins read the Change log"
on public.change_log for select to authenticated using (true);

-- Writes one line. Triggers call it with their owner's rights, because staff logins cannot write lines themselves.
create function private.add_change_log_line(
  changed_at timestamptz, staff uuid, kind text, record_id text, record_name text, action text,
  field text default null, old_value text default null, new_value text default null, orders_count integer default null
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.change_log (changed_at, staff_id, staff_name, record_kind, record_id, record_name, action, field, old_value, new_value, orders_count)
  values (changed_at, staff, (select s.name from public.staff s where s.id = staff), kind, record_id, record_name, action, field, old_value, new_value, orders_count);
$$;

-- Edits of a Product, Customer, or the Delivery fee, field by field. The trigger's first argument is the record kind,
-- the rest are the editable fields. It runs before apply_later_field_changes (name order), so it sees the change as it
-- arrived: a change that loses still gets its line, with the phone time it was made at.
create function private.log_field_changes() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  incoming jsonb := to_jsonb(new);
  stored jsonb := to_jsonb(old);
  kind text := tg_argv[0];
  col text;
  stamp text;
  sent timestamptz;
  was text;
begin
  foreach col in array tg_argv[1:] loop
    if incoming -> col is distinct from stored -> col then
      stamp := col || '_changed_at';
      sent := (incoming ->> stamp)::timestamptz;
      if sent is not distinct from (stored ->> stamp)::timestamptz then
        -- No new change time: a write that sent none, such as the owner's in the SQL editor. It is logged at arrival.
        sent := now();
      elsif kind <> 'fee' and sent = (stored ->> 'created_at')::timestamptz then
        -- A create sent again (a PUT retry after a dropped answer) carries the creation times. It is not an edit.
        continue;
      end if;
      -- The old value is the value at the phone time of the change. A change that arrives after a newer one (it will
      -- lose) did not replace the stored value but the one before: "9:00, Ana, ₱25 to ₱30", then "10:00, Ben, ₱25 to
      -- ₱28" (ticket #9). That value is the new value of the line just before it, or the old value of the line after.
      was := stored ->> col;
      if sent < (stored ->> stamp)::timestamptz then
        select l.new_value into was from public.change_log l
        where l.record_id = new.id::text and l.field = col and l.changed_at <= sent
        order by l.changed_at desc, l.id desc limit 1;
        if not found then
          select l.old_value into was from public.change_log l
          where l.record_id = new.id::text and l.field = col and l.changed_at > sent
          order by l.changed_at, l.id limit 1;
          if not found then
            was := stored ->> col;
          end if;
        end if;
      end if;
      perform private.add_change_log_line(
        sent,
        coalesce(auth.uid(), (incoming ->> 'last_changed_by')::uuid),
        kind,
        new.id::text,
        case when kind = 'fee' then 'Delivery fee' else coalesce(incoming ->> 'name', stored ->> 'name') end,
        'edit',
        col,
        was,
        incoming ->> col
      );
    end if;
  end loop;
  return new;
end;
$$;

create trigger add_to_change_log
before update on public.products
for each row execute function private.log_field_changes('product', 'name', 'base_price_centavos');

create trigger add_to_change_log
before update on public.customers
for each row execute function private.log_field_changes('customer', 'name', 'address');

create trigger add_to_change_log
before update on public.station_settings
for each row execute function private.log_field_changes('fee', 'delivery_fee_centavos');

-- Creates and Deletes of a Product or Customer, after the write and after the cascade, so the count of Orders that
-- went with a Delete is known. An insert that becomes an update (a PUT retry) fires no insert trigger.
create function private.log_item_create_or_delete() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.add_change_log_line(new.created_at, new.created_by, tg_argv[0], new.id::text, new.name, 'create');
  elsif old.deleted_at is null and new.deleted_at is not null then
    perform private.add_change_log_line(
      new.deleted_at, new.deleted_by, tg_argv[0], new.id::text, new.name, 'delete',
      orders_count => (select count(*)::integer from public.orders o where o.deleted_with = new.id)
    );
  end if;
  return null;
end;
$$;

-- Named after delete_orders_with_item, so it runs after the cascade.
create trigger log_change
after insert or update on public.products
for each row execute function private.log_item_create_or_delete('product');

create trigger log_change
after insert or update on public.customers
for each row execute function private.log_item_create_or_delete('customer');

-- An Order or an Expense: logged, or deleted on its own. An Order that a Customer's or Product's Delete took has no
-- line of its own: that Delete's line counts it. An Order that joined a Delete on arrival (ticket #30) gets its
-- create line and a delete line at the time it was logged.
create function private.log_record_create_or_delete() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind text := tg_argv[0];
  name text;
  amount text;
begin
  if kind = 'order' then
    select new.quantity || ' × ' || p.name into name from public.products p where p.id = new.product_id;
    amount := new.total_centavos::text;
  else
    name := new.title;
    amount := new.amount_centavos::text;
  end if;
  if tg_op = 'INSERT' then
    perform private.add_change_log_line(new.logged_at, new.logged_by, kind, new.id::text, name, 'create', new_value => amount);
    if new.deleted_at is not null then
      perform private.add_change_log_line(new.logged_at, new.deleted_by, kind, new.id::text, name, 'delete', new_value => amount);
    end if;
  elsif old.deleted_at is null and new.deleted_at is not null and to_jsonb(new) ->> 'deleted_with' is null then
    perform private.add_change_log_line(new.deleted_at, new.deleted_by, kind, new.id::text, name, 'delete', new_value => amount);
  end if;
  return null;
end;
$$;

create trigger log_change
after insert or update on public.orders
for each row execute function private.log_record_create_or_delete('order');

create trigger log_change
after insert or update on public.expenses
for each row execute function private.log_record_create_or_delete('expense');
