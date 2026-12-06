import Link from "next/link"
import { Play, Plus, Clock, Film, Tv, Sparkles, Download, Compass } from "lucide-react"
import type { Content } from "@/types"
import { getCatalog, getCollectionRows, getContinueWatching } from "@/lib/content"
import { getSession } from "@/lib/auth/session"
import { RowSection } from "@/components/RowSection"

export const dynamic = "force-dynamic"

const SHORTCUTS = [
  { href: "/movies", label: "Movies", icon: Film, tone: "from-red-900/70 to-red-500/10" },
  { href: "/series", label: "Series", icon: Tv, tone: "from-blue-900/70 to-blue-500/10" },
  { href: "/anime", label: "Anime", icon: Sparkles, tone: "from-purple-900/70 to-purple-500/10" },
  { href: "/kids", label: "Kids", icon: Sparkles, tone: "from-pink-900/70 to-pink-500/10" },
  { href: "/live", label: "Live TV", icon: Tv, tone: "from-orange-900/70 to-orange-500/10" },
  { href: "/browse", label: "Browse all", icon: Compass, tone: "from-emerald-900/70 to-emerald-500/10" },
  { href: "/downloads", label: "Downloads", icon: Download, tone: "from-amber-900/70 to-amber-500/10" },
]

export default async function HomePage() {
  const session = await getSession()

  const [editorial, trending, newest, movies, series, anime, kids, continueWatching] = await Promise.all([
    getCollectionRows("home", 12),
    getCatalog({ sort: "rating", limit: 12 }),
    getCatalog({ sort: "newest", limit: 12 }),
    getCatalog({ type: "movie", sort: "newest", limit: 12 }),
    getCatalog({ type: "series", sort: "newest", limit: 12 }),
    getCatalog({ type: "anime", sort: "newest", limit: 12 }),
    getCatalog({ type: "kids", sort: "newest", limit: 12 }),
    session ? getContinueWatching(session.userId, 12) : Promise.resolve([] as Content[]),
  ])

  const featured = editorial[0]?.items[0] || trending[0] || newest[0] || null

  return (
    <div className="min-h-screen bg-bg">
      {featured ? (
        <Hero content={featured} />
      ) : (
        <section className="relative flex min-h-[42vh] items-center bg-gradient-to-b from-red-950/60 via-black to-bg px-4 pt-20">
          <div className="mx-auto max-w-4xl">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-red-400">FlameTv</p>
            <h1 className="text-3xl font-bold sm:text-4xl">Your catalogue is empty</h1>
            <p className="mt-3 max-w-xl text-sm text-text-muted">
              Add licensed titles with the worker, then they will appear here as rails, browse pages and
              recommendations — the same way NETFLY builds its home screen from collections.
            </p>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-6xl px-4 py-8">
        <section className="mb-10">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-lg font-bold sm:text-xl">Browse by type</h2>
            <Link href="/browse" className="text-xs font-medium text-red-400 hover:text-red-300">
              Full catalogue
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
            {SHORTCUTS.map((shortcut) => {
              const Icon = shortcut.icon
              return (
                <Link
                  key={shortcut.href}
                  href={shortcut.href}
                  className={`group flex items-center gap-3 rounded-xl border border-white/10 bg-gradient-to-br ${shortcut.tone} p-4 transition hover:border-white/20 hover:brightness-125`}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/40 text-white">
                    <Icon size={18} />
                  </span>
                  <span className="text-sm font-semibold text-white">{shortcut.label}</span>
                </Link>
              )
            })}
          </div>
        </section>

        <RowSection
          title="Continue Watching"
          subtitle={continueWatching.length ? "Pick up where you left off." : undefined}
          contents={continueWatching}
          href="/browse"
        />

        {editorial.length > 0 ? (
          editorial.map((row) => (
            <RowSection
              key={row.id}
              title={row.title}
              subtitle={row.subtitle || undefined}
              contents={row.items}
              href={row.more_path || undefined}
            />
          ))
        ) : (
          <>
            <RowSection title="Trending Now" contents={trending} href="/browse?sort=rating" />
            <RowSection title="New on FlameTv" contents={newest} href="/browse" />
            <RowSection title="Movies" contents={movies} href="/movies" />
            <RowSection title="Series" contents={series} href="/series" />
            <RowSection title="Anime" contents={anime} href="/anime" />
            <RowSection title="Kids" contents={kids} href="/kids" />
          </>
        )}

        {!featured && newest.length === 0 && (
          <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-text-muted">
            No content is available yet. The catalogue pages are live and will fill as soon as the worker
            ingests licensed metadata.
          </div>
        )}
      </div>
    </div>
  )
}

function Hero({ content }: { content: Content }) {
  return (
    <section className="relative flex min-h-[62vh] items-center px-4 pb-10 pt-24">
      <div className="absolute inset-0 z-0">
        {content.poster ? (
          <img src={content.poster} className="h-full w-full object-cover" alt="" />
        ) : (
          <div className="h-full w-full bg-gradient-to-b from-red-950/70 via-black/60 to-black" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-black/50 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl text-text">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="rounded bg-[#E50914] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
            {content.type === "movie" ? "Movie" : content.type === "series" ? "Series" : "Anime"}
          </span>
          {content.year && <span className="text-xs text-text-muted">{content.year}</span>}
          {content.rating && <span className="text-xs font-semibold text-red-400">★ {content.rating}</span>}
          {(content.genres?.length ?? 0) > 0 && (
            <span className="text-xs text-text-muted">{content.genres.slice(0, 3).join(" · ")}</span>
          )}
        </div>

        <h1 className="mb-3 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">{content.title}</h1>
        <p className="mb-6 max-w-2xl text-sm leading-relaxed text-gray-300 sm:text-base line-clamp-3">
          {content.description || "No description available."}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/content/${content.id}`}
            className="flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-gray-200"
          >
            <Play size={18} /> Play
          </Link>
          <Link
            href={`/content/${content.id}`}
            className="flex items-center gap-2 rounded-lg border border-gray-600 bg-gray-800/80 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-700"
          >
            <Plus size={18} /> More info
          </Link>
          {content.duration_minutes ? (
            <span className="flex items-center gap-1 text-xs text-gray-400">
              <Clock size={14} /> {content.duration_minutes} min
            </span>
          ) : null}
        </div>
      </div>
    </section>
  )
}
