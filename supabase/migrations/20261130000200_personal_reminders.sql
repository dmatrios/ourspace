create table public.personal_reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  remind_at time not null,
  weekdays smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(weekdays) > 0)
);
create index personal_reminders_owner on public.personal_reminders(owner_id);
alter table public.personal_reminders enable row level security;
revoke all on public.personal_reminders from public, anon, authenticated;
grant select, delete on public.personal_reminders to authenticated;
grant insert (owner_id, title, remind_at, weekdays) on public.personal_reminders to authenticated;
grant update (title, remind_at, weekdays, enabled) on public.personal_reminders to authenticated;
create policy reminders_read on public.personal_reminders for select to authenticated using (owner_id = (select auth.uid()));
create policy reminders_add on public.personal_reminders for insert to authenticated with check (owner_id = (select auth.uid()));
create policy reminders_edit on public.personal_reminders for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy reminders_remove on public.personal_reminders for delete to authenticated using (owner_id = (select auth.uid()));
