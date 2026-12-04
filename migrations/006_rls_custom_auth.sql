-- Migrate RLS from Supabase auth.uid() to custom app.current_user_id variable
-- (required after removing Supabase Auth in favor of custom JWT + pg)

alter table public.profiles
  drop policy if exists profiles_select_own;
alter table public.profiles
  drop policy if exists profiles_select_admin;
alter table public.profiles
  drop policy if exists profiles_update_own;

create policy profiles_select_own on public.profiles
  for select using (id = current_setting('app.current_user_id', true)::uuid);
create policy profiles_select_admin on public.profiles
  for select using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );
create policy profiles_update_own on public.profiles
  for update using (id = current_setting('app.current_user_id', true)::uuid);

alter table public.content
  drop policy if exists content_select_public;
alter table public.content
  drop policy if exists content_select_admin;
alter table public.content
  drop policy if exists content_insert_service;
alter table public.content
  drop policy if exists content_update_admin;

-- Content is publicly readable when not removed
create policy content_select_public on public.content
  for select using (not is_removed);
create policy content_select_admin on public.content
  for select using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );
create policy content_insert_service on public.content
  for insert with check (true);
create policy content_update_admin on public.content
  for update using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );

alter table public.watchlist
  drop policy if exists watchlist_select_own;
alter table public.watchlist
  drop policy if exists watchlist_insert_own;
alter table public.watchlist
  drop policy if exists watchlist_delete_own;

create policy watchlist_select_own on public.watchlist
  for select using (user_id = current_setting('app.current_user_id', true)::uuid);
create policy watchlist_insert_own on public.watchlist
  for insert with check (user_id = current_setting('app.current_user_id', true)::uuid);
create policy watchlist_delete_own on public.watchlist
  for delete using (user_id = current_setting('app.current_user_id', true)::uuid);

alter table public.reports
  drop policy if exists reports_insert_own;
alter table public.reports
  drop policy if exists reports_select_admin;
alter table public.reports
  drop policy if exists reports_update_admin;

create policy reports_insert_own on public.reports
  for insert with check (reporter_id = current_setting('app.current_user_id', true)::uuid);
create policy reports_select_admin on public.reports
  for select using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );
create policy reports_update_admin on public.reports
  for update using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );

alter table public.takedowns
  drop policy if exists takedowns_insert_own;
alter table public.takedowns
  drop policy if exists takedowns_select_admin;
alter table public.takedowns
  drop policy if exists takedowns_update_admin;

create policy takedowns_insert_own on public.takedowns
  for insert with check (true);
create policy takedowns_select_admin on public.takedowns
  for select using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );
create policy takedowns_update_admin on public.takedowns
  for update using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );
