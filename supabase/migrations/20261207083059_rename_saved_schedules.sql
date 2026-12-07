-- Only the label is editable. Preserve snapshot, metrics, ownership, and semester.
grant update (name) on public.schedules to authenticated;

create policy rename_own_schedules on public.schedules
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
