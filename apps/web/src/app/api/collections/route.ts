import { NextResponse } from "next/server"
import { getCollectionRows, type CollectionTab } from "@/lib/content"
import { requireAdmin, getSession } from "@/lib/auth/session"
import { getClient, query, setUserContext } from "@/lib/db/pool"

const TABS: CollectionTab[] = ["home", "movie", "series", "anime", "kids"]

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const tabRaw = new URL(req.url).searchParams.get("tab") || "home"
  const tab = TABS.includes(tabRaw as CollectionTab) ? (tabRaw as CollectionTab) : "home"
  const rows = await getCollectionRows(tab, 24)
  return NextResponse.json({ tab, rows })
}

export async function POST(req: Request) {
  const session = await requireAdmin()
  const body = await req.json().catch(() => null)
  const slug = typeof body?.slug === "string" ? body.slug.trim() : ""
  const title = typeof body?.title === "string" ? body.title.trim() : ""
  const tab: CollectionTab = TABS.includes(body?.tab) ? body.tab : "home"
  if (!slug || !title) return NextResponse.json({ error: "slug and title required" }, { status: 400 })

  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    const result = await client.query(
      `INSERT INTO collections (slug, title, subtitle, tab, sort_order, more_path)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title,
         subtitle = EXCLUDED.subtitle, tab = EXCLUDED.tab,
         sort_order = EXCLUDED.sort_order, more_path = EXCLUDED.more_path,
         is_active = true, updated_at = now()
       RETURNING *`,
      [slug, title, body?.subtitle ?? null, tab, Number(body?.sort_order ?? 0) || 0, body?.more_path ?? null]
    )
    return NextResponse.json({ item: result.rows[0] }, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 })
  } finally {
    client.release()
  }
}

export async function PATCH(req: Request) {
  const session = await requireAdmin()
  const body = await req.json().catch(() => null)
  const id = typeof body?.id === "string" ? body.id : ""
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })

  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    const result = await client.query(
      `UPDATE collections SET
         title = coalesce($2, title),
         subtitle = coalesce($3, subtitle),
         tab = coalesce($4, tab),
         sort_order = coalesce($5, sort_order),
         more_path = coalesce($6, more_path),
         is_active = coalesce($7, is_active),
         updated_at = now()
       WHERE id = $1 RETURNING *`,
      [
        id,
        body?.title ?? null,
        body?.subtitle ?? null,
        TABS.includes(body?.tab) ? body.tab : null,
        body?.sort_order === undefined ? null : Number(body.sort_order),
        body?.more_path ?? null,
        typeof body?.is_active === "boolean" ? body.is_active : null,
      ]
    )
    if (!result.rows.length) return NextResponse.json({ error: "Not found" }, { status: 404 })
    return NextResponse.json({ item: result.rows[0] })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 })
  } finally {
    client.release()
  }
}

export async function DELETE(req: Request) {
  const session = await requireAdmin()
  const id = new URL(req.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })

  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    await client.query("DELETE FROM collections WHERE id = $1", [id])
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 })
  } finally {
    client.release()
  }
}

/** Admin helper: is the caller an admin? Used by the profile UI. */
export async function isAdmin() {
  const session = await getSession()
  return session?.role === "admin"
}

export { query }
