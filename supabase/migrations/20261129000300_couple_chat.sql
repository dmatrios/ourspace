create table public.couple_messages (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index couple_messages_recent on public.couple_messages(space_id, created_at desc, id desc);
alter table public.couple_messages enable row level security;
revoke all on public.couple_messages from public, anon, authenticated;
grant select on public.couple_messages to authenticated;
grant insert (space_id, sender_id, body) on public.couple_messages to authenticated;

create policy couple_messages_read on public.couple_messages for select to authenticated
using (exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = couple_messages.space_id and s.state in ('paired', 'retained')
    and m.user_id = (select auth.uid())
));
create policy couple_messages_send on public.couple_messages for insert to authenticated
with check (sender_id = (select auth.uid()) and exists (
  select from public.spaces s join public.memberships m on m.space_id = s.id
  where s.id = couple_messages.space_id and s.state = 'paired'
    and m.user_id = (select auth.uid())
));

create policy ourspace_chat_broadcast_read on realtime.messages
for select to authenticated using (
  realtime.messages.extension = 'broadcast'
  and exists (
    select from public.memberships m join public.spaces s on s.id = m.space_id
    where m.user_id = (select auth.uid()) and s.state = 'paired'
      and (select realtime.topic()) = 'ourspace:chat:' || s.id::text
  )
);
create policy ourspace_chat_broadcast_write on realtime.messages
for insert to authenticated with check (
  realtime.messages.extension = 'broadcast'
  and exists (
    select from public.memberships m join public.spaces s on s.id = m.space_id
    where m.user_id = (select auth.uid()) and s.state = 'paired'
      and (select realtime.topic()) = 'ourspace:chat:' || s.id::text
  )
);

create or replace function public.export_separated_space() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'format', 6, 'space_id', s.id,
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
    ), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', msg.id, 'sender_id', msg.sender_id, 'body', msg.body,
        'created_at', msg.created_at
      ) order by msg.created_at, msg.id)
      from public.couple_messages msg where msg.space_id = s.id
    ), '[]'::jsonb)
  )
  from public.spaces s left join public.room_styles r on r.space_id = s.id
  where s.owner_id = auth.uid() and s.state = 'separated';
$$;
