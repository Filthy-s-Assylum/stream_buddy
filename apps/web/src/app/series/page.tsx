import { CatalogView } from "@/components/CatalogView"
import { getCatalog, getCatalogFacets } from "@/lib/content"
import { parseCatalogFilters, type SearchParams } from "@/lib/content-params"

export const dynamic = "force-dynamic"

export default async function SeriesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const filters = parseCatalogFilters(params)

  const [contents, facets] = await Promise.all([
    getCatalog({ ...filters, type: "series", limit: 60 }),
    getCatalogFacets("series"),
  ])

  return (
    <CatalogView
      title="Series"
      subtitle="Episodic stories, season by season."
      basePath="/series"
      activeType="series"
      contents={contents}
      facets={facets}
      filters={filters}
    />
  )
}
