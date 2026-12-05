import { getCatalog } from "./content"
import type { CatalogSort } from "./content"

export function parseSort(value: string | null): CatalogSort {
  return value === "oldest" || value === "rating" || value === "title"
    ? value
    : "newest"
}

export { getCatalog }
