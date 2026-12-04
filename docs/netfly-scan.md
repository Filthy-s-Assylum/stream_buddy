# NETFLY (org.drive_hunter) — static APK scan

Reference scan of the **NETFLY** app installed on this device, used as a
behavioural/UX benchmark for FlameTv. This is a **static** analysis of the
installed APK: no traffic was intercepted, no accounts were used, and no
catalogue data or streams were extracted.

## 1. Identity

| Field | Value |
| --- | --- |
| Launcher label | `NETFLY` |
| Application ID | `org.drive_hunter` |
| Code namespace | `xyz.netfly.app`, `xyz.netfly.*`, `xyz.stream.*` |
| Version | `3.0.6` (versionCode `15`) |
| minSdk / targetSdk | 24 / 28 |
| APK size | ~52 MB (single `base.apk`, arm64-v8a + armeabi-v7a) |
| Installer | sideloaded (not Play Store) |
| Backend domains | `netflyapp.com`, `www.netflyapp.com`, `refer.netflyapp.com`, `log.netflyapp.com` |
| CDN / telemetry | `coll.nzzef.com` (`/events/report`), `api.country.is` |

The package name (`org.drive_hunter`) has no relation to the product name or
code namespace. Treat that as a packaging/rebrand red flag, not as an
architecture pattern to copy.

## 2. Technical stack

- Native Android, Kotlin/Java (`classes.dex`, `classes2.dex`, `classes3.dex`).
- **IJKPlayer** media stack (`libijkplayer`, `libijkffmpeg`, `libijksdl`) —
  HLS/RTMP/MP4 playback with FFmpeg.
- Go native library (`libgojni.so`), custom security libs
  (`libsecurecheck.so`, `libnms.so`, `libpglarmor.so`).
- Firebase: Analytics, Crashlytics, Performance, Cloud Messaging.
- Ads/monetisation: Google AdMob + **TikTok/Pangle (ByteDance)** SDK.
- Room/SQLite-style local database (`xyz.stream.api.database.*`) with
  `iptv`, `live` and `record` tables.
- OkHttp + Glide.
- Assets-driven CMS: `assets/cms_config.json`, `cms_collections.json`,
  `cms_genre.json`, `cms_top.json`, plus an offline response cache in
  `assets/mobile/default_api_caches/` whose filenames are base64(d).
- Multi-form-factor: phone (`xyz.netfly.mobile.*`), tablet, Android TV
  (`LEANBACK_LAUNCHER`, `MainTvActivity`, `LiveActivity`, D-pad-specific
  activities), plus Chromecast/AirPlay guidance screens.

## 3. Manifest / permissions

Notable permissions:

| Permission | Why it is there | Risk |
| --- | --- | --- |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` | streaming, LAN discovery / IPTV multicast | normal for IPTV |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK` | background playback + downloads | expected |
| `REQUEST_INSTALL_PACKAGES` | can prompt APK installs | **high** — self-update / side-load vector |
| `MANAGE_EXTERNAL_STORAGE`, `READ/WRITE_EXTERNAL_STORAGE` | downloads + local media | broad |
| `CAMERA` | QR login / scan | expected for TV pairing |
| `READ/WRITE_CALENDAR` | reminders for sports/live events | not needed for VOD |
| `EXECUTE_COMMANDS`, `READ/WRITE_DEVICE_CONFIG` | privileged commands | **high**, unusual |
| `AD_ID`, `ACCESS_ADSERVICES_*` | ad attribution | expected given ad SDKs |
| `POST_NOTIFICATIONS`, `RECEIVE` (FCM) | push notifications | expected |

Components of interest:

- `SplashActivity`, `StandardLauncherSplashActivity`, `PremiumLauncher`
  (launcher aliases, likely for A/B or subscription gating).
- `LauncherRecoveryReceiver` + `PlayerRecoverySplashActivity` — self-healing
  launcher/player flow (restores the launcher alias after updates).
- `DownloadService` (foreground download service).
- `MobileMusicService` (background audio).
- `MyFirebaseMessagingService`.
- Activities covering auth/login, profiles, home, movies, series, kids,
  live/IPTV, sports, music, downloads, notifications, search, person/cast,
  settings, parental lock, subscription, referral, wallet, logs.
- Deep links via `VIEW` intents with `http`/`https`.

## 4. Information architecture (what the user sees)

### Mobile

Bottom/section navigation effectively:

1. **Home** — hero + curated rails; tabs for Home / Movies / Series / Kids.
2. **Live / IPTV** — channel categories, channel list, EPG, favourites.
3. **Sports** — leagues, matches, league sorting.
4. **Library / Catalogue** — movies, series, kids, genres, year/region/sort.
5. **Search** — titles, people/actors, live channels.
6. **Downloads** — offline queue + item detail.
7. **Profile** — accounts/profiles, preferred audio/subtitles, parental lock,
   notifications, subscription/renewal, referral, wallet, settings.
8. **Notifications**.

### TV / Leanback

- Dedicated TV home (`MainTvActivity`), TV search, TV live, tablet live.
- D-pad first navigation, large focus states, banner/hero layout.

## 5. Feature matrix

| Area | NETFLY behaviour |
| --- | --- |
| Home rails | Server-driven collections with `title`, `more`, ordered `video[]`; paginated by tab (`home`, `movie`, `series`, `kids`). |
| Catalogue | Filter by type, genre, year, region, sort (`release_date`, `updated_at`, `vote_average`). |
| Titles | Poster + backdrop, title, description, cert, region, runtime, rating, genres/tags, audios, subtitles, cast/credits. |
| Series | Seasons/episodes (`/episodes/list`, `/episodes/detail`), next-episode resume. |
| Live TV | Channel categories, channel list, EPG (`/channel/list`, `/channels/list`, `/channels/epgs`), local cache. |
| Sports | Leagues and matches with dedicated sort screen. |
| Player | Multi-source, audio tracks, subtitles, quality/data saver, PiP, fullscreen, resume. |
| Downloads | Foreground service, queue, item page, file size/status. |
| Search | Titles, people, live channels. |
| Accounts | Device login, QR TV login, profiles/roles, parental lock. |
| Monetisation | Subscription/renewal, wallet, referrals, scratch cards, AdMob + Pangle. |
| Notifications | FCM push + in-app notification centre. |

## 6. Backend / API contract (from cached responses and route strings)

Cache filenames are base64-encoded request paths. Decoded examples:

```
api_collection/list?page=1&page_size=3&tab=home
api_collection/list?page=1&page_size=3&tab=movie
api_collection/list?page=1&page_size=3&tab=series
api_collection/list?page=1&page_size=3&tab=kids
api_video/random?size=3
api_video/random?size=3&source_type=2
api_video/random?size=3&source_type=3
api_video/random?certificate=...&size=3
api_video/tags?source_type=2
api_video/tags?source_type=3
```

Additional route strings found in the DEX:

```
/auth/login            /device/login
/categories/list       /episodes/list        /episodes/detail
/channel/list          /channels/list        /channels/epgs
/football/leagues      /football/leagues/matchs
/history/detail        /events/report
```

Entity classes: `VideoEntity`, `SeriesEntity`, `LiveEpgEntity`, `MatchEntity`,
`LeagueEntity`, `CategoryEntity`, `TagsEntity`, `CreditsEntity`,
`WalletEntity`, `RenewalEntity`, `ScratchEntity`, `SessionEntity`,
`RoleEntity`, `LoginEntity`, `PageInfo`, `CatalogPage`.

`source_type` observed: `2` = movie, `3` = series.

Collection response shape:

```json
{
  "count": 6,
  "page": 1,
  "page_size": 3,
  "list": [
    {
      "id": "...",
      "title": "Top Picks",
      "more": "/library?source_type=2",
      "video": [
        {
          "id": 383,
          "source_type": 3,
          "title": "Example",
          "video_pic": "https://image.tmdb.org/...",
          "vote_average": "8.40",
          "updated_at": 1708676623
        }
      ]
    }
  ]
}
```

Video object fields include: `id`, `source_type`, `title`, `description`,
`video_pic`, `backdrop_path`, `wide_backdrop_path`, `logo`, `certificate`,
`region`, `release_date`, `runtime`, `vote_average`, `audios`, `subtitles`,
`tags`, `credits`, `status`, `updated_at`.

This is the shape FlameTv should converge on: **collections of shallow video
cards** for rails, **full video detail** on demand, **episodes** as a child
resource, **channels + EPG** as separate resources.

## 7. UX patterns worth adopting

| Pattern | Why it works | FlameTv today |
| --- | --- | --- |
| Tabs: Home / Movies / Series / Kids | Matches how people choose content before browsing | single home + separate anime page |
| Server-driven collections | Editorial rails without app releases | four rows that reuse the same 10 items |
| “See more” on each rail | Cheap drill-down into a filtered catalogue | button is a no-op |
| Catalogue filters (genre, year, sort) | Turns a rail into a real library | none |
| Continue Watching | Primary return loop for a streaming app | none |
| Search covers titles + people + live | One search box for everything | title/description only |
| Detail page with cast, audio, subtitles, similar | Reduces dead ends | basic metadata + player |
| Downloads as a first-class section | Offline is a retention feature | page exists but not in nav |
| Profile: audio/subtitle defaults, parental lock | Personalisation + family safety | role/admin only |
| Multi-form-factor layout | Phone, tablet, TV | responsive web only |

## 8. Security / privacy red flags (do not copy)

- Sideloaded app with an unrelated application ID and rebranded namespace.
- `REQUEST_INSTALL_PACKAGES` + self-update/recovery receivers.
- `EXECUTE_COMMANDS` and `WRITE_DEVICE_CONFIG` permissions.
- Broad storage access (`MANAGE_EXTERNAL_STORAGE`).
- Calendar read/write unrelated to core playback.
- Two ad networks, referral/wallet/scratch-card flows, and event reporting
  to a separate CDN domain.
- Obfuscated asset blobs (`assets/dic`, `assets/points`).
- 50 MB APK with native security/armour libraries and anti-tamper modules.

FlameTv should keep its current stance: metadata + licensed sources,
attribution/licence per item, DMCA/takedown flow, and no self-update or
privileged device access.

## 9. FlameTv gap analysis and phased plan

### Phase 1 — catalogue shell (implemented in this change)

- NetFly-style top-level navigation: Home, Movies, Series, Anime, My List,
  Downloads, Search, Profile, with a mobile bottom bar.
- Real catalogue pages for movies / series / anime with genre, year and sort
  filters, built from the existing `content` table (no schema migration).
- Home rails driven by distinct queries: Continue Watching, Trending, New
  Releases, Movies, Series, Anime, Top Rated.
- Working “See more” links from every rail.
- Detail page: awaited route params (Next 16), similar titles by shared genre,
  watchlist toggle, progress tracking hook.
- `watch_progress` migration + `/api/progress` endpoint so Continue Watching
  and resume work once the migration is applied.

### Phase 2 — editorial collections

- `collections` + `collection_items` tables and an admin/worker API.
- Home reads collections by tab (`home`, `movie`, `series`, `kids`) exactly
  like `api_collection/list`.
- Seed collections from genre/type queries while editorial data is absent.

### Phase 3 — series and live

- `episodes` (season, episode, title, runtime, sources, captions).
- `channels` + `epg_entries` + IPTV source lists.
- Sports as leagues/matches (optional vertical).
- Player: next-episode autoplay and resume.

### Phase 4 — accounts and personalisation

- Multiple profiles per account, kids profile, parental PIN.
- Preferred audio/subtitle languages at profile level.
- Notifications centre and push.
- Recommendations from `embedding` / watch history.

### Phase 5 — TV / leanback

- D-pad focus model, 10-foot UI, TV-specific home/search/live routes.
- Keep the web player and downloads service as the shared core.

## 10. Reproduction

```bash
pm path org.drive_hunter          # -> /data/app/.../base.apk
cp "$(pm path org.drive_hunter | sed 's/package://')" /tmp/opencode/netfly.apk
aapt dump badging /tmp/opencode/netfly.apk
unzip -l /tmp/opencode/netfly.apk
unzip -p /tmp/opencode/netfly.apk assets/cms_config.json
# decode cache filenames:
for f in assets/mobile/default_api_caches/*.json; do
  basename "$f" .json | base64 -d; echo
done
```

Static analysis only. Do not reuse NETFLY's catalogue, streams, keys, or
account/referral flows.
