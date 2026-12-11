begin;

create table public.finance_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  scope text not null check (scope in ('personal', 'shared', 'work')),
  kind text not null check (kind in ('income', 'expense')),
  variability text not null check (variability in ('fixed', 'variable')),
  name text not null check (char_length(trim(name)) between 1 and 120),
  category_key text,
  expected_amount numeric(12,2) not null check (expected_amount >= 0),
  low_amount numeric(12,2),
  high_amount numeric(12,2),
  frequency text not null check (frequency in ('once', 'weekly', 'monthly')),
  starts_on date not null,
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((scope = 'shared') = (space_id is not null)),
  check (ends_on is null or ends_on >= starts_on),
  check ((low_amount is null and high_amount is null) or
    (variability = 'variable' and low_amount is not null and high_amount is not null
      and low_amount >= 0 and high_amount >= expected_amount and low_amount <= expected_amount))
);
create index finance_plans_owner on public.finance_plans(owner_id, starts_on) where space_id is null;
create index finance_plans_space on public.finance_plans(space_id, starts_on) where space_id is not null;

create table public.finance_budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  scope text not null check (scope in ('personal', 'shared', 'work')),
  category_key text not null check (char_length(trim(category_key)) between 1 and 100),
  cadence text not null check (cadence in ('day', 'week', 'month')),
  limit_amount numeric(12,2) not null check (limit_amount >= 0),
  alert_percent integer not null default 80 check (alert_percent in (50, 80, 90, 100)),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((scope = 'shared') = (space_id is not null))
);
create index finance_budgets_owner on public.finance_budgets(owner_id, scope) where space_id is null;
create index finance_budgets_space on public.finance_budgets(space_id) where space_id is not null;
create unique index finance_budgets_personal_unique on public.finance_budgets(owner_id, scope, category_key, cadence) where space_id is null;
create unique index finance_budgets_shared_unique on public.finance_budgets(space_id, category_key, cadence) where space_id is not null;

alter table public.finance_plans enable row level security;
alter table public.finance_budgets enable row level security;
revoke all on public.finance_plans, public.finance_budgets from public, anon, authenticated;
grant select, delete on public.finance_plans, public.finance_budgets to authenticated;
grant insert (owner_id, space_id, scope, kind, variability, name, category_key, expected_amount,
  low_amount, high_amount, frequency, starts_on, ends_on, active) on public.finance_plans to authenticated;
grant update (kind, variability, name, category_key, expected_amount, low_amount, high_amount,
  frequency, starts_on, ends_on, active) on public.finance_plans to authenticated;
grant insert (owner_id, space_id, scope, category_key, cadence, limit_amount, alert_percent, active)
  on public.finance_budgets to authenticated;
grant update (category_key, cadence, limit_amount, alert_percent, active) on public.finance_budgets to authenticated;

create policy finance_plans_read on public.finance_plans for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.memberships m where m.space_id = finance_plans.space_id and m.user_id = (select auth.uid()))
);
create policy finance_plans_insert on public.finance_plans for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_plans.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())))
);
create policy finance_plans_update on public.finance_plans for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_plans.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_plans.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy finance_plans_delete on public.finance_plans for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_plans.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);

create policy finance_budgets_read on public.finance_budgets for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.memberships m where m.space_id = finance_budgets.space_id and m.user_id = (select auth.uid()))
);
create policy finance_budgets_insert on public.finance_budgets for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_budgets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())))
);
create policy finance_budgets_update on public.finance_budgets for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_budgets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_budgets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy finance_budgets_delete on public.finance_budgets for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_budgets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);

commit;
