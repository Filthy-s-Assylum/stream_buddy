-- Downloads for offline playback (stored on the device by the Next.js server).
create table if not exists public.downloads (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  content_id uuid references public.content(id) on delete cascade not null,
  status text not null default 'pending',
  source_id uuid,
  source_kind text,
  source_url text,
  file_path text,
  file_name text,
  file_size_bytes bigint,
  bytes_downloaded bigint not null default 0,
  progress real not null default 0,
  error text,
  downloaded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, content_id)
);

alter table public.downloads add column if not exists source_id uuid;
alter table public.downloads add column if not exists source_kind text;
alter table public.downloads add column if not exists source_url text;
alter table public.downloads add column if not exists file_name text;
alter table public.downloads add column if not exists bytes_downloaded bigint not null default 0;
alter table public.downloads add column if not exists progress real not null default 0;
alter table public.downloads add column if not exists error text;
alter table public.downloads add column if not exists updated_at timestamptz not null default now();

alter table public.downloads drop constraint if exists downloads_status_check;
alter table public.downloads
  add constraint downloads_status_check
  check (status in ('pending', 'downloading', 'completed', 'failed', 'cancelled'));

create index if not exists downloads_user_idx on public.downloads(user_id);
create index if not exists downloads_status_idx on public.downloads(status);

-- RLS using custom session variable (set by middleware/API on each request)
alter table public.downloads enable row level security;

drop policy if exists downloads_select_own on public.downloads;
drop policy if exists downloads_insert_own on public.downloads;
drop policy if exists downloads_update_own on public.downloads;
drop policy if exists downloads_delete_own on public.downloads;

create policy downloads_select_own on public.downloads
  for select using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy downloads_insert_own on public.downloads
  for insert with check (user_id = current_setting('app.current_user_id', true)::uuid);
create policy downloads_update_own on public.downloads
  for update using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy downloads_delete_own on public.downloads
  for delete using (user_id = current_setting('app.current_user_id', true)::uuid);

drop trigger if exists downloads_updated_at on public.downloads;
create trigger downloads_updated_at before update on public.downloads
  for each row execute procedure public.set_updated_at();
