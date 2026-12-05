import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/session"
import { getClient, setUserContext } from "@/lib/db/pool"

function parseM3U(text: string) {
  const lines = text.split(/\r?\n/)
  const channels: Array<Record<string, string | null>> = []
  let meta: Record<string, string> = {}
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith("#EXTINF")) {
      const name = line.split(",").pop()?.trim() || "Channel"
      const logo = line.match(/tvg-logo="([^"]*)"/i)?.[1] || null
      const group = line.match(/group-title="([^"]*)"/i)?.[1] || null
      const epgId = line.match(/tvg-id="([^"]*)"/i)?.[1] || null
      meta = { name, logo: logo || "", group: group || "", epgId: epgId || "" }
    } else if (!line.startsWith("#")) {
      if (meta.name) {
        channels.push({ name: meta.name, stream_url: line, logo: meta.logo || null, group_title: meta.group || null, epg_id: meta.epgId || null })
        meta = {}
      }
    }
  }
  return channels
}

export async function POST(req: Request) {
  const session = await requireAdmin()
  const body = await req.json().catch(() => null)
  const m3u = typeof body?.m3u === "string" ? body.m3u : ""
  const url = typeof body?.url === "string" ? body.url : ""
  let text = m3u
  if (!text && url) {
    const res = await fetch(url, { headers: { "user-agent": "FlameTv/1.0" } })
    if (!res.ok) return NextResponse.json({ error: `Fetch failed: ${res.status}` }, { status: 400 })
    text = await res.text()
  }
  if (!text) return NextResponse.json({ error: "m3u or url required" }, { status: 400 })

  const channels = parseM3U(text).slice(0, 500)
  const client = await getClient()
  if (!client) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  try {
    await setUserContext(client, session.userId)
    let imported = 0
    for (let i = 0; i < channels.length; i++) {
      const c = channels[i]
      const slug = (c.name || `ch-${i}`).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80) || `ch-${i}`
      await client.query(
        `INSERT INTO live_channels (slug, name, group_title, logo, epg_id, stream_url, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, group_title=EXCLUDED.group_title,
           logo=EXCLUDED.logo, epg_id=EXCLUDED.epg_id, stream_url=EXCLUDED.stream_url, updated_at=now()`,
        [slug, c.name, c.group_title, c.logo, c.epg_id, c.stream_url, i]
      )
      imported++
    }
    return NextResponse.json({ ok: true, imported })
  } finally {
    client.release()
  }
}
