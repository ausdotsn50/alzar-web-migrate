-- Ticket #31: Expenses on the Today tab.
-- An Expense is money the Station spends: a title and an amount, logged by a Staff member at a phone time. Like an
-- Order, it never changes after staff log it. To correct one, staff Delete it and log it again.

-- The phone makes the id (a UUID). The amount is in centavos, above 0 and at most ₱99,999.99, as on the phone.
create table public.expenses (
  id uuid primary key,
  title text not null check (length(btrim(title)) between 1 and 60),
  amount_centavos bigint not null check (amount_centavos > 0 and amount_centavos <= 9999999),
  logged_by uuid not null references auth.users (id),
  logged_at timestamptz not null,
  deleted_by uuid references auth.users (id),
  deleted_at timestamptz
);

create index expenses_logged_at on public.expenses (logged_at);

-- Runs before every write of an Expense:
-- - sets "logged by" and "deleted by" from the login. A write with no login (the owner in the SQL editor) keeps the values it gives.
-- - refuses any change except its Delete. The same upload sent twice changes nothing, so it passes.
-- - a second Delete, for example from another phone that was offline, keeps the first one.
create function private.guard_expense() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  stamped constant text[] := array['logged_by', 'deleted_by', 'deleted_at'];
begin
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(writer, new.logged_by);
    new.deleted_by := case when new.deleted_at is null then null else coalesce(writer, new.deleted_by) end;
    return new;
  end if;

  new.logged_by := old.logged_by;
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

create trigger guard_expense
before insert or update on public.expenses
for each row execute function private.guard_expense();

alter table public.expenses enable row level security;
revoke all on public.expenses from anon;
revoke all on public.expenses from authenticated;
grant select, insert, update on public.expenses to authenticated;

create policy "Signed-in logins read Expenses"
on public.expenses for select to authenticated using (true);

create policy "Signed-in logins log Expenses"
on public.expenses for insert to authenticated with check (true);

-- The only change the trigger above lets through is a Delete.
create policy "Signed-in logins Delete Expenses"
on public.expenses for update to authenticated using (true) with check (true);

do $$
begin
  if not (select puballtables from pg_publication where pubname = 'powersync') then
    alter publication powersync add table public.expenses;
  end if;

  if exists (select 1 from pg_roles where rolname = 'powersync_role') then
    grant select on public.expenses to powersync_role;
  end if;
end;
$$;
