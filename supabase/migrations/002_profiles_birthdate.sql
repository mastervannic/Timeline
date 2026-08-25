-- Adds birthdate as the defined, enforced start of each user's timeline.
-- Run this once in the Supabase Dashboard SQL Editor.

alter table public.profiles add column birthdate date;

-- A null birthdate means onboarding hasn't completed yet, so no entries
-- are allowed at all until it's set.
create or replace function public.enforce_entry_not_before_birthdate()
returns trigger
language plpgsql
as $$
declare
  owner_birthdate date;
begin
  select birthdate into owner_birthdate from public.profiles where id = new.owner_id;
  if owner_birthdate is null or new.date < owner_birthdate then
    raise exception 'Entry date must be on or after your timeline''s start date (your birthdate)';
  end if;
  return new;
end;
$$;

create trigger entries_not_before_birthdate
  before insert or update on public.entries
  for each row execute function public.enforce_entry_not_before_birthdate();
