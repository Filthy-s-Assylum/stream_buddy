"use client"

import Image from "next/image"
import dynamic from "next/dynamic"
import { useState, type FormEvent } from "react"
import { ExternalLink, Film, Loader2, Play, Search, ShieldCheck } from "lucide-react"

const TorrentStreamPanel = dynamic(
  () => import("@/components/player/TorrentStreamPanel").then((module) => module.TorrentStreamPanel),
  { ssr: false }
)

interface ArchiveSearchItem {
  identifier: string
  title: string
  creator: string | null
  year: string | null
  description: string | null
  thumbnailUrl: string | null
  sourceUrl: string
  licenseUrl: string | null
  licenseLabel: string | null
}

interface ArchiveItemDetails extends ArchiveSearchItem {
  playbackUrl: string | null
  playable: boolean
  torrentUrl: string | null
  torrentFilePath: string | null
}

type Provider = "archive" | "commons"

export function MediaBrowser() {
  const [provider, setProvider] = useState<Provider>("archive")
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<ArchiveSearchItem[]>([])
  const [selected, setSelected] = useState<ArchiveItemDetails | null>(null)
  const [playbackMode, setPlaybackMode] = useState<"direct" | "torrent">("direct")
  const [isSearching, setIsSearching] = useState(false)
  const [isLoadingItem, setIsLoadingItem] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedQuery = query.trim()
    if (normalizedQuery.length < 2 || normalizedQuery.length > 100) {
      setError("Enter a title between 2 and 100 characters.")
      return
    }

    setIsSearching(true)
    setSearched(true)
    setError(null)
    setSelected(null)
    try {
      const response = await fetch(`/api/${provider}/search?q=${encodeURIComponent(normalizedQuery)}`)
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "Search is temporarily unavailable.")
      setResults(payload.results ?? [])
    } catch (requestError) {
      setResults([])
      setError(requestError instanceof Error ? requestError.message : "Search is temporarily unavailable.")
    } finally {
      setIsSearching(false)
    }
  }

  async function openItem(result: ArchiveSearchItem) {
    setSelected(null)
    setPlaybackMode("direct")
    setError(null)
    setIsLoadingItem(true)
    try {
      const response = await fetch(`/api/${provider}/item/${encodeURIComponent(result.identifier)}`)
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "Item details are unavailable.")
      setSelected(payload.item)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Item details are unavailable.")
    } finally {
      setIsLoadingItem(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg px-4 pb-12 pt-20">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {provider === "archive" ? "Internet Archive" : "Wikimedia Commons"}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-text sm:text-4xl">Open film collection</h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">
            Search free, openly licensed films. Playback is enabled only when the individual item publishes a supported license and a compatible video file.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Choose a free media provider">
          {([
            ["archive", "Internet Archive"],
            ["commons", "Wikimedia Commons"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              disabled={isSearching || isLoadingItem}
              aria-pressed={provider === value}
              onClick={() => {
                setProvider(value)
                setResults([])
                setSelected(null)
                setSearched(false)
                setError(null)
              }}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                provider === value
                  ? "border-primary bg-primary/15 text-text"
                  : "border-border bg-surface-2 text-text-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={search} className="mt-6 flex flex-col gap-3 sm:flex-row" role="search">
          <label htmlFor="archive-query" className="sr-only">
            Search {provider === "archive" ? "Internet Archive" : "Wikimedia Commons"} videos
          </label>
          <div className="relative min-w-0 flex-1">
            <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              id="archive-query"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={100}
              placeholder="Search film titles"
              className="w-full rounded-xl border border-border bg-surface-2 py-3 pl-10 pr-4 text-text placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-text transition hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70"
          >
            {isSearching ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}
            Search films
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-border bg-surface p-3 text-sm text-text">
            {error}
          </p>
        )}

        {isLoadingItem && (
          <div className="mt-8 flex items-center gap-3 text-sm text-text-muted" role="status">
            <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Checking item rights and playback files…
          </div>
        )}

        {selected && (
          <section className="mt-8 overflow-hidden rounded-2xl border border-border bg-surface" aria-labelledby="archive-player-title">
            <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
              <div className="flex aspect-video items-center justify-center bg-black">
                {playbackMode === "torrent" && selected.torrentUrl ? (
                  <TorrentStreamPanel
                    torrentUrl={selected.torrentUrl}
                    filePath={selected.torrentFilePath}
                    title={selected.title}
                    sourceDownloadUrl={selected.playbackUrl}
                  />
                ) : selected.playable && selected.playbackUrl ? (
                  <video
                    key={selected.playbackUrl}
                    className="h-full w-full"
                    src={selected.playbackUrl}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={`Play ${selected.title}`}
                  />
                ) : (
                  <div className="max-w-md px-6 text-center">
                    <Film size={32} className="mx-auto mb-3 text-text-muted" aria-hidden="true" />
                    <p className="font-medium text-text">No permitted browser-playable video found</p>
                    <p className="mt-2 text-sm leading-relaxed text-text-muted">
                      This item either lacks a supported item-level license or does not contain a compatible public video file.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col p-5 sm:p-6">
                <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
                  <ShieldCheck size={15} aria-hidden="true" />
                  {selected.licenseLabel ? `Rights: ${selected.licenseLabel}` : "Rights not verified"}
                </div>
                <h2 id="archive-player-title" className="mt-3 text-xl font-bold text-text">{selected.title}</h2>
                <p className="mt-2 text-sm text-text-muted">
                  {[selected.creator, selected.year].filter(Boolean).join(" · ") || "Creator and date not listed"}
                </p>
                {selected.description && (
                  <p className="mt-4 line-clamp-5 text-sm leading-relaxed text-text-muted">{selected.description}</p>
                )}
                <div className="mt-auto flex flex-wrap gap-3 pt-6">
                  {selected.playable && selected.torrentUrl && (
                    <button
                      type="button"
                      aria-pressed={playbackMode === "torrent"}
                      onClick={() => setPlaybackMode(playbackMode === "torrent" ? "direct" : "torrent")}
                      className="inline-flex items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3 py-2 text-sm text-text transition hover:bg-primary/20"
                    >
                      {playbackMode === "torrent" ? "Use direct stream" : "Stream over P2P"}
                    </button>
                  )}
                  {playbackMode === "direct" && selected.playable && selected.playbackUrl && (
                    <a href={selected.playbackUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2">
                      Direct file <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  )}
                  {selected.torrentUrl && (
                    <a href={selected.torrentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2">
                      Torrent file <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  )}
                  {selected.licenseUrl && (
                    <a href={selected.licenseUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2">
                      License <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  )}
                  <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text transition hover:bg-surface-2">
                    Item page <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}

        {searched && !isSearching && results.length === 0 && !error && (
          <div className="mt-10 rounded-xl border border-border bg-surface p-8 text-center">
            <Film size={30} className="mx-auto text-text-muted" aria-hidden="true" />
            <p className="mt-3 font-medium text-text">No films found</p>
            <p className="mt-1 text-sm text-text-muted">Try another title. Rights are checked separately for each item.</p>
          </div>
        )}

        {results.length > 0 && (
          <section className="mt-8" aria-label={`${provider === "archive" ? "Internet Archive" : "Wikimedia Commons"} video results`}>
            <p className="mb-4 text-sm text-text-muted">{results.length} results · playback eligibility checked after selection</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {results.map((result) => (
                <button
                  key={result.identifier}
                  type="button"
                  disabled={isLoadingItem}
                  onClick={() => openItem(result)}
                  aria-label={`Check playback and rights for ${result.title}`}
                  className="group overflow-hidden rounded-xl border border-border bg-surface text-left transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="relative aspect-[2/3] overflow-hidden bg-surface-2">
                    {result.thumbnailUrl ? (
            <Image
              src={result.thumbnailUrl}
              alt=""
              fill
              sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
              className="object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-text-muted"><Film size={32} aria-hidden="true" /></div>
          )}
                    <span className="absolute left-2 top-2 rounded-md border border-border bg-bg/90 px-2 py-1 text-[11px] font-medium text-text">
                      {result.licenseLabel ? result.licenseLabel : "Rights unverified"}
                    </span>
                    <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-text shadow-lg" aria-hidden="true">
                      <Play size={16} fill="currentColor" />
                    </span>
                  </div>
                  <span className="block p-3">
                    <span className="block line-clamp-2 text-sm font-semibold text-text">{result.title}</span>
                    <span className="mt-1 block truncate text-xs text-text-muted">{[result.creator, result.year].filter(Boolean).join(" · ") || (provider === "archive" ? "Internet Archive" : "Wikimedia Commons")}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <p className="mt-8 max-w-3xl text-xs leading-relaxed text-text-muted">
          Each provider’s records are supplied by contributors. A public listing alone does not grant playback rights; check the item page and license terms before use. Playback is limited to explicitly listed public-domain and attribution-based Creative Commons licenses.
        </p>
      </div>
    </div>
  )
}
