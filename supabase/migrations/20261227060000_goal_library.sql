begin;
-- Personal goals use the same IDs, revisions and units as existing household goals.
alter table public.shared_goals
  alter column space_id drop not null,
  add column personal_owner uuid references auth.users(id) on delete cascade,
  add column kind text not null default 'numeric' check (kind in ('numeric','savings','steps','mixed')),
  add column steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 80),
  add column illustration text,
  add column photo text check (photo is null or (length(photo) <= 180000 and photo like 'data:image/webp;base64,UklGR%')),
  add column fund_id uuid unique references public.finance_funds(id) on delete restrict,
  add constraint goal_owner check ((space_id is null) = (personal_owner is not null)),
  add constraint goal_fund_amount check (fund_id is null or (unit = 'soles' and current_value = 0));

create policy personal_goal_read on public.shared_goals for select to authenticated
using (space_id is null and personal_owner = (select auth.uid()));
create policy personal_goal_delete on public.shared_goals for delete to authenticated
using (space_id is null and personal_owner = (select auth.uid()));

create table public.goal_events (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.shared_goals(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  amount numeric(12,2) not null check (amount <> 0),
  unit text not null,
  created_at timestamptz not null default now()
);
create index goal_events_history on public.goal_events(goal_id, created_at desc);
alter table public.goal_events enable row level security;
revoke all on public.goal_events from public, anon, authenticated;
grant select on public.goal_events to authenticated;
create policy goal_event_read on public.goal_events for select to authenticated
using (exists (select from public.shared_goals g where g.id = goal_id));

-- The fund ledger remains the only source of a linked balance.
create view public.goal_list with (security_invoker=true) as
select g.id, g.space_id, g.created_by, g.title, g.description, g.target_value, g.unit, g.due_on,
       g.created_at, g.revision, g.kind, g.steps, g.illustration, g.photo is not null as has_photo, g.fund_id,
       case when g.fund_id is null then g.current_value else
         coalesce((select sum(e.amount) from public.finance_fund_entries e where e.fund_id = g.fund_id),0)
       end as current_value
from public.shared_goals g;

create view public.goal_history with (security_invoker=true) as
select id, goal_id, author_id, amount, unit, created_at from public.goal_events
union all
select e.id, g.id, e.author_id, e.amount, 'soles', e.created_at
from public.shared_goals g join public.finance_fund_entries e on e.fund_id = g.fund_id;
revoke all on public.goal_list, public.goal_history from public, anon, authenticated;
grant select on public.goal_list, public.goal_history to authenticated;

create function private.can_use_goal_space(home uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select home is null or exists (
    select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = home and s.state in ('paired','retained') and m.user_id = auth.uid()
  );
$$;
revoke all on function private.can_use_goal_space(uuid) from public, anon, authenticated;

create function public.save_goal(payload jsonb, expected_revision integer, advance numeric default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  goal_key uuid := (payload->>'id')::uuid;
  home uuid := (payload->>'space_id')::uuid;
  fund uuid := (payload->>'fund_id')::uuid;
  previous public.shared_goals%rowtype;
  target numeric(12,2) := (payload->>'target_value')::numeric;
  amount numeric(12,2) := (payload->>'current_value')::numeric;
  category text := payload->>'kind';
  measure text := payload->>'unit';
  checklist jsonb := payload->'steps';
  picture text;
  balance numeric := 0;
  change numeric := 0;
begin
  if actor is null or goal_key is null or not private.can_use_goal_space(home) then
    raise exception 'Acceso denegado';
  end if;
  if expected_revision is not null then
    select * into previous from public.shared_goals where id = goal_key for update;
    if not found or (previous.space_id is null and previous.personal_owner is distinct from actor)
      or not private.can_use_goal_space(previous.space_id) then raise exception 'Acceso denegado'; end if;
    if previous.revision <> expected_revision then raise exception 'La meta cambió. Actualiza antes de guardar.'; end if;
    if previous.space_id is distinct from home and (previous.created_by is distinct from actor
       or previous.fund_id is not null or exists (select from public.goal_events where goal_id = goal_key and author_id is distinct from actor)) then
      raise exception 'Esta meta tiene aportes compartidos o un fondo. Conserva su ámbito.';
    end if;
    if previous.fund_id is distinct from fund and (previous.fund_id is not null or previous.current_value > 0
       or exists (select from public.goal_events where goal_id = goal_key)) then
      raise exception 'El vínculo requiere una meta sin aportes ni fondo previo.';
    end if;
  elsif advance is not null then raise exception 'Guarda la meta primero'; end if;

  if category in ('steps','mixed') then
    if jsonb_array_length(checklist) = 0 or exists (
      select from jsonb_array_elements(checklist) item
      where coalesce(length(trim(item->>'title')),0) not between 1 and 140
        or jsonb_typeof(item->'done') is distinct from 'boolean'
    ) then raise exception 'Revisa los pasos'; end if;
  else checklist := '[]'; end if;
  if category = 'steps' then
    measure := 'pasos';
    target := jsonb_array_length(checklist);
    select count(*) into amount from jsonb_array_elements(checklist) item where (item->>'done')::boolean;
  elsif category in ('savings','mixed') then measure := 'soles'; end if;

  if fund is not null then
    if category not in ('savings','mixed') then raise exception 'El fondo requiere una meta de ahorro'; end if;
    perform 1 from public.finance_funds f where f.id = fund and f.space_id is not distinct from home
      and (home is not null or f.owner_id = actor) and (f.active or (previous.fund_id = fund and advance is null)) for update;
    if not found then raise exception 'Fondo no disponible'; end if;
    select coalesce(sum(e.amount),0) into balance from public.finance_fund_entries e where e.fund_id = fund;
    amount := 0;
  end if;
  if advance is not null then
    if advance <= 0 or category = 'steps' or advance <> round(advance,2)
      or previous.unit <> measure or previous.fund_id is distinct from fund or previous.target_value <> target then
      raise exception 'Revisa el importe del avance';
    end if;
    if fund is null then amount := previous.current_value + advance;
    elsif balance + advance > target then raise exception 'El aporte supera la meta'; end if;
  end if;
  if amount < 0 or amount > target then raise exception 'El avance debe estar entre cero y el objetivo'; end if;
  if category <> 'steps' and fund is null then
    change := amount - coalesce(previous.current_value,0);
  end if;
  picture := case when payload ? 'photo' then payload->>'photo' else previous.photo end;

  if expected_revision is null then
    insert into public.shared_goals(id,created_by,personal_owner,space_id,title,description,unit,kind,steps,target_value,current_value,due_on,illustration,photo,fund_id)
    values(goal_key,actor,case when home is null then actor end,home,trim(payload->>'title'),payload->>'description',measure,category,checklist,target,amount,
      (payload->>'due_on')::date,payload->>'illustration',picture,fund);
  else
    update public.shared_goals set space_id=home, personal_owner=case when home is null then actor end, title=trim(payload->>'title'), description=payload->>'description',
      unit=measure, kind=category, steps=checklist, target_value=target, current_value=amount,
      due_on=(payload->>'due_on')::date, illustration=payload->>'illustration', photo=picture, fund_id=fund
    where id=goal_key;
  end if;
  if advance is not null and fund is not null then
    insert into public.finance_fund_entries(fund_id,author_id,amount,note)
    values(fund,actor,advance,left(payload->>'title',160));
  elsif change <> 0 then
    insert into public.goal_events(goal_id,author_id,amount,unit) values(goal_key,actor,change,measure);
  end if;
  return goal_key;
end;
$$;
revoke all on function public.save_goal(jsonb,integer,numeric) from public, anon, authenticated;
grant execute on function public.save_goal(jsonb,integer,numeric) to authenticated;

-- Personal goals never take part in household rewards. Mixed goals must finish both parts.
create or replace function private.room_progress(home uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'completed_tasks', (select count(*)::integer from public.tasks where space_id = home and completed),
    'active_days', coalesce((select max(a.active_days) from private.member_avatar_activity a
      join public.memberships m on m.user_id = a.user_id where m.space_id = home), 0),
    'completed_goals', (select count(*)::integer from public.goal_list
      where space_id = home and current_value >= target_value
        and not exists (select from jsonb_array_elements(steps) step where not (step->>'done')::boolean))
  );
$$;


create or replace function private.award_shared_goal_unlock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare home uuid;
begin
  if tg_table_name = 'finance_fund_entries' then
    select space_id into home from public.shared_goals where fund_id = new.fund_id;
  else home := new.space_id; end if;
  if home is not null then
    insert into private.room_layouts(space_id) values (home) on conflict do nothing;
    perform private.refresh_room_unlocks(home, private.room_progress(home));
  end if;
  return null;
end;
$$;
create trigger goal_steps_unlock after update of steps, fund_id on public.shared_goals
for each row when (new.steps is distinct from old.steps or new.fund_id is distinct from old.fund_id)
execute function private.award_shared_goal_unlock();
create trigger goal_fund_unlock after insert on public.finance_fund_entries
for each row execute function private.award_shared_goal_unlock();

create or replace function public.export_separated_space() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'format', 9, 'space_id', s.id,
    'room', jsonb_build_object('palette', coalesce(r.palette, 'forest')),
    'onboarding', jsonb_build_object(
      'relationship_since', s.relationship_since,
      'introductions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'display_name', i.display_name, 'interests', i.interests,
          'short_goals', i.short_goals, 'long_goals', i.long_goals
        ) order by i.author_id)
        from private.couple_introductions i where i.space_id = s.id
      ), '[]'::jsonb)
    ),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'completed', t.completed,
        'status', t.status, 'priority', t.priority, 'due_on', t.due_on,
        'due_time', t.due_time, 'end_time', t.end_time, 'completed_at', t.completed_at,
        'requirements', t.requirements, 'created_at', t.created_at
      ) order by t.created_at)
      from public.tasks t where t.space_id = s.id
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'description', e.description, 'amount', e.amount,
        'category', e.category, 'entry_kind', e.entry_kind, 'occurred_on', e.occurred_on,
        'paid_by', e.paid_by, 'created_at', e.created_at
      ) order by e.occurred_on, e.created_at)
      from public.expenses e where e.space_id = s.id
    ), '[]'::jsonb),
    'goals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'title', g.title, 'description', g.description,
        'target_value', g.target_value, 'current_value', g.current_value,
        'unit', g.unit, 'due_on', g.due_on, 'created_at', g.created_at,
        'kind', g.kind, 'steps', g.steps, 'illustration', g.illustration, 'fund_id', g.fund_id,
        'photo', (select photo from public.shared_goals where id = g.id),
        'history', coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at)
          from public.goal_history h where h.goal_id = g.id), '[]'::jsonb)
      ) order by g.created_at)
      from public.goal_list g where g.space_id = s.id
    ), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', msg.id, 'sender_id', msg.sender_id, 'body', msg.body,
        'created_at', msg.created_at
      ) order by msg.created_at, msg.id)
      from public.couple_messages msg where msg.space_id = s.id
    ), '[]'::jsonb),
    'cravings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'kind', c.kind, 'urgency', c.urgency,
        'note', c.note, 'tried', c.tried, 'created_at', c.created_at
      ) order by c.created_at)
      from public.cravings c where c.space_id = s.id
    ), '[]'::jsonb),
    'wishlist', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'title', w.title, 'product_url', w.product_url,
        'photo_path', w.photo_path, 'bought', w.bought, 'created_at', w.created_at
      ) order by w.created_at)
      from public.wish_items w where w.space_id = s.id
    ), '[]'::jsonb)
  )
  from public.spaces s left join public.room_styles r on r.space_id = s.id
  where s.owner_id = auth.uid() and s.state = 'separated';
$$;
commit;
