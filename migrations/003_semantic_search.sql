-- Semantic search RPC using pgvector cosine similarity.
-- The caller (Next.js / Python worker) generates the query embedding via OpenAI
-- and passes it as a vector(1536) parameter; we rank stored content.embedding.
create or replace function public.semantic_search_content(
  query_embedding vector(1536),
  match_count int default 20
)
returns table (
  id uuid,
  source_hash text,
  title text,
  description text,
  type text,
  license text,
  source_url text,
  attribution text,
  duration_minutes integer,
  rating text,
  year integer,
  genres text[],
  tags text[],
  mood text[],
  magnet_url text,
  hls_url text,
  stream_url text,
  caption_url text,
  caption_languages text[],
  is_reported boolean,
  is_removed boolean,
  created_at timestamptz,
  updated_at timestamptz,
  similarity float
)
language sql
as $$
  select
    c.id, c.source_hash, c.title, c.description, c.type, c.license, c.source_url,
    c.attribution, c.duration_minutes, c.rating, c.year, c.genres, c.tags, c.mood,
    c.magnet_url, c.hls_url, c.stream_url, c.caption_url, c.caption_languages,
    c.is_reported, c.is_removed, c.created_at, c.updated_at,
    (1 - (c.embedding <=> query_embedding)) as similarity
  from public.content c
  where c.is_removed = false
    and c.embedding is not null
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- Full-text fallback used by the search page when embeddings are not yet generated:
create or replace function public.text_search_content(
  query_text text,
  match_count int default 20
)
returns setof public.content
language sql
as $$
  select *
  from public.content
  where is_removed = false
    and (
      title ilike '%' || query_text || '%'
      or description ilike '%' || query_text || '%'
    )
  order by created_at desc
  limit match_count;
$$;
