const ARCHIVE_SEARCH_URL = "https://archive.org/advancedsearch.php"
const ARCHIVE_METADATA_URL = "https://archive.org/metadata"
const REQUEST_TIMEOUT_MS = 10_000

const OPEN_LICENSES = new Map<string, string>([
  ["https://creativecommons.org/publicdomain/mark/1.0/", "Public Domain Mark 1.0"],
  ["https://creativecommons.org/publicdomain/zero/1.0/", "CC0 1.0 Universal"],
  ["https://creativecommons.org/licenses/by/2.0/", "CC BY 2.0"],
  ["https://creativecommons.org/licenses/by/2.5/", "CC BY 2.5"],
  ["https://creativecommons.org/licenses/by/3.0/", "CC BY 3.0"],
  ["https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"],
  ["https://creativecommons.org/licenses/by-sa/2.0/", "CC BY-SA 2.0"],
  ["https://creativecommons.org/licenses/by-sa/2.5/", "CC BY-SA 2.5"],
  ["https://creativecommons.org/licenses/by-sa/3.0/", "CC BY-SA 3.0"],
  ["https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0"],
  ["https://creativecommons.org/licenses/by-nc/2.0/", "CC BY-NC 2.0"],
  ["https://creativecommons.org/licenses/by-nc/2.5/", "CC BY-NC 2.5"],
  ["https://creativecommons.org/licenses/by-nc/3.0/", "CC BY-NC 3.0"],
  ["https://creativecommons.org/licenses/by-nc/4.0/", "CC BY-NC 4.0"],
  ["https://creativecommons.org/licenses/by-nc-sa/2.0/", "CC BY-NC-SA 2.0"],
  ["https://creativecommons.org/licenses/by-nc-sa/2.5/", "CC BY-NC-SA 2.5"],
  ["https://creativecommons.org/licenses/by-nc-sa/3.0/", "CC BY-NC-SA 3.0"],
  ["https://creativecommons.org/licenses/by-nc-sa/4.0/", "CC BY-NC-SA 4.0"],
  ["https://creativecommons.org/licenses/by-nd/2.0/", "CC BY-ND 2.0"],
  ["https://creativecommons.org/licenses/by-nd/2.5/", "CC BY-ND 2.5"],
  ["https://creativecommons.org/licenses/by-nd/3.0/", "CC BY-ND 3.0"],
  ["https://creativecommons.org/licenses/by-nd/4.0/", "CC BY-ND 4.0"],
  ["https://creativecommons.org/licenses/by-nc-nd/2.0/", "CC BY-NC-ND 2.0"],
  ["https://creativecommons.org/licenses/by-nc-nd/2.5/", "CC BY-NC-ND 2.5"],
  ["https://creativecommons.org/licenses/by-nc-nd/3.0/", "CC BY-NC-ND 3.0"],
  ["https://creativecommons.org/licenses/by-nc-nd/4.0/", "CC BY-NC-ND 4.0"],
])

export interface ArchiveSearchItem {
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

export interface ArchiveItemDetails extends ArchiveSearchItem {
  playbackUrl: string | null
  playable: boolean
  torrentUrl: string | null
  torrentFilePath: string | null
}

export class MediaProviderError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message)
    this.name = "MediaProviderError"
  }
}

function asText(value: unknown): string | null {
  const candidate = Array.isArray(value) ? value[0] : value
  if (typeof candidate !== "string" && typeof candidate !== "number") return null
  const text = String(candidate).replace(/\s+/g, " ").trim()
  return text ? text.slice(0, 1200) : null
}

export function getSupportedOpenLicense(value: unknown): { url: string; label: string } | null {
  const raw = asText(value)
  if (!raw) return null

  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null
    if (parsed.hostname.toLowerCase() !== "creativecommons.org") return null
    const canonical = `https://creativecommons.org${parsed.pathname.replace(/\/+$/, "")}/`
    const label = OPEN_LICENSES.get(canonical)
    return label ? { url: canonical, label } : null
  } catch {
    return null
  }
}

function normalizeIdentifier(value: string): string | null {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value) ? value : null
}

function makeSearchItem(doc: Record<string, unknown>): ArchiveSearchItem | null {
  const identifier = asText(doc.identifier)
  if (!identifier || !normalizeIdentifier(identifier)) return null

  const license = getSupportedOpenLicense(doc.licenseurl)
  const year = asText(doc.year) ?? asText(doc.date)?.match(/\b(?:18|19|20)\d{2}\b/)?.[0] ?? null

  return {
    identifier,
    title: asText(doc.title) ?? identifier,
    creator: asText(doc.creator),
    year,
    description: asText(doc.description),
    thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    sourceUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
    licenseUrl: license?.url ?? null,
    licenseLabel: license?.label ?? null,
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      next: { revalidate: 300 },
    })
  } catch {
    throw new MediaProviderError("Internet Archive could not be reached. Try again shortly.")
  }

  if (response.status === 404) {
    throw new MediaProviderError("That Internet Archive item was not found.", 404)
  }
  if (!response.ok) {
    throw new MediaProviderError("Internet Archive returned an unavailable response.")
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new MediaProviderError("Internet Archive returned an unreadable response.")
  }
}

export async function searchInternetArchive(query: string): Promise<ArchiveSearchItem[]> {
  const escaped = query.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
  const params = new URLSearchParams({
    q: `title:"${escaped}" AND mediatype:movies`,
    rows: "16",
    page: "1",
    output: "json",
  })
  for (const field of ["identifier", "title", "creator", "year", "date", "description", "licenseurl"]) {
    params.append("fl[]", field)
  }

  const payload = await fetchJson<{
    response?: { docs?: Record<string, unknown>[] }
  }>(`${ARCHIVE_SEARCH_URL}?${params.toString()}`)

  return (payload.response?.docs ?? [])
    .map(makeSearchItem)
    .filter((item): item is ArchiveSearchItem => item !== null)
}

export async function getInternetArchiveItem(identifier: string): Promise<ArchiveItemDetails> {
  const safeIdentifier = normalizeIdentifier(identifier)
  if (!safeIdentifier) throw new MediaProviderError("Invalid Internet Archive identifier.", 400)

  const payload = await fetchJson<{
    metadata?: Record<string, unknown>
    files?: Array<Record<string, unknown>>
  }>(`${ARCHIVE_METADATA_URL}/${encodeURIComponent(safeIdentifier)}`)
  const metadata = payload.metadata
  if (!metadata || asText(metadata.identifier) !== safeIdentifier) {
    throw new MediaProviderError("That Internet Archive item was not found.", 404)
  }

  const license = getSupportedOpenLicense(metadata.licenseurl)
  const creator = asText(metadata.creator)
  const title = asText(metadata.title) ?? safeIdentifier
  const description = asText(metadata.description)
  const year = asText(metadata.year) ?? asText(metadata.date)?.match(/\b(?:18|19|20)\d{2}\b/)?.[0] ?? null

  const item: ArchiveItemDetails = {
    identifier: safeIdentifier,
    title,
    creator,
    year,
    description,
    thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(safeIdentifier)}`,
    sourceUrl: `https://archive.org/details/${encodeURIComponent(safeIdentifier)}`,
    licenseUrl: license?.url ?? null,
    licenseLabel: license?.label ?? null,
    playbackUrl: null,
    playable: false,
    torrentUrl: null,
    torrentFilePath: null,
  }

  if (!license) return item

  const publicFiles = (payload.files ?? []).filter((file) => {
    const name = asText(file.name)
    return (
      typeof name === "string" &&
      file.private !== true &&
      file.private !== "true" &&
      !name.split("/").some((segment) => segment === ".." || segment === ".")
    )
  })

  const torrentFile = publicFiles
    .filter((file) => {
      const name = asText(file.name)
      const size = Number(file.size ?? 0)
      return typeof name === "string" && /\.torrent$/i.test(name) && size > 0 && size <= 10_000_000
    })
    .sort((left, right) => {
      const leftName = asText(left.name) ?? ""
      const rightName = asText(right.name) ?? ""
      return Number(rightName === `${safeIdentifier}_archive.torrent`) - Number(leftName === `${safeIdentifier}_archive.torrent`)
    })[0]

  const torrentFileName = asText(torrentFile?.name)
  if (torrentFileName) {
    const encodedTorrentPath = torrentFileName.split("/").map(encodeURIComponent).join("/")
    item.torrentUrl = `https://archive.org/download/${encodeURIComponent(safeIdentifier)}/${encodedTorrentPath}`
  }

  const videoFile = publicFiles
    .filter((file) => {
      const name = asText(file.name)
      return (
        typeof name === "string" &&
        /\.(?:mp4|m4v)$/i.test(name) &&
        file.private !== true &&
        file.private !== "true" &&
        !name.split("/").some((segment) => segment === ".." || segment === ".")
      )
    })
    .sort((left, right) => Number(right.size ?? 0) - Number(left.size ?? 0))[0]

  const fileName = asText(videoFile?.name)
  if (!fileName) return item

  const encodedPath = fileName.split("/").map(encodeURIComponent).join("/")
  item.playbackUrl = `https://archive.org/download/${encodeURIComponent(safeIdentifier)}/${encodedPath}`
  item.playable = true
  item.torrentFilePath = item.torrentUrl ? fileName : null
  return item
}
