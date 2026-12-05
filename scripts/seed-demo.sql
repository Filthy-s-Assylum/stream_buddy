-- Development seed for FlameTv.
-- Loads a handful of Creative Commons Blender open movies, two editorial
-- rails, and one test live channel. Safe to re-run (ON CONFLICT updates).
--
--   psql "$DATABASE_URL" -f scripts/seed-demo.sql
--
-- Do not load this into a production catalog.

insert into public.content
  (id, source_hash, title, description, type, license, source_url, attribution,
   duration_minutes, rating, year, genres, tags, mood, hls_url, poster, backdrop,
   featured, network, region)
values
  ('11111111-1111-1111-1111-111111111111', 'seed:bigbuckbunny', 'Big Buck Bunny',
   'A large rabbit takes revenge on three bullying rodents.', 'movie', 'CC BY 3.0',
   'https://peach.blender.org/', 'Blender Foundation', 10, 'G', 2008,
   array['Animation','Comedy'], array['family','classic'], array['fun'],
   'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
   'https://peach.blender.org/wp-content/uploads/title_anouncement.jpg',
   'https://peach.blender.org/wp-content/uploads/bbb-splash.png', true, 'Blender', 'US'),
  ('22222222-2222-2222-2222-222222222222', 'seed:tearssteel', 'Tears of Steel',
   'In a futuristic Amsterdam, a group of warriors tries to save the world.', 'movie', 'CC BY 3.0',
   'https://mango.blender.org/', 'Blender Foundation', 12, 'PG-13', 2012,
   array['Sci-Fi'], array['sci-fi','short'], array['epic'],
   'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
   'https://mango.blender.org/wp-content/uploads/2013/05/01_thom_celia_bridge.jpg',
   'https://mango.blender.org/wp-content/uploads/2013/05/02_tom.jpg', true, 'Blender', 'NL'),
  ('33333333-3333-3333-3333-333333333333', 'seed:sintel', 'Sintel',
   'A lonely young woman travels the world searching for her lost dragon.', 'movie', 'CC BY 3.0',
   'https://durian.blender.org/', 'Blender Foundation', 15, 'PG', 2010,
   array['Fantasy','Animation'], array['fantasy','short'], array['emotional'],
   'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
   'https://durian.blender.org/wp-content/uploads/2010/06/sintel_poster.jpg',
   'https://durian.blender.org/wp-content/uploads/2010/06/sintel_still.jpg', false, 'Blender', 'NL'),
  ('44444444-4444-4444-4444-444444444444', 'seed:cosmos', 'Cosmos Laundromat',
   'A suicidal sheep is offered a new life on a strange island.', 'movie', 'CC BY 3.0',
   'https://gooseberry.blender.org/', 'Blender Foundation', 12, 'PG', 2015,
   array['Animation','Comedy'], array['surreal','short'], array['weird'],
   'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
   'https://gooseberry.blender.org/wp-content/uploads/2015/06/cosmos-poster.jpg',
   'https://gooseberry.blender.org/wp-content/uploads/2015/06/cosmos-still.jpg', false, 'Blender', 'NL')
on conflict (source_hash) do update set
  title = excluded.title,
  description = excluded.description,
  hls_url = excluded.hls_url,
  poster = excluded.poster,
  backdrop = excluded.backdrop,
  updated_at = now();

insert into public.collections (id, slug, title, subtitle, tab, sort_order, more_path)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'featured', 'Featured', 'Hand-picked open movies', 'home', 1, '/movies'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'blender', 'Blender Open Movies', 'Free and licensed', 'home', 2, '/movies')
on conflict (slug) do update set
  title = excluded.title,
  subtitle = excluded.subtitle,
  tab = excluded.tab,
  sort_order = excluded.sort_order,
  more_path = excluded.more_path,
  is_active = true,
  updated_at = now();

insert into public.collection_items (collection_id, content_id, sort_order)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 1),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 2),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 1),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 2)
on conflict (collection_id, content_id) do update set sort_order = excluded.sort_order;

insert into public.live_channels (slug, name, logo, stream_url, group_title, sort_order, is_active)
values ('demo', 'Demo Live', '', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', 'general', 1, true)
on conflict (slug) do update set
  name = excluded.name,
  stream_url = excluded.stream_url,
  group_title = excluded.group_title,
  sort_order = excluded.sort_order,
  is_active = true;
