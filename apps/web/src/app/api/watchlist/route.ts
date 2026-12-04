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
      "SELECT content_id FROM watchlist WHERE user_id = $1",
      [session.userId]
    )
    return NextResponse.json({ items: rows.rows.map((r) => r.content_id) })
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
    await client.query(
      `INSERT INTO watchlist (user_id, content_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, content_id) DO NOTHING`,
      [session.userId, contentId]
    )
    return NextResponse.json({ ok: true })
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
      "DELETE FROM watchlist WHERE user_id = $1 AND content_id = $2",
      [session.userId, contentId]
    )
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  } finally {
    client.release()
  }
}
