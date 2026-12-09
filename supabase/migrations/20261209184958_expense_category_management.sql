begin;
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  entry_kind text not null check (entry_kind in ('expense', 'income')),
  name text not null check (char_length(trim(name)) between 1 and 40),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index expense_categories_personal_name
  on public.expense_categories (owner_id, entry_kind, lower(trim(name))) where space_id is null;
create unique index expense_categories_shared_name
  on public.expense_categories (space_id, entry_kind, lower(trim(name))) where space_id is not null;
create index expense_categories_owner_id_idx on public.expense_categories (owner_id);

alter table public.expense_categories enable row level security;
revoke all on public.expense_categories from public, anon, authenticated;
grant select on public.expense_categories to authenticated;
grant insert (owner_id, space_id, entry_kind, name) on public.expense_categories to authenticated;
grant update (name, active) on public.expense_categories to authenticated;

create policy read_expense_categories on public.expense_categories for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid()))
  or exists (
    select from public.memberships m join public.spaces s on s.id = m.space_id
    where m.space_id = expense_categories.space_id and m.user_id = (select auth.uid())
      and s.state in ('paired', 'retained')
  )
);
create policy add_expense_categories on public.expense_categories for insert to authenticated with check (
  owner_id = (select auth.uid()) and (
    space_id is null or exists (
      select from public.memberships m join public.spaces s on s.id = m.space_id
      where m.space_id = expense_categories.space_id and m.user_id = (select auth.uid())
        and s.state in ('paired', 'retained')
    )
  )
);
create policy edit_expense_categories on public.expense_categories for update to authenticated
using (
  (space_id is null and owner_id = (select auth.uid()))
  or exists (
    select from public.memberships m join public.spaces s on s.id = m.space_id
    where m.space_id = expense_categories.space_id and m.user_id = (select auth.uid())
      and s.state in ('paired', 'retained')
  )
)
with check (
  (space_id is null and owner_id = (select auth.uid()))
  or exists (
    select from public.memberships m join public.spaces s on s.id = m.space_id
    where m.space_id = expense_categories.space_id and m.user_id = (select auth.uid())
      and s.state in ('paired', 'retained')
  )
);

alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (
  (entry_kind = 'expense' and category in ('food', 'home', 'transport', 'health', 'fun', 'other'))
  or (entry_kind = 'income' and category in ('salary', 'gift', 'sale', 'other'))
  or category ~ '^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
);

create function private.validate_expense_category() returns trigger
language plpgsql set search_path = '' as $$
declare
  category_id uuid;
  chosen public.expense_categories%rowtype;
begin
  if new.category not like 'custom:%' then return new; end if;
  if tg_op = 'UPDATE'
    and new.category is not distinct from old.category
    and new.entry_kind is not distinct from old.entry_kind
    and new.space_id is not distinct from old.space_id
    and new.owner_id is not distinct from old.owner_id then
    return new;
  end if;

  category_id := substring(new.category from 8)::uuid;
  select * into chosen from public.expense_categories c where c.id = category_id and c.active;
  if not found or chosen.entry_kind <> new.entry_kind then
    raise exception 'Expense category unavailable' using errcode = '23503';
  end if;
  if new.space_id is null then
    if chosen.space_id is not null or chosen.owner_id <> new.owner_id or new.owner_id <> (select auth.uid()) then
      raise exception 'Expense category unavailable' using errcode = '23503';
    end if;
    elsif chosen.space_id is distinct from new.space_id or not exists (
    select from public.memberships m where m.space_id = new.space_id and m.user_id = (select auth.uid())
  ) then
    raise exception 'Expense category unavailable' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger validate_custom_expense_category
before insert or update of category, entry_kind, space_id, owner_id on public.expenses
for each row execute function private.validate_expense_category();
commit;
