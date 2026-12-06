import Link from "next/link"
import { SlidersHorizontal } from "lucide-react"
import type { Content } from "@/types"
import type { CatalogFacets, CatalogSort, CatalogType } from "@/lib/content"
import { ContentCard } from "./ContentCard"

const TYPE_TABS: { label: string; type: CatalogType; path: string }[] = [
  { label: "All", type: "all", path: "/browse" },
  { label: "Movies", type: "movie", path: "/movies" },
  { label: "Series", type: "series", path: "/series" },
  { label: "Anime", type: "anime", path: "/anime" },
  { label: "Kids", type: "kids", path: "/kids" },
]

const SORTS: { label: string; value: CatalogSort }[] = [
  { label: "Newest", value: "newest" },
  { label: "Oldest", value: "oldest" },
  { label: "Top rated", value: "rating" },
  { label: "A–Z", value: "title" },
]

function buildUrl(
  path: string,
  params: Record<string, string | number | null | undefined>
): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value))
    }
  }
  const qs = search.toString()
  return qs ? `${path}?${qs}` : path
}

export interface CatalogViewProps {
  title: string
  subtitle?: string
  basePath: string
  activeType: CatalogType
  contents: Content[]
  facets: CatalogFacets
  filters: {
    genre?: string
    year?: number
    sort?: CatalogSort
    q?: string
    tag?: string
  }
}

/**
 * NETFLY-style library page: type tabs, genre chips, year/sort controls and
 * a poster grid. Everything is server-rendered and link/form driven so it
 * works without client JavaScript.
 */
export function CatalogView({
  title,
  subtitle,
  basePath,
  activeType,
  contents,
  facets,
  filters,
}: CatalogViewProps) {
  const preserved = {
    genre: filters.genre,
    year: filters.year,
    sort: filters.sort,
    q: filters.q,
    tag: filters.tag,
  }
  const hasFilters = Boolean(filters.genre || filters.year || filters.sort || filters.tag)

  return (
    <div className="min-h-screen bg-bg px-4 pb-6 pt-20">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold">{title}</h1>
          {subtitle && <p className="text-sm text-text-muted mt-1">{subtitle}</p>}
        </div>

        <div className="mb-6 flex gap-2 overflow-x-auto row-scroll pb-1 no-scrollbar">
          {TYPE_TABS.map((tab) => (
            <Link
              key={tab.type}
              href={buildUrl(tab.path, {
                genre: preserved.genre,
                year: preserved.year,
                sort: preserved.sort,
                tag: preserved.tag,
              })}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition ${
                tab.type === activeType
                  ? "border-[#E50914]/30 bg-[#E50914]/15 text-red-300"
                  : "border-border bg-surface-2 text-text-muted hover:bg-surface hover:text-text"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        {facets.genres.length > 0 && (
          <div className="mb-6 flex gap-2 overflow-x-auto row-scroll pb-1 no-scrollbar">
            <Link
              href={buildUrl(basePath, {
                year: preserved.year,
                sort: preserved.sort,
                tag: preserved.tag,
              })}
              className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                !filters.genre
                  ? "border-[#E50914]/30 bg-[#E50914]/15 text-red-300"
                  : "border-border bg-surface-2 text-text-muted hover:bg-surface hover:text-text"
              }`}
            >
              All genres
            </Link>
            {facets.genres.slice(0, 16).map((genre) => (
              <Link
                key={genre}
                href={buildUrl(basePath, {
                  genre,
                  year: preserved.year,
                  sort: preserved.sort,
                  tag: preserved.tag,
                })}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  filters.genre === genre
                    ? "border-[#E50914]/30 bg-[#E50914]/15 text-red-300"
                    : "border-border bg-surface-2 text-text-muted hover:bg-surface hover:text-text"
                }`}
              >
                {genre}
              </Link>
            ))}
          </div>
        )}

        <form
          action={basePath}
          method="get"
          className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3"
        >
          {filters.genre && <input type="hidden" name="genre" value={filters.genre} />}
          {filters.tag && <input type="hidden" name="tag" value={filters.tag} />}

          <label className="flex flex-col gap-1 text-xs text-text-muted">
            Year
            <select
              name="year"
              defaultValue={filters.year ?? ""}
              className="min-w-32 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            >
              <option value="">All years</option>
              {facets.years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs text-text-muted">
            Sort
            <select
              name="sort"
              defaultValue={filters.sort ?? "newest"}
              className="min-w-32 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            >
              {SORTS.map((sort) => (
                <option key={sort.value} value={sort.value}>
                  {sort.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-2 text-sm font-medium text-text hover:bg-surface"
          >
            <SlidersHorizontal size={15} /> Apply
          </button>

          {hasFilters && (
            <Link
              href={basePath}
              className="rounded-lg px-3 py-2 text-sm font-medium text-text-muted hover:text-text"
            >
              Clear filters
            </Link>
          )}

          <span className="ml-auto text-xs text-text-muted">
            {contents.length} {contents.length === 1 ? "title" : "titles"}
          </span>
        </form>

        {contents.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-12 text-center text-text-muted">
            <p className="text-lg">No titles match these filters.</p>
            <p className="mt-2 text-sm">Try another genre, year, or sort order.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {contents.map((content) => (
              <ContentCard key={content.id} content={content} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
