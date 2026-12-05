import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth/session"
import { getClient, setUserContext } from "@/lib/db/pool"
import { createFileResponse, resolveDownloadFile } from "@/lib/offline"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

async function loadDownload(id: string) {
  const session = await getSession()
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }

  const client = await getClient()
  if (!client) return { error: NextResponse.json({ error: "Database unavailable" }, { status: 503 }) }

  try {
    await setUserContext(client, session.userId)
    const result = await client.query(
      `SELECT id, file_path, status FROM downloads
       WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [id, session.userId]
    )
    const row = result.rows[0]
    if (!row) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) }
    if (row.status !== "completed" || !row.file_path) {
      return { error: NextResponse.json({ error: "Download is not ready" }, { status: 409 }) }
    }
    return { session, row }
  } finally {
    client.release()
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string; path: string[] }> }
) {
  const { id, path: segments } = await context.params
  const loaded = await loadDownload(id)
  if ("error" in loaded) return loaded.error

  try {
    const file = await resolveDownloadFile(loaded.row.file_path, segments, loaded.session.userId, id)
    return await createFileResponse({
      absolutePath: file.absolutePath,
      size: file.size,
      mimeType: file.mimeType,
      rangeHeader: req.headers.get("range"),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "File unavailable"
    return NextResponse.json({ error: message }, { status: 404 })
  }
}

export async function HEAD(
  _req: Request,
  context: { params: Promise<{ id: string; path: string[] }> }
) {
  const { id, path: segments } = await context.params
  const loaded = await loadDownload(id)
  if ("error" in loaded) return loaded.error

  try {
    const file = await resolveDownloadFile(loaded.row.file_path, segments, loaded.session.userId, id)
    return new Response(null, {
      status: 200,
      headers: {
        "content-type": file.mimeType,
        "content-length": String(file.size),
        "accept-ranges": "bytes",
        "cache-control": "private, no-store",
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "File unavailable"
    return NextResponse.json({ error: message }, { status: 404 })
  }
}
