"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  Play,
  Film,
  Trash2,
  Clock,
} from "lucide-react"
import { MobilePlayer } from "@/components/player/MobilePlayer"

interface DownloadItemProps {
  id: string
  contentId: string
  title: string
  type: string
  poster: string | null
  hls_url: string | null
  stream_url: string | null
  magnet_url: string | null
  caption_url: string | null
  caption_languages: string[]
  downloaded_at: Date | null
  file_size_bytes: number | null
}

export default function DownloadItem({
  id,
  contentId,
  title,
  type,
  poster,
  hls_url,
  stream_url,
  magnet_url,
  caption_url,
  caption_languages,
  downloaded_at,
  file_size_bytes,
}: DownloadItemProps) {
  const router = useRouter()
  const [playing, setPlaying] = useState(false)
  const [removing, setRemoving] = useState(false)

  const sources = [
    ...(hls_url ? [{ kind: "hls" as const, url: hls_url, label: "HLS" }] : []),
    ...(stream_url
      ? [{ kind: "direct" as const, url: stream_url, label: "Direct" }]
      : []),
    ...(magnet_url
      ? [{ kind: "torrent" as const, url: magnet_url, label: "P2P" }]
      : []),
  ]

  const captions = caption_url
    ? [{ label: "English", src: caption_url, lang: "en" }]
    : []

  const hasTorrent = sources.some((s) => s.kind === "torrent")
  const hasStream = sources.some((s) => s.kind !== "torrent")

  const handleRemove = async () => {
    setRemoving(true)
    const res = await fetch(
      `/api/downloads?contentId=${encodeURIComponent(contentId)}`,
      { method: "DELETE" }
    )
    setRemoving(false)
    if (res.ok) {
      router.refresh()
    }
  }

  return (
    <article
      className="bg-surface rounded-xl border border-border p-4 shadow-sm transition hover:border-border/60"
    >
      <div className="flex items-start gap-4">
        <div className="relative w-24 h-36 shrink-0 overflow-hidden rounded-lg bg-surface-2">
          {poster ? (
            <img
              src={poster}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-text-muted">
              <Film size={32} className="opacity-50" />
            </div>
          )}
          {downloaded_at && (
            <div className="absolute bottom-1 left-1 bg-black/60 backdrop-blur text-[10px] text-white px-1.5 py-0.5 rounded">
              <Clock size={10} className="mr-1" /> Offline
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                type === "movie"
                  ? "bg-green-900/30 text-green-300 border border-green-900/40"
                  : type === "series"
                  ? "bg-blue-900/30 text-blue-300 border border-blue-900/40"
                  : "bg-purple-900/30 text-purple-300 border border-purple-900/40"
              }`}
            >
              {type === "movie" ? "Movie" : type === "series" ? "Series" : "Anime"}
            </span>
            {hasTorrent && (
              <span className="px-2 py-0.5 rounded bg-[#E50914]/20 text-[#E50914] border border-[#E50914]/40 text-[10px] font-semibold">
                🌐 Torrent
              </span>
            )}
            {!hasStream && hasTorrent && (
              <span className="px-2 py-0.5 rounded bg-amber-900/30 text-amber-300 border border-amber-900/40 text-[10px] font-semibold">
                P2P only
              </span>
            )}
          </div>
          <h3 className="font-semibold text-text mb-1 truncate">{title}</h3>
          <div className="flex items-center gap-3 text-xs text-text-muted mb-3">
            {file_size_bytes && (
              <span>
                {(file_size_bytes / 1048576).toFixed(1)} MB
              </span>
            )}
            {caption_url && <span>💬 Captions</span>}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setPlaying(!playing)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E50914] text-white text-sm font-semibold hover:bg-red-600 transition shadow"
            >
              {playing ? null : <Play size={16} className="mr-1" />}
              {playing ? "Collapse" : "Play offline"}
            </button>
            <button
              onClick={handleRemove}
              disabled={removing}
              className="p-2 rounded text-text-muted hover:text-red-400 hover:bg-red-900/20 transition"
              aria-label="Remove download"
            >
              {removing ? (
                <span className="flex items-center gap-1 text-[10px] text-red-400">
                  <span className="animate-spin">⟳</span>
                </span>
              ) : (
                <Trash2 size={16} />
              )}
            </button>
          </div>
        </div>
      </div>

      {playing && (
        <div className="mt-4 bg-black/40 rounded-xl p-2 border border-white/10">
          <MobilePlayer
            src={stream_url || hls_url || ""}
            type={
              stream_url && !stream_url.endsWith(".m3u8")
                ? "direct"
                : hls_url
                ? "hls"
                : "direct"
            }
            magnetUrl={magnet_url || undefined}
            sources={sources}
            poster={poster || undefined}
            title={title}
            captions={captions}
            onError={(msg) => {
              // fall back to torrent if stream fails
              if (hasTorrent && !hasStream) {
                // handled by player's "Try torrent source" button
              }
            }}
          />
          {!hasStream && hasTorrent && (
            <p className="mt-2 text-[10px] text-amber-400">
              P2P torrent playback — keep this page open while seeding.
            </p>
          )}
        </div>
      )}
    </article>
  )
}
