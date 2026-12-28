begin;
-- Store the receipt and the linked expense in the same transaction.
create table public.shopping_receipts (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  store text not null check (length(trim(store)) between 1 and 120),
  purchased_on date not null,
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 100),
  expense_id uuid unique references public.expenses(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.shopping_receipts enable row level security;
revoke all on public.shopping_receipts from public, anon, authenticated;
grant select on public.shopping_receipts to authenticated;
create policy receipts_read on public.shopping_receipts for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=shopping_receipts.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained')
  )
);
create index shopping_receipts_home on public.shopping_receipts(space_id,purchased_on);
create index shopping_receipts_owner on public.shopping_receipts(owner_id,purchased_on);

create function public.record_purchase(p_id uuid, p_space uuid, p_store text, p_day date, p_lines jsonb, p_category text, p_item uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  total numeric;
  expense uuid;
  line jsonb;
  item public.shopping_items%rowtype;
begin
  if actor is null or not private.can_use_goal_space(p_space) then raise exception 'Acceso denegado'; end if;
  if p_category not in ('food','home','transport','health','fun','other') or p_day is null or p_day > timezone('America/Lima',now())::date
    or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'Revisa los datos de la compra'; end if;
  if exists(select from public.shopping_receipts where id=p_id and owner_id=actor and space_id is not distinct from p_space) then
    return p_id;
  end if;
  if p_item is not null then
    select i.* into item from public.shopping_items i join public.shopping_plans p on p.id=i.plan_id
      where i.id=p_item and p.space_id is not distinct from p_space and (p_space is not null or p.owner_id=actor) for update of i;
    if not found or item.expense_id is not null or jsonb_array_length(p_lines)<>1 or item.title<>p_lines->0->>'title'
      then raise exception 'Artículo no disponible'; end if;
  end if;
  total := 0;
  for line in select * from jsonb_array_elements(p_lines) loop
    if coalesce(length(trim(line->>'title')),0) not between 1 and 160 or coalesce(line->>'unit','') not in ('unidad','kg','l','g','ml')
      or coalesce((line->>'quantity')::numeric,0) <= 0 or (line->>'quantity')::numeric > 1000000
      or coalesce((line->>'amount')::numeric,0) <= 0 or (line->>'amount')::numeric <> round((line->>'amount')::numeric,2)
      then raise exception 'Revisa las cantidades y los importes'; end if;
    total := total + (line->>'amount')::numeric;
  end loop;
  insert into public.shopping_receipts(id,owner_id,space_id,store,purchased_on,lines)
    values(p_id,actor,p_space,trim(p_store),p_day,p_lines);
  insert into public.expenses(owner_id,space_id,paid_by,occurred_on,amount,category,description,entry_kind)
    values(actor,p_space,actor,p_day,total,p_category,left('Compra · '||trim(p_store),160),'expense') returning id into expense;
  update public.shopping_receipts set expense_id=expense where id=p_id;
  if p_item is not null then update public.shopping_items set expense_id=expense where id=p_item; end if;
  return p_id;
end;
$$;
revoke all on function public.record_purchase(uuid,uuid,text,date,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.record_purchase(uuid,uuid,text,date,jsonb,text,uuid) to authenticated;

create table public.pantry (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  quantity numeric(12,3) not null check (quantity >= 0),
  unit text not null check (unit in ('unidad','kg','l','g','ml')),
  minimum numeric(12,3) not null check (minimum >= 0),
  expires_on date,
  updated_at timestamptz not null default now()
);
create unique index pantry_product on public.pantry(space_id,lower(trim(title)),unit);
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  ingredients text not null check (length(trim(ingredients)) between 1 and 4000),
  instructions text not null check (length(instructions) <= 8000),
  source_url text check (length(source_url) <= 2048 and source_url ~ '^https?://'),
  unique(space_id,id)
);
create table public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  meal text not null check (meal in ('Desayuno','Almuerzo','Cena')),
  recipe_id uuid not null,
  foreign key(space_id,recipe_id) references public.recipes(space_id,id) on delete cascade,
  unique(space_id,day,meal)
);
alter table public.pantry enable row level security;
revoke all on public.pantry from public,anon,authenticated;
grant select,delete on public.pantry to authenticated;
grant insert (space_id,owner_id,title,quantity,unit,minimum,expires_on) on public.pantry to authenticated;
grant update (title,quantity,unit,minimum,expires_on,updated_at) on public.pantry to authenticated;
create policy pantry_access on public.pantry for all to authenticated using (
  exists(select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=pantry.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained'))
) with check (
  exists(select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=pantry.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained'))
);
create policy pantry_author on public.pantry as restrictive for insert to authenticated with check (owner_id=(select auth.uid()));
alter table public.recipes enable row level security;
revoke all on public.recipes from public,anon,authenticated;
grant select,delete on public.recipes to authenticated;
grant insert (space_id,owner_id,title,ingredients,instructions,source_url) on public.recipes to authenticated;
grant update (title,ingredients,instructions,source_url) on public.recipes to authenticated;
create policy recipes_access on public.recipes for all to authenticated using (
  exists(select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=recipes.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained'))
) with check (
  exists(select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=recipes.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained'))
);
create policy recipes_author on public.recipes as restrictive for insert to authenticated with check (owner_id=(select auth.uid()));
alter table public.meal_plan enable row level security;
revoke all on public.meal_plan from public,anon,authenticated;
grant select,delete on public.meal_plan to authenticated;
grant insert (space_id,owner_id,day,meal,recipe_id) on public.meal_plan to authenticated;
grant update (recipe_id) on public.meal_plan to authenticated;
create policy meal_plan_access on public.meal_plan for all to authenticated using (
  exists(select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=meal_plan.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained'))
) with check (
  exists(select from public.memberships m join public.spaces s on s.id=m.space_id
    where m.space_id=meal_plan.space_id and m.user_id=(select auth.uid()) and s.state in ('paired','retained'))
);
create policy meal_plan_author on public.meal_plan as restrictive for insert to authenticated with check (owner_id=(select auth.uid()));
commit;
