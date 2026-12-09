create table public.courier_daily_confirmations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform_id uuid not null,
  earned_on date not null,
  estimated_amount numeric(14,2) not null check (estimated_amount >= 0),
  previous_amount numeric(14,2) not null check (previous_amount >= 0),
  confirmed_amount numeric(14,2) not null check (confirmed_amount >= 0),
  difference numeric(14,2) not null,
  origin text not null check (origin in ('manual', 'screenshot')),
  explanation text not null default '' check (char_length(explanation) <= 500),
  status text not null check (status in ('verified', 'explained', 'needs_review')),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, platform_id, earned_on),
  foreign key (user_id, platform_id) references public.courier_platforms(user_id, id) on delete restrict
);
create index courier_daily_confirmations_period on public.courier_daily_confirmations(user_id, earned_on desc);
alter table public.courier_daily_confirmations enable row level security;
revoke all on public.courier_daily_confirmations from public, anon, authenticated;
grant select on public.courier_daily_confirmations to authenticated;
create policy courier_daily_confirmations_read_own on public.courier_daily_confirmations
  for select to authenticated using (user_id = (select auth.uid()));

create table public.courier_daily_confirmation_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  confirmation_id uuid not null,
  before_value jsonb,
  after_value jsonb not null,
  changed_at timestamptz not null default now(),
  foreign key (user_id, confirmation_id)
    references public.courier_daily_confirmations(user_id, id) on delete cascade
);
create index courier_daily_confirmation_history_recent
  on public.courier_daily_confirmation_history(user_id, confirmation_id, changed_at desc);
alter table public.courier_daily_confirmation_history enable row level security;
revoke all on public.courier_daily_confirmation_history from public, anon, authenticated;
grant select on public.courier_daily_confirmation_history to authenticated;
create policy courier_daily_confirmation_history_read_own on public.courier_daily_confirmation_history
  for select to authenticated using (user_id = (select auth.uid()));

create function public.courier_record_daily_confirmation_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from new.user_id then raise exception 'Owner required'; end if;
  insert into public.courier_daily_confirmation_history(user_id, confirmation_id, before_value, after_value)
  values (new.user_id, new.id, case when tg_op = 'UPDATE' then to_jsonb(old) else null end, to_jsonb(new));
  return new;
end;
$$;
revoke execute on function public.courier_record_daily_confirmation_change() from public, anon, authenticated;
create trigger courier_daily_confirmation_audit
  after insert or update on public.courier_daily_confirmations
  for each row execute function public.courier_record_daily_confirmation_change();

create function public.courier_confirm_daily_earning(
  p_platform_id uuid,
  p_earned_on date,
  p_confirmed_amount numeric,
  p_explanation text default '',
  p_origin text default 'manual'
)
returns public.courier_daily_confirmations
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  existing_confirmation public.courier_daily_confirmations;
  result public.courier_daily_confirmations;
  estimate_value numeric(14,2);
  previous_value numeric(14,2);
  delta numeric(14,2);
  explanation_value text := left(trim(coalesce(p_explanation, '')), 500);
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if p_platform_id is null or p_earned_on is null or p_confirmed_amount is null or p_confirmed_amount < 0
    or p_earned_on > timezone('America/Lima', now())::date or p_origin not in ('manual', 'screenshot') then
    raise exception 'Invalid confirmation';
  end if;
  if not exists (select from public.courier_accounts where user_id = actor and enabled)
    or not exists (select from public.courier_platforms where user_id = actor and id = p_platform_id) then
    raise exception 'Platform unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || p_platform_id::text || p_earned_on::text, 0));
  select * into existing_confirmation from public.courier_daily_confirmations
    where user_id = actor and platform_id = p_platform_id and earned_on = p_earned_on for update;
  select coalesce(sum(e.reported_amount + case when e.tips_included then 0 else e.tips end
      + case when e.bonuses_included then 0 else e.bonuses end), 0)::numeric(14,2)
    into estimate_value from public.courier_earnings e
    where e.user_id = actor and e.platform_id = p_platform_id and e.earned_on = p_earned_on;
  previous_value := coalesce(existing_confirmation.confirmed_amount, estimate_value);
  delta := p_confirmed_amount - previous_value;
  insert into public.courier_daily_confirmations(user_id, platform_id, earned_on, estimated_amount,
    previous_amount, confirmed_amount, difference, origin, explanation, status, revision)
  values (actor, p_platform_id, p_earned_on, estimate_value, previous_value, p_confirmed_amount, delta,
    p_origin, explanation_value,
    case when delta = 0 then 'verified' when explanation_value = '' then 'needs_review' else 'explained' end, 0)
  on conflict (user_id, platform_id, earned_on) do update set
    previous_amount = excluded.previous_amount,
    confirmed_amount = excluded.confirmed_amount,
    difference = excluded.difference,
    origin = excluded.origin,
    explanation = excluded.explanation,
    status = excluded.status,
    revision = courier_daily_confirmations.revision + 1,
    updated_at = now()
  returning * into result;
  return result;
end;
$$;
revoke execute on function public.courier_confirm_daily_earning(uuid, date, numeric, text, text) from public, anon;
grant execute on function public.courier_confirm_daily_earning(uuid, date, numeric, text, text) to authenticated;
