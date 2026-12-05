import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/session"
import { getClient, setUserContext } from "@/lib/db/pool"

export async function POST(req: Request) {
  const session = await requireAdmin()
  const body = await req.json().catch(() => null)
  const collectionId = typeof body?.collectionId === "string" ? body.collectionId : ""
  const contentId = typeof body?.contentId === "string" ? body.contentId : ""
  const sortOrder = Number(body?.sortOrder ?? 0) || 0
  if (!collectionId || !contentId) {
    return NextResponse.json({ error: "collectionId and contentId required" }, { status: 400 })
  }

  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    await client.query(
      `INSERT INTO collection_items (collection_id, content_id, sort_order)
       VALUES ($1, $2, $3)
       ON CONFLICT (collection_id, content_id) DO UPDATE SET sort_order = EXCLUDED.sort_order`,
      [collectionId, contentId, sortOrder]
    )
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 })
  } finally {
    client.release()
  }
}

export async function DELETE(req: Request) {
  const session = await requireAdmin()
  const url = new URL(req.url)
  const collectionId = url.searchParams.get("collectionId")
  const contentId = url.searchParams.get("contentId")
  if (!collectionId || !contentId) {
    return NextResponse.json({ error: "collectionId and contentId required" }, { status: 400 })
  }
  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    await client.query("DELETE FROM collection_items WHERE collection_id = $1 AND content_id = $2", [collectionId, contentId])
    return NextResponse.json({ ok: true })
  } finally {
    client.release()
  }
}
