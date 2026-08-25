-- Locks any entry with source = 'system' (e.g. the auto-created
-- "Created Timeline Account" entry) against ever being updated or
-- deleted, at the database level.
-- Run this once in the Supabase Dashboard SQL Editor.

create or replace function public.enforce_system_entry_immutable()
returns trigger
language plpgsql
as $$
begin
  if old.source = 'system' then
    raise exception 'System-generated entries cannot be edited or deleted';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger entries_system_immutable
  before update or delete on public.entries
  for each row execute function public.enforce_system_entry_immutable();
