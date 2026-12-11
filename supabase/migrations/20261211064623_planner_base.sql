begin;

create table public.planner_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);
create unique index planner_categories_personal_name on public.planner_categories(owner_id, lower(name)) where space_id is null;
create unique index planner_categories_shared_name on public.planner_categories(space_id, lower(name)) where space_id is not null;
create index planner_categories_space on public.planner_categories(space_id) where space_id is not null;

create table public.planner_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  category_id uuid references public.planner_categories(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  starts_on date,
  start_time time without time zone not null,
  end_time time without time zone not null,
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  repeat_until date,
  is_template boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  check ((is_template and starts_on is null and repeat_until is null)
      or (not is_template and starts_on is not null and
          (repeat_until is null or (repeat_until >= starts_on and repeat_until <= starts_on + 730)))),
  check (recurrence <> 'none' or repeat_until is null)
);
create index planner_entries_personal_date on public.planner_entries(owner_id, starts_on) where space_id is null and not is_template;
create index planner_entries_shared_date on public.planner_entries(space_id, starts_on) where space_id is not null and not is_template;
create index planner_entries_templates on public.planner_entries(owner_id, is_template) where is_template;

alter table public.planner_categories enable row level security;
alter table public.planner_entries enable row level security;
revoke all on public.planner_categories, public.planner_entries from public, anon, authenticated;
grant select, delete on public.planner_categories, public.planner_entries to authenticated;
grant insert (owner_id, space_id, name, color) on public.planner_categories to authenticated;
grant update (name, color) on public.planner_categories to authenticated;
grant insert (owner_id, space_id, category_id, title, starts_on, start_time, end_time,
  recurrence, repeat_until, is_template) on public.planner_entries to authenticated;
grant update (category_id, title, starts_on, start_time, end_time, recurrence, repeat_until)
  on public.planner_entries to authenticated;

create policy planner_categories_read on public.planner_categories for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid()))
  or exists (select 1 from public.memberships m where m.space_id = planner_categories.space_id and m.user_id = (select auth.uid()))
);
create policy planner_categories_insert on public.planner_categories for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_categories.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  ))
);
create policy planner_categories_update on public.planner_categories for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_categories.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_categories.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )
);
create policy planner_categories_delete on public.planner_categories for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_categories.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )
);

create policy planner_entries_read on public.planner_entries for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid()))
  or exists (select 1 from public.memberships m where m.space_id = planner_entries.space_id and m.user_id = (select auth.uid()))
);
create policy planner_entries_insert on public.planner_entries for insert to authenticated with check (
  owner_id = (select auth.uid())
  and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_entries.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  ))
  and (category_id is null or exists (
    select 1 from public.planner_categories c where c.id = planner_entries.category_id
    and c.space_id is not distinct from planner_entries.space_id
    and (c.space_id is not null or c.owner_id = planner_entries.owner_id)
  ))
);
create policy planner_entries_update on public.planner_entries for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_entries.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )
) with check (
  ((space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_entries.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )) and (category_id is null or exists (
    select 1 from public.planner_categories c where c.id = planner_entries.category_id
    and c.space_id is not distinct from planner_entries.space_id
    and (c.space_id is not null or c.owner_id = planner_entries.owner_id)
  ))
);
create policy planner_entries_delete on public.planner_entries for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = planner_entries.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )
);

commit;
