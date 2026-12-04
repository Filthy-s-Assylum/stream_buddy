import Link from "next/link"
import { Film, Search as SearchIcon } from "lucide-react"
import { ContentCard } from "@/components/ContentCard"
import { getCatalog, getCatalogFacets } from "@/lib/content"
import { firstParam, parseType, type SearchParams } from "@/lib/content-params"

export const dynamic = "force-dynamic"

const TYPE_TABS = [
  { label: "All", value: "all" as const, path: "/search" },
  { label: "Movies", value: "movie" as const, path: "/search" },
  { label: "Series", value: "series" as const, path: "/search" },
  { label: "Anime", value: "anime" as const, path: "/search" },
]

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const q = firstParam(params.q)?.trim() || ""
  const type = parseType(params.type)

  const [contents, facets] = await Promise.all([
    q ? getCatalog({ q, type, limit: 60 }) : Promise.resolve([]),
    getCatalogFacets(type),
  ])

  const withType = (nextType: string) => {
    const search = new URLSearchParams()
    if (q) search.set("q", q)
    if (nextType !== "all") search.set("type", nextType)
    const qs = search.toString()
    return qs ? `/search?${qs}` : "/search"
  }

  return (
    <div className="min-h-screen bg-bg px-4 pb-10 pt-20">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-bold sm:text-3xl">Search</h1>
        <p className="mt-1 text-sm text-text-muted">Titles, descriptions and genres across the catalogue.</p>

        <form action="/search" method="get" className="mt-5 flex flex-col gap-3 sm:flex-row">
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <div className="relative flex-1">
            <SearchIcon size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search movies, series and anime…"
              className="w-full rounded-xl border border-border bg-surface-2 py-3 pl-10 pr-4 text-text placeholder-text-muted transition focus:border-primary focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-primary px-6 py-3 font-semibold text-white transition hover:bg-primary-hover"
          >
            Search
          </button>
        </form>

        <div className="mt-4 flex gap-2 overflow-x-auto row-scroll pb-1 no-scrollbar">
          {TYPE_TABS.map((tab) => (
            <Link
              key={tab.value}
              href={withType(tab.value)}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition ${
                tab.value === type
                  ? "border-[#E50914]/30 bg-[#E50914]/15 text-red-300"
                  : "border-border bg-surface-2 text-text-muted hover:bg-surface hover:text-text"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        {q ? (
          <>
            <p className="mt-6 text-xs text-text-muted">
              {contents.length} {contents.length === 1 ? "result" : "results"} for “{q}”
            </p>
            {contents.length === 0 ? (
              <div className="py-20 text-center text-text-muted">
                <Film size={44} className="mx-auto mb-4 opacity-50" />
                <p className="text-lg">No results found</p>
                <p className="mt-1 text-sm">Try a shorter title or a different type.</p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {contents.map((content) => (
                  <ContentCard key={content.id} content={content} />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="mt-8">
            <h2 className="text-sm font-semibold text-text-muted">Browse by genre</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {facets.genres.slice(0, 20).map((genre) => (
                <Link
                  key={genre}
                  href={`/browse?genre=${encodeURIComponent(genre)}`}
                  className="rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text-muted transition hover:bg-surface hover:text-text"
                >
                  {genre}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
