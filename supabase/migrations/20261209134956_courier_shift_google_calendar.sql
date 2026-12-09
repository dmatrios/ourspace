-- Store only the event link and reminder preference; Google access tokens stay in memory.
alter table public.courier_shift_plans
  add column google_sync_enabled boolean not null default false,
  add column google_reminder_minutes integer not null default 30
    check (google_reminder_minutes between 0 and 40320),
  add column google_event_id text,
  add column google_sync_status text not null default 'not_requested'
    check (google_sync_status in ('not_requested', 'pending', 'synced', 'error'));

create unique index courier_shift_plans_google_event_unique
  on public.courier_shift_plans(user_id, google_event_id)
  where google_event_id is not null;

grant update (google_sync_enabled, google_reminder_minutes, google_event_id, google_sync_status)
  on public.courier_shift_plans to authenticated;
