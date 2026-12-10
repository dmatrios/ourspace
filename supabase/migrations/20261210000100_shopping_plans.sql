begin;
create table public.shopping_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  cadence text not null check (cadence in ('fortnightly', 'monthly')),
  starts_on date not null,
  budget numeric(12,2) not null check (budget >= 0),
  created_at timestamptz not null default now()
);
create index shopping_plans_owner_date on public.shopping_plans(owner_id, starts_on desc);
create index shopping_plans_space_date on public.shopping_plans(space_id, starts_on desc) where space_id is not null;
alter table public.shopping_plans enable row level security;
revoke all on public.shopping_plans from public, anon, authenticated;
grant select, delete on public.shopping_plans to authenticated;
grant insert (owner_id, space_id, cadence, starts_on, budget) on public.shopping_plans to authenticated;
grant update (budget) on public.shopping_plans to authenticated;
create policy shopping_plans_read on public.shopping_plans for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists
  (select 1 from public.memberships m where m.space_id = shopping_plans.space_id and m.user_id = (select auth.uid()))
);
create policy shopping_plans_add on public.shopping_plans for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists
  (select 1 from public.spaces s join public.memberships m on m.space_id = s.id
   where s.id = shopping_plans.space_id and s.state in ('paired','retained') and m.user_id = (select auth.uid())))
);
create policy shopping_plans_edit on public.shopping_plans for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists
  (select 1 from public.spaces s join public.memberships m on m.space_id = s.id
   where s.id = shopping_plans.space_id and s.state in ('paired','retained') and m.user_id = (select auth.uid()))
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists
  (select 1 from public.spaces s join public.memberships m on m.space_id = s.id
   where s.id = shopping_plans.space_id and s.state in ('paired','retained') and m.user_id = (select auth.uid()))
);
create policy shopping_plans_remove on public.shopping_plans for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists
  (select 1 from public.spaces s join public.memberships m on m.space_id = s.id
   where s.id = shopping_plans.space_id and s.state in ('paired','retained') and m.user_id = (select auth.uid()))
);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.shopping_plans(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  estimated_amount numeric(12,2) not null check (estimated_amount > 0),
  expense_id uuid unique references public.expenses(id) on delete set null,
  created_at timestamptz not null default now()
);
create index shopping_items_plan on public.shopping_items(plan_id, created_at);
alter table public.shopping_items enable row level security;
revoke all on public.shopping_items from public, anon, authenticated;
grant select, delete on public.shopping_items to authenticated;
grant insert (plan_id, title, estimated_amount) on public.shopping_items to authenticated;
grant update (title, estimated_amount) on public.shopping_items to authenticated;
create policy shopping_items_read on public.shopping_items for select to authenticated using (
  exists (select 1 from public.shopping_plans p where p.id = shopping_items.plan_id and
    ((p.space_id is null and p.owner_id = (select auth.uid())) or exists
    (select 1 from public.memberships m where m.space_id = p.space_id and m.user_id = (select auth.uid()))))
);
create policy shopping_items_add on public.shopping_items for insert to authenticated with check (
  exists (select 1 from public.shopping_plans p where p.id = shopping_items.plan_id and
    ((p.space_id is null and p.owner_id = (select auth.uid())) or exists
    (select 1 from public.spaces s join public.memberships m on m.space_id = s.id where s.id = p.space_id
     and s.state in ('paired','retained') and m.user_id = (select auth.uid()))))
);
create policy shopping_items_edit on public.shopping_items for update to authenticated using (
  expense_id is null and exists (select 1 from public.shopping_plans p where p.id = shopping_items.plan_id and
    ((p.space_id is null and p.owner_id = (select auth.uid())) or exists
    (select 1 from public.spaces s join public.memberships m on m.space_id = s.id where s.id = p.space_id
     and s.state in ('paired','retained') and m.user_id = (select auth.uid()))))
) with check (expense_id is null and exists (select 1 from public.shopping_plans p where p.id = shopping_items.plan_id and
    ((p.space_id is null and p.owner_id = (select auth.uid())) or exists
    (select 1 from public.spaces s join public.memberships m on m.space_id = s.id where s.id = p.space_id
     and s.state in ('paired','retained') and m.user_id = (select auth.uid()))))
);
create policy shopping_items_remove on public.shopping_items for delete to authenticated using (
  expense_id is null and exists (select 1 from public.shopping_plans p where p.id = shopping_items.plan_id and
    ((p.space_id is null and p.owner_id = (select auth.uid())) or exists
    (select 1 from public.spaces s join public.memberships m on m.space_id = s.id where s.id = p.space_id
     and s.state in ('paired','retained') and m.user_id = (select auth.uid()))))
);

create or replace function public.purchase_shopping_item(p_item_id uuid, p_amount numeric, p_category text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); item public.shopping_items%rowtype; plan public.shopping_plans%rowtype; new_expense uuid;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 9999999999.99 or p_category not in ('food','home','transport','health','fun','other') then
    raise exception 'Invalid purchase';
  end if;
  select * into item from public.shopping_items where id = p_item_id for update;
  if not found then raise exception 'Purchase unavailable'; end if;
  select * into plan from public.shopping_plans where id = item.plan_id;
  if not found or not ((plan.space_id is null and plan.owner_id = actor) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = plan.space_id and s.state in ('paired','retained') and m.user_id = actor
  )) then raise exception 'Purchase unavailable'; end if;
  if item.expense_id is not null then return item.expense_id; end if;
  insert into public.expenses(owner_id,space_id,paid_by,occurred_on,amount,category,description,entry_kind)
  values(actor,plan.space_id,actor,timezone('America/Lima',now())::date,p_amount,p_category,item.title,'expense')
  returning id into new_expense;
  update public.shopping_items set expense_id = new_expense where id = item.id;
  return new_expense;
end;
$$;
revoke all on function public.purchase_shopping_item(uuid,numeric,text) from public, anon;
grant execute on function public.purchase_shopping_item(uuid,numeric,text) to authenticated;
commit;
