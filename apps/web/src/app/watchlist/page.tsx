import { getClient, setUserContext } from "@/lib/db/pool"
import { getSession } from "@/lib/auth/session"
import { ContentCard } from "@/components/ContentCard"
import { notFound, redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function WatchlistPage() {
  const session = await getSession()
  if (!session) {
    redirect("/login")
  }

  let rows: any[] = []
  const client = await getClient()
  if (!client) {
    // Database unavailable (e.g. VPN tunnel down) — render empty watchlist
    rows = []
  } else {
    try {
      await setUserContext(client, session.userId)
      const result = await client.query<{
        id: string
        user_id: string
        content_id: string
        created_at: Date
        title: string
        description: string | null
        type: string
        license: string
        source_url: string
        poster: string | null
        attribution: string | null
        duration_minutes: number | null
        rating: string | null
        year: number | null
        genres: string[]
        tags: string[]
        mood: string[]
        magnet_url: string | null
        hls_url: string | null
        stream_url: string | null
        caption_url: string | null
        caption_languages: string[]
        is_reported: boolean
        is_removed: boolean
      }>(
        `SELECT w.id, w.user_id, w.content_id, w.created_at,
                c.title, c.description, c.type, c.license, c.source_url, c.poster,
                c.attribution, c.duration_minutes, c.rating, c.year, c.genres, c.tags, c.mood,
                c.magnet_url, c.hls_url, c.stream_url, c.caption_url, c.caption_languages,
                c.is_reported, c.is_removed
         FROM watchlist w
         JOIN content c ON c.id = w.content_id
         WHERE w.user_id = $1 AND c.is_removed = false
         ORDER BY w.created_at DESC`,
        [session.userId]
      )
      rows = result.rows
    } finally {
      client.release()
    }
  }

  const contents = rows.map((r) => ({
    id: r.content_id,
    source_hash: "",
    title: r.title,
    description: r.description,
    type: r.type as any,
    license: r.license,
    source_url: r.source_url,
    poster: r.poster,
    attribution: r.attribution,
    duration_minutes: r.duration_minutes,
    rating: r.rating,
    year: r.year,
    genres: r.genres || [],
    tags: r.tags || [],
    mood: r.mood || [],
    magnet_url: r.magnet_url,
    hls_url: r.hls_url,
    stream_url: r.stream_url,
    caption_url: r.caption_url,
    caption_languages: r.caption_languages || [],
    audio_tracks: Array.isArray(r.audio_tracks) ? r.audio_tracks : [],
    subtitle_tracks: Array.isArray(r.subtitle_tracks) ? r.subtitle_tracks : [],
    is_reported: r.is_reported,
    is_removed: r.is_removed,
    created_at: r.created_at ? r.created_at.toISOString() : "",
    updated_at: r.updated_at ? r.updated_at.toISOString() : "",
  }))

  return (
    <div className="min-h-screen bg-bg px-4 pb-4 pt-20">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Watchlist</h1>
          <p className="text-text-muted">Save your favorite legally distributable films.</p>
        </div>
        {contents.length === 0 ? (
          <div className="text-center py-20 text-text-muted">
            <span role="img" aria-label="film" className="text-4xl mb-4">🎬</span>
            <p className="text-lg">Your watchlist is empty.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {contents.map((c) => (
              <ContentCard key={c.id} content={c} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
