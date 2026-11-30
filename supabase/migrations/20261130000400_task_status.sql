alter table public.tasks
  add column status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'done'));

update public.tasks set status = 'done' where completed;

create function public.sync_task_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.completed then
      new.status := 'done';
    else
      new.completed := new.status = 'done';
    end if;
  elsif new.status is distinct from old.status then
    new.completed := new.status = 'done';
  elsif new.completed is distinct from old.completed then
    new.status := case when new.completed then 'done' else 'pending' end;
  end if;
  return new;
end;
$$;

create trigger tasks_sync_status before insert or update of completed, status on public.tasks
for each row execute function public.sync_task_status();

grant update (status) on public.tasks to authenticated;
