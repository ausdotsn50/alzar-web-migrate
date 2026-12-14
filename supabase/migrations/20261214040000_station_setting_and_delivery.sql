-- Ticket #25: the Station setting record and the Delivery order rule.

-- One row for the whole Station, with the id 'station'. Every phone syncs it.
-- The Delivery fee is per unit of a Delivery order, in centavos. A new fee applies only to Orders logged after it,
-- because each Order saves the fee it used. last_changed_at is the phone time of the change.
-- minimum_version is the oldest app version that may run (#39). Only the owner changes it, in the dashboard.
create table public.station_settings (
  id text primary key default 'station' check (id = 'station'),
  delivery_fee_centavos integer not null check (delivery_fee_centavos between 0 and 9999999),
  last_changed_by uuid references auth.users (id),
  last_changed_at timestamptz not null default now(),
  minimum_version text not null default '0'
);

insert into public.station_settings (id, delivery_fee_centavos) values ('station', 500);

-- Before every change from a login: set "last changed by" from the login and keep the minimum version.
-- A change with no login (the owner in the SQL editor) keeps the values it gives.
create function private.guard_station_setting() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
begin
  if writer is not null then
    new.last_changed_by := writer;
    new.minimum_version := old.minimum_version;
  end if;
  return new;
end;
$$;

create trigger guard_station_setting
before update on public.station_settings
for each row execute function private.guard_station_setting();

-- A Delivery order goes to a saved Customer.
alter table public.orders
  add constraint delivery_has_a_customer check (type <> 'delivery' or customer_id is not null);

-- Row-level security: a signed-in login may read and change the one row. Nobody adds or removes one through the API.
alter table public.station_settings enable row level security;

revoke all on public.station_settings from anon;
revoke all on public.station_settings from authenticated;
grant select, update on public.station_settings to authenticated;

create policy "Signed-in logins read the Station setting"
on public.station_settings for select to authenticated using (true);

create policy "Signed-in logins change the Station setting"
on public.station_settings for update to authenticated using (true) with check (true);

-- PowerSync reads changes through the `powersync` publication (see the Products migration).
do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.station_settings;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.station_settings to powersync_role;
  end if;
end;
$$;
