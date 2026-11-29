create table public.shared_goals (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 500),
  target_value numeric(12,2) not null check (target_value > 0),
  current_value numeric(12,2) not null default 0 check (current_value >= 0 and current_value <= target_value),
  unit text not null default 'pasos' check (char_length(trim(unit)) between 1 and 24),
  due_on date,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_goals_space_date on public.shared_goals(space_id, due_on, created_at);
alter table public.shared_goals enable row level security;
revoke all on public.shared_goals from public, anon, authenticated;
grant select, delete on public.shared_goals to authenticated;
grant insert (space_id, created_by, title, description, target_value, current_value, unit, due_on)
  on public.shared_goals to authenticated;
grant update (title, description, target_value, current_value, unit, due_on)
  on public.shared_goals to authenticated;

create policy shared_goals_read on public.shared_goals for select to authenticated
using (exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = shared_goals.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
));
create policy shared_goals_add on public.shared_goals for insert to authenticated
with check (created_by = (select auth.uid()) and exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = shared_goals.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
));
create policy shared_goals_edit on public.shared_goals for update to authenticated
using (exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = shared_goals.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
))
with check (exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = shared_goals.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
));
create policy shared_goals_remove on public.shared_goals for delete to authenticated
using (exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = shared_goals.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
));

create function public.bump_shared_goal_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
create trigger shared_goal_revision before update on public.shared_goals
for each row execute function public.bump_shared_goal_revision();

create or replace function private.room_progress(home uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'completed_tasks', (select count(*)::integer from public.tasks where space_id = home and completed),
    'active_days', coalesce((select max(a.active_days) from private.member_avatar_activity a
      join public.memberships m on m.user_id = a.user_id where m.space_id = home), 0),
    'completed_goals', (select count(*)::integer from public.shared_goals
      where space_id = home and current_value = target_value)
  );
$$;

create or replace function private.refresh_room_unlocks(home uuid, progress jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare earned text[] := array[]::text[];
begin
  if (progress->>'completed_tasks')::integer >= 2 then earned := array_append(earned, 'chair'); end if;
  if (progress->>'completed_tasks')::integer >= 5 or (progress->>'completed_goals')::integer >= 1 then
    earned := array_append(earned, 'lamp');
  end if;
  if (progress->>'active_days')::integer >= 7 then earned := array_append(earned, 'bookshelf'); end if;
  if (progress->>'active_days')::integer >= 14 or (progress->>'completed_tasks')::integer >= 8
    or (progress->>'completed_goals')::integer >= 3 then
    earned := array_append(earned, 'flowers');
  end if;
  update private.room_layouts set unlocked_kinds = array(
    select distinct unnest(unlocked_kinds || earned) order by 1
  ) where space_id = home and not unlocked_kinds @> earned;
end;
$$;

create function private.award_shared_goal_unlock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.current_value <> new.target_value then return null; end if;
  if tg_op = 'UPDATE' then
    if old.current_value = old.target_value then return null; end if;
  end if;
  insert into private.room_layouts(space_id) values (new.space_id) on conflict do nothing;
  perform private.refresh_room_unlocks(new.space_id, private.room_progress(new.space_id));
  return null;
end;
$$;
create trigger shared_goal_unlock after insert or update of current_value, target_value on public.shared_goals
for each row execute function private.award_shared_goal_unlock();
revoke execute on function private.award_shared_goal_unlock() from public, anon, authenticated;

create or replace function public.export_separated_space() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'format', 5, 'space_id', s.id,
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
        'priority', t.priority, 'due_on', t.due_on, 'requirements', t.requirements,
        'created_at', t.created_at
      ) order by t.created_at)
      from public.tasks t where t.space_id = s.id
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'description', e.description, 'amount', e.amount,
        'category', e.category, 'occurred_on', e.occurred_on,
        'paid_by', e.paid_by, 'created_at', e.created_at
      ) order by e.occurred_on, e.created_at)
      from public.expenses e where e.space_id = s.id
    ), '[]'::jsonb),
    'goals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'title', g.title, 'description', g.description,
        'target_value', g.target_value, 'current_value', g.current_value,
        'unit', g.unit, 'due_on', g.due_on, 'created_at', g.created_at
      ) order by g.created_at)
      from public.shared_goals g where g.space_id = s.id
    ), '[]'::jsonb)
  )
  from public.spaces s left join public.room_styles r on r.space_id = s.id
  where s.owner_id = auth.uid() and s.state = 'separated';
$$;
