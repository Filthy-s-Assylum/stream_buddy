#!/usr/bin/env bash
# Local PostgreSQL helper for FlameTv.
#
# Usage:
#   scripts/postgres-local.sh init      # initialize the cluster (first run)
#   scripts/postgres-local.sh start     # start the server
#   scripts/postgres-local.sh stop
#   scripts/postgres-local.sh status
#   scripts/postgres-local.sh migrate   # apply migrations/*.sql in order
#   scripts/postgres-local.sh psql [args...]
#
# On Android/Termux (PRoot) the launcher also builds and preloads a small
# ownership shim so initdb/postgres can run without a real `postgres` user.
# See scripts/pg-noroot.c and docs/local-postgres.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PGBIN="${PGBIN:-/usr/lib/postgresql/18/bin}"
PGDATA="${PGDATA:-/var/lib/postgresql/18/main}"
PGPORT="${PGPORT:-5432}"
PGLOG="${PGLOG:-/var/log/postgresql/pg18.log}"
SHIM="${SHIM:-/tmp/opencode/pg-noroot.so}"
DATABASE_URL="${DATABASE_URL:-postgresql://postgres:password@127.0.0.1:5432/postgres}"

action="${1:-start}"
shift || true

ensure_shim() {
  # PostgreSQL refuses to run as root; on Android/PRoot chown() is faked and we
  # cannot create a real postgres user, so pretend to be uid 60001.
  if [ "$(id -u)" != "0" ]; then
    return 0
  fi
  mkdir -p "$(dirname "$SHIM")"
  if [ ! -f "$SHIM" ] || [ "$ROOT/scripts/pg-noroot.c" -nt "$SHIM" ]; then
    if ! command -v gcc >/dev/null 2>&1; then
      echo "gcc is required to build the ownership shim" >&2
      exit 1
    fi
    gcc -shared -fPIC -ldl -o "$SHIM" "$ROOT/scripts/pg-noroot.c"
  fi
  export LD_PRELOAD="$SHIM"
}

init_cluster() {
  ensure_shim
  if [ -f "$PGDATA/PG_VERSION" ]; then
    echo "cluster already initialized at $PGDATA"
    return 0
  fi
  mkdir -p "$PGDATA"
  "$PGBIN/initdb" -D "$PGDATA" --encoding=UTF8 --locale=C --auth=trust -U postgres
}

start_server() {
  ensure_shim
  if [ ! -f "$PGDATA/PG_VERSION" ]; then
    init_cluster
  fi
  mkdir -p "$(dirname "$PGLOG")"
  if "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    echo "postgres already running (data dir $PGDATA)"
    return 0
  fi
  "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGLOG" \
    -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp" \
    -w start
}

stop_server() {
  ensure_shim
  "$PGBIN/pg_ctl" -D "$PGDATA" -m fast -w stop
}

case "$action" in
  init)
    init_cluster
    ;;
  start)
    start_server
    ;;
  stop)
    stop_server
    ;;
  status)
    ensure_shim
    "$PGBIN/pg_ctl" -D "$PGDATA" status
    ;;
  migrate)
    shopt -s nullglob
    files=("$ROOT"/migrations/*.sql)
    if [ "${#files[@]}" -eq 0 ]; then
      echo "no migrations found" >&2
      exit 1
    fi
    for file in "${files[@]}"; do
      echo "== $(basename "$file")"
      psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$file"
    done
    echo "migrations applied"
    ;;
  psql)
    exec psql "$DATABASE_URL" "$@"
    ;;
  *)
    echo "unknown command: $action" >&2
    echo "usage: $0 {init|start|stop|status|migrate|psql}" >&2
    exit 1
    ;;
esac
