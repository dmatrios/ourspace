-- Short, medium and long hair and basic clothing tones are personal choices.
alter table private.member_avatar_preferences drop constraint if exists member_avatar_preferences_hair_style_check;
alter table private.member_avatar_preferences add constraint member_avatar_preferences_hair_style_check
  check (hair_style in ('short', 'medium', 'long', 'curly'));

create or replace function public.get_member_avatar() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  today date := timezone('America/Lima', now())::date;
  active_days_value integer;
  completed_tasks integer;
  avatar private.member_avatar_preferences%rowtype;
  hairstyles jsonb;
  outfits jsonb;
  courier_enabled boolean;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  insert into private.member_avatar_activity(user_id, active_days, last_active_on)
    values (actor, 1, today)
    on conflict (user_id) do update set
      active_days = member_avatar_activity.active_days +
        case when member_avatar_activity.last_active_on < today then 1 else 0 end,
      last_active_on = greatest(member_avatar_activity.last_active_on, today)
    returning active_days into active_days_value;
  select count(*)::integer into completed_tasks from public.tasks t
  where t.completed and (t.owner_id = actor or exists (
    select from public.memberships m where m.user_id = actor and m.space_id = t.space_id
  ));
  insert into private.member_avatar_preferences(user_id) values (actor)
    on conflict (user_id) do nothing;
  select * into avatar from private.member_avatar_preferences where user_id = actor;
  select coalesce(c.enabled, false) into courier_enabled
  from public.courier_accounts c where c.user_id = actor;
  courier_enabled := coalesce(courier_enabled, false);
  hairstyles := jsonb_build_array('short', 'medium', 'long');
  if active_days_value >= 7 then hairstyles := hairstyles || jsonb_build_array('curly'); end if;
  outfits := jsonb_build_array('sage', 'plum', 'ocean', 'coral');
  if courier_enabled then outfits := outfits || jsonb_build_array('courier_red'); end if;
  return jsonb_build_object(
    'appearance', jsonb_build_object(
      'silhouette', avatar.silhouette, 'hair_style', avatar.hair_style,
      'hair_color', avatar.hair_color, 'outfit', avatar.outfit
    ),
    'progress', jsonb_build_object(
      'active_days', active_days_value, 'completed_tasks', completed_tasks,
      'unlocked_hair_styles', hairstyles, 'unlocked_outfits', outfits,
      'courier_enabled', courier_enabled
    )
  );
end;
$$;

create or replace function public.save_member_avatar(
  chosen_silhouette text, chosen_hair_style text, chosen_hair_color text, chosen_outfit text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  today date := timezone('America/Lima', now())::date;
  active_days_value integer;
  completed_tasks integer;
  courier_enabled boolean;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if chosen_silhouette is null or chosen_silhouette not in ('masculine', 'feminine', 'neutral')
    or chosen_hair_style is null or chosen_hair_style not in ('short', 'medium', 'long', 'curly')
    or chosen_hair_color is null or chosen_hair_color not in ('brown', 'black', 'blonde')
    or chosen_outfit is null or chosen_outfit not in ('sage', 'plum', 'ocean', 'coral', 'courier_red') then
    return 'invalid';
  end if;
  insert into private.member_avatar_activity(user_id, active_days, last_active_on)
    values (actor, 1, today)
    on conflict (user_id) do update set
      active_days = member_avatar_activity.active_days +
        case when member_avatar_activity.last_active_on < today then 1 else 0 end,
      last_active_on = greatest(member_avatar_activity.last_active_on, today)
    returning active_days into active_days_value;
  select count(*)::integer into completed_tasks from public.tasks t
  where t.completed and (t.owner_id = actor or exists (
    select from public.memberships m where m.user_id = actor and m.space_id = t.space_id
  ));
  select coalesce(c.enabled, false) into courier_enabled
  from public.courier_accounts c where c.user_id = actor;
  courier_enabled := coalesce(courier_enabled, false);
  if (chosen_hair_style = 'curly' and active_days_value < 7)
    or (chosen_outfit = 'courier_red' and not courier_enabled) then
    return 'locked';
  end if;
  insert into private.member_avatar_preferences(user_id, silhouette, hair_style, hair_color, outfit, updated_at)
    values (actor, chosen_silhouette, chosen_hair_style, chosen_hair_color, chosen_outfit, now())
    on conflict (user_id) do update set
      silhouette = excluded.silhouette, hair_style = excluded.hair_style,
      hair_color = excluded.hair_color, outfit = excluded.outfit, updated_at = excluded.updated_at;
  return 'saved';
end;
$$;

alter table public.cravings add column urgency text not null default 'normal'
  check (urgency in ('low', 'normal', 'high'));
grant insert (urgency), update (urgency) on public.cravings to authenticated;

-- A movement keeps the existing private/shared access rules and payer validation.
alter table public.expenses add column entry_kind text not null default 'expense'
  check (entry_kind in ('expense', 'income'));
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (
  (entry_kind = 'expense' and category in ('food', 'home', 'transport', 'health', 'fun', 'other'))
  or (entry_kind = 'income' and category in ('salary', 'gift', 'sale', 'other'))
);
grant insert (entry_kind) on public.expenses to authenticated;

create or replace function public.export_separated_space() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'format', 7, 'space_id', s.id,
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
