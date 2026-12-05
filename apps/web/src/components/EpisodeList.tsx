"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { Calendar, Clock, Play } from "lucide-react"
import type { Episode } from "@/types"

interface EpisodeListProps {
  contentId: string
  episodes: Episode[]
  activeEpisodeId?: string | null
}

function episodeLabel(episode: Episode) {
  return `S${String(episode.season).padStart(2, "0")}E${String(episode.episode).padStart(2, "0")}`
}

/** Season selector + episode rail, modelled on NETFLY's series detail view. */
export function EpisodeList({ contentId, episodes, activeEpisodeId }: EpisodeListProps) {
  const seasons = useMemo(
    () => [...new Set(episodes.map((episode) => episode.season))].sort((a, b) => a - b),
    [episodes]
  )
  const active = episodes.find((episode) => episode.id === activeEpisodeId)
  const [season, setSeason] = useState(active?.season ?? seasons[0] ?? 1)

  if (episodes.length === 0) return null

  const visible = episodes.filter((episode) => episode.season === season)

  return (
    <section id="episodes" className="mt-6 rounded-xl border border-border bg-surface p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Episodes</h2>
          <p className="text-xs text-text-muted">
            {episodes.length} episode{episodes.length === 1 ? "" : "s"} across {seasons.length} season
            {seasons.length === 1 ? "" : "s"}
          </p>
        </div>
        {seasons.length > 1 && (
          <label className="flex items-center gap-2 text-xs text-text-muted">
            Season
            <select
              value={season}
              onChange={(event) => setSeason(Number(event.target.value))}
              className="rounded-lg border border-border bg-surface-2 px-2 py-1.5 text-sm text-text"
            >
              {seasons.map((value) => (
                <option key={value} value={value}>
                  Season {value}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="space-y-2">
        {visible.map((episode) => {
          const isActive = episode.id === activeEpisodeId
          return (
            <Link
              key={episode.id}
              href={`/content/${contentId}?episode=${episode.id}#player`}
              className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                isActive
                  ? "border-primary/50 bg-primary/10"
                  : "border-border/70 bg-surface-2/50 hover:border-border hover:bg-surface-2"
              }`}
            >
              <div className="relative h-20 w-32 flex-shrink-0 overflow-hidden rounded-lg bg-black/40">
                {episode.still_url ? (
                  <img src={episode.still_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-text-muted">
                    <Play size={20} />
                  </div>
                )}
                <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {episodeLabel(episode)}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`truncate text-sm font-semibold ${isActive ? "text-primary" : "text-text"}`}>
                    {episode.title}
                  </h3>
                  {isActive && <span className="text-[10px] font-bold uppercase tracking-wide text-primary">Playing</span>}
                </div>
                {episode.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-text-muted">{episode.description}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-text-muted">
                  {episode.runtime_seconds ? (
                    <span className="flex items-center gap-1">
                      <Clock size={11} /> {Math.round(episode.runtime_seconds / 60)} min
                    </span>
                  ) : null}
                  {episode.air_date ? (
                    <span className="flex items-center gap-1">
                      <Calendar size={11} /> {episode.air_date}
                    </span>
                  ) : null}
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
