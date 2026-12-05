import { NextResponse } from "next/server"
import { getCatalog, getCollectionRows, getContinueWatching } from "@/lib/content"
import { getSession } from "@/lib/auth/session"

export const dynamic = "force-dynamic"

/** NETFLY-style home feed: editorial collections first, generated rails fallback. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const tab = (searchParams.get("tab") || "home") as "home" | "movie" | "series" | "anime" | "kids"
  const session = await getSession()

  const editorial = await getCollectionRows(tab, 12)
  if (editorial.length > 0) {
    const res = NextResponse.json({
      tab,
      source: "collections",
      rows: editorial.map((row) => ({
        id: row.id,
        title: row.title,
        subtitle: row.subtitle,
        more: row.more_path,
        video: row.items,
      })),
    })
    res.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300")
    return res
  }

  const [trending, newest, movies, series, anime, kids, continueWatching] = await Promise.all([
    getCatalog({ sort: "rating", limit: 12 }),
    getCatalog({ sort: "newest", limit: 12 }),
    getCatalog({ type: "movie", sort: "newest", limit: 12 }),
    getCatalog({ type: "series", sort: "newest", limit: 12 }),
    getCatalog({ type: "anime", sort: "newest", limit: 12 }),
    getCatalog({ type: "kids", sort: "newest", limit: 12 }),
    session ? getContinueWatching(session.userId, 12) : Promise.resolve([]),
  ])

  const rows = [
    continueWatching.length ? { id: "continue", title: "Continue Watching", more: "/browse", video: continueWatching } : null,
    { id: "trending", title: "Trending Now", more: "/browse?sort=rating", video: trending },
    { id: "new", title: "New on FlameTv", more: "/browse", video: newest },
    { id: "movies", title: "Movies", more: "/movies", video: movies },
    { id: "series", title: "Series", more: "/series", video: series },
    { id: "anime", title: "Anime", more: "/anime", video: anime },
    kids.length ? { id: "kids", title: "Kids", more: "/kids", video: kids } : null,
  ].filter(Boolean)

  const res = NextResponse.json({ tab, source: "generated", rows })
  res.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300")
  return res
}
