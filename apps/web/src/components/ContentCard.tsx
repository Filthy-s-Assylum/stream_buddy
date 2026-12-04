"use client"

import Link from "next/link"
import { Film, Play } from "lucide-react"
import { Content } from "@/types"

export function ContentCard({ content }: { content: Content }) {
  const progress =
    content.position_seconds && content.duration_seconds
      ? Math.min(100, Math.max(0, (content.position_seconds / content.duration_seconds) * 100))
      : 0

  return (
    <Link href={`/content/${content.id}`} className="group flex-shrink-0 w-36 sm:w-40 md:w-44">
      <div className="relative aspect-[2/3] rounded-lg overflow-hidden cursor-pointer bg-surface-2">
        {content.poster ? (
          <img
            src={content.poster}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            alt={content.title}
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Film size={32} className="text-text-muted opacity-50" />
          </div>
        )}

        {content.type === "anime" && (
          <span className="absolute top-2 left-2 rounded bg-purple-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
            ANIME
          </span>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition duration-300 flex flex-col justify-end p-3">
          <button className="flex items-center justify-center gap-2 w-full px-3 py-2 bg-[#E50914] text-white text-sm font-bold rounded hover:bg-red-600 transition">
            <Play size={16} /> Play
          </button>
          <div className="mt-2 flex items-end justify-between text-[10px] font-bold text-white">
            <span>{content.year || "—"}</span>
            {content.rating && <span className="text-red-400">★ {content.rating}</span>}
          </div>
        </div>

        {progress > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/60">
            <div className="h-full bg-[#E50914]" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      <h3 className="mt-2 text-sm font-semibold text-text line-clamp-1">{content.title}</h3>
      <p className="text-[11px] text-text-muted line-clamp-1">
        {content.type === "movie" ? "Movie" : content.type === "series" ? "Series" : "Anime"}
        {content.genres?.length ? ` · ${content.genres.slice(0, 2).join(", ")}` : ""}
      </p>
    </Link>
  )
}
