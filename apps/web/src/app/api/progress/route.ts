import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth/session"
import { getClient, setUserContext } from "@/lib/db/pool"

/** Completed when the viewer is within the last 5% of the title. */
function isCompleted(position: number, duration: number) {
  return duration > 0 && position / duration >= 0.95
}

export async function GET(req: Request) {
  const session = await requireSession()
  const { searchParams } = new URL(req.url)
  const contentId = searchParams.get("contentId")

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }

  try {
    await setUserContext(client, session.userId)

    if (contentId) {
      const result = await client.query(
        `SELECT content_id, position_seconds, duration_seconds, completed, updated_at
         FROM watch_progress
         WHERE user_id = $1 AND content_id = $2
         LIMIT 1`,
        [session.userId, contentId]
      )
      return NextResponse.json({ item: result.rows[0] ?? null })
    }

    const result = await client.query(
      `SELECT wp.content_id, wp.position_seconds, wp.duration_seconds, wp.completed,
              wp.updated_at, c.title, c.type, c.poster
       FROM watch_progress wp
       JOIN content c ON c.id = wp.content_id
       WHERE wp.user_id = $1 AND wp.completed = false AND c.is_removed = false
       ORDER BY wp.updated_at DESC
       LIMIT 50`,
      [session.userId]
    )
    return NextResponse.json({ items: result.rows })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load progress"
    return NextResponse.json({ error: message }, { status: 500 })
  } finally {
    client.release()
  }
}

export async function POST(req: Request) {
  const session = await requireSession()
  const body = await req.json().catch(() => null)

  const contentId = typeof body?.contentId === "string" ? body.contentId : null
  const position = Number(body?.position)
  const duration = Number(body?.duration)

  if (!contentId || !Number.isFinite(position) || !Number.isFinite(duration)) {
    return NextResponse.json(
      { error: "contentId, position and duration are required" },
      { status: 400 }
    )
  }

  const safePosition = Math.max(0, Math.floor(position))
  const safeDuration = Math.max(0, Math.floor(duration))
  const completed = isCompleted(safePosition, safeDuration)

  const client = await getClient()
  if (!client) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }

  try {
    await setUserContext(client, session.userId)
    await client.query(
      `INSERT INTO watch_progress
         (user_id, content_id, position_seconds, duration_seconds, completed)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, content_id)
       DO UPDATE SET position_seconds = EXCLUDED.position_seconds,
                     duration_seconds = EXCLUDED.duration_seconds,
                     completed = EXCLUDED.completed,
                     updated_at = now()`,
      [session.userId, contentId, safePosition, safeDuration, completed]
    )
    return NextResponse.json({ ok: true, completed })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save progress"
    return NextResponse.json({ error: message }, { status: 500 })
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
      "DELETE FROM watch_progress WHERE user_id = $1 AND content_id = $2",
      [session.userId, contentId]
    )
    return NextResponse.json({ ok: true })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete progress"
    return NextResponse.json({ error: message }, { status: 500 })
  } finally {
    client.release()
  }
}
