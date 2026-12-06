const OPEN_LICENSE_HOSTS = new Set([
  "archive.org",
  "www.archive.org",
  "commons.wikimedia.org",
  "upload.wikimedia.org",
])

const OPEN_LICENSE_LABEL = /^(?:public domain(?: mark(?: 1\.0)?)?|cc0(?: 1\.0)?|cc by(?: (?:nc(?: (?:sa|nd))?|sa|nd))?(?: (?:2\.0|2\.5|3\.0|4\.0))?|creative commons attribution(?: noncommercial)?(?: (?:share alike|no derivatives))?(?: (?:2\.0|2\.5|3\.0|4\.0))?)$/

export function isSupportedOpenLicenseLabel(value: string | null | undefined): boolean {
  if (!value?.trim()) return false

  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "https:" || parsed.hostname !== "creativecommons.org") return false
    return /^\/(?:publicdomain\/(?:mark|zero)\/1\.0|licenses\/by(?:-(?:nc(?:-(?:sa|nd))?|sa|nd))?\/(?:2\.0|2\.5|3\.0|4\.0))\/?$/i.test(parsed.pathname)
  } catch {
    const normalized = value
      .trim()
      .toLowerCase()
      .replace(/[-_/]+/g, " ")
      .replace(/\s+/g, " ")
    return OPEN_LICENSE_LABEL.test(normalized)
  }
}

export function isLicensedTorrentSource(
  license: string | null | undefined,
  sourceUrl: string | null | undefined
): boolean {
  if (!isSupportedOpenLicenseLabel(license) || !sourceUrl) return false

  try {
    const parsed = new URL(sourceUrl)
    return parsed.protocol === "https:" && OPEN_LICENSE_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}
