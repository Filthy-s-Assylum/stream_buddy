"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Plus } from "lucide-react"

export function WatchlistButton({
  contentId,
  initialSaved = false,
}: {
  contentId: string
  initialSaved?: boolean
}) {
  const [saved, setSaved] = useState(initialSaved)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  const toggle = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch(
        saved ? `/api/watchlist?contentId=${encodeURIComponent(contentId)}` : "/api/watchlist",
        {
          method: saved ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: saved ? undefined : JSON.stringify({ contentId }),
        }
      )
      if (res.status === 401) {
        router.push("/login")
        return
      }
      if (res.ok) setSaved(!saved)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
        saved
          ? "border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20"
          : "border-border bg-surface-2 text-text hover:bg-surface"
      } ${busy ? "opacity-60" : ""}`}
      aria-pressed={saved}
    >
      {saved ? <Check size={18} /> : <Plus size={18} />}
      {saved ? "In My List" : "My List"}
    </button>
  )
}
