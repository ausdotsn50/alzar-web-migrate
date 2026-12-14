-- Ticket #23: the Customer record.

-- A Customer: a person saved by name and address. Two Customers can share a name. The phone makes the id (a UUID).
-- The times come from the phone, as they are. Each "by" column comes from the login (private.stamp_writer).
-- Ticket #26 adds a phone change time for each editable field.
create table public.customers (
  id uuid primary key,
  name text not null check (length(trim(name)) > 0),
  address text not null check (length(trim(address)) > 0),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  last_changed_by uuid not null references auth.users (id),
  last_changed_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz
);

create trigger stamp_writer
before insert or update on public.customers
for each row execute function private.stamp_writer();

-- An Order names a saved Customer, or none.
alter table public.orders
  add constraint orders_customer_id_fkey foreign key (customer_id) references public.customers (id);

create index orders_customer_id on public.orders (customer_id);

-- Row-level security: a signed-in login may read, add, and change. Nobody removes a row through the API.
alter table public.customers enable row level security;

revoke all on public.customers from anon;
revoke all on public.customers from authenticated;
grant select, insert, update on public.customers to authenticated;

create policy "Signed-in logins read Customers"
on public.customers for select to authenticated using (true);

create policy "Signed-in logins add Customers"
on public.customers for insert to authenticated with check (true);

create policy "Signed-in logins change Customers"
on public.customers for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication (see the Products migration).
do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.customers;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.customers to powersync_role;
  end if;
end;
$$;
