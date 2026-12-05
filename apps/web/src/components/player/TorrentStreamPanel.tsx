"use client"

import { useRef, useState } from "react"
import { Copy, Download, ExternalLink, ShieldAlert } from "lucide-react"
import { useTorrentPlayback } from "./use-torrent-playback"

interface TorrentStreamPanelProps {
  torrentUrl: string
  filePath?: string | null
  title: string
  sourceDownloadUrl?: string | null
}

export function TorrentStreamPanel({ torrentUrl, filePath, title, sourceDownloadUrl }: TorrentStreamPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  const [copied, setCopied] = useState(false)
  const playback = useTorrentPlayback(torrentUrl, videoRef, started, filePath)

  async function copyMagnet() {
    if (!playback.magnetUri) return
    try {
      await navigator.clipboard.writeText(playback.magnetUri)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={`Peer-to-peer playback for ${title}`}>
      <div className="aspect-video bg-black">
        <video
          ref={videoRef}
          className="h-full w-full"
          controls
          playsInline
          preload="metadata"
          aria-label={`Play ${title} from peers`}
        />
      </div>

      <div className="flex flex-col gap-3 p-4">
        {!started ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-2 p-3" role="note">
              <ShieldAlert size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-text-muted">
                Peer-to-peer playback connects your browser directly to other peers. They may see your IP address, and your browser can upload pieces while the page stays open.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStarted(true)}
              className="self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-text transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Start P2P playback
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-text-muted" role={playback.state === "error" ? "alert" : "status"}>
                {playback.state === "starting" && "Preparing the browser torrent client…"}
                {playback.state === "connecting" && "Looking for peers…"}
                {playback.state === "streaming" && `${playback.peers} peers · ${Math.round(playback.progress * 100)}% downloaded`}
                {playback.state === "error" && playback.error}
              </p>
              {playback.state === "streaming" && (
                <span className="font-mono text-xs text-text-muted">↓ {(playback.downloadSpeed / 1024).toFixed(0)} KB/s</span>
              )}
            </div>
            {playback.state === "streaming" && (
              <progress
                className="h-1.5 w-full accent-primary"
                max={1}
                value={playback.progress}
                aria-label="Torrent download progress"
              />
            )}
            {playback.state === "error" && (
              <button
                type="button"
                onClick={() => setStarted(false)}
                className="self-start rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2"
              >
                Try again
              </button>
            )}
            <div className="flex flex-wrap gap-2">
              {playback.magnetUri && (
                <>
                  <button
                    type="button"
                    onClick={copyMagnet}
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2"
                  >
                    <Copy size={15} aria-hidden="true" /> {copied ? "Copied magnet" : "Copy magnet"}
                  </button>
                  <a
                    href={playback.magnetUri}
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2"
                  >
                    Open magnet <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </>
              )}
              {playback.state === "streaming" && (
                <button
                  type="button"
                  onClick={playback.saveFile}
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2"
                >
                  <Download size={15} aria-hidden="true" />
                  {playback.downloadProgress === null ? "Save video" : `Saving ${Math.round(playback.downloadProgress * 100)}%`}
                </button>
              )}
              {sourceDownloadUrl && (
                <a
                  href={sourceDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2"
                >
                  Direct file <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
            </div>
            {playback.downloadError && <p role="alert" className="text-xs text-text-muted">{playback.downloadError}</p>}
          </>
        )}
      </div>
    </section>
  )
}
