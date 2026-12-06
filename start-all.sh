#!/usr/bin/env bash
# Stream Buddy — start everything: Postgres, Web, Worker
#
# Usage:
#   ./start-all.sh              # start all services
#   ./start-all.sh stop         # stop all services
#   ./start-all.sh status       # show service status
#   ./start-all.sh logs         # tail logs
#
# Requires: gcc (only when running as root on Android/PRoot)
# Env vars: DATABASE_URL, JWT_SECRET, OPENAI_API_KEY, FLAMETV_URL

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="${ROOT}/.run"
LOG_DIR="${ROOT}/.logs"
mkdir -p "$PID_DIR" "$LOG_DIR"

PGBIN="${PGBIN:-/usr/lib/postgresql/18/bin}"
PGDATA="${PGDATA:-/var/lib/postgresql/18/main}"
PGPORT="${PGPORT:-5432}"
PGLOG="${PGLOG:-${LOG_DIR}/postgres.log}"
SHIM="${SHIM:-/tmp/opencode/pg-noroot.so}"

WEB_DIR="${ROOT}/apps/web"
WORKER_DIR="${ROOT}/apps/worker"
ANDROID_DIR="${ROOT}/apps/android"

WEB_PORT="${WEB_PORT:-3000}"
WORKER_PORT="${WORKER_PORT:-8000}"

DATABASE_URL="${DATABASE_URL:-postgresql://postgres:password@127.0.0.1:5432/postgres}"
JWT_SECRET="${JWT_SECRET:-dev-secret-change-me}"
NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-http://localhost:${WEB_PORT}}"
NEXT_PUBLIC_SITE_NAME="${NEXT_PUBLIC_SITE_NAME:-FlameTv}"
DOWNLOAD_DIR="${DOWNLOAD_DIR:-${WEB_DIR}/.data/downloads}"

OPENAI_API_KEY="${OPENAI_API_KEY:-}"
WHISPER_MODEL="${WHISPER_MODEL:-base}"

export DATABASE_URL JWT_SECRET NEXT_PUBLIC_APP_URL NEXT_PUBLIC_SITE_NAME DOWNLOAD_DIR OPENAI_API_KEY WHISPER_MODEL

# ---------- Helpers ----------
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

is_running() {
  local pid_file="$1"
  [ -f "$pid_file" ] && kill -0 "$(cat "$pid_file")" 2>/dev/null
}

start_postgres() {
  echo "Starting PostgreSQL..."
  ensure_shim
  if [ ! -f "$PGDATA/PG_VERSION" ]; then
    mkdir -p "$PGDATA"
    "$PGBIN/initdb" -D "$PGDATA" --encoding=UTF8 --locale=C --auth=trust -U postgres
  fi
  if "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    echo "  already running"
    return 0
  fi
  mkdir -p "$(dirname "$PGLOG")"
  "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGLOG" \
    -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp" \
    -w start
  echo "  started (port $PGPORT)"
}

stop_postgres() {
  echo "Stopping PostgreSQL..."
  ensure_shim
  "$PGBIN/pg_ctl" -D "$PGDATA" -m fast -w stop 2>/dev/null || true
  echo "  stopped"
}

start_web() {
  echo "Starting Web (Next.js) on port $WEB_PORT..."
  cd "$WEB_DIR"
  if [ ! -f ".env.local" ]; then
    cp .env.example .env.local
    sed -i "s|postgresql://postgres:password@localhost:5432/postgres|${DATABASE_URL}|" .env.local
    sed -i "s|JWT_SECRET=change-me-in-production|JWT_SECRET=${JWT_SECRET}|" .env.local
    sed -i "s|NEXT_PUBLIC_APP_URL=http://localhost:3000|NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}|" .env.local
  fi
  nohup npm run dev >"${LOG_DIR}/web.log" 2>&1 &
  echo $! >"${PID_DIR}/web.pid"
  echo "  started (pid $!)"
}

stop_web() {
  echo "Stopping Web..."
  if is_running "${PID_DIR}/web.pid"; then
    kill "$(cat "${PID_DIR}/web.pid")" 2>/dev/null || true
    wait "$(cat "${PID_DIR}/web.pid")" 2>/dev/null || true
  fi
  pkill -f "next dev" 2>/dev/null || true
  echo "  stopped"
}

start_worker() {
  echo "Starting Worker (FastAPI) on port $WORKER_PORT..."
  cd "$WORKER_DIR"
  if [ ! -d ".venv" ]; then
    python3 -m venv .venv
  fi
  # shellcheck disable=SC1091
  . .venv/bin/activate
  pip install -q -r requirements.txt
  if [ ! -f ".env" ]; then
    cp .env.example .env
    sed -i "s|^DATABASE_URL=.*|DATABASE_URL=${DATABASE_URL}|" .env
    [ -n "$OPENAI_API_KEY" ] && sed -i "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=${OPENAI_API_KEY}|" .env
  fi
  nohup uvicorn main:app --host 0.0.0.0 --port "$WORKER_PORT" >"${LOG_DIR}/worker.log" 2>&1 &
  echo $! >"${PID_DIR}/worker.pid"
  echo "  started (pid $!)"
}

stop_worker() {
  echo "Stopping Worker..."
  if is_running "${PID_DIR}/worker.pid"; then
    kill "$(cat "${PID_DIR}/worker.pid")" 2>/dev/null || true
    wait "$(cat "${PID_DIR}/worker.pid")" 2>/dev/null || true
  fi
  pkill -f "uvicorn main:app" 2>/dev/null || true
  echo "  stopped"
}

status_all() {
  echo "=== Stream Buddy Service Status ==="
  printf "%-12s %s\n" "Service" "Status"
  printf "%-12s %s\n" "--------" "------"

  # PostgreSQL
  if ensure_shim >/dev/null 2>&1 && "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    printf "%-12s %s\n" "PostgreSQL" "RUNNING (port $PGPORT)"
  else
    printf "%-12s %s\n" "PostgreSQL" "STOPPED"
  fi

  # Web
  if is_running "${PID_DIR}/web.pid"; then
    printf "%-12s %s\n" "Web" "RUNNING (port $WEB_PORT, pid $(cat "${PID_DIR}/web.pid"))"
  else
    printf "%-12s %s\n" "Web" "STOPPED"
  fi

  # Worker
  if is_running "${PID_DIR}/worker.pid"; then
    printf "%-12s %s\n" "Worker" "RUNNING (port $WORKER_PORT, pid $(cat "${PID_DIR}/worker.pid"))"
  else
    printf "%-12s %s\n" "Worker" "STOPPED"
  fi

  echo ""
  echo "Logs: ${LOG_DIR}/"
  echo "Database: ${DATABASE_URL}"
}

logs_all() {
  tail -f "${LOG_DIR}"/*.log 2>/dev/null || echo "No logs yet"
}

apply_migrations() {
  echo "Applying migrations..."
  cd "$WEB_DIR"
  npm run migrate
}

verify_sources() {
  echo "Verifying content sources..."
  cd "$WEB_DIR"
  npm run verify:sources
}

# ---------- Main ----------
cmd="${1:-start}"
case "$cmd" in
  start)
    start_postgres
    apply_migrations
    start_web
    start_worker
    echo ""
    echo "=== Stream Buddy started ==="
    echo "Web:      http://localhost:${WEB_PORT}"
    echo "Worker:   http://localhost:${WORKER_PORT}"
    echo "Database: ${DATABASE_URL}"
    echo ""
    echo "Run './start-all.sh logs' to tail logs, './start-all.sh stop' to stop."
    ;;
  stop)
    stop_web
    stop_worker
    stop_postgres
    echo "All services stopped."
    ;;
  restart)
    "$0" stop
    sleep 2
    "$0" start
    ;;
  status)
    status_all
    ;;
  logs)
    logs_all
    ;;
  migrate)
    apply_migrations
    ;;
  verify)
    verify_sources
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|status|logs|migrate|verify}"
    exit 1
    ;;
esac