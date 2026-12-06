import { MediaProviderError, getSupportedOpenLicense, type ArchiveItemDetails, type ArchiveSearchItem } from "@/lib/internet-archive"

const COMMONS_API = "https://commons.wikimedia.org/w/api.php"
const REQUEST_TIMEOUT_MS = 10_000
const ALLOWED_VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/ogg"])

interface CommonsImageInfo {
  url?: string
  descriptionurl?: string
  thumburl?: string
  mime?: string
  size?: number
  extmetadata?: Record<string, { value?: string }>
}

interface CommonsPage {
  pageid?: number
  title?: string
  imageinfo?: CommonsImageInfo[]
}

function plainText(value: unknown): string | null {
  if (typeof value !== "string") return null
  const text = value
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<\/(?:p|div|li)>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim()
  return text ? text.slice(0, 1200) : null
}

function allowedUrl(value: unknown, hosts: string[]): string | null {
  if (typeof value !== "string") return null
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "https:" || !hosts.includes(parsed.hostname.toLowerCase())) return null
    return parsed.toString()
  } catch {
    return null
  }
}

async function fetchCommons(params: URLSearchParams) {
  let response: Response
  try {
    response = await fetch(`${COMMONS_API}?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "Api-User-Agent": "FlameTv/1.0 (open-license media discovery)",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      next: { revalidate: 300 },
    })
  } catch {
    throw new MediaProviderError("Wikimedia Commons could not be reached. Try again shortly.")
  }

  if (!response.ok) throw new MediaProviderError("Wikimedia Commons returned an unavailable response.")
  try {
    return await response.json() as { query?: { pages?: CommonsPage[] | Record<string, CommonsPage> } }
  } catch {
    throw new MediaProviderError("Wikimedia Commons returned an unreadable response.")
  }
}

function pagesFrom(payload: { query?: { pages?: CommonsPage[] | Record<string, CommonsPage> } }): CommonsPage[] {
  const pages = payload.query?.pages
  if (!pages) return []
  return Array.isArray(pages) ? pages : Object.values(pages)
}

function makeItem(page: CommonsPage, info: CommonsImageInfo): ArchiveSearchItem | null {
  const identifier = typeof page.pageid === "number" ? String(page.pageid) : ""
  const title = plainText(page.title)
  if (!/^\d{1,12}$/.test(identifier) || !title || !ALLOWED_VIDEO_MIMES.has(info.mime?.toLowerCase() ?? "")) return null

  const license = getSupportedOpenLicense(info.extmetadata?.LicenseUrl?.value)
  const pageUrl = allowedUrl(info.descriptionurl, ["commons.wikimedia.org"])
  const creator = plainText(info.extmetadata?.Artist?.value) ?? plainText(info.extmetadata?.Credit?.value)
  const description = plainText(info.extmetadata?.ImageDescription?.value)
  const year = plainText(info.extmetadata?.DateTimeOriginal?.value)?.match(/\b(?:18|19|20)\d{2}\b/)?.[0] ?? null

  return {
    identifier,
    title: title.replace(/^File:/, ""),
    creator,
    year,
    description,
    thumbnailUrl: allowedUrl(info.thumburl, ["upload.wikimedia.org"]),
    sourceUrl: pageUrl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    licenseUrl: license?.url ?? null,
    licenseLabel: license?.label ?? null,
  }
}

export async function searchWikimediaCommons(query: string): Promise<ArchiveSearchItem[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `filetype:video "${query.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`,
    gsrnamespace: "6",
    gsrlimit: "12",
    prop: "imageinfo",
    iiprop: "url|mime|size|extmetadata",
    iiextmetadatafilter: "Artist|Credit|DateTimeOriginal|ImageDescription|LicenseUrl",
    iiurlwidth: "480",
    format: "json",
    formatversion: "2",
  })

  const payload = await fetchCommons(params)
  return pagesFrom(payload)
    .map((page) => page.imageinfo?.[0] ? makeItem(page, page.imageinfo[0]) : null)
    .filter((item): item is ArchiveSearchItem => item !== null)
}

export async function getWikimediaCommonsItem(pageId: string): Promise<ArchiveItemDetails> {
  if (!/^\d{1,12}$/.test(pageId)) {
    throw new MediaProviderError("Invalid Wikimedia Commons file identifier.", 400)
  }

  const params = new URLSearchParams({
    action: "query",
    pageids: pageId,
    prop: "imageinfo",
    iiprop: "url|mime|size|extmetadata",
    iiextmetadatafilter: "Artist|Credit|DateTimeOriginal|ImageDescription|LicenseUrl",
    iiurlwidth: "480",
    format: "json",
    formatversion: "2",
  })
  const payload = await fetchCommons(params)
  const page = pagesFrom(payload)[0]
  const info = page?.imageinfo?.[0]
  if (!page || !info) throw new MediaProviderError("That Wikimedia Commons file was not found.", 404)
  const item = makeItem(page, info)
  if (!item) throw new MediaProviderError("That Wikimedia Commons file is not an allowed video.", 404)

  const license = getSupportedOpenLicense(info.extmetadata?.LicenseUrl?.value)
  const mime = info.mime?.toLowerCase() ?? ""
  const playbackUrl = allowedUrl(info.url, ["upload.wikimedia.org"])
  const playable = Boolean(license && playbackUrl && ALLOWED_VIDEO_MIMES.has(mime))

  return {
    ...item,
    licenseUrl: license?.url ?? null,
    licenseLabel: license?.label ?? null,
    playbackUrl: playable ? playbackUrl : null,
    playable,
    torrentUrl: null,
    torrentFilePath: null,
  }
}
