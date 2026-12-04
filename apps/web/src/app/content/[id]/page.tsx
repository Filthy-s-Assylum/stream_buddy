import { notFound } from "next/navigation"
import Link from "next/link"
import { Calendar, Clock, Play, ShieldCheck, Star } from "lucide-react"
import { getContentById, getProgress, getRelated, isInWatchlist } from "@/lib/content"
import { getSession } from "@/lib/auth/session"
import { PlayerWithProgress } from "@/components/player/PlayerWithProgress"
import { DownloadButton } from "@/components/DownloadButton"
import { WatchlistButton } from "@/components/WatchlistButton"
import { RowSection } from "@/components/RowSection"

export const dynamic = "force-dynamic"

export default async function ContentPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const content = await getContentById(id)
  if (!content) notFound()

  const session = await getSession()
  const [saved, progress, related] = await Promise.all([
    session ? isInWatchlist(session.userId, id) : Promise.resolve(false),
    session ? getProgress(session.userId, id) : Promise.resolve(null),
    getRelated(id, content.genres ?? [], content.type, 12),
  ])

  const streamUrl = content.hls_url || content.stream_url || ""
  const resumeAt =
    progress && !progress.completed && progress.position_seconds > 10
      ? progress.position_seconds
      : undefined

  return (
    <div className="min-h-screen bg-bg px-4 pb-10 pt-20">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-start">
          {content.poster && (
            <img
              src={content.poster}
              alt={content.title}
              className="h-48 w-32 flex-shrink-0 rounded-xl border border-border object-cover shadow-2xl sm:h-60 sm:w-40"
            />
          )}

          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-text-muted">
              <span className="rounded bg-[#E50914]/15 px-2 py-0.5 font-bold text-red-300">
                {content.type === "movie" ? "Movie" : content.type === "series" ? "Series" : "Anime"}
              </span>
              {content.year && (
                <span className="flex items-center gap-1">
                  <Calendar size={13} /> {content.year}
                </span>
              )}
              {content.rating && (
                <span className="flex items-center gap-1 text-yellow-400">
                  <Star size={13} /> {content.rating}
                </span>
              )}
              {content.duration_minutes && (
                <span className="flex items-center gap-1">
                  <Clock size={13} /> {content.duration_minutes} min
                </span>
              )}
              {content.is_reported && (
                <span className="flex items-center gap-1 text-amber-400">
                  <ShieldCheck size={13} /> Under review
                </span>
              )}
            </div>

            <h1 className="text-3xl font-bold sm:text-4xl">{content.title}</h1>
            <p className="mt-2 max-w-3xl text-sm text-text-muted">
              {content.description || "No description available."}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {content.genres.map((genre) => (
                <Link
                  key={genre}
                  href={`/browse?genre=${encodeURIComponent(genre)}`}
                  className="rounded border border-border bg-surface-2 px-2 py-1 text-xs text-text-muted transition hover:text-text"
                >
                  {genre}
                </Link>
              ))}
              {content.mood.map((mood) => (
                <span
                  key={mood}
                  className="rounded border border-primary/20 bg-primary/10 px-2 py-1 text-xs text-primary"
                >
                  {mood}
                </span>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="#player"
                className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white shadow-lg transition hover:bg-red-600"
              >
                <Play size={19} /> {resumeAt ? "Resume" : "Play"}
              </Link>
              <WatchlistButton contentId={id} initialSaved={saved} />
              <DownloadButton contentId={id} />
            </div>

            {resumeAt && (
              <p className="mt-2 text-xs text-text-muted">
                Resuming at {Math.floor(resumeAt / 60)}:
                {String(Math.floor(resumeAt % 60)).padStart(2, "0")}
              </p>
            )}
          </div>
        </div>

        <div id="player" className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {streamUrl || content.magnet_url ? (
              <PlayerWithProgress
                contentId={id}
                src={streamUrl || undefined}
                type={streamUrl.endsWith(".m3u8") ? "hls" : "direct"}
                startAt={resumeAt}
                magnetUrl={content.magnet_url || undefined}
                sources={[
                  ...(content.hls_url ? [{ kind: "hls" as const, url: content.hls_url, label: "HLS" }] : []),
                  ...(content.stream_url
                    ? [{ kind: "direct" as const, url: content.stream_url, label: "Direct" }]
                    : []),
                  ...(content.magnet_url
                    ? [{ kind: "torrent" as const, url: content.magnet_url, label: "P2P" }]
                    : []),
                ]}
                poster={content.poster || undefined}
                title={content.title}
                captions={
                  content.caption_url
                    ? [{ label: "English", src: content.caption_url, lang: "en" }]
                    : []
                }
              />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-xl border border-border bg-surface text-sm text-text-muted">
                No playback source has been attached to this title yet.
              </div>
            )}

            {content.caption_url && (
              <p className="mt-2 text-xs text-text-muted">
                Captions available ({content.caption_languages.join(", ") || "English"})
              </p>
            )}
          </div>

          <aside className="space-y-4">
            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-3 font-semibold">Details</h2>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">Licence</dt>
                  <dd className="text-right text-text">{content.license}</dd>
                </div>
                {content.attribution && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-text-muted">Attribution</dt>
                    <dd className="break-all text-right text-text">{content.attribution}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">Source</dt>
                  <dd className="min-w-0 text-right">
                    <a
                      href={content.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-xs text-primary hover:underline"
                    >
                      {content.source_url}
                    </a>
                  </dd>
                </div>
              </dl>
            </div>

            {content.is_reported && (
              <div className="rounded-xl border border-red-900/50 bg-red-900/20 p-3 text-xs text-red-300">
                This item has been reported and is under review.
              </div>
            )}
          </aside>
        </div>

        <div className="mt-10">
          <RowSection title="More like this" contents={related} href={`/browse?genre=${encodeURIComponent(content.genres[0] ?? "")}`} />
        </div>
      </div>
    </div>
  )
}
