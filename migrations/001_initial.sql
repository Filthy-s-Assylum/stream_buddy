-- FlameTv initial schema
-- Enable pgvector extension for semantic search
create extension if not exists vector;

-- Local auth compatibility shim.
-- The app used Supabase Auth originally; migrations 001-003 reference the
-- Supabase `auth.users` table and `auth.uid()`. On a plain PostgreSQL server
-- these objects do not exist, so create minimal stand-ins. Migration 004
-- moves profiles to standalone IDs and drops the foreign keys.
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz not null default now()
);
create or replace function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('app.current_user_id', true), '')::uuid $$;

-- Profiles (extends Supabase auth.users)
create table public.profiles (
  id uuid references auth.users not null primary key,
  email text,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Content catalog (metadata + links only, no copyrighted files)
create table public.content (
  id uuid default gen_random_uuid() primary key,
  source_hash text not null unique,
  title text not null,
  description text,
  type text not null check (type in ('movie', 'series')),
  license text not null,
  source_url text not null,
  attribution text,
  duration_minutes integer,
  rating text,
  year integer,
  genres text[] default '{}',
  tags text[] default '{}',
  mood text[] default '{}',
  -- WebTorrent magnet / HLS / direct stream links
  magnet_url text,
  hls_url text,
  stream_url text,
  -- embeddings for semantic search (pgvector, 1536 dims for OpenAI ada)
  embedding vector(1536),
  -- captions
  caption_url text,
  caption_languages text[] default '{}',
  is_reported boolean not null default false,
  is_removed boolean not null default false,
  removed_at timestamptz,
  removed_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index content_source_hash_idx on public.content(source_hash);
create index content_type_idx on public.content(type);
create index content_removed_idx on public.content(is_removed);
create index content_embedding_idx on public.content using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- Watchlist (user-specific)
create table public.watchlist (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users not null,
  content_id uuid references public.content not null,
  created_at timestamptz not null default now(),
  unique (user_id, content_id)
);

-- Reports (user reports on content)
create table public.reports (
  id uuid default gen_random_uuid() primary key,
  reporter_id uuid references auth.users not null,
  content_id uuid references public.content not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'reviewed', 'removed', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users,
  reviewed_at timestamptz
);

create index reports_status_idx on public.reports(status);
create index reports_content_idx on public.reports(content_id);

-- Takedowns (DMCA takedown requests)
create table public.takedowns (
  id uuid default gen_random_uuid() primary key,
  claimant_name text not null,
  claimant_email text not null,
  copyright_owner text not null,
  copyrighted_work text not null,
  infringing_url text not null,
  statement text not null,
  signature text not null,
  status text not null default 'pending' check (status in ('pending', 'reviewed', 'actioned', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users,
  reviewed_at timestamptz,
  content_id uuid references public.content
);

create index takedowns_status_idx on public.takedowns(status);

-- RLS
alter table public.profiles enable row level security;
alter table public.content enable row level security;
alter table public.watchlist enable row level security;
alter table public.reports enable row level security;
alter table public.takedowns enable row level security;

-- Profiles: users read own profile; admins read all
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);
create policy profiles_select_admin on public.profiles
  for select using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id);

-- Content: public read of non-removed items; admins read all
create policy content_select_public on public.content
  for select using (not is_removed);
create policy content_select_admin on public.content
  for select using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy content_insert_service on public.content
  for insert with check (true); -- ingestion worker (service role)
create policy content_update_admin on public.content
  for update using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- Watchlist: users read/write own only
create policy watchlist_select_own on public.watchlist
  for select using (auth.uid() = user_id);
create policy watchlist_insert_own on public.watchlist
  for insert with check (auth.uid() = user_id);
create policy watchlist_delete_own on public.watchlist
  for delete using (auth.uid() = user_id);

-- Reports: users insert own; admins read/update all
create policy reports_insert_own on public.reports
  for insert with check (auth.uid() = reporter_id);
create policy reports_select_admin on public.reports
  for select using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy reports_update_admin on public.reports
  for update using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- Takedowns: users insert own; admins read/update all
create policy takedowns_insert_own on public.takedowns
  for insert with check (true);
create policy takedowns_select_admin on public.takedowns
  for select using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy takedowns_update_admin on public.takedowns
  for update using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- Auto-update updated_at on profiles and content
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger profiles_updated_at before update on public.profiles
  for each row execute procedure public.set_updated_at();
create trigger content_updated_at before update on public.content
  for each row execute procedure public.set_updated_at();
