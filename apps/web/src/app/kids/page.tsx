import { CatalogView } from "@/components/CatalogView"
import { getCatalog, getCatalogFacets } from "@/lib/content"
import { parseCatalogFilters, type SearchParams } from "@/lib/content-params"

export const dynamic = "force-dynamic"

export default async function KidsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const filters = parseCatalogFilters(params)
  const [contents, facets] = await Promise.all([
    getCatalog({ ...filters, type: "kids", limit: 60 }),
    getCatalogFacets("kids"),
  ])
  return (
    <CatalogView
      title="Kids"
      subtitle="Family-friendly titles and kids profiles groundwork."
      basePath="/kids"
      activeType="kids"
      contents={contents}
      facets={facets}
      filters={filters}
    />
  )
}
