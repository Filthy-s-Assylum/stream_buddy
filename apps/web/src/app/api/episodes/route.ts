import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/session"
import { getEpisodes } from "@/lib/content"
import { getClient, setUserContext } from "@/lib/db/pool"

export async function GET(req: Request) {
  const contentId = new URL(req.url).searchParams.get("contentId")
  if (!contentId) return NextResponse.json({ error: "contentId required" }, { status: 400 })
  return NextResponse.json({ items: await getEpisodes(contentId) })
}

export async function POST(req: Request) {
  const session = await requireAdmin()
  const body = await req.json().catch(() => null)
  const contentId = typeof body?.contentId === "string" ? body.contentId : ""
  const season = Number(body?.season ?? 1) || 1
  const episode = Number(body?.episode ?? 1) || 1
  const title = typeof body?.title === "string" ? body.title.trim() : `Episode ${episode}`
  if (!contentId) return NextResponse.json({ error: "contentId required" }, { status: 400 })

  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    const result = await client.query(
      `INSERT INTO episodes (content_id, season, episode, title, description, still_url,
         runtime_seconds, hls_url, stream_url, magnet_url, caption_url, caption_languages, air_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (content_id, season, episode) DO UPDATE SET
         title=EXCLUDED.title, description=EXCLUDED.description, still_url=EXCLUDED.still_url,
         runtime_seconds=EXCLUDED.runtime_seconds, hls_url=EXCLUDED.hls_url,
         stream_url=EXCLUDED.stream_url, magnet_url=EXCLUDED.magnet_url,
         caption_url=EXCLUDED.caption_url, caption_languages=EXCLUDED.caption_languages,
         air_date=EXCLUDED.air_date, updated_at=now()
       RETURNING *`,
      [contentId, season, episode, title, body?.description ?? null, body?.still_url ?? null,
       body?.runtime_seconds ?? null, body?.hls_url ?? null, body?.stream_url ?? null,
       body?.magnet_url ?? null, body?.caption_url ?? null, body?.caption_languages ?? [],
       body?.air_date ?? null]
    )
    return NextResponse.json({ item: result.rows[0] }, { status: 201 })
  } finally {
    client.release()
  }
}
