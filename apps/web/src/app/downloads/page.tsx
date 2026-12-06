import { getClient, setUserContext } from "@/lib/db/pool"
import { getSession } from "@/lib/auth/session"
import { redirect } from "next/navigation"
import DownloadItem from "./DownloadItem"
import { Download } from "lucide-react"

export const dynamic = "force-dynamic"

interface DownloadRow {
  id: string
  content_id: string
  status: string
  downloaded_at: Date | null
  file_path: string | null
  file_size_bytes: number | null
  mime_type: string | null
  error: string | null
  created_at: Date
  title: string
  type: string
  poster: string | null
  hls_url: string | null
  stream_url: string | null
  magnet_url: string | null
  caption_url: string | null
  caption_languages: string[]
}

export default async function DownloadsPage() {
  const session = await getSession()
  if (!session) {
    redirect("/login")
  }

  const client = await getClient()
  let downloads: DownloadRow[] = []
  if (!client) {
    // Database unavailable (e.g. VPN tunnel down) — render empty library
    downloads = []
  } else {
    try {
      await setUserContext(client, session.userId)
      const result = await client.query(
        `SELECT d.id, d.content_id, d.status, d.downloaded_at, d.file_path,
                d.file_size_bytes, d.mime_type, d.error, d.created_at,
                c.title, c.type, c.poster, c.hls_url, c.stream_url, c.magnet_url,
                c.caption_url, c.caption_languages
         FROM downloads d
         JOIN content c ON c.id = d.content_id
         WHERE d.user_id = $1
         ORDER BY d.created_at DESC`,
        [session.userId]
      )
      downloads = result.rows as unknown as DownloadRow[]
    } finally {
      client.release()
    }
  }

  return (
      <div className="min-h-screen bg-bg px-4 pb-4 pt-20">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold">Downloads</h1>
              <p className="text-text-muted text-sm">
                Your offline-ready library. Tap an item to play (HLS, direct link, or torrent).
              </p>
            </div>
            <a
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-surface text-text text-sm font-medium hover:bg-surface-2 transition"
            >
              <span className="text-[12px]">← Browse</span>
            </a>
          </div>

          {downloads.length === 0 ? (
            <div className="text-center py-24 text-text-muted">
              <Download size={48} className="mx-auto mb-4 opacity-40" />
              <p className="text-lg">No downloads yet</p>
              <p className="text-sm mt-2">
                Download items from any content page to play them offline.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {downloads.map((item) => (
                <DownloadItem
                  key={item.id}
                  {...item}
                  contentId={item.content_id}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    )
}
