# Local PostgreSQL

FlameTv uses plain PostgreSQL now that Supabase has been removed. This page
describes the local instance used for development on this machine.

## What is installed

| Component | Version / location |
| --- | --- |
| PostgreSQL server | 18.6, `/usr/lib/postgresql/18/bin` |
| pgvector | 0.8.1 (`create extension vector`) |
| Data directory | `/var/lib/postgresql/18/main` |
| Socket | `/tmp/.s.PGSQL.5432` |
| TCP | `127.0.0.1:5432` |
| Auth | `trust` (local development only) |
| Log | `/var/log/postgresql/pg18.log` |

Connection string used by the app and worker:

```
postgresql://postgres:password@127.0.0.1:5432/postgres
```

`apps/web/.env.local` (gitignored) contains this value plus the local dev
secrets. Adjust `DATABASE_URL` if you use a different host/port.

## Commands

```bash
scripts/postgres-local.sh status
scripts/postgres-local.sh start
scripts/postgres-local.sh stop
scripts/postgres-local.sh init          # only needed if the cluster is missing
scripts/postgres-local.sh migrate       # applies migrations/*.sql in order
scripts/postgres-local.sh psql          # opens psql against DATABASE_URL
```

`DATABASE_URL`, `PGBIN`, `PGDATA`, `PGPORT` and `PGLOG` can be overridden with
environment variables.

Load the development catalog (Creative Commons Blender films, two rails and a
test live channel):

```bash
psql "postgresql://postgres:password@127.0.0.1:5432/postgres" \
  -f scripts/seed-demo.sql
```

## Schema notes

* `migrations/001_initial.sql` now creates a minimal `auth` schema
  (`auth.users` and `auth.uid()`) so the historical Supabase-era SQL runs on a
  bare PostgreSQL server. Migration `004_custom_auth.sql` then gives
  `profiles.id` a local default and drops the foreign keys that pointed at
  `auth.users`.
* Re-running the full migration set against an empty database succeeds.
  `migrations/006_rls_custom_auth.sql` uses `drop policy ... on <table>` (the
  standalone `drop policy if exists <name>` form is not valid PostgreSQL), and
  `migrations/008_catalog_extensions.sql` drops the old
  `semantic_search_content` before replacing it because its return type changed.
* RLS policies use `app.current_user_id`, set per request through
  `set_config('app.current_user_id', $1, false)`. The local `postgres` role is a
  superuser, so RLS is bypassed locally; do not use that role in production if
  you rely on RLS for isolation.

## Android / PRoot caveat

This machine runs Android/Termux under PRoot. `chown` is faked and every file
reports owner `0`, so PostgreSQL's checks fail:

* `initdb`/`postgres` refuse to run as root;
* the data directory owner never matches `geteuid()`.

`scripts/postgres-local.sh` builds `scripts/pg-noroot.c` into
`/tmp/opencode/pg-noroot.so` and preloads it for `initdb` and `pg_ctl`. The shim
reports uid `60001` for the process and for every `stat()` result, which
satisfies both checks. This is only required on Android/PRoot; on a normal Linux
host create a real `postgres` user and skip the shim.

Because the shim lives in `/tmp`, the script rebuilds it automatically if it is
missing. `pg_ctl status` also needs the preload, which the helper handles.

## Verify

```bash
psql "postgresql://postgres:password@127.0.0.1:5432/postgres" -c '\dt public.*'
curl -s http://127.0.0.1:3000/api/home | head
```

The home API should return `"source":"collections"` once the demo seed is
loaded.
