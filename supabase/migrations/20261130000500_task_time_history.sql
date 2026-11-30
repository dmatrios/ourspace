alter table public.tasks
  add column due_time time without time zone,
  add column completed_at timestamptz;

create or replace function public.sync_task_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.completed then
      new.status := 'done';
    else
      new.completed := new.status = 'done';
    end if;
  elsif new.status is distinct from old.status then
    new.completed := new.status = 'done';
  elsif new.completed is distinct from old.completed then
    new.status := case when new.completed then 'done' else 'pending' end;
  end if;

  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status is distinct from 'done' then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

grant insert (due_time) on public.tasks to authenticated;
grant update (due_time) on public.tasks to authenticated;

create index tasks_completed_history on public.tasks(completed_at desc) where completed;

create or replace function public.export_separated_space() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'format', 8, 'space_id', s.id,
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
        'due_time', t.due_time, 'completed_at', t.completed_at,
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
        'unit', g.unit, 'due_on', g.due_on, 'created_at', g.created_at
      ) order by g.created_at)
      from public.shared_goals g where g.space_id = s.id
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
