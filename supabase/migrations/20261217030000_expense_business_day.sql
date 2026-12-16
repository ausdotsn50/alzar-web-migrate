-- Ticket #97: an Expense gets a Business day. The owners log an Expense from the Log book page of any day, and it
-- counts on that day. An Expense that is already here stays on the day when someone logged it.
-- This only adds to the database. The old version of the app sends no Business day, so the server sets one.

-- A Business day runs from midnight to midnight in Philippine time. Each part below uses the same rule for the day of a
-- moment: (moment at time zone 'Asia/Manila')::date.

alter table public.expenses add column business_day date;

-- Each Expense that is already here gets the day of its logged time. An Expense never changes, so its guard is off for
-- this one fill. The update also sends the new day to the phones.
alter table public.expenses disable trigger guard_expense;
update public.expenses set business_day = (logged_at at time zone 'Asia/Manila')::date;
alter table public.expenses enable trigger guard_expense;

alter table public.expenses alter column business_day set not null;

create index expenses_business_day on public.expenses (business_day);

-- An upload with no Business day, as from an old phone, gets the day of its logged time. Any day that the phone sends
-- stays, a future day included: a refused change stops that phone from sending anything after it. The app never
-- offers a future day.
-- The Business day cannot change after logging: private.guard_expense refuses every change except the Delete. The same
-- upload sent two times sends the same day, or none, so it changes nothing.
create function private.fill_expense_business_day() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.business_day := coalesce(new.business_day, (new.logged_at at time zone 'Asia/Manila')::date);
  return new;
end;
$$;

-- Named before guard_expense, so it runs first.
create trigger fill_business_day
before insert on public.expenses
for each row execute function private.fill_expense_business_day();

-- A Change log line can name the Business day of its entry. The line names it only when it is not the day of the
-- change, for example an Expense typed today for yesterday's page.
alter table public.change_log add column if not exists business_day date;

-- Runs before each new line, so it covers the lines of a log, a Delete, and a Restore.
create function private.name_business_day_in_line() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  entry_day date;
begin
  if new.business_day is null and new.record_kind = 'expense' then
    select e.business_day into entry_day from public.expenses e where e.id = new.record_id::uuid;
    if entry_day is distinct from (new.changed_at at time zone 'Asia/Manila')::date then
      new.business_day := entry_day;
    end if;
  end if;
  return new;
end;
$$;

create trigger name_business_day
before insert on public.change_log
for each row execute function private.name_business_day_in_line();
