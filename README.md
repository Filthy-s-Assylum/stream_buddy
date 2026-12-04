# FlameTV + Stream Buddy

One streaming product: **FlameTV is built into the Stream Buddy Android app**,
with the FlameTV web server and worker living in the same repository.

```
apps/
  android/   Stream Buddy — the installable streaming app
             (Kotlin, Compose, Media3, libtorrent4j, FlameTV web surface)
  web/       FlameTV — Next.js server rendered inside the app's FlameTV tab
  worker/    FlameTV — FastAPI ingestion and AI worker
docs/        Shared and FlameTV documentation
migrations/  Plain PostgreSQL migrations
```

## How the single app fits together

The Android app is the one users install. It keeps its native library, player,
offline downloads, BitTorrent streaming and VPN gate, and adds a **FlameTV**
tab that presents the FlameTV catalogue, search, watchlist, login and web
player inside the app. Login cookies persist between launches.

FlameTV is server-rendered (Next.js + Postgres), so it is delivered from a
reachable web server rather than duplicated as static Android assets:

1. Run/deploy `apps/web` (and `apps/worker` for ingestion/AI jobs).
2. Point the Android app at it with `FLAMETV_URL` at build time or the
   **Settings → FlameTV URL** field at runtime.
3. Open the **FlameTV** tab. The app handles back navigation, reloads, login
   cookies and HTML5 fullscreen video.

Example local setup:

```bash
# Terminal 1: FlameTV web server
cd apps/web
npm install
cp .env.example .env.local   # fill in Postgres/JWT values
npm run dev

# Terminal 2: Android app, pointing at the server
cd apps/android
# Emulator -> host machine:
echo "FLAMETV_URL=http://10.0.2.2:3000" >> .env
# Or a phone running the web server in Termux:
# echo "FLAMETV_URL=http://127.0.0.1:3000" >> .env
./gradlew testDebugUnitTest
./gradlew :app:stageDebugApk    # copies the APK to apps/android/dist/
```

The URL can also be changed after installation in Settings, so a release build
does not need to embed a deployment address.

### Stream Buddy (`apps/android`)

An Android privacy-aware media library, cache-first player, offline downloader,
BitTorrent streamer, and FlameTV client. It keeps user-attached sources
encrypted in Room, routes traffic through an app-level VPN gate, and plays or
caches content with Media3.

Requirements: JDK 17, Android SDK Platform 35 + Build-Tools 35. Put
`sdk.dir=/path/to/Android/Sdk` in `apps/android/local.properties` (or set
`ANDROID_HOME`). See [`apps/android/README.md`](apps/android/README.md) for the
full architecture, limitations, and CI notes.

### FlameTV web (`apps/web`)

FlameTV's Next.js application: catalogue, search, watchlist, downloads, auth,
and the multi-source playback UI backed by plain PostgreSQL.

```bash
cd apps/web
npm install
cp .env.example .env.local   # fill in DATABASE_URL / JWT_SECRET
npm run migrate              # applies migrations/ to DATABASE_URL
npm run verify:sources       # HEAD-check every seeded source
npm run dev
```

The catalogue is preloaded by `migrations/008_library_sources.sql` with
public-domain and Creative Commons titles, descriptions, posters, HTTP(S), HLS
and magnet sources. Playback downloads run on the same device as the app.

### FlameTV worker (`apps/worker`)

FastAPI service for ingestion and AI jobs (embeddings, summaries, captions).
It talks to the same PostgreSQL database with psycopg.

```bash
cd apps/worker
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env         # fill in DATABASE_URL / OpenAI values
uvicorn main:app --reload
```

Database schema lives in [`migrations/`](migrations/); apply migrations in
order. FlameTV product notes are in [`docs/`](docs/).

## CI

- `.github/workflows/android.yml` — unit tests, lint, instrumentation-test
  compilation, debug/release builds for `apps/android`.
- `.github/workflows/android-debug.yml` — debug APK artifact.
- `.github/workflows/android-release.yml` — signed release APK on `v*` tags.

Android workflow steps run with `apps/android` as their working directory.
