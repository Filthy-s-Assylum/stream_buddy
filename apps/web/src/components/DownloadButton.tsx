"use client"

import { useState } from "react"
import { Download, CheckCircle2 } from "lucide-react"

export interface DownloadButtonProps {
  contentId: string
}

export function DownloadButton({ contentId }: DownloadButtonProps) {
  const [status, setStatus] = useState<"idle" | "downloading" | "completed" | "error">("idle")
  const [error, setError] = useState("")

  const handleDownload = async () => {
    setStatus("downloading")
    setError("")
    try {
      const res = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentId }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error || "Download failed")
        setStatus("error")
        return
      }
      setStatus("completed")
    } catch (err: any) {
      setError(err.message || "Download failed")
      setStatus("error")
    }
  }

  return (
    <div className="flex items-center gap-3">
      {status === "completed" ? (
        <button
          onClick={handleDownload}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700 transition shadow-lg"
          title="Downloaded for offline playback (link/torrent)"
        >
          <CheckCircle2 size={20} />
          Downloaded
        </button>
      ) : (
        <>
          <button
            onClick={handleDownload}
            disabled={status === "downloading"}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-semibold transition shadow-lg ${
              status === "error"
                ? "bg-red-600 text-white hover:bg-red-700"
                : "bg-[#E50914] text-white hover:bg-red-600"
            } ${status === "downloading" ? "opacity-70 cursor-not-allowed" : ""}`}
          >
            {status === "downloading" ? (
              <Download size={20} className="animate-spin" />
            ) : (
              <Download size={20} />
            )}
            {status === "downloading" ? "Downloading…" : "Download"}
          </button>
          {status === "error" && error && (
            <span className="text-xs text-red-400">{error}</span>
          )}
        </>
      )}
    </div>
  )
}
