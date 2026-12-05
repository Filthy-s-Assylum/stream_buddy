import { NextResponse } from "next/server"
import { getLiveData } from "@/lib/content"
import { requireAdmin } from "@/lib/auth/session"
import { getClient, setUserContext } from "@/lib/db/pool"

export const dynamic = "force-dynamic"

export async function GET() {
  const data = await getLiveData()
  return NextResponse.json(data)
}

export async function POST(req: Request) {
  const session = await requireAdmin()
  const body = await req.json().catch(() => null)
  const name = typeof body?.name === "string" ? body.name.trim() : ""
  const streamUrl = typeof body?.stream_url === "string" ? body.stream_url.trim() : ""
  if (!name || !streamUrl) return NextResponse.json({ error: "name and stream_url required" }, { status: 400 })

  const slug = (body?.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")).slice(0, 80)
  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    const result = await client.query(
      `INSERT INTO live_channels (slug, name, group_title, logo, epg_id, stream_url, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, group_title=EXCLUDED.group_title,
         logo=EXCLUDED.logo, epg_id=EXCLUDED.epg_id, stream_url=EXCLUDED.stream_url,
         sort_order=EXCLUDED.sort_order, is_active=true, updated_at=now()
       RETURNING *`,
      [slug, name, body?.group_title ?? null, body?.logo ?? null, body?.epg_id ?? null, streamUrl, Number(body?.sort_order ?? 0) || 0]
    )
    return NextResponse.json({ item: result.rows[0] }, { status: 201 })
  } finally {
    client.release()
  }
}
