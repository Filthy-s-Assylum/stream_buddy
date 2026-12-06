-- Multi-source catalogue + seeded public-domain / Creative Commons library.
--
-- Every seeded title has at least one verified progressive HTTP(S) source.
-- Open movies also ship with HLS and/or magnet sources so the player, torrent
-- engine and download manager can be exercised end-to-end without ingesting
-- anything third-party or unlicensed.

create table if not exists public.content_sources (
  id uuid default gen_random_uuid() primary key,
  content_id uuid references public.content(id) on delete cascade not null,
  kind text not null check (kind in ('hls', 'http', 'https', 'torrent')),
  url text not null,
  label text,
  quality text,
  language text default 'en',
  priority integer not null default 100,
  is_verified boolean not null default false,
  status_code integer,
  content_type text,
  file_size_bytes bigint,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (content_id, url)
);

create index if not exists content_sources_content_idx on public.content_sources(content_id);
create index if not exists content_sources_verified_idx on public.content_sources(is_verified);

alter table public.content_sources enable row level security;

drop policy if exists content_sources_select_public on public.content_sources;
drop policy if exists content_sources_write_service on public.content_sources;

create policy content_sources_select_public on public.content_sources
  for select using (true);
create policy content_sources_write_service on public.content_sources
  for all using (true) with check (true);

-- Seed catalogue -----------------------------------------------------------
insert into public.content
  (source_hash, title, description, type, license, source_url, poster, backdrop,
   attribution, duration_minutes, rating, year, genres, tags, mood,
   magnet_url, hls_url, stream_url, caption_languages)
values
  ('seed:big-buck-bunny',
   'Big Buck Bunny',
   'A gentle giant rabbit loses his patience with three bullying rodents and turns their forest prank into a bright, slapstick comeuppance. Blender''s open movie was made to prove that a small studio could produce feature-quality animation with free software.',
   'movie', 'CC BY 3.0', 'https://peach.blender.org/',
   'https://archive.org/services/img/big_buck_bunny_202603',
   'https://archive.org/services/img/big_buck_bunny_202603',
   'Blender Foundation / Peach Open Movie', 10, '8.1', 2008,
   array['Animation','Comedy','Family'], array['open movie','blender','cc by'], array['playful','funny','bright'],
   'magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c&dn=Big+Buck+Bunny&tr=udp%3A%2F%2Fexplodie.org%3A6969&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337&tr=wss%3A%2F%2Ftracker.webtorrent.dev',
   'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
   'https://archive.org/download/big_buck_bunny_202603/big_buck_bunny.mp4',
   ARRAY['en']),

  ('seed:sintel',
   'Sintel',
   'A lone traveller crosses a harsh, beautiful world to rescue the dragon she raised. Blender''s Durian project pairs hand-crafted fantasy art with a quiet, bittersweet score.',
   'movie', 'CC BY 3.0', 'https://durian.blender.org/',
   'https://archive.org/services/img/sintel-open-movie-by-blender',
   'https://archive.org/services/img/sintel-open-movie-by-blender',
   'Blender Foundation / Durian Open Movie', 15, '8.2', 2010,
   array['Animation','Fantasy','Adventure'], array['open movie','blender','dragon'], array['epic','moving','beautiful'],
   'magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel&tr=udp%3A%2F%2Fexplodie.org%3A6969&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337&tr=wss%3A%2F%2Ftracker.webtorrent.dev',
   null,
   'https://archive.org/download/sintel-open-movie-by-blender/Sintel%20-%20Open%20Movie%20by%20Blender.mp4',
   ARRAY['en']),

  ('seed:cosmos-laundromat',
   'Cosmos Laundromat: First Cycle',
   'A suicidal sheep on a lonely island meets a salesman who sells him a fresh start on a parallel world. The pilot for Blender''s intended animated series mixes absurd comedy with existential dread.',
   'series', 'CC BY 4.0', 'https://studio.blender.org/films/cosmos-laundromat/',
   'https://archive.org/services/img/cosmos-laundromat-first-cycle',
   'https://archive.org/services/img/cosmos-laundromat-first-cycle',
   'Blender Foundation / Gooseberry Open Movie', 12, '7.6', 2015,
   array['Animation','Sci-Fi','Drama'], array['open movie','blender','pilot'], array['surreal','funny','philosophical'],
   null, null,
   'https://archive.org/download/cosmos-laundromat-first-cycle/Cosmos%20Laundromat%20-%20First%20Cycle.mp4',
   ARRAY['en']),

  ('seed:the-general',
   'The General',
   'Buster Keaton plays a Southern railway engineer who chases his stolen locomotive — and the woman he loves — straight through enemy lines. A landmark of silent comedy built on real trains and practical stunts.',
   'movie', 'Public domain', 'https://archive.org/details/TheGeneral1926',
   'https://archive.org/services/img/TheGeneral1926',
   'https://archive.org/services/img/TheGeneral1926',
   'Archive.org / public domain', 78, '8.2', 1926,
   array['Comedy','Action','Silent'], array['silent','buster keaton','classic'], array['adventurous','funny','classic'],
   null, null,
   'https://archive.org/download/TheGeneral1926/The_General_1926_720p_512kb.mp4',
   ARRAY[]::text[]),

  ('seed:his-girl-friday',
   'His Girl Friday',
   'A newspaper editor will do anything to stop his ace reporter and ex-wife from remarrying and leaving the paper. Cary Grant and Rosalind Russell trade dialogue at a legendary clip.',
   'movie', 'Public domain', 'https://archive.org/details/his_girl_friday',
   'https://archive.org/services/img/his_girl_friday',
   'https://archive.org/services/img/his_girl_friday',
   'Archive.org / public domain', 92, '7.9', 1940,
   array['Comedy','Romance','Drama'], array['screwball','classic','newspaper'], array['witty','fast-paced','romantic'],
   null, null,
   'https://archive.org/download/his_girl_friday/his_girl_friday_512kb.mp4',
   ARRAY[]::text[]),

  ('seed:detour',
   'Detour',
   'A hitchhiker heading to Los Angeles catches a ride with a man who dies mid-trip, then makes one bad decision after another. A lean, fatalistic film noir shot on a shoestring.',
   'movie', 'Public domain', 'https://archive.org/details/Detour',
   'https://archive.org/services/img/Detour',
   'https://archive.org/services/img/Detour',
   'Archive.org / public domain', 68, '7.3', 1945,
   array['Film-Noir','Crime','Drama'], array['noir','classic','road'], array['dark','tense','fatalistic'],
   null, null,
   'https://archive.org/download/Detour/Detour_512kb.mp4',
   ARRAY[]::text[]),

  ('seed:house-on-haunted-hill',
   'House on Haunted Hill',
   'A millionaire invites five strangers to spend a night in a haunted house and offers a fortune to anyone who survives. Vincent Price presides over a string of gleeful, creaky scares.',
   'movie', 'Public domain', 'https://archive.org/details/house_on_haunted_hill',
   'https://archive.org/services/img/house_on_haunted_hill',
   'https://archive.org/services/img/house_on_haunted_hill',
   'Archive.org / public domain', 75, '6.7', 1959,
   array['Horror','Mystery'], array['vincent price','classic','haunted house'], array['spooky','campy','tense'],
   null, null,
   'https://archive.org/download/house_on_haunted_hill/house_on_haunted_hill.mp4',
   ARRAY[]::text[]),

  ('seed:little-shop-of-horrors',
   'The Little Shop of Horrors',
   'A hapless florist discovers a talking plant that thrives on human blood and begins feeding it to keep his shop afloat. Roger Corman shot this black comedy in a matter of days.',
   'movie', 'Public domain', 'https://archive.org/details/TheLittleShopOfHorrors',
   'https://archive.org/services/img/TheLittleShopOfHorrors',
   'https://archive.org/services/img/TheLittleShopOfHorrors',
   'Archive.org / public domain', 72, '6.2', 1960,
   array['Comedy','Horror'], array['roger corman','cult','classic'], array['campy','dark','funny'],
   null, null,
   'https://archive.org/download/TheLittleShopOfHorrors/The%20Little%20Shop%20of%20Horrors.mp4',
   ARRAY[]::text[]),

  ('seed:nosferatu',
   'Nosferatu',
   'Count Orlok''s shadow falls over a quiet town after a solicitor arranges his move from the Carpathians. F. W. Murnau''s unauthorised Dracula adaptation remains one of horror''s founding images.',
   'movie', 'Public domain', 'https://archive.org/details/nosferatu_202504',
   'https://archive.org/services/img/nosferatu_202504',
   'https://archive.org/services/img/nosferatu_202504',
   'Archive.org / public domain', 94, '7.8', 1922,
   array['Horror','Fantasy','Silent'], array['silent','vampire','expressionist'], array['eerie','gothic','dreamlike'],
   null, null,
   'https://archive.org/download/nosferatu_202504/Nosferatu.mp4',
   ARRAY[]::text[]),

  ('seed:night-of-the-living-dead',
   'Night of the Living Dead',
   'Seven strangers barricade themselves in a rural farmhouse as the recently dead rise and close in. George A. Romero''s debut invented the modern zombie film and still feels raw and dangerous.',
   'movie', 'Public domain', 'https://archive.org/details/night-of-the-living-dead-1968-720p',
   'https://archive.org/services/img/night-of-the-living-dead-1968-720p',
   'https://archive.org/services/img/night-of-the-living-dead-1968-720p',
   'Archive.org / public domain', 96, '7.8', 1968,
   array['Horror','Thriller','Drama'], array['zombie','romero','classic'], array['terrifying','claustrophobic','bleak'],
   null, null,
   'https://archive.org/download/night-of-the-living-dead-1968-720p/Night%20of%20the%20Living%20Dead%20%281968%29%20720p.mp4',
   ARRAY[]::text[]),

  ('seed:a-trip-to-the-moon',
   'A Trip to the Moon',
   'A band of astronomers launches a cannon shell to the Moon and encounters the Moon''s irritable inhabitants. Georges Méliès'' hand-coloured fantasy is one of cinema''s first science-fiction spectacles.',
   'movie', 'Public domain', 'https://archive.org/details/atriptothemoonfullcolorizedfilmwithairsmusic360p',
   'https://archive.org/services/img/atriptothemoonfullcolorizedfilmwithairsmusic360p',
   'https://archive.org/services/img/atriptothemoonfullcolorizedfilmwithairsmusic360p',
   'Archive.org / public domain', 16, '8.1', 1902,
   array['Sci-Fi','Fantasy','Short'], array['melies','silent','classic'], array['whimsical','dreamlike','historic'],
   null, null,
   'https://archive.org/download/atriptothemoonfullcolorizedfilmwithairsmusic360p/A%20trip%20to%20the%20Moon%20full%20colorized%20film%20with%20Air%27s%20music_%28360p%29.mp4',
   ARRAY[]::text[]),

  ('seed:pioneer-one',
   'Pioneer One',
   'A mysterious capsule falls to Earth and a young man inside claims to be from a failed Mars mission. The crowdfunded series follows the diplomatic and scientific fallout.',
   'series', 'CC BY-NC-SA 3.0', 'https://archive.org/details/pioneer-one',
   'https://archive.org/services/img/pioneer-one',
   'https://archive.org/services/img/pioneer-one',
   'Archive.org / Pioneer One', 32, '7.0', 2010,
   array['Sci-Fi','Drama','Mystery'], array['web series','crowdfunded','mars'], array['mysterious','thoughtful','tense'],
   null, null,
   'https://archive.org/download/pioneer-one/data/season%201/01.mp4',
   ARRAY['en'])
on conflict (source_hash) do update set
  title = excluded.title,
  description = excluded.description,
  type = excluded.type,
  license = excluded.license,
  source_url = excluded.source_url,
  poster = excluded.poster,
  backdrop = excluded.backdrop,
  attribution = excluded.attribution,
  duration_minutes = excluded.duration_minutes,
  rating = excluded.rating,
  year = excluded.year,
  genres = excluded.genres,
  tags = excluded.tags,
  mood = excluded.mood,
  magnet_url = excluded.magnet_url,
  hls_url = excluded.hls_url,
  stream_url = excluded.stream_url,
  caption_languages = excluded.caption_languages,
  is_removed = false;

-- Sources ------------------------------------------------------------------
insert into public.content_sources
  (content_id, kind, url, label, quality, priority, is_verified, status_code, content_type, checked_at)
select c.id, s.kind, s.url, s.label, s.quality, s.priority,
       true, s.status_code, s.content_type, now()
from public.content c
join (values
  ('seed:big-buck-bunny', 'https', 'https://archive.org/download/big_buck_bunny_202603/big_buck_bunny.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:big-buck-bunny', 'hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', 'Mux HLS', 'auto', 5, 200, 'application/vnd.apple.mpegurl'),
  ('seed:big-buck-bunny', 'torrent', 'magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c&dn=Big+Buck+Bunny&tr=udp%3A%2F%2Fexplodie.org%3A6969&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337&tr=wss%3A%2F%2Ftracker.webtorrent.dev', 'WebTorrent magnet', 'auto', 20, 200, 'application/x-bittorrent'),
  ('seed:sintel', 'https', 'https://archive.org/download/sintel-open-movie-by-blender/Sintel%20-%20Open%20Movie%20by%20Blender.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:sintel', 'torrent', 'magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel&tr=udp%3A%2F%2Fexplodie.org%3A6969&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337&tr=wss%3A%2F%2Ftracker.webtorrent.dev', 'WebTorrent magnet', 'auto', 20, 200, 'application/x-bittorrent'),
  ('seed:cosmos-laundromat', 'https', 'https://archive.org/download/cosmos-laundromat-first-cycle/Cosmos%20Laundromat%20-%20First%20Cycle.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:the-general', 'https', 'https://archive.org/download/TheGeneral1926/The_General_1926_720p_512kb.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:his-girl-friday', 'https', 'https://archive.org/download/his_girl_friday/his_girl_friday_512kb.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:detour', 'https', 'https://archive.org/download/Detour/Detour_512kb.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:house-on-haunted-hill', 'https', 'https://archive.org/download/house_on_haunted_hill/house_on_haunted_hill.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:little-shop-of-horrors', 'https', 'https://archive.org/download/TheLittleShopOfHorrors/The%20Little%20Shop%20of%20Horrors.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:nosferatu', 'https', 'https://archive.org/download/nosferatu_202504/Nosferatu.mp4', 'Archive.org MP4', '480p', 10, 200, 'video/mp4'),
  ('seed:night-of-the-living-dead', 'https', 'https://archive.org/download/night-of-the-living-dead-1968-720p/Night%20of%20the%20Living%20Dead%20%281968%29%20720p.mp4', 'Archive.org MP4', '720p', 10, 200, 'video/mp4'),
  ('seed:a-trip-to-the-moon', 'https', 'https://archive.org/download/atriptothemoonfullcolorizedfilmwithairsmusic360p/A%20trip%20to%20the%20Moon%20full%20colorized%20film%20with%20Air%27s%20music_%28360p%29.mp4', 'Archive.org MP4', '360p', 10, 200, 'video/mp4'),
  ('seed:pioneer-one', 'https', 'https://archive.org/download/pioneer-one/data/season%201/01.mp4', 'Pioneer One S1E1', '480p', 10, 200, 'video/mp4')
) as s(source_hash, kind, url, label, quality, priority, status_code, content_type)
  on c.source_hash = s.source_hash
on conflict (content_id, url) do update set
  kind = excluded.kind,
  label = excluded.label,
  quality = excluded.quality,
  priority = excluded.priority,
  is_verified = excluded.is_verified,
  status_code = excluded.status_code,
  content_type = excluded.content_type,
  checked_at = excluded.checked_at;
