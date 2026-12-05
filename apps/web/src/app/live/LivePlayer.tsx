"use client"

import { useMemo, useState } from "react"
import { Tv, Radio } from "lucide-react"
import type { EpgEntry, LiveChannel } from "@/types"
import { MobilePlayer } from "@/components/player/MobilePlayer"

function activeEpg(epg: EpgEntry[], channelId: string) {
  const now = Date.now()
  return epg.find((e) => e.channel_id === channelId && +new Date(e.starts_at) <= now && +new Date(e.ends_at) > now)
}

export default function LivePlayer({ channels, epg }: { channels: LiveChannel[]; epg: EpgEntry[] }) {
  const groups = useMemo(() => {
    const map = new Map<string, LiveChannel[]>()
    for (const ch of channels) {
      const g = ch.group_title || "Live"
      map.set(g, [...(map.get(g) || []), ch])
    }
    return [...map.entries()]
  }, [channels])

  const [active, setActive] = useState<LiveChannel | null>(channels[0] || null)

  return (
    <div className="min-h-screen bg-bg px-4 pb-10 pt-20">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl"><Radio size={24} className="text-red-400" /> Live TV</h1>
          <p className="mt-1 text-sm text-text-muted">M3U/M3U8 channels with EPG. Import channels via <code className="rounded bg-surface-2 px-1">POST /api/live/import</code>.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {active ? (
              <>
                <MobilePlayer src={active.stream_url} type={active.stream_url.endsWith(".m3u8") ? "hls" : "direct"} title={active.name} poster={active.logo || undefined} />
                <div className="mt-3 rounded-xl border border-border bg-surface p-4">
                  <h2 className="font-semibold">{active.name}</h2>
                  <p className="text-xs text-text-muted">{active.group_title || "Live channel"}</p>
                  {(() => {
                    const now = activeEpg(epg, active.id)
                    return now ? <p className="mt-2 text-sm text-text">Now: {now.title}{now.description ? ` — ${now.description}` : ""}</p> : null
                  })()}
                </div>
              </>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-xl border border-border bg-surface text-text-muted">
                <div className="text-center"><Tv size={40} className="mx-auto mb-3 opacity-40" /><p>No channels imported yet.</p></div>
              </div>
            )}
          </div>

          <aside className="max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-surface p-3">
            {groups.length === 0 && <p className="p-4 text-sm text-text-muted">No live channels. Admins can POST M3U to <code>/api/live/import</code>.</p>}
            {groups.map(([group, items]) => (
              <div key={group} className="mb-4">
                <h3 className="mb-2 px-2 text-xs font-bold uppercase tracking-wider text-text-muted">{group}</h3>
                <div className="space-y-1">
                  {items.map((ch) => {
                    const now = activeEpg(epg, ch.id)
                    const selected = active?.id === ch.id
                    return (
                      <button key={ch.id} onClick={() => setActive(ch)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${selected ? "bg-primary/15 text-red-300" : "hover:bg-surface-2 text-text"}`}>
                        {ch.logo ? <img src={ch.logo} alt="" className="h-8 w-8 rounded object-contain bg-black/30" /> : <div className="flex h-8 w-8 items-center justify-center rounded bg-surface-2"><Tv size={14} /></div>}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{ch.name}</div>
                          {now && <div className="truncate text-[11px] text-text-muted">{now.title}</div>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </aside>
        </div>
      </div>
    </div>
  )
}
