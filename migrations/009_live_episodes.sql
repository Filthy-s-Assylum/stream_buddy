-- Series episodes + live IPTV/EPG, modelled on NETFLY's /episodes and /channels APIs.

create table if not exists public.episodes (
  id uuid default gen_random_uuid() primary key,
  content_id uuid references public.content(id) on delete cascade not null,
  season integer not null default 1,
  episode integer not null default 1,
  title text not null,
  description text,
  still_url text,
  runtime_seconds integer,
  hls_url text,
  stream_url text,
  magnet_url text,
  caption_url text,
  caption_languages text[] default '{}',
  air_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (content_id, season, episode)
);
create index if not exists episodes_content_idx on public.episodes(content_id, season, episode);

alter table public.episodes enable row level security;
drop policy if exists episodes_select_public on public.episodes;
create policy episodes_select_public on public.episodes
  for select using (
    exists (select 1 from public.content c where c.id = content_id and not c.is_removed)
  );
drop policy if exists episodes_admin_write on public.episodes;
create policy episodes_admin_write on public.episodes
  for all using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  ) with check (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );

drop trigger if exists episodes_updated_at on public.episodes;
create trigger episodes_updated_at before update on public.episodes
  for each row execute procedure public.set_updated_at();

create table if not exists public.live_channels (
  id uuid default gen_random_uuid() primary key,
  slug text not null unique,
  name text not null,
  group_title text,
  logo text,
  epg_id text,
  stream_url text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists live_channels_group_idx on public.live_channels(group_title, sort_order);

create table if not exists public.epg_entries (
  id uuid default gen_random_uuid() primary key,
  channel_id uuid references public.live_channels(id) on delete cascade not null,
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (channel_id, starts_at)
);
create index if not exists epg_entries_window_idx on public.epg_entries(channel_id, starts_at, ends_at);

alter table public.live_channels enable row level security;
alter table public.epg_entries enable row level security;
drop policy if exists live_channels_select_public on public.live_channels;
drop policy if exists epg_entries_select_public on public.epg_entries;
create policy live_channels_select_public on public.live_channels for select using (is_active = true);
create policy epg_entries_select_public on public.epg_entries
  for select using (
    exists (select 1 from public.live_channels c where c.id = channel_id and c.is_active = true)
  );

drop policy if exists live_channels_admin_write on public.live_channels;
drop policy if exists epg_entries_admin_write on public.epg_entries;
create policy live_channels_admin_write on public.live_channels
  for all using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  ) with check (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );
create policy epg_entries_admin_write on public.epg_entries
  for all using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  ) with check (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );

drop trigger if exists live_channels_updated_at on public.live_channels;
create trigger live_channels_updated_at before update on public.live_channels
  for each row execute procedure public.set_updated_at();
