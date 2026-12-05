-- Real offline downloads: local file path + MIME metadata + failure reason.
-- file_path is relative to DOWNLOAD_DIR (default .data/downloads) and always
-- begins with "<user-id>/<download-id>/" so the streaming route can verify it.

alter table public.downloads
  add column if not exists mime_type text,
  add column if not exists error text,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists downloads_updated_at on public.downloads;
create trigger downloads_updated_at before update on public.downloads
  for each row execute procedure public.set_updated_at();

-- Make retries explicit and cheap to query.
create index if not exists downloads_user_status_idx on public.downloads(user_id, status);
