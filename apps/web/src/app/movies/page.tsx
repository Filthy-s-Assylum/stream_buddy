import { CatalogView } from "@/components/CatalogView"
import { getCatalog, getCatalogFacets } from "@/lib/content"
import { parseCatalogFilters, type SearchParams } from "@/lib/content-params"

export const dynamic = "force-dynamic"

export default async function MoviesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const filters = parseCatalogFilters(params)

  const [contents, facets] = await Promise.all([
    getCatalog({ ...filters, type: "movie", limit: 60 }),
    getCatalogFacets("movie"),
  ])

  return (
    <CatalogView
      title="Movies"
      subtitle="Feature films from the FlameTv catalogue."
      basePath="/movies"
      activeType="movie"
      contents={contents}
      facets={facets}
      filters={filters}
    />
  )
}
