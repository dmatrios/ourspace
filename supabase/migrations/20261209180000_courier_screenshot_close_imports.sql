create table public.courier_weekly_close_imports (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform_id uuid not null,
  week_start date not null,
  document_kind text not null check (document_kind in ('activity', 'balance')),
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  imported_at timestamptz not null default now(),
  primary key (user_id, document_kind, fingerprint),
  foreign key (user_id, platform_id) references public.courier_platforms(user_id, id) on delete restrict
);
create index courier_weekly_close_imports_period
  on public.courier_weekly_close_imports(user_id, platform_id, week_start desc);
alter table public.courier_weekly_close_imports enable row level security;
revoke all on public.courier_weekly_close_imports from public, anon, authenticated;
grant select on public.courier_weekly_close_imports to authenticated;
create policy courier_weekly_close_imports_read_own on public.courier_weekly_close_imports
  for select to authenticated using (user_id = (select auth.uid()));

create table public.courier_weekly_balance_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform_id uuid not null,
  week_start date not null,
  amount numeric(14,2) not null check (amount >= 0),
  sunday_adjustment_visible boolean not null default false,
  status text not null check (status in ('pending', 'verified')),
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform_id, week_start),
  foreign key (user_id, platform_id) references public.courier_platforms(user_id, id) on delete restrict
);
alter table public.courier_weekly_balance_snapshots enable row level security;
revoke all on public.courier_weekly_balance_snapshots from public, anon, authenticated;
grant select on public.courier_weekly_balance_snapshots to authenticated;
create policy courier_weekly_balance_snapshots_read_own on public.courier_weekly_balance_snapshots
  for select to authenticated using (user_id = (select auth.uid()));

create function public.courier_import_activity_screenshot(
  p_platform_id uuid, p_week_start date, p_fingerprint text, p_entries jsonb
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  entry jsonb;
  entry_day date;
  entry_amount numeric(14,2);
  saved_count integer := 0;
  today_lima date := timezone('America/Lima', now())::date;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if p_platform_id is null or p_week_start is null or coalesce(p_fingerprint, '') !~ '^[a-f0-9]{64}$'
    or p_entries is null or jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 1 or jsonb_array_length(p_entries) > 7
    or extract(isodow from p_week_start) <> 1 or p_week_start > today_lima then
    raise exception 'Invalid screenshot import';
  end if;
  if not exists (select from public.courier_accounts where user_id = actor and enabled)
    or not exists (select from public.courier_platforms where user_id = actor and id = p_platform_id) then
    raise exception 'Platform unavailable';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_entries) as rows(value)
    where jsonb_typeof(value) <> 'object' or not (value ? 'day') or not (value ? 'amount')
      or value->>'amount' !~ '^\d{1,12}(\.\d{1,2})?$'
  ) or (select count(distinct value->>'day') from jsonb_array_elements(p_entries) as rows(value)) <> jsonb_array_length(p_entries) then
    raise exception 'Invalid daily values';
  end if;
  insert into public.courier_weekly_close_imports(user_id, platform_id, week_start, document_kind, fingerprint)
    values (actor, p_platform_id, p_week_start, 'activity', p_fingerprint)
    on conflict (user_id, document_kind, fingerprint) do nothing;
  if not found then raise exception 'Screenshot already imported'; end if;
  for entry in select value from jsonb_array_elements(p_entries) as rows(value) loop
    entry_day := (entry->>'day')::date;
    entry_amount := (entry->>'amount')::numeric(14,2);
    if entry_day < p_week_start or entry_day >= p_week_start + 7 or entry_day > today_lima then
      raise exception 'Daily value is outside the available week';
    end if;
    perform public.courier_confirm_daily_earning(p_platform_id, entry_day, entry_amount, '', 'screenshot');
    saved_count := saved_count + 1;
  end loop;
  return saved_count;
end;
$$;
revoke execute on function public.courier_import_activity_screenshot(uuid, date, text, jsonb) from public, anon;
grant execute on function public.courier_import_activity_screenshot(uuid, date, text, jsonb) to authenticated;

create function public.courier_import_balance_screenshot(
  p_platform_id uuid, p_week_start date, p_fingerprint text, p_amount numeric, p_sunday_adjustment_visible boolean
)
returns public.courier_weekly_balance_snapshots
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  result public.courier_weekly_balance_snapshots;
  today_lima date := timezone('America/Lima', now())::date;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if p_platform_id is null or p_week_start is null or coalesce(p_fingerprint, '') !~ '^[a-f0-9]{64}$'
    or p_amount is null or p_amount < 0 or extract(isodow from p_week_start) <> 1 or p_week_start > today_lima then
    raise exception 'Invalid balance import';
  end if;
  if not exists (select from public.courier_accounts where user_id = actor and enabled)
    or not exists (select from public.courier_platforms where user_id = actor and id = p_platform_id) then
    raise exception 'Platform unavailable';
  end if;
  insert into public.courier_weekly_close_imports(user_id, platform_id, week_start, document_kind, fingerprint)
    values (actor, p_platform_id, p_week_start, 'balance', p_fingerprint)
    on conflict (user_id, document_kind, fingerprint) do nothing;
  if not found then raise exception 'Screenshot already imported'; end if;
  insert into public.courier_weekly_balance_snapshots(user_id, platform_id, week_start, amount,
    sunday_adjustment_visible, status, fingerprint)
  values (actor, p_platform_id, p_week_start, p_amount, coalesce(p_sunday_adjustment_visible, false),
    case when p_sunday_adjustment_visible then 'verified' else 'pending' end, p_fingerprint)
  on conflict (user_id, platform_id, week_start) do update set
    amount = excluded.amount,
    sunday_adjustment_visible = excluded.sunday_adjustment_visible,
    status = excluded.status,
    fingerprint = excluded.fingerprint,
    updated_at = now()
  returning * into result;
  return result;
end;
$$;
revoke execute on function public.courier_import_balance_screenshot(uuid, date, text, numeric, boolean) from public, anon;
grant execute on function public.courier_import_balance_screenshot(uuid, date, text, numeric, boolean) to authenticated;

create function public.courier_verify_weekly_balance_snapshot(p_platform_id uuid, p_week_start date)
returns public.courier_weekly_balance_snapshots
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  result public.courier_weekly_balance_snapshots;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  update public.courier_weekly_balance_snapshots
    set sunday_adjustment_visible = true, status = 'verified', updated_at = now()
    where user_id = actor and platform_id = p_platform_id and week_start = p_week_start
    returning * into result;
  if not found then raise exception 'Balance snapshot unavailable'; end if;
  return result;
end;
$$;
revoke execute on function public.courier_verify_weekly_balance_snapshot(uuid, date) from public, anon;
grant execute on function public.courier_verify_weekly_balance_snapshot(uuid, date) to authenticated;
