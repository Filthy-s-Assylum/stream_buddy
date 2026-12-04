-- Add password_hash for custom auth (replacing Supabase Auth)
alter table public.profiles
  add column if not exists password_hash text;

-- Index for email lookups
create index if not exists profiles_email_idx on public.profiles(email);
