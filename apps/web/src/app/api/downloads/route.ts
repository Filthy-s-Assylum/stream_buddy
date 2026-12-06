import { after, NextResponse } from "next/server"
import { getSession, requireSession } from "@/lib/auth/session"
import { queryOne, getClient, setUserContext } from "@/lib/db/pool"
import { downloadToDisk, removeDownloadFiles } from "@/lib/offline"

export const runtime = "nodejs"
export const maxDuration = 300

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const contentId = new URL(req.url).searchParams.get("contentId")
  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }
  try {
    await setUserContext(client, session.userId)
    const rows = await client.query(
      `SELECT d.id, d.content_id, d.status, d.downloaded_at, d.file_path,
              d.file_size_bytes, d.mime_type, d.error, d.updated_at, d.created_at,
              c.title, c.type, c.poster, c.hls_url, c.stream_url, c.magnet_url,
              c.caption_url, c.caption_languages
       FROM downloads d
       JOIN content c ON c.id = d.content_id
       WHERE d.user_id = $1
         AND ($2::uuid IS NULL OR d.content_id = $2)
       ORDER BY d.created_at DESC`,
      [session.userId, contentId]
    )
    return NextResponse.json({ items: rows.rows })
  } finally {
    client.release()
  }
}

export async function POST(req: Request) {
  const session = await requireSession()
  const body = await req.json().catch(() => null)
  const contentId = typeof body?.contentId === "string" ? body.contentId : ""

  if (!contentId) {
    return NextResponse.json({ error: "contentId required" }, { status: 400 })
  }

  const content = await queryOne<{
    id: string
    title: string
    hls_url: string | null
    stream_url: string | null
    magnet_url: string | null
  }>(
    `SELECT id, title, hls_url, stream_url, magnet_url
     FROM content WHERE id = $1 AND is_removed = false`,
    [contentId]
  )
  if (!content) {
    return NextResponse.json({ error: "Content not found" }, { status: 404 })
  }

  const streamIsHls = Boolean(content.stream_url && /\.m3u8(?:$|\?)/i.test(content.stream_url))
  const sourceUrl = streamIsHls ? content.hls_url || content.stream_url : content.stream_url || content.hls_url
  const sourceType: "hls" | "direct" | null = sourceUrl
    ? streamIsHls || sourceUrl === content.hls_url
      ? "hls"
      : "direct"
    : null

  if (!sourceUrl || !sourceType) {
    return NextResponse.json(
      {
        error: content.magnet_url
          ? "This title only has a torrent source. Offline storage requires an HTTP media or HLS source."
          : "This title has no downloadable HTTP source.",
      },
      { status: 400 }
    )
  }

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }

  let downloadId = ""
  let previousPath: string | null = null
  try {
    await setUserContext(client, session.userId)
    const previous = await client.query(
      "SELECT id, file_path FROM downloads WHERE user_id = $1 AND content_id = $2 LIMIT 1",
      [session.userId, contentId]
    )
    previousPath = previous.rows[0]?.file_path ?? null

    const claim = await client.query(
      `INSERT INTO downloads (user_id, content_id, status)
       VALUES ($1, $2, 'pending')
       ON CONFLICT (user_id, content_id) DO UPDATE SET
         status = 'pending',
         downloaded_at = null,
         file_path = null,
         file_size_bytes = null,
         mime_type = null,
         error = null,
         updated_at = now()
       WHERE downloads.status <> 'pending'
       RETURNING id`,
      [session.userId, contentId]
    )

    if (claim.rows.length === 0) {
      const existing = await client.query(
        "SELECT id FROM downloads WHERE user_id = $1 AND content_id = $2 LIMIT 1",
        [session.userId, contentId]
      )
      downloadId = existing.rows[0]?.id ?? ""
      return NextResponse.json({ ok: true, id: downloadId, status: "pending", alreadyRunning: true })
    }

    downloadId = claim.rows[0].id
  } finally {
    client.release()
  }

  if (previousPath) {
    await removeDownloadFiles(previousPath)
  }

  const userId = session.userId
  after(async () => {
    const worker = await getClient()
    if (!worker) return
    try {
      await setUserContext(worker, userId)
      const result = await downloadToDisk({
        userId,
        downloadId,
        sourceUrl,
        sourceType,
      })
      await worker.query(
        `UPDATE downloads SET
           status = 'completed',
           file_path = $3,
           file_size_bytes = $4,
           mime_type = $5,
           error = null,
           downloaded_at = now(),
           updated_at = now()
         WHERE id = $1 AND user_id = $2`,
        [downloadId, userId, result.filePath, result.size, result.mimeType]
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : "Download failed"
      await worker.query(
        `UPDATE downloads SET status = 'failed', error = $3, updated_at = now()
         WHERE id = $1 AND user_id = $2`,
        [downloadId, userId, message.slice(0, 1000)]
      ).catch(() => {})
    } finally {
      worker.release()
    }
  })

  return NextResponse.json({ ok: true, id: downloadId, status: "pending", source: sourceType })
}

export async function DELETE(req: Request) {
  const session = await requireSession()
  const contentId = new URL(req.url).searchParams.get("contentId")

  if (!contentId) {
    return NextResponse.json({ error: "contentId required" }, { status: 400 })
  }

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }
  try {
    await setUserContext(client, session.userId)
    const existing = await client.query(
      "SELECT id, file_path FROM downloads WHERE user_id = $1 AND content_id = $2 LIMIT 1",
      [session.userId, contentId]
    )
    const row = existing.rows[0]
    await client.query(
      "DELETE FROM downloads WHERE user_id = $1 AND content_id = $2",
      [session.userId, contentId]
    )
    if (row?.file_path) await removeDownloadFiles(row.file_path)
    return NextResponse.json({ ok: true })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove download"
    return NextResponse.json({ error: message }, { status: 500 })
  } finally {
    client.release()
  }
}
