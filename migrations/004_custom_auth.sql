-- Add password_hash for custom auth (replacing Supabase Auth)
alter table public.profiles
  add column if not exists password_hash text;

-- Profiles are now created directly by the app, so generate IDs locally and
-- drop the Supabase auth.users foreign keys that no longer have a target.
alter table public.profiles
  alter column id set default gen_random_uuid();
alter table public.profiles
  drop constraint if exists profiles_id_fkey;
alter table public.watchlist
  drop constraint if exists watchlist_user_id_fkey;
alter table public.reports
  drop constraint if exists reports_reporter_id_fkey;
alter table public.reports
  drop constraint if exists reports_reviewed_by_fkey;
alter table public.takedowns
  drop constraint if exists takedowns_reviewed_by_fkey;

-- Index for email lookups
create index if not exists profiles_email_idx on public.profiles(email);
