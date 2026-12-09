-- The form sends status on INSERT. Existing owner/membership RLS stays in force.
begin;
grant insert (status) on public.tasks to authenticated;
commit;
