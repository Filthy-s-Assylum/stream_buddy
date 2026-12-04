# FlameTv — Vercel Deploy Steps

## Prerequisites
- PostgreSQL database reachable by the app (local, VPS, or managed) — Supabase is no longer used
- Vercel account
- (Optional) Python worker hosted separately (Render / Railway / Fly.io) — the worker is not deployed on Vercel
- (Optional) Proton VPN — if your Postgres host is only reachable through a VPN tunnel

## 1. PostgreSQL setup
1. Provision a plain PostgreSQL database (no Supabase and no pgvector required).
2. Run the migrations in order against your DB:
   - `migrations/001_initial.sql`
   - `migrations/002_anime_type.sql`
   - `migrations/003_semantic_search.sql`
   - `migrations/004_custom_auth.sql` (adds `password_hash` for custom JWT auth)
   - `migrations/005_downloads.sql` (offline downloads)
   - `migrations/006_rls_custom_auth.sql` (RLS keyed on `app.current_user_id`)
   - `migrations/007_watch_progress.sql` (resume position + Continue Watching)
   - `migrations/008_library_sources.sql` (preloaded library + verified multi-source links)
3. Create an admin user (role = `admin`) in `profiles` so the admin queue works.

## 2. Next.js app on Vercel
```bash
cd apps/web
cp .env.example .env.local
# fill in DATABASE_URL, JWT_SECRET
vercel login
vercel
```
- In the Vercel project settings, add the same env vars under **Settings → Environment Variables** (Production, Preview, Development):
  - `DATABASE_URL` — Postgres connection string
  - `JWT_SECRET` — session signing secret (change in production)
  - `DATABASE_SSL` — set to `"true"` when connecting to a remote host via VPN
- Set the Build Command to `next build` and Output Directory to `.next`
- Enable the **Next.js** framework preset

## 3. VPN deployment (Proton VPN)
If your Postgres host is only reachable through a Proton VPN tunnel:

1. Connect to Proton VPN on the host running the app (Termux/Android, VPS, etc.).
2. Find the VPN-reachable address of your Postgres host — this may be:
   - The VPN virtual IP assigned to the DB host (e.g. `10.64.x.x`)
   - A private hostname resolvable only through the tunnel
3. Set `DATABASE_URL` to that address:
   ```
   DATABASE_URL=postgresql://postgres:password@10.64.0.5:5432/postgres
   ```
4. If the remote host requires SSL, set `DATABASE_SSL=true`.
5. Ensure PostgreSQL `pg_hba.conf` allows connections from the VPN subnet.

The connection pool is VPN-resilient:
- `connectionTimeoutMillis` is raised to 15s for tunnel latency
- Pool errors are logged as warnings, not fatal
- All query helpers degrade gracefully (return empty results) when the tunnel drops, so the app renders empty states instead of crashing

## 4. PWA / TWA (Android)
- `public/manifest.json` and `next.config.ts` already configure the PWA manifest + service worker allowed header
- Generate `public/icon-192.png` and `public/icon-512.png`
- Add a `public/sw.js` service worker for offline cache (shell-first strategy)
- Wrap the production URL in a Trusted Web Activity (TWA) using [bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) or PWABuilder:
  ```bash
  npx @bubblewrap/cli init --manifest https://your-app.vercel.app/manifest.json
  npx @bubblewrap/cli build
  ```
  Produces an Android `.aab` / `.apk` for the Play Store.

## 5. Python worker (host outside Vercel)
```bash
cd apps/worker
cp .env.example .env
pip install -r requirements.txt
# fill in DATABASE_URL, OPENAI_API_KEY
uvicorn main:app --host 0.0.0.0 --port 8000
```
Deploy to Render/Railway/Fly with these env vars. Call:
- `POST /ingest/crawl` with `{"domains":["..."]}` to ingest legally distributable content
- `POST /ai/embed` to generate pgvector embeddings
- `POST /ai/summarize` to generate LLM summaries/tags/mood

The worker connects to the same PostgreSQL database. If running behind Proton VPN, set `DATABASE_URL` to the VPN-reachable Postgres host.

## 6. Compliance pages (already built)
- `/dmca` — DMCA agent & repeat-infringer policy
- `/dmca/takedown` — takedown form (writes to `takedowns` table)
- `/terms` — Terms of Service
- `/privacy` — Privacy Policy

## 7. Row Level Security
RLS is enabled on all tables in `001_initial.sql`. Policies were migrated in `006_rls_custom_auth.sql` from Supabase `auth.uid()` to the custom `app.current_user_id` session variable. Users can only read/write their own `watchlist`, `profile`, and `downloads`. Content is publicly readable when `is_removed = false`; admins manage reports/takedowns.

The middleware sets `x-user-id`, `x-user-role`, and `x-user-email` headers from the JWT session cookie; API routes set `app.current_user_id` on each DB client before querying so RLS policies apply correctly.
