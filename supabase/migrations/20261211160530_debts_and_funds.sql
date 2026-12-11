begin;

create table public.finance_debts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  scope text not null check (scope in ('personal', 'shared')),
  creditor text not null check (char_length(trim(creditor)) between 1 and 120),
  concept text not null check (char_length(trim(concept)) between 1 and 160),
  principal_amount numeric(12,2) not null check (principal_amount > 0),
  interest_amount numeric(12,2) not null default 0 check (interest_amount >= 0),
  fee_amount numeric(12,2) not null default 0 check (fee_amount >= 0),
  installment_amount numeric(12,2) not null check (installment_amount > 0),
  installment_count integer not null check (installment_count between 1 and 600),
  first_due_on date not null,
  reprogrammed boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((scope = 'shared') = (space_id is not null)),
  check (installment_amount * installment_count >= principal_amount + interest_amount + fee_amount)
);
create index finance_debts_owner on public.finance_debts(owner_id) where space_id is null;
create index finance_debts_space on public.finance_debts(space_id) where space_id is not null;

create table public.finance_debt_payments (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.finance_debts(id) on delete cascade,
  expense_id uuid not null unique references public.expenses(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  note text check (note is null or char_length(note) <= 250),
  created_at timestamptz not null default now()
);
create index finance_debt_payments_debt on public.finance_debt_payments(debt_id);

create table public.finance_funds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  scope text not null check (scope in ('personal', 'shared')),
  name text not null check (char_length(trim(name)) between 1 and 120),
  target_amount numeric(12,2) not null check (target_amount > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((scope = 'shared') = (space_id is not null))
);
create index finance_funds_owner on public.finance_funds(owner_id) where space_id is null;
create index finance_funds_space on public.finance_funds(space_id) where space_id is not null;

create table public.finance_fund_entries (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.finance_funds(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),
  note text check (note is null or char_length(note) <= 250),
  created_at timestamptz not null default now()
);
create index finance_fund_entries_fund on public.finance_fund_entries(fund_id, created_at);

alter table public.finance_debts enable row level security;
alter table public.finance_debt_payments enable row level security;
alter table public.finance_funds enable row level security;
alter table public.finance_fund_entries enable row level security;
revoke all on public.finance_debts, public.finance_debt_payments, public.finance_funds, public.finance_fund_entries from public, anon, authenticated;
grant select, delete on public.finance_debts, public.finance_funds to authenticated;
grant insert (owner_id, space_id, scope, creditor, concept, principal_amount, interest_amount, fee_amount,
  installment_amount, installment_count, first_due_on, reprogrammed, active) on public.finance_debts to authenticated;
grant update (creditor, concept, principal_amount, interest_amount, fee_amount, installment_amount,
  installment_count, first_due_on, reprogrammed, active) on public.finance_debts to authenticated;
grant insert (owner_id, space_id, scope, name, target_amount, active) on public.finance_funds to authenticated;
grant update (name, target_amount, active) on public.finance_funds to authenticated;
grant select, delete on public.finance_debt_payments to authenticated;
grant insert (debt_id, expense_id, author_id, note) on public.finance_debt_payments to authenticated;
grant select on public.finance_fund_entries to authenticated;
grant insert (fund_id, author_id, amount, note) on public.finance_fund_entries to authenticated;

create policy finance_debts_read on public.finance_debts for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.memberships m where m.space_id = finance_debts.space_id and m.user_id = (select auth.uid()))
);
create policy finance_debts_insert on public.finance_debts for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_debts.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())))
);
create policy finance_debts_update on public.finance_debts for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_debts.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_debts.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy finance_debts_delete on public.finance_debts for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_debts.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);

create policy finance_debt_payments_read on public.finance_debt_payments for select to authenticated using (
  exists (select 1 from public.finance_debts d where d.id = finance_debt_payments.debt_id)
);
create policy finance_debt_payments_insert on public.finance_debt_payments for insert to authenticated with check (
  author_id = (select auth.uid()) and exists (
    select 1 from public.finance_debts d join public.expenses e on e.id = finance_debt_payments.expense_id
    where d.id = finance_debt_payments.debt_id and d.active and e.entry_kind = 'expense'
      and e.space_id is not distinct from d.space_id
      and ((d.space_id is null and d.owner_id = (select auth.uid())) or exists (
        select 1 from public.spaces s join public.memberships m on m.space_id = s.id
        where s.id = d.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())))
  )
);
create policy finance_debt_payments_delete on public.finance_debt_payments for delete to authenticated using (
  exists (select 1 from public.finance_debts d where d.id = finance_debt_payments.debt_id
    and ((d.space_id is null and d.owner_id = (select auth.uid())) or exists (
      select 1 from public.spaces s join public.memberships m on m.space_id = s.id
      where s.id = d.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))))
);

create policy finance_funds_read on public.finance_funds for select to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.memberships m where m.space_id = finance_funds.space_id and m.user_id = (select auth.uid()))
);
create policy finance_funds_insert on public.finance_funds for insert to authenticated with check (
  owner_id = (select auth.uid()) and (space_id is null or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_funds.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid())))
);
create policy finance_funds_update on public.finance_funds for update to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_funds.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
) with check (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_funds.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy finance_funds_delete on public.finance_funds for delete to authenticated using (
  (space_id is null and owner_id = (select auth.uid())) or exists (
    select 1 from public.spaces s join public.memberships m on m.space_id = s.id
    where s.id = finance_funds.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))
);
create policy finance_fund_entries_read on public.finance_fund_entries for select to authenticated using (
  exists (select 1 from public.finance_funds f where f.id = finance_fund_entries.fund_id)
);
create policy finance_fund_entries_insert on public.finance_fund_entries for insert to authenticated with check (
  author_id = (select auth.uid()) and exists (select 1 from public.finance_funds f where f.id = finance_fund_entries.fund_id and f.active
    and ((f.space_id is null and f.owner_id = (select auth.uid())) or exists (
      select 1 from public.spaces s join public.memberships m on m.space_id = s.id
      where s.id = f.space_id and s.state in ('paired', 'retained') and m.user_id = (select auth.uid()))))
);

create function private.finance_fund_balance_guard() returns trigger
language plpgsql set search_path = '' as $$
declare current_total numeric(12,2);
begin
  perform 1 from public.finance_funds where id = new.fund_id for update;
  if not found then raise exception 'Fund unavailable'; end if;
  select coalesce(sum(amount), 0) into current_total from public.finance_fund_entries where fund_id = new.fund_id;
  if current_total + new.amount < 0 then raise exception 'Insufficient allocated amount'; end if;
  return new;
end;
$$;
create trigger finance_fund_balance_guard before insert on public.finance_fund_entries
for each row execute function private.finance_fund_balance_guard();

commit;
