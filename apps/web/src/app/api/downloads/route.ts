import { NextResponse } from "next/server"
import { getSession, requireSession } from "@/lib/auth/session"
import { query, queryOne, getClient, setUserContext } from "@/lib/db/pool"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }
  try {
    await setUserContext(client, session.userId)
    const rows = await client.query(
      `SELECT d.id, d.content_id, d.status, d.downloaded_at, d.file_path,
              d.file_size_bytes, d.created_at,
              c.title, c.type, c.poster, c.hls_url, c.stream_url, c.magnet_url,
              c.caption_url, c.caption_languages
       FROM downloads d
       JOIN content c ON c.id = d.content_id
       WHERE d.user_id = $1
       ORDER BY d.created_at DESC`,
      [session.userId]
    )
    return NextResponse.json({ items: rows.rows })
  } finally {
    client.release()
  }
}

export async function POST(req: Request) {
  const session = await requireSession()
  const { contentId } = await req.json()

  if (!contentId) {
    return NextResponse.json({ error: "contentId required" }, { status: 400 })
  }

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }
  try {
    await setUserContext(client, session.userId)

    // Check content exists and capture its stream sources
    const content = await queryOne(
      `SELECT id, title, type, hls_url, stream_url, magnet_url, caption_url
       FROM content WHERE id = $1 AND is_removed = false`,
      [contentId]
    )
    if (!content) {
      return NextResponse.json({ error: "Content not found" }, { status: 404 })
    }

    // Insert download record (marks intent to download link/torrent source)
    await client.query(
      `INSERT INTO downloads (user_id, content_id, status)
       VALUES ($1, $2, 'pending')
       ON CONFLICT (user_id, content_id)
       DO UPDATE SET status = 'pending', created_at = now()`,
      [session.userId, contentId]
    )

    return NextResponse.json({
      ok: true,
      sources: {
        hls: content.hls_url,
        direct: content.stream_url,
        torrent: content.magnet_url,
        caption: content.caption_url,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  } finally {
    client.release()
  }
}

export async function DELETE(req: Request) {
  const session = await requireSession()
  const { searchParams } = new URL(req.url)
  const contentId = searchParams.get("contentId")

  if (!contentId) {
    return NextResponse.json({ error: "contentId required" }, { status: 400 })
  }

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }
  try {
    await setUserContext(client, session.userId)
    await client.query(
      "DELETE FROM downloads WHERE user_id = $1 AND content_id = $2",
      [session.userId, contentId]
    )
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  } finally {
    client.release()
  }
}
