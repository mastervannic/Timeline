-- Timeline: Supabase schema + Row Level Security
-- Run this once in the Supabase Dashboard SQL Editor (Project > SQL Editor > New query).

create extension if not exists pgcrypto;

-- profiles ------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  birthdate date,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are readable by any authenticated user"
  on public.profiles for select
  to authenticated
  using (true);

create policy "users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid());

-- contacts ------------------------------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

alter table public.contacts enable row level security;

create policy "users can view their own contact rows"
  on public.contacts for select
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "users can send a contact request"
  on public.contacts for insert
  to authenticated
  with check (requester_id = auth.uid());

create policy "addressee can update status"
  on public.contacts for update
  to authenticated
  using (addressee_id = auth.uid());

create policy "either party can delete or decline"
  on public.contacts for delete
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- helper: are two users accepted contacts? (security definer avoids
-- RLS recursion when checked from the entries policy below)
create or replace function public.are_contacts(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.contacts
    where status = 'accepted'
      and ((requester_id = user_a and addressee_id = user_b)
        or (requester_id = user_b and addressee_id = user_a))
  );
$$;

-- entries ---------------------------------------------------------------

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  title text not null,
  description text not null default '',
  media jsonb not null default '[]',
  milestone_type text not null default 'general',
  visibility text not null default 'private' check (visibility in ('private', 'shared', 'public')),
  shared_with uuid[] not null default '{}',
  source text not null default 'manual',
  created_at timestamptz not null default now()
);

alter table public.entries enable row level security;

create policy "owners can do everything with their entries"
  on public.entries for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "others can view shared or public entries"
  on public.entries for select
  to authenticated
  using (
    visibility = 'public'
    or (
      visibility = 'shared'
      and auth.uid() = any(shared_with)
      and public.are_contacts(auth.uid(), owner_id)
    )
  );

-- entries must fall on or after the owner's birthdate — the birthdate
-- defines the actual start of a user's timeline (see
-- docs/plans/2026-08-25-birthdate-onboarding-design.md). A null birthdate
-- means onboarding hasn't completed yet, so no entries are allowed at all.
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

-- Locks any entry with source = 'system' (e.g. the auto-created
-- "Created Timeline Account" entry) against ever being updated or
-- deleted, at the database level.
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
