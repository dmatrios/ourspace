-- Private cycle calendar. Partner membership never grants access to these rows.
create table public.cycle_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  period_end date,
  cycle_length integer not null default 28 check (cycle_length between 21 and 45),
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  unique (owner_id, period_start),
  check (period_end is null or period_end between period_start and period_start + 14)
);
create index cycle_entries_owner_date on public.cycle_entries(owner_id, period_start desc);
alter table public.cycle_entries enable row level security;
revoke all on public.cycle_entries from public, anon, authenticated;
grant select, delete on public.cycle_entries to authenticated;
grant insert (owner_id, period_start, period_end, cycle_length, notes) on public.cycle_entries to authenticated;
grant update (period_start, period_end, cycle_length, notes) on public.cycle_entries to authenticated;
create policy cycle_read on public.cycle_entries for select to authenticated using (owner_id = (select auth.uid()));
create policy cycle_add on public.cycle_entries for insert to authenticated with check (owner_id = (select auth.uid()));
create policy cycle_edit on public.cycle_entries for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy cycle_remove on public.cycle_entries for delete to authenticated using (owner_id = (select auth.uid()));

create table public.cravings (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  kind text not null check (kind in ('food', 'dessert')),
  note text not null default '' check (char_length(note) <= 300),
  tried boolean not null default false,
  created_at timestamptz not null default now()
);
create index cravings_space_date on public.cravings(space_id, created_at desc);
alter table public.cravings enable row level security;
revoke all on public.cravings from public, anon, authenticated;
grant select, delete on public.cravings to authenticated;
grant insert (space_id, created_by, title, kind, note) on public.cravings to authenticated;
grant update (title, kind, note, tried) on public.cravings to authenticated;
create policy cravings_read on public.cravings for select to authenticated using (
  exists (select from public.memberships m where m.space_id = cravings.space_id and m.user_id = (select auth.uid()))
);
create policy cravings_add on public.cravings for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (
    select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = cravings.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  )
);
create policy cravings_edit on public.cravings for update to authenticated using (
  exists (select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = cravings.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  exists (select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = cravings.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy cravings_remove on public.cravings for delete to authenticated using (
  exists (select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = cravings.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);

create table public.wish_items (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  product_url text check (product_url is null or (char_length(product_url) <= 1000 and product_url ~ '^https://')),
  photo_path text check (photo_path is null or char_length(photo_path) <= 250),
  bought boolean not null default false,
  created_at timestamptz not null default now()
);
create index wish_items_space_date on public.wish_items(space_id, created_at desc);
alter table public.wish_items enable row level security;
revoke all on public.wish_items from public, anon, authenticated;
grant select, delete on public.wish_items to authenticated;
grant insert (space_id, created_by, title, product_url, photo_path) on public.wish_items to authenticated;
grant update (title, product_url, photo_path, bought) on public.wish_items to authenticated;
create policy wish_read on public.wish_items for select to authenticated using (
  exists (select from public.memberships m where m.space_id = wish_items.space_id and m.user_id = (select auth.uid()))
);
create policy wish_add on public.wish_items for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (
    select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = wish_items.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())
  ) and (photo_path is null or photo_path like space_id::text || '/%')
);
create policy wish_edit on public.wish_items for update to authenticated using (
  exists (select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = wish_items.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  exists (select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = wish_items.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
  and (photo_path is null or photo_path like space_id::text || '/%')
);
create policy wish_remove on public.wish_items for delete to authenticated using (
  exists (select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = wish_items.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist-photos', 'wishlist-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy wishlist_photo_read on storage.objects for select to authenticated using (
  bucket_id = 'wishlist-photos' and exists (
    select from public.memberships m where m.space_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid())
  )
);
create policy wishlist_photo_add on storage.objects for insert to authenticated with check (
  bucket_id = 'wishlist-photos' and exists (
    select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id::text = (storage.foldername(name))[1] and s.state in ('paired','retained')
      and m.user_id = (select auth.uid())
  )
);
create policy wishlist_photo_remove on storage.objects for delete to authenticated using (
  bucket_id = 'wishlist-photos' and exists (
    select from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id::text = (storage.foldername(name))[1] and s.state in ('paired','retained','separated')
      and m.user_id = (select auth.uid())
  )
);
