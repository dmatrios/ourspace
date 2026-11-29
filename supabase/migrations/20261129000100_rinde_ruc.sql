alter table public.courier_accounts
  add column ruc text check (ruc is null or ruc ~ '^[0-9]{11}$');
grant update (ruc) on public.courier_accounts to authenticated;

alter table public.courier_expenses
  add column paid_with_ruc boolean not null default false;

create function public.courier_expense_ruc_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare configured_ruc text;
begin
  if new.paid_with_ruc then
    if tg_op = 'UPDATE' and old.paid_with_ruc and old.ruc is not null then
      new.ruc := old.ruc;
    else
      select ruc into configured_ruc from public.courier_accounts where user_id = new.user_id;
      if configured_ruc is null then raise exception 'Configure your RUC first'; end if;
      new.ruc := configured_ruc;
    end if;
  elsif tg_op = 'UPDATE' and old.paid_with_ruc then
    new.ruc := null;
  end if;
  return new;
end;
$$;
create trigger courier_expense_ruc_before_write
before insert or update of paid_with_ruc, ruc, user_id on public.courier_expenses
for each row execute function public.courier_expense_ruc_guard();
