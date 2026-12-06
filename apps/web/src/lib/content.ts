import { query, queryWithUser } from "@/lib/db/pool"
import type { Collection, CollectionRow, Content, ContentType, Episode, EpgEntry, LiveChannel, Track } from "@/types"

/**
 * Shared catalogue helpers, modelled on the NETFLY scan in
 * `docs/netfly-scan.md`: shallow query for rails, filtered query for the
 * library, and small dedicated lookups for detail/continue-watching.
 */

export const CONTENT_COLUMNS = `id, source_hash, title, description, type, license,
  source_url, poster, backdrop, logo, attribution, duration_minutes, rating, year, genres, tags, mood,
  audio_tracks, subtitle_tracks, certificate, region, runtime_seconds, network, featured,
  magnet_url, hls_url, stream_url, embedding, caption_url, caption_languages,
  is_reported, is_removed, removed_at, removed_reason, created_at, updated_at`

/** Same columns, qualified with the `c` alias for queries that join `content`. */
const CONTENT_COLUMNS_C = CONTENT_COLUMNS.split(",")
  .map((column) => `c.${column.trim()}`)
  .join(", ")

export type CatalogSort = "newest" | "oldest" | "rating" | "title"

export type CatalogType = ContentType | "kids" | "all"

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
    audio_tracks: normaliseTracks(row.audio_tracks),
    subtitle_tracks: normaliseTracks(row.subtitle_tracks),
  } as Content
}

const ORDER_BY: Record<CatalogSort, string> = {
  newest: "created_at desc",
  oldest: "created_at asc",
  rating:
    "case when rating ~ '^[0-9]+(\\.[0-9]+)?$' then rating::numeric end desc nulls last, created_at desc",
  title: "title asc",
}

function normaliseTracks(value: unknown): Track[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        lang: String(item.lang ?? item.language ?? "und"),
        label: String(item.label ?? item.lang ?? item.language ?? "Track"),
        src: item.src ? String(item.src) : undefined,
        kind: item.kind === "hls" || item.kind === "direct" ? item.kind : undefined,
      }))
  }
  if (typeof value === "string") {
    try { return normaliseTracks(JSON.parse(value)) } catch { return [] }
  }
  return []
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


// ---------------------------------------------------------------------------
// Editorial collections (NETFLY api_collection/list equivalent)
// ---------------------------------------------------------------------------

export type CollectionTab = "home" | "movie" | "series" | "anime" | "kids"

/**
 * Read server-driven rails. Falls back to generated rows when the editorial
 * tables are empty (fresh install before migrations/008 is applied).
 */
export async function getCollectionRows(tab: CollectionTab, limit = 12): Promise<CollectionRow[]> {
  try {
    const collections = await query<Collection>(
      `SELECT id, slug, title, subtitle, tab, sort_order, more_path, is_active
       FROM collections
       WHERE is_active = true AND tab = $1
       ORDER BY sort_order, title
       LIMIT 20`,
      [tab]
    )
    if (collections.length === 0) return []

    const rows = await Promise.all(collections.map(async (collection) => {
      const items = await query<ContentRow>(
        `SELECT ${CONTENT_COLUMNS_C}
         FROM collection_items ci
         JOIN content c ON c.id = ci.content_id
         WHERE ci.collection_id = $1 AND c.is_removed = false
         ORDER BY ci.sort_order
         LIMIT $2`,
        [collection.id, limit]
      )
      return { ...collection, items: items.map(mapContent) }
    }))

    return rows.filter((row) => row.items.length > 0)
  } catch {
    return []
  }
}

export async function getEpisodes(contentId: string): Promise<Episode[]> {
  try {
    const rows = await query<Record<string, unknown>>(
      `SELECT id, content_id, season, episode, title, description, still_url,
              runtime_seconds, hls_url, stream_url, magnet_url, caption_url,
              caption_languages, air_date
       FROM episodes
       WHERE content_id = $1
       ORDER BY season, episode`,
      [contentId]
    )
    return rows.map((row) => ({
      ...row,
      caption_languages: Array.isArray(row.caption_languages) ? row.caption_languages as string[] : [],
      air_date: row.air_date ? new Date(String(row.air_date)).toISOString().slice(0, 10) : null,
    })) as Episode[]
  } catch {
    return []
  }
}

export async function getLiveData(): Promise<{ channels: LiveChannel[]; epg: EpgEntry[] }> {
  try {
    const [channelRows, epgRows] = await Promise.all([
      query<Record<string, unknown>>(
        `SELECT id, slug, name, group_title, logo, epg_id, stream_url, is_active, sort_order
         FROM live_channels WHERE is_active = true ORDER BY sort_order, name LIMIT 300`
      ),
      query<Record<string, unknown>>(
        `SELECT id, channel_id, title, description, starts_at, ends_at
         FROM epg_entries
         WHERE starts_at < now() + interval '12 hours' AND ends_at > now() - interval '2 hours'
         ORDER BY starts_at LIMIT 2000`
      ),
    ])
    return {
      channels: channelRows as unknown as LiveChannel[],
      epg: epgRows.map((row) => ({
        ...row,
        starts_at: new Date(String(row.starts_at)).toISOString(),
        ends_at: new Date(String(row.ends_at)).toISOString(),
      })) as EpgEntry[],
    }
  } catch {
    return { channels: [], epg: [] }
  }
}
