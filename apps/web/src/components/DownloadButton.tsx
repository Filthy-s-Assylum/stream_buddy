"use client"

import { useEffect, useState } from "react"
import { AlertCircle, CheckCircle2, Download, LoaderCircle } from "lucide-react"

export interface DownloadButtonProps {
  contentId: string
}

type DownloadStatus = "idle" | "pending" | "completed" | "failed"

export function DownloadButton({ contentId }: DownloadButtonProps) {
  const [status, setStatus] = useState<DownloadStatus>("idle")
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const res = await fetch(`/api/downloads?contentId=${encodeURIComponent(contentId)}`, { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        const item = data.items?.[0]
        if (!active || !item) return
        setStatus(item.status ?? "idle")
        setError(item.error ?? "")
      } catch {
        // Ignore: button can still trigger a download.
      }
    }
    load()
    return () => {
      active = false
    }
  }, [contentId])

  useEffect(() => {
    if (status !== "pending") return
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/downloads?contentId=${encodeURIComponent(contentId)}`, { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        const item = data.items?.[0]
        if (!item) return
        setStatus(item.status ?? "pending")
        setError(item.error ?? "")
      } catch {
        // Keep polling; transient failures are common on flaky networks.
      }
    }, 2500)
    return () => clearInterval(timer)
  }, [contentId, status])

  const handleDownload = async () => {
    setStatus("pending")
    setError("")
    try {
      const res = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Download failed")
        setStatus("failed")
        return
      }
      setStatus(data.status || "pending")
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Download failed")
      setStatus("failed")
    }
  }

  const busy = status === "pending"
  const completed = status === "completed"
  const failed = status === "failed"

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={handleDownload}
        disabled={busy}
        className={`flex items-center gap-2 rounded-xl px-5 py-3 font-semibold shadow-lg transition ${
          completed
            ? "bg-green-600 text-white hover:bg-green-700"
            : failed
              ? "bg-red-600 text-white hover:bg-red-700"
              : "bg-[#E50914] text-white hover:bg-red-600"
        } ${busy ? "cursor-not-allowed opacity-75" : ""}`}
        title={completed ? "Downloaded for offline playback" : "Download for offline playback"}
      >
        {busy ? (
          <LoaderCircle size={20} className="animate-spin" />
        ) : completed ? (
          <CheckCircle2 size={20} />
        ) : failed ? (
          <AlertCircle size={20} />
        ) : (
          <Download size={20} />
        )}
        {busy ? "Downloading…" : completed ? "Downloaded" : failed ? "Retry download" : "Download"}
      </button>
      {failed && error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  )
}
