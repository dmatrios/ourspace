-- Los horarios se guardan en la fecha local de la tarea (America/Lima).
alter table public.tasks
  add column end_time time without time zone;

alter table public.tasks
  add constraint tasks_end_after_start
  check (end_time is null or (due_on is not null and due_time is not null and end_time > due_time));

grant insert (end_time) on public.tasks to authenticated;
grant update (end_time) on public.tasks to authenticated;

-- Conserva la hora de fin al exportar las tareas compartidas.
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
