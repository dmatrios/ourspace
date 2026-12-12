begin;

create table public.finance_monthly_targets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  scope text not null check (scope in ('personal', 'shared')),
  month_start date not null check (extract(day from month_start) = 1),
  reserve_amount numeric(12,2) not null default 0 check (reserve_amount >= 0),
  savings_amount numeric(12,2) not null default 0 check (savings_amount >= 0),
  available_assigned numeric(12,2) not null default 0 check (available_assigned >= 0),
  fallback_net_hourly numeric(12,2) check (fallback_net_hourly > 0),
  weekly_hours_available numeric(5,2) check (weekly_hours_available >= 0 and weekly_hours_available <= 168),
  planned_shifts_remaining integer check (planned_shifts_remaining >= 0 and planned_shifts_remaining <= 100),
  created_at timestamptz not null default now(),
  check ((scope = 'shared') = (space_id is not null))
);
create unique index finance_monthly_targets_personal_month
  on public.finance_monthly_targets(owner_id, month_start) where space_id is null;
create unique index finance_monthly_targets_shared_month
  on public.finance_monthly_targets(space_id, month_start) where space_id is not null;
create index finance_monthly_targets_owner on public.finance_monthly_targets(owner_id, month_start) where space_id is null;
create index finance_monthly_targets_space on public.finance_monthly_targets(space_id, month_start) where space_id is not null;

alter table public.finance_monthly_targets enable row level security;
revoke all on public.finance_monthly_targets from public, anon, authenticated;
grant select, delete on public.finance_monthly_targets to authenticated;
grant insert (owner_id, space_id, scope, month_start, reserve_amount, savings_amount, available_assigned,
  fallback_net_hourly, weekly_hours_available, planned_shifts_remaining) on public.finance_monthly_targets to authenticated;
grant update (reserve_amount, savings_amount, available_assigned, fallback_net_hourly,
  weekly_hours_available, planned_shifts_remaining) on public.finance_monthly_targets to authenticated;

create policy finance_monthly_targets_read on public.finance_monthly_targets for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.memberships m where m.space_id = finance_monthly_targets.space_id and m.user_id = (select auth.uid()))
);
create policy finance_monthly_targets_insert on public.finance_monthly_targets for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_monthly_targets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())))
);
create policy finance_monthly_targets_update on public.finance_monthly_targets for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_monthly_targets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_monthly_targets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy finance_monthly_targets_delete on public.finance_monthly_targets for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_monthly_targets.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);

commit;
