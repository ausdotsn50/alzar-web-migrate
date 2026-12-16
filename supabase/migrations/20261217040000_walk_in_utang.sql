-- Ticket #99: a Walk-in order can be Utang, when the Customer does not pay at the time.
-- A walk-in Utang is not a new record. An Order gets a mark that says if it is Utang. It still counts in Revenue on
-- the day of the sale, and it adds to the Balance of its Customer. The phone works out the Balance.
-- This only adds to the database: every Order that the old version sends still passes, and is paid.

-- The mark. An upload with no mark, as from an old phone, is paid. A Delivery order still passes.
alter table public.orders add column is_utang boolean not null default false;

-- Utang always has a Customer.
alter table public.orders
  add constraint utang_has_a_customer check (not is_utang or customer_id is not null);

-- The mark never changes after logging: private.guard_order compares the whole row, so it refuses a change of it.

-- A line of the Change log can hold the name of the Customer and the mark (spec #93, "Change log"). The line of a
-- walk-in Utang stays a line about an Order. The old version reads only the columns it knows, so it still works.
alter table public.change_log add column customer_name text;
alter table public.change_log add column is_utang boolean not null default false;

-- Fills in the Customer and the mark of each line about an Order, from the Order as it is when the line is written.
-- It runs on the Change log itself, so the triggers that write the lines stay as they are.
create function private.add_order_customer_to_line() returns trigger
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
  end if;
  return new;
end;
$$;

create trigger add_order_customer
before insert on public.change_log
for each row execute function private.add_order_customer_to_line();
