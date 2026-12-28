begin;
alter table public.tasks add column color_id text check (color_id in ('1','2','3','4','5','6','7','8','9','10','11'));
grant insert (color_id), update (color_id) on public.tasks to authenticated;
alter table public.planner_entries add column color_id text check (color_id in ('1','2','3','4','5','6','7','8','9','10','11'));
grant insert (color_id), update (color_id) on public.planner_entries to authenticated;
alter table public.courier_shift_plans add column color_id text check (color_id in ('1','2','3','4','5','6','7','8','9','10','11'));
grant insert (color_id), update (color_id) on public.courier_shift_plans to authenticated;
create or replace function public.agenda_update_series(p_series uuid, p_changes jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  affected integer;
begin
  if auth.uid() is null or p_series is null or jsonb_array_length(p_changes) not between 1 and 366 then
    raise exception 'Invalid series';
  end if;
  update public.courier_shift_plans p set
    platform_id = c.platform_id,
    color_id = c.color_id,
    scheduled_start_at = c.scheduled_start_at,
    scheduled_end_at = c.scheduled_end_at,
    google_sync_enabled = c.google_sync_enabled,
    google_reminder_minutes = c.google_reminder_minutes,
    google_sync_status = c.google_sync_status
  from jsonb_to_recordset(p_changes) as c(id uuid, platform_id uuid, color_id text, scheduled_start_at timestamptz,
    scheduled_end_at timestamptz, previous_start timestamptz, previous_end timestamptz,
    google_sync_enabled boolean, google_reminder_minutes integer, google_sync_status text)
  where p.user_id = auth.uid() and p.series_id = p_series and p.id = c.id
    and p.status = 'scheduled' and p.started_shift_id is null and not p.series_exception
    and p.scheduled_start_at = c.previous_start and p.scheduled_end_at = c.previous_end;
  get diagnostics affected = row_count;
  if affected <> jsonb_array_length(p_changes) then raise exception 'Series changed'; end if;
end;
$$;
revoke all on function public.agenda_update_series(uuid,jsonb) from public, anon;
grant execute on function public.agenda_update_series(uuid,jsonb) to authenticated;


commit;
