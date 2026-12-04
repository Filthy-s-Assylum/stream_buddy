import { CatalogView } from "@/components/CatalogView"
import { getCatalog, getCatalogFacets } from "@/lib/content"
import { parseCatalogFilters, type SearchParams } from "@/lib/content-params"

export const dynamic = "force-dynamic"

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const filters = parseCatalogFilters(params)

  const [contents, facets] = await Promise.all([
    getCatalog({ ...filters, type: "all", limit: 60 }),
    getCatalogFacets("all"),
  ])

  return (
    <CatalogView
      title="Browse"
      subtitle="Movies, series and anime — filter by genre, year or rating."
      basePath="/browse"
      activeType="all"
      contents={contents}
      facets={facets}
      filters={filters}
    />
  )
}
