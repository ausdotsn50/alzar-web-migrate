-- Ticket #21: the Staff member names and the Product record.
-- Every request needs a signed-in login. The server takes "who made the change" from the login, never from the phone.

create schema if not exists private;

-- A Staff member's name for the screens ("Hi, Mara"). The owner adds one row for each login,
-- with a saved query in the SQL editor, right after making the login. The id is the login's id.
create table public.staff (
  id uuid primary key references auth.users (id),
  name text not null check (length(trim(name)) > 0)
);

-- A Product. The phone makes the id (a UUID), so two offline phones never make the same one.
-- Money is in centavos, a whole number, so that sums never round. ₱28.00 is 2800.
-- The times come from the phone, as they are. Each "by" column comes from the login.
create table public.products (
  id uuid primary key,
  name text not null check (length(trim(name)) > 0),
  base_price_centavos integer not null check (base_price_centavos >= 0),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  last_changed_by uuid not null references auth.users (id),
  last_changed_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz
);

-- Sets the "by" columns from the login. A write with no login (the owner in the SQL editor) keeps the values it gives.
create function private.stamp_writer() returns trigger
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
    new.last_changed_by := coalesce(writer, new.last_changed_by);
    if new.deleted_at is distinct from old.deleted_at then
      new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    else
      new.deleted_by := old.deleted_by;
    end if;
  end if;
  return new;
end;
$$;

create trigger stamp_writer
before insert or update on public.products
for each row execute function private.stamp_writer();

-- Row-level security: a signed-in login may read and write. Nobody else gets anything.
-- Nobody removes a row through the API. A Delete sets deleted_at.
alter table public.staff enable row level security;
alter table public.products enable row level security;

revoke all on public.staff, public.products from anon;
revoke all on public.staff, public.products from authenticated;
grant select on public.staff to authenticated;
grant select, insert, update on public.products to authenticated;

create policy "Signed-in logins read Staff member names"
on public.staff for select to authenticated using (true);

create policy "Signed-in logins read Products"
on public.products for select to authenticated using (true);

create policy "Signed-in logins add Products"
on public.products for insert to authenticated with check (true);

create policy "Signed-in logins change Products"
on public.products for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication, as its role `powersync_role`.
-- The test and live projects already have both (ticket #20). The local stack has neither role, so it gets only the publication.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'powersync') then
    create publication powersync for table public.staff, public.products;
  elsif not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.staff, public.products;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant usage on schema public to powersync_role;
    grant select on public.staff, public.products to powersync_role;
  end if;
end;
$$;
