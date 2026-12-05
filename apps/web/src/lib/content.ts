import { query, queryWithUser } from "@/lib/db/pool"
import { aiEnabled, cosineSimilarity, embedText } from "@/lib/ai"
import type { Content, ContentSource, ContentType, LiveChannel, EpgEntry } from "@/types"

/**
 * Shared catalogue helpers, modelled on the NETFLY scan in
 * `docs/netfly-scan.md`: shallow query for rails, filtered query for the
 * library, and small dedicated lookups for detail/continue-watching.
 */

export const CONTENT_COLUMNS = `id, source_hash, title, description, type, license,
  source_url, poster, backdrop_url, attribution, duration_minutes, rating, year,
  genres, tags, mood, magnet_url, hls_url, stream_url, embedding, caption_url,
  caption_languages, is_reported, is_removed, removed_at, removed_reason,
  created_at, updated_at`

export type CatalogSort = "newest" | "oldest" | "rating" | "title"

export type CatalogType = ContentType | "all"

export type CollectionTab = "home" | "movie" | "series" | "anime" | "kids"

export interface CatalogFilters {
  type?: CatalogType | null
  genre?: string | null
  year?: number | null
  tag?: string | null
  q?: string | null
  sort?: CatalogSort
  limit?: number
  offset?: number
}

type ContentRow = Omit<Partial<Content>, "created_at" | "updated_at"> & {
  id: string
  title: string
  created_at?: Date | string
  updated_at?: Date | string
  [key: string]: unknown
}

export function mapContent(row: ContentRow): Content {
  const createdAt = row.created_at
  const updatedAt = row.updated_at

  return {
    ...row,
    created_at: createdAt instanceof Date ? createdAt.toISOString() : createdAt ?? "",
    updated_at: updatedAt instanceof Date ? updatedAt.toISOString() : updatedAt ?? "",
    genres: row.genres ?? [],
    tags: row.tags ?? [],
    mood: row.mood ?? [],
    caption_languages: row.caption_languages ?? [],
  } as Content
}

const ORDER_BY: Record<CatalogSort, string> = {
  newest: "created_at desc",
  oldest: "created_at asc",
  rating:
    "case when rating ~ '^[0-9]+(\\.[0-9]+)?$' then rating::numeric end desc nulls last, created_at desc",
  title: "title asc",
}

function normaliseType(type: CatalogFilters["type"]): string | null {
  if (!type || type === "all") return null
  return type
}

export async function getCatalog(filters: CatalogFilters = {}): Promise<Content[]> {
  const type = normaliseType(filters.type)
  const genre = filters.genre?.trim() || null
  const year =
    typeof filters.year === "number" && Number.isFinite(filters.year) ? filters.year : null
  const tag = filters.tag?.trim() || null
  const q = filters.q?.trim() ? `%${filters.q.trim()}%` : null
  const sort: CatalogSort = filters.sort && ORDER_BY[filters.sort] ? filters.sort : "newest"
  const limit = Math.min(Math.max(filters.limit ?? 60, 1), 100)
  const offset = Math.max(filters.offset ?? 0, 0)

  const rows = await query<ContentRow>(
    `SELECT ${CONTENT_COLUMNS}
     FROM content
     WHERE is_removed = false
       AND ($1::text IS NULL OR type = $1)
       AND ($2::text IS NULL OR $2 = ANY(genres))
       AND ($3::int IS NULL OR year = $3)
       AND ($4::text IS NULL OR title ILIKE $4 OR description ILIKE $4)
       AND ($5::text IS NULL OR $5 = ANY(tags) OR $5 = ANY(mood))
     ORDER BY ${ORDER_BY[sort]}
     LIMIT $6 OFFSET $7`,
    [type, genre, year, q, tag, limit, offset]
  )

  return rows.map(mapContent)
}

export async function getContentById(id: string): Promise<Content | null> {
  const rows = await query<ContentRow>(
    `SELECT ${CONTENT_COLUMNS}
     FROM content
     WHERE id = $1 AND is_removed = false
     LIMIT 1`,
    [id]
  )
  return rows.length ? mapContent(rows[0]) : null
}

/** Verified playback/download locations for a title, preferred first. */
export async function getContentSources(contentId: string): Promise<ContentSource[]> {
  const rows = await query<ContentSource>(
    `SELECT id, content_id, kind, url, label, quality, language, priority,
            is_verified, status_code, content_type, file_size_bytes, checked_at
     FROM content_sources
     WHERE content_id = $1
     ORDER BY priority ASC, created_at ASC`,
    [contentId]
  )
  return rows
}

export interface SearchResult {
  items: Content[]
  /** True when the result was ranked by embeddings instead of text matching. */
  ai: boolean
}

/**
 * Search with embeddings when OpenAI is configured, always falling back to
 * the text query so search still works on a device with no API key.
 */
export async function searchCatalog(filters: CatalogFilters = {}): Promise<SearchResult> {
  const q = filters.q?.trim() || ""
  if (!q) return { items: await getCatalog(filters), ai: false }

  if (aiEnabled()) {
    const embedding = await embedText(q)
    if (embedding) {
      const rows = await query<ContentRow & { embedding?: number[] | null }>(
        `SELECT ${CONTENT_COLUMNS}
         FROM content
         WHERE is_removed = false AND embedding IS NOT NULL
         LIMIT 500`
      )
      const type = normaliseType(filters.type)
      const scored = rows
        .filter((row) => !type || row.type === type)
        .map((row) => ({
          row,
          score:
            0.6 * cosineSimilarity(embedding, row.embedding ?? []) +
            0.25 * (row.title?.toLowerCase().includes(q.toLowerCase()) ? 1 : 0) +
            0.15 * ((row.genres ?? []).some((g) => q.toLowerCase().includes(g.toLowerCase())) ? 1 : 0),
        }))
        .filter((entry) => entry.score > 0.35)
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.min(Math.max(filters.limit ?? 60, 1), 100))
        .map((entry) => mapContent(entry.row))
      if (scored.length > 0) return { items: scored, ai: true }
    }
  }

  return { items: await getCatalog(filters), ai: false }
}

export interface CatalogFacets {
  genres: string[]
  years: number[]
}

export async function getCatalogFacets(type?: CatalogType | null): Promise<CatalogFacets> {
  const t = normaliseType(type)

  const [genreRows, yearRows] = await Promise.all([
    query<{ genre: string }>(
      `SELECT DISTINCT unnest(genres) AS genre
       FROM content
       WHERE is_removed = false AND ($1::text IS NULL OR type = $1)
       ORDER BY genre`,
      [t]
    ),
    query<{ year: number }>(
      `SELECT DISTINCT year
       FROM content
       WHERE is_removed = false AND year IS NOT NULL
         AND ($1::text IS NULL OR type = $1)
       ORDER BY year DESC`,
      [t]
    ),
  ])

  return {
    genres: genreRows.map((r) => r.genre).filter(Boolean),
    years: yearRows.map((r) => r.year),
  }
}

/**
 * Continue Watching, based on the `watch_progress` table (migration 007).
 * Degrades to an empty rail when the migration has not been applied yet or
 * the database is unreachable.
 */
export async function getContinueWatching(userId: string, limit = 12): Promise<Content[]> {
  try {
    const rows = await queryWithUser<ContentRow>(
      `SELECT c.*, wp.position_seconds, wp.duration_seconds
       FROM watch_progress wp
       JOIN content c ON c.id = wp.content_id
       WHERE wp.user_id = $1
         AND wp.completed = false
         AND wp.position_seconds > 30
         AND c.is_removed = false
       ORDER BY wp.updated_at DESC
       LIMIT $2`,
      [userId, limit],
      userId
    )
    return rows.map(mapContent)
  } catch {
    return []
  }
}

export async function getProgress(userId: string, contentId: string) {
  try {
    const rows = await queryWithUser<{
      position_seconds: number
      duration_seconds: number
      completed: boolean
    }>(
      `SELECT position_seconds, duration_seconds, completed
       FROM watch_progress
       WHERE user_id = $1 AND content_id = $2
       LIMIT 1`,
      [userId, contentId],
      userId
    )
    return rows[0] ?? null
  } catch {
    return null
  }
}

export async function isInWatchlist(userId: string, contentId: string): Promise<boolean> {
  try {
    const rows = await queryWithUser<{ id: string }>(
      `SELECT id FROM watchlist WHERE user_id = $1 AND content_id = $2 LIMIT 1`,
      [userId, contentId],
      userId
    )
    return rows.length > 0
  } catch {
    return false
  }
}

/**
 * "More like this": titles sharing at least one genre, falling back to the
 * same content type when genres are missing.
 */
export async function getRelated(
  contentId: string,
  genres: string[],
  type: ContentType,
  limit = 12
): Promise<Content[]> {
  // Prefer embedding similarity when the worker has embedded the catalogue.
  if (aiEnabled()) {
    try {
      const [seed] = await query<{ embedding: number[] | null }>(
        `SELECT embedding FROM content WHERE id = $1 LIMIT 1`,
        [contentId]
      )
      if (seed?.embedding?.length) {
        const candidates = await query<ContentRow & { embedding?: number[] | null }>(
          `SELECT ${CONTENT_COLUMNS}
           FROM content
           WHERE is_removed = false AND id <> $1 AND embedding IS NOT NULL
           LIMIT 200`,
          [contentId]
        )
        const ranked = candidates
          .map((row) => ({
            row,
            score: cosineSimilarity(seed.embedding as number[], row.embedding ?? []),
          }))
          .filter((entry) => entry.score > 0.2)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit)
          .map((entry) => mapContent(entry.row))
        if (ranked.length > 0) return ranked
      }
    } catch {
      // fall through to genre matching
    }
  }

  if (genres.length > 0) {
    const rows = await query<ContentRow>(
      `SELECT ${CONTENT_COLUMNS}
       FROM content
       WHERE is_removed = false AND id <> $1 AND genres && $2::text[]
       ORDER BY case when rating ~ '^[0-9]+(\\.[0-9]+)?$' then rating::numeric end desc nulls last,
                created_at desc
       LIMIT $3`,
      [contentId, genres, limit]
    )
    if (rows.length > 0) return rows.map(mapContent)
  }

  const rows = await query<ContentRow>(
    `SELECT ${CONTENT_COLUMNS}
     FROM content
     WHERE is_removed = false AND id <> $1 AND type = $2
     ORDER BY created_at desc
     LIMIT $3`,
    [contentId, type, limit]
  )
  return rows.map(mapContent)
}

/** Live IPTV channels + current EPG entries, modelled on NETFLY /channels & /epgs APIs. */
export interface LiveData {
  channels: LiveChannel[]
  epg: EpgEntry[]
}

export async function getLiveData(): Promise<LiveData> {
  const channels = await query<any>(
    `SELECT id, slug, name, group_title, logo, epg_id, stream_url, is_active, sort_order, created_at, updated_at
     FROM live_channels
     WHERE is_active = true
     ORDER BY sort_order`
  )
  const epg = await query<any>(
    `SELECT id, channel_id, title, description, starts_at, ends_at, created_at, updated_at
     FROM epg_entries
     ORDER BY channel_id, starts_at`
  )

  return {
    channels: channels.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      group_title: row.group_title,
      logo: row.logo,
      epg_id: row.epg_id,
      stream_url: row.stream_url,
      is_active: row.is_active,
      sort_order: row.sort_order,
      created_at: row.created_at,
      updated_at: row.updated_at
    })),
    epg: epg.map((row) => ({
      id: row.id,
      channel_id: row.channel_id,
      title: row.title,
      description: row.description,
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      created_at: row.created_at,
      updated_at: row.updated_at
    }))
  }
}

export interface CollectionRow {
  id: string
  slug: string
  title: string
  subtitle?: string | null
  tab: string
  sort_order: number
  more_path?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  items: Content[]
}

export interface EpisodeRow {
  id: string
  content_id: string
  season: number
  episode: number
  title: string
  description?: string | null
  still_url?: string | null
  runtime_seconds?: number | null
  hls_url?: string | null
  stream_url?: string | null
  magnet_url?: string | null
  caption_url?: string | null
  caption_languages?: string[]
  air_date?: string | null
  created_at: string
  updated_at: string
}

export async function getCollectionRows(
  tab: "home" | "movie" | "series" | "anime" | "kids",
  limit = 24
): Promise<CollectionRow[]> {
  try {
    const collections = await query<any>(
      `SELECT id, slug, title, subtitle, tab, sort_order, more_path, is_active, created_at, updated_at
       FROM collections
       WHERE is_active = true AND tab = $1
       ORDER BY sort_order
       LIMIT 20`,
      [tab]
    )

    const result: CollectionRow[] = []
    for (const c of collections) {
      const items = await query<any>(
        `SELECT ci.content_id, ci.sort_order, c.id, c.source_hash, c.title, c.description, c.type, c.license, c.source_url,
               c.poster, c.backdrop_url, c.attribution, c.duration_minutes, c.rating, c.year,
               c.genres, c.tags, c.mood, c.magnet_url, c.hls_url, c.stream_url,
               c.caption_url, c.caption_languages, c.is_reported, c.is_removed, c.created_at, c.updated_at
         FROM collection_items ci
         JOIN content c ON c.id = ci.content_id
         WHERE ci.collection_id = $1 AND c.is_removed = false
         ORDER BY ci.sort_order
         LIMIT $2`,
        [c.id, limit]
      )
      result.push({
        ...c,
        items: items.map(mapContent)
      })
    }
    return result
  } catch {
    return []
  }
}

export async function getEpisodes(contentId: string): Promise<EpisodeRow[]> {
  try {
    return await query<any>(
      `SELECT id, content_id, season, episode, title, description, still_url, runtime_seconds,
              hls_url, stream_url, magnet_url, caption_url, caption_languages, air_date,
              created_at, updated_at
       FROM episodes
       WHERE content_id = $1
       ORDER BY season, episode`,
      [contentId]
    )
  } catch {
    return []
  }
}
