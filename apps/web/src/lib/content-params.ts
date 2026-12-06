import type { CatalogSort, CatalogType } from "./content"

export type SearchParams = { [key: string]: string | string[] | undefined }

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

const SORTS: CatalogSort[] = ["newest", "oldest", "rating", "title"]

export interface ParsedCatalogFilters {
  genre?: string
  year?: number
  sort: CatalogSort
  tag?: string
  q?: string
}

export function parseCatalogFilters(searchParams: SearchParams): ParsedCatalogFilters {
  const genre = firstParam(searchParams.genre)?.trim()
  const tag = firstParam(searchParams.tag)?.trim()
  const q = firstParam(searchParams.q)?.trim()
  const yearRaw = firstParam(searchParams.year)
  const year = yearRaw ? Number.parseInt(yearRaw, 10) : undefined
  const sortRaw = firstParam(searchParams.sort)
  const sort: CatalogSort =
    sortRaw && (SORTS as string[]).includes(sortRaw) ? (sortRaw as CatalogSort) : "newest"

  return {
    genre: genre || undefined,
    year: Number.isFinite(year) ? year : undefined,
    sort,
    tag: tag || undefined,
    q: q || undefined,
  }
}

export function parseType(value: string | string[] | undefined): CatalogType {
  const type = firstParam(value)
  return type === "movie" || type === "series" || type === "anime" || type === "kids" ? type : "all"
}
