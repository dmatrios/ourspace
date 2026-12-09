create table public.courier_shift_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform_id uuid not null,
  scheduled_start_at timestamptz not null,
  scheduled_end_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  started_shift_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, platform_id) references public.courier_platforms(user_id, id) on delete restrict,
  foreign key (user_id, started_shift_id) references public.courier_shifts(user_id, id) on delete cascade,
  check (scheduled_end_at > scheduled_start_at),
  check (status <> 'cancelled' or started_shift_id is null)
);

create index courier_shift_plans_upcoming on public.courier_shift_plans(user_id, scheduled_start_at)
  where status = 'scheduled';
create unique index courier_shift_plans_started_shift_unique on public.courier_shift_plans(user_id, started_shift_id)
  where started_shift_id is not null;

alter table public.courier_shift_plans enable row level security;
revoke all on public.courier_shift_plans from public, anon, authenticated;
grant select on public.courier_shift_plans to authenticated;
grant insert (user_id, platform_id, scheduled_start_at, scheduled_end_at)
  on public.courier_shift_plans to authenticated;
grant update (platform_id, scheduled_start_at, scheduled_end_at, status)
  on public.courier_shift_plans to authenticated;

create policy courier_shift_plans_read_own on public.courier_shift_plans
  for select to authenticated using (user_id = (select auth.uid()));
create policy courier_shift_plans_insert_own on public.courier_shift_plans
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy courier_shift_plans_update_own on public.courier_shift_plans
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.courier_start_planned_shift(
  p_plan_id uuid,
  p_odometer numeric default null,
  p_opening_cash numeric default 0
)
returns public.courier_shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  plan public.courier_shift_plans;
  result public.courier_shifts;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if not exists (select from public.courier_accounts where user_id = actor and enabled) then
    raise exception 'Courier role required';
  end if;

  select * into plan from public.courier_shift_plans
    where id = p_plan_id and user_id = actor for update;
  if plan.id is null then raise exception 'Shift plan unavailable'; end if;

  if plan.started_shift_id is not null then
    select * into result from public.courier_shifts
      where id = plan.started_shift_id and user_id = actor;
    if result.id is null then raise exception 'Started shift unavailable'; end if;
    return result;
  end if;
  if plan.status <> 'scheduled' then raise exception 'Shift plan is cancelled'; end if;

  result := public.courier_start_shift(plan.platform_id, p_odometer, p_opening_cash);
  update public.courier_shift_plans set started_shift_id = result.id, updated_at = now()
    where id = plan.id and user_id = actor and started_shift_id is null;
  if not found then raise exception 'Shift plan already started'; end if;
  return result;
end;
$$;

revoke execute on function public.courier_start_planned_shift(uuid,numeric,numeric) from public, anon;
grant execute on function public.courier_start_planned_shift(uuid,numeric,numeric) to authenticated;
