-- Downloads for offline playback
create table public.downloads (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) not null,
  content_id uuid references public.content not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  downloaded_at timestamptz,
  file_path text,
  file_size_bytes bigint,
  created_at timestamptz not null default now(),
  unique (user_id, content_id)
);

create index downloads_user_idx on public.downloads(user_id);
create index downloads_status_idx on public.downloads(status);

-- RLS using custom session variable (set by middleware/API on each request)
alter table public.downloads enable row level security;

create policy downloads_select_own on public.downloads
  for select using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy downloads_insert_own on public.downloads
  for insert with check (user_id = current_setting('app.current_user_id', true)::uuid);
create policy downloads_update_own on public.downloads
  for update using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy downloads_delete_own on public.downloads
  for delete using (user_id = current_setting('app.current_user_id', true)::uuid);
