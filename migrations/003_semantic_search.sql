-- Search helpers.
--
-- Semantic search used to depend on the pgvector extension. FlameTv now stores
-- embeddings in a plain `real[]` column and computes cosine similarity in the
-- app (apps/web/src/lib/ai.ts), so a stock PostgreSQL install works on-device.
-- This migration keeps the text fallback used when AI embeddings are disabled.

create or replace function public.text_search_content(
  query_text text,
  match_count int default 20
)
returns setof public.content
language sql
stable
as $$
  select *
  from public.content
  where is_removed = false
    and (
      title ilike '%' || query_text || '%'
      or description ilike '%' || query_text || '%'
      or query_text = any(tags)
      or query_text = any(genres)
    )
  order by created_at desc
  limit match_count;
$$;

-- Case-insensitive title/description lookups run on every search request.
create index if not exists content_title_lower_idx on public.content (lower(title));
