import { NextResponse } from "next/server"
import { query } from "@/lib/db/pool"
import { getCatalog, parseSort } from "@/lib/catalog-api"

export const dynamic = "force-dynamic"

/** NETFLY-style filtered catalogue: /api/content?type=&genre=&year=&q=&sort=&page= */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1)
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("page_size") || "24", 10) || 24))
  const typeRaw = searchParams.get("type")
  const type = ["movie", "series", "anime", "kids", "all"].includes(typeRaw || "")
    ? (typeRaw as "movie" | "series" | "anime" | "kids" | "all")
    : "all"
  const yearRaw = searchParams.get("year")
  const year = yearRaw ? Number.parseInt(yearRaw, 10) : undefined
  const sort = parseSort(searchParams.get("sort"))

  const list = await getCatalog({
    type,
    genre: searchParams.get("genre"),
    tag: searchParams.get("tag"),
    q: searchParams.get("q"),
    year: Number.isFinite(year) ? year : undefined,
    sort,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })

  let count = list.length
  try {
    const rows = await query<{ count: string }>(
      `SELECT count(*)::text AS count FROM content
       WHERE is_removed = false
         AND ($1::text IS NULL OR type = $1)
         AND ($2::text IS NULL OR $2 = ANY(genres))
         AND ($3::int IS NULL OR year = $3)
         AND ($4::text IS NULL OR title ILIKE $4 OR description ILIKE $4)`,
      [
        type === "all" ? null : type,
        searchParams.get("genre") || null,
        Number.isFinite(year) ? year : null,
        searchParams.get("q") ? `%${searchParams.get("q")}%` : null,
      ]
    )
    count = Number(rows[0]?.count ?? list.length)
  } catch {
    // Count is optional; the page still works if the query fails.
  }

  const response = NextResponse.json({ count, page, page_size: pageSize, list })
  response.headers.set("Cache-Control", "public, s-maxage=120, stale-while-revalidate=600")
  return response
}
