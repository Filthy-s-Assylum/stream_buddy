-- Watch progress for resume + "Continue Watching" (NETFLY-style return loop).
-- One row per user/content; position is in seconds.

create table if not exists public.watch_progress (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  content_id uuid references public.content(id) on delete cascade not null,
  position_seconds integer not null default 0 check (position_seconds >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, content_id)
);

create index if not exists watch_progress_user_idx on public.watch_progress(user_id);
create index if not exists watch_progress_content_idx on public.watch_progress(content_id);
create index if not exists watch_progress_continue_idx
  on public.watch_progress(user_id, updated_at desc)
  where completed = false;

-- Keep updated_at fresh using the helper from migration 001.
drop trigger if exists watch_progress_updated_at on public.watch_progress;
create trigger watch_progress_updated_at before update on public.watch_progress
  for each row execute procedure public.set_updated_at();

-- RLS: only the owning user can read/write their progress.
alter table public.watch_progress enable row level security;

drop policy if exists watch_progress_select_own on public.watch_progress;
drop policy if exists watch_progress_insert_own on public.watch_progress;
drop policy if exists watch_progress_update_own on public.watch_progress;
drop policy if exists watch_progress_delete_own on public.watch_progress;

create policy watch_progress_select_own on public.watch_progress
  for select using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy watch_progress_insert_own on public.watch_progress
  for insert with check (user_id = current_setting('app.current_user_id', true)::uuid);
create policy watch_progress_update_own on public.watch_progress
  for update using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy watch_progress_delete_own on public.watch_progress
  for delete using (user_id = current_setting('app.current_user_id', true)::uuid);
