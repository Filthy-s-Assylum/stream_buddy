"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, Clock, Film, LoaderCircle, Play, Trash2 } from "lucide-react"
import { MobilePlayer } from "@/components/player/MobilePlayer"

interface DownloadItemProps {
  id: string
  contentId: string
  status: string
  title: string
  type: string
  poster: string | null
  hls_url: string | null
  stream_url: string | null
  magnet_url: string | null
  caption_url: string | null
  caption_languages: string[]
  downloaded_at: Date | null
  file_path: string | null
  file_size_bytes: number | null
  mime_type: string | null
  error: string | null
}

function localPlaybackUrl(id: string, filePath: string | null): string | null {
  if (!filePath) return null
  const name = filePath.split("/").pop()
  if (!name) return null
  return `/api/downloads/${id}/file/${encodeURIComponent(name)}`
}

export default function DownloadItem({
  id,
  contentId,
  status,
  title,
  type,
  poster,
  hls_url,
  stream_url,
  magnet_url,
  caption_url,
  caption_languages,
  downloaded_at,
  file_path,
  file_size_bytes,
  mime_type,
  error,
}: DownloadItemProps) {
  const router = useRouter()
  const [playing, setPlaying] = useState(false)
  const [removing, setRemoving] = useState(false)

  const localUrl = useMemo(() => localPlaybackUrl(id, file_path), [id, file_path])
  const localKind = localUrl?.endsWith(".m3u8") || mime_type === "application/vnd.apple.mpegurl" ? "hls" : "direct"

  const sources = [
    ...(localUrl ? [{ kind: localKind as "hls" | "direct", url: localUrl, label: "Offline" }] : []),
    ...(hls_url ? [{ kind: "hls" as const, url: hls_url, label: "HLS" }] : []),
    ...(stream_url ? [{ kind: "direct" as const, url: stream_url, label: "Direct" }] : []),
    ...(magnet_url ? [{ kind: "torrent" as const, url: magnet_url, label: "P2P" }] : []),
  ]

  const captions = caption_url ? [{ label: "English", src: caption_url, lang: "en" }] : []
  const hasTorrent = sources.some((source) => source.kind === "torrent")
  const hasStream = sources.some((source) => source.kind !== "torrent")

  const handleRemove = async () => {
    setRemoving(true)
    const res = await fetch(`/api/downloads?contentId=${encodeURIComponent(contentId)}`, { method: "DELETE" })
    setRemoving(false)
    if (res.ok) router.refresh()
  }

  return (
    <article className="bg-surface rounded-xl border border-border p-4 shadow-sm transition hover:border-border/60">
      <div className="flex items-start gap-4">
        <div className="relative w-24 h-36 shrink-0 overflow-hidden rounded-lg bg-surface-2">
          {poster ? (
            <img src={poster} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-text-muted">
              <Film size={32} className="opacity-50" />
            </div>
          )}
          {status === "completed" && (
            <div className="absolute bottom-1 left-1 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white backdrop-blur">
              <Clock size={10} /> Offline
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                type === "movie"
                  ? "border border-green-900/40 bg-green-900/30 text-green-300"
                  : type === "series"
                    ? "border border-blue-900/40 bg-blue-900/30 text-blue-300"
                    : "border border-purple-900/40 bg-purple-900/30 text-purple-300"
              }`}
            >
              {type === "movie" ? "Movie" : type === "series" ? "Series" : type === "anime" ? "Anime" : "Kids"}
            </span>
            {status === "pending" && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-900/40 bg-amber-900/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                <LoaderCircle size={10} className="animate-spin" /> Downloading
              </span>
            )}
            {status === "failed" && (
              <span className="inline-flex items-center gap-1 rounded border border-red-900/40 bg-red-900/30 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                <AlertCircle size={10} /> Failed
              </span>
            )}
            {hasTorrent && !localUrl && (
              <span className="rounded border border-[#E50914]/40 bg-[#E50914]/20 px-2 py-0.5 text-[10px] font-semibold text-[#E50914]">
                P2P fallback
              </span>
            )}
          </div>

          <h3 className="mb-1 truncate font-semibold text-text">{title}</h3>
          <div className="mb-3 flex items-center gap-3 text-xs text-text-muted">
            {file_size_bytes ? <span>{(file_size_bytes / 1048576).toFixed(1)} MB</span> : null}
            {caption_url && <span>Captions</span>}
            {localUrl && <span>Local file</span>}
          </div>
          {status === "failed" && error && <p className="mb-3 text-xs text-red-400">{error}</p>}

          <div className="flex items-center gap-3">
            <button
              onClick={() => setPlaying(!playing)}
              disabled={status !== "completed" && !hasStream && !hasTorrent}
              className="flex items-center gap-2 rounded-xl bg-[#E50914] px-4 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play size={16} />
              {playing ? "Collapse" : status === "completed" ? "Play offline" : "Play"}
            </button>
            <button
              onClick={handleRemove}
              disabled={removing}
              className="rounded p-2 text-text-muted transition hover:bg-red-900/20 hover:text-red-400"
              aria-label="Remove download"
            >
              {removing ? <LoaderCircle size={16} className="animate-spin text-red-400" /> : <Trash2 size={16} />}
            </button>
          </div>
        </div>
      </div>

      {playing && (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/40 p-2">
          <MobilePlayer
            src={localUrl || stream_url || hls_url || ""}
            type={localUrl ? localKind : stream_url && !stream_url.endsWith(".m3u8") ? "direct" : "hls"}
            magnetUrl={!localUrl ? magnet_url || undefined : undefined}
            sources={sources}
            poster={poster || undefined}
            title={title}
            captions={captions}
          />
          {status === "completed" && localUrl && (
            <p className="mt-2 text-[10px] text-green-400">Playing from local offline storage.</p>
          )}
          {!hasStream && hasTorrent && !localUrl && (
            <p className="mt-2 text-[10px] text-amber-400">P2P torrent playback — keep this page open while seeding.</p>
          )}
        </div>
      )}
    </article>
  )
}
