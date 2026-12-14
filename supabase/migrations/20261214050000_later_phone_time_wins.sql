-- Ticket #26: when two phones change one record offline, the later phone time wins per field.
-- Each editable field gets the phone time of its last change, in a column named "<field>_changed_at".
-- An upload sends only the fields it changed, each with its time. For each field, the server keeps the value
-- with the later time, so every phone ends with the same values whatever order the uploads arrive in.
-- Two phones that change different fields both keep their change. No phone gets a message when its change loses.

alter table public.products
  add column name_changed_at timestamptz,
  add column base_price_centavos_changed_at timestamptz;
update public.products set name_changed_at = last_changed_at, base_price_centavos_changed_at = last_changed_at;
alter table public.products
  alter column name_changed_at set not null,
  alter column base_price_centavos_changed_at set not null;

alter table public.customers
  add column name_changed_at timestamptz,
  add column address_changed_at timestamptz;
update public.customers set name_changed_at = last_changed_at, address_changed_at = last_changed_at;
alter table public.customers
  alter column name_changed_at set not null,
  alter column address_changed_at set not null;

alter table public.station_settings add column delivery_fee_centavos_changed_at timestamptz;
update public.station_settings set delivery_fee_centavos_changed_at = last_changed_at;
alter table public.station_settings alter column delivery_fee_centavos_changed_at set not null;

-- Runs before every write, for the fields named in the trigger's arguments.
-- A field's incoming time is the "<field>_changed_at" the upload sent. A write that changes a field but sends no time
-- for it (the owner in the SQL editor, or an app from before this ticket) uses its last_changed_at, else the server time.
-- A field whose incoming time is earlier than the stored one keeps the stored value and time.
-- Then last_changed_at becomes the latest field time. The next trigger sets "last changed by" only if that moved.
create function private.apply_later_field_changes() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb;
  field text;
  stamp text;
  sent timestamptz;
  latest timestamptz;
begin
  if tg_op = 'INSERT' then
    foreach field in array tg_argv loop
      stamp := field || '_changed_at';
      if n ->> stamp is null then
        n := n || jsonb_build_object(stamp, coalesce(new.last_changed_at, now()));
      end if;
    end loop;
  else
    o := to_jsonb(old);
    foreach field in array tg_argv loop
      stamp := field || '_changed_at';
      if (n ->> stamp)::timestamptz is distinct from (o ->> stamp)::timestamptz then
        sent := (n ->> stamp)::timestamptz;
      elsif n -> field is distinct from o -> field then
        sent := case when new.last_changed_at is distinct from old.last_changed_at then new.last_changed_at else now() end;
      else
        continue;
      end if;
      if sent < (o ->> stamp)::timestamptz then
        n := n || jsonb_build_object(field, o -> field, stamp, o -> stamp);
      else
        n := n || jsonb_build_object(stamp, sent);
      end if;
    end loop;
  end if;

  latest := (n ->> (tg_argv[0] || '_changed_at'))::timestamptz;
  foreach field in array tg_argv loop
    latest := greatest(latest, (n ->> (field || '_changed_at'))::timestamptz);
  end loop;
  n := n || jsonb_build_object('last_changed_at', latest);
  new := jsonb_populate_record(new, n);
  return new;
end;
$$;

-- Triggers of one table run in name order, so apply_later_field_changes runs before stamp_writer and guard_station_setting.
create trigger apply_later_field_changes
before insert or update on public.products
for each row execute function private.apply_later_field_changes('name', 'base_price_centavos');

create trigger apply_later_field_changes
before insert or update on public.customers
for each row execute function private.apply_later_field_changes('name', 'address');

create trigger apply_later_field_changes
before update on public.station_settings
for each row execute function private.apply_later_field_changes('delivery_fee_centavos');

-- "Last changed by" follows last_changed_at: it moves to the login only when the write made the record's last change later.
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
    if new.deleted_at is distinct from old.deleted_at then
      new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    else
      new.deleted_by := old.deleted_by;
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.guard_station_setting() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
begin
  if writer is not null then
    new.minimum_version := old.minimum_version;
    if new.last_changed_at is distinct from old.last_changed_at then
      new.last_changed_by := writer;
    else
      new.last_changed_by := old.last_changed_by;
    end if;
  end if;
  return new;
end;
$$;

-- The guard must run after apply_later_field_changes, so it takes a name that sorts after it.
drop trigger guard_station_setting on public.station_settings;
create trigger guard_station_setting_after_fields
before update on public.station_settings
for each row execute function private.guard_station_setting();
