-- Add 'anime' content type
alter table public.content
  drop constraint if exists content_type_check;

alter table public.content
  add constraint content_type_check
  check (type in ('movie', 'series', 'anime'));

-- Index for anime browsing
create index content_type_anime_idx on public.content(type) where type = 'anime';
