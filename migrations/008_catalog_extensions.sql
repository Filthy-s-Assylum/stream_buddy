-- Catalog extensions inspired by NETFLY scan:
-- poster/backdrop/logo, richer metadata, collections, and kids content type.

alter table public.content
  add column if not exists poster text,
  add column if not exists backdrop text,
  add column if not exists logo text,
  add column if not exists audio_tracks jsonb not null default '[]'::jsonb,
  add column if not exists subtitle_tracks jsonb not null default '[]'::jsonb,
  add column if not exists certificate text,
  add column if not exists region text,
  add column if not exists runtime_seconds integer,
  add column if not exists network text,
  add column if not exists featured boolean not null default false;

-- Allow kids as a first-class type while keeping existing values valid.
alter table public.content drop constraint if exists content_type_check;
alter table public.content
  add constraint content_type_check
  check (type in ('movie', 'series', 'anime', 'kids'));

create index if not exists content_featured_idx on public.content(featured) where is_removed = false;
create index if not exists content_network_idx on public.content(network) where network is not null;
create index if not exists content_region_idx on public.content(region) where region is not null;

-- Editorial/server-driven collections (NETFLY api_collection/list shape).
create table if not exists public.collections (
  id uuid default gen_random_uuid() primary key,
  slug text not null unique,
  title text not null,
  subtitle text,
  tab text not null default 'home' check (tab in ('home', 'movie', 'series', 'anime', 'kids')),
  sort_order integer not null default 0,
  more_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.collection_items (
  id uuid default gen_random_uuid() primary key,
  collection_id uuid references public.collections(id) on delete cascade not null,
  content_id uuid references public.content(id) on delete cascade not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (collection_id, content_id)
);

create index if not exists collections_tab_idx on public.collections(tab, sort_order) where is_active = true;
create index if not exists collection_items_collection_idx on public.collection_items(collection_id, sort_order);

drop trigger if exists collections_updated_at on public.collections;
create trigger collections_updated_at before update on public.collections
  for each row execute procedure public.set_updated_at();

alter table public.collections enable row level security;
alter table public.collection_items enable row level security;

drop policy if exists collections_select_public on public.collections;
drop policy if exists collection_items_select_public on public.collection_items;
drop policy if exists collections_admin_write on public.collections;
drop policy if exists collection_items_admin_write on public.collection_items;

create policy collections_select_public on public.collections
  for select using (is_active = true);
create policy collection_items_select_public on public.collection_items
  for select using (
    exists (
      select 1 from public.collections c
      where c.id = collection_id and c.is_active = true
    )
  );

create policy collections_admin_write on public.collections
  for all using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  ) with check (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );

create policy collection_items_admin_write on public.collection_items
  for all using (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  ) with check (
    current_setting('app.current_user_id', true)::uuid in (
      select id from public.profiles where role = 'admin'
    )
  );

-- Update semantic search function to include new columns.
-- The return type changes, so the old function must be dropped first.
drop function if exists public.semantic_search_content(vector, integer);
create or replace function public.semantic_search_content(
  query_embedding vector(1536),
  match_count int default 20
)
returns table (
  id uuid,
  source_hash text,
  title text,
  description text,
  type text,
  license text,
  source_url text,
  poster text,
  backdrop text,
  logo text,
  attribution text,
  duration_minutes integer,
  rating text,
  year integer,
  genres text[],
  tags text[],
  mood text[],
  magnet_url text,
  hls_url text,
  stream_url text,
  caption_url text,
  caption_languages text[],
  is_reported boolean,
  is_removed boolean,
  created_at timestamptz,
  updated_at timestamptz,
  similarity float
)
language sql
as $$
  select
    c.id, c.source_hash, c.title, c.description, c.type, c.license, c.source_url,
    c.poster, c.backdrop, c.logo,
    c.attribution, c.duration_minutes, c.rating, c.year, c.genres, c.tags, c.mood,
    c.magnet_url, c.hls_url, c.stream_url, c.caption_url, c.caption_languages,
    c.is_reported, c.is_removed, c.created_at, c.updated_at,
    (1 - (c.embedding <=> query_embedding)) as similarity
  from public.content c
  where c.is_removed = false
    and c.embedding is not null
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
