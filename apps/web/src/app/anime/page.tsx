import { CatalogView } from "@/components/CatalogView"
import { getCatalog, getCatalogFacets } from "@/lib/content"
import { parseCatalogFilters, type SearchParams } from "@/lib/content-params"

export const dynamic = "force-dynamic"

export default async function AnimePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const filters = parseCatalogFilters(params)

  const [contents, facets] = await Promise.all([
    getCatalog({ ...filters, type: "anime", limit: 60 }),
    getCatalogFacets("anime"),
  ])

  return (
    <CatalogView
      title="Anime"
      subtitle="Legally distributable anime only. Metadata, licence and attribution are stored per item."
      basePath="/anime"
      activeType="anime"
      contents={contents}
      facets={facets}
      filters={filters}
    />
  )
}
