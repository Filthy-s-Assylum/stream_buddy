import { createReadStream, createWriteStream } from "node:fs"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { mkdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

/**
 * Server-side offline download storage.
 *
 * Downloads are written below DOWNLOAD_DIR (default `.data/downloads`) and the
 * database only stores a path relative to that root. On serverless platforms
 * this directory is ephemeral; use a persistent volume / self-hosted runtime
 * for long-lived offline libraries.
 */

const DOWNLOAD_ROOT = path.resolve(
  /* turbopackIgnore: true */ process.env.DOWNLOAD_DIR || path.join(process.cwd(), ".data", "downloads")
)
const MAX_DOWNLOAD_BYTES = Number(process.env.MAX_DOWNLOAD_BYTES || 8 * 1024 * 1024 * 1024)
const MAX_PLAYLIST_BYTES = 8 * 1024 * 1024
const USER_AGENT = process.env.DOWNLOAD_USER_AGENT || "FlameTv/1.0 offline-downloader"

export interface OfflineFile {
  filePath: string
  size: number
  mimeType: string
}

function insideRoot(relativePath: string): string {
  const resolved = path.resolve(DOWNLOAD_ROOT, relativePath)
  if (resolved !== DOWNLOAD_ROOT && !resolved.startsWith(`${DOWNLOAD_ROOT}${path.sep}`)) {
    throw new Error("Invalid download path")
  }
  return resolved
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/")
}

function absoluteHttpUrl(value: string, base?: string): string {
  const url = new URL(value, base)
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP(S) download sources are supported")
  }
  return url.toString()
}

function extensionFor(url: string, contentType: string | null): string {
  const pathname = (() => {
    try {
      return new URL(url).pathname
    } catch {
      return ""
    }
  })()
  const ext = path.extname(pathname).toLowerCase()
  if (ext && ext.length <= 6) return ext
  const type = (contentType || "").toLowerCase()
  if (type.includes("mpegurl")) return ".m3u8"
  if (type.includes("mp4")) return ".mp4"
  if (type.includes("webm")) return ".webm"
  if (type.includes("matroska")) return ".mkv"
  if (type.includes("mpegts") || type.includes("mp2t")) return ".ts"
  if (type.includes("quicktime")) return ".mov"
  return ".bin"
}

function mimeForPath(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case ".m3u8":
      return "application/vnd.apple.mpegurl"
    case ".ts":
      return "video/mp2t"
    case ".m4s":
      return "video/iso.segment"
    case ".mp4":
      return "video/mp4"
    case ".webm":
      return "video/webm"
    case ".mkv":
      return "video/x-matroska"
    case ".mov":
      return "video/quicktime"
    case ".key":
      return "application/octet-stream"
    default:
      return "application/octet-stream"
  }
}

async function fetchChecked(url: string, timeoutMs = 30 * 60_000): Promise<Response> {
  const response = await fetch(absoluteHttpUrl(url), {
    headers: { "user-agent": USER_AGENT, accept: "*/*" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Source returned HTTP ${response.status}`)
  }
  return response
}

async function writeResponseToFile(response: Response, destination: string): Promise<number> {
  if (!response.body) throw new Error("Source returned an empty body")
  const declared = Number(response.headers.get("content-length") || 0)
  if (declared > MAX_DOWNLOAD_BYTES) {
    throw new Error("File is larger than the configured download limit")
  }
  await pipeline(
    Readable.fromWeb(response.body as unknown as import("node:stream/web").ReadableStream),
    createWriteStream(destination)
  )
  const info = await stat(destination)
  if (info.size === 0) throw new Error("Downloaded file is empty")
  if (info.size > MAX_DOWNLOAD_BYTES) {
    await unlink(destination).catch(() => {})
    throw new Error("File is larger than the configured download limit")
  }
  return info.size
}

async function downloadDirect(url: string, directory: string, relativeDirectory: string): Promise<OfflineFile> {
  const response = await fetchChecked(url)
  const contentType = response.headers.get("content-type")
  if ((contentType || "").toLowerCase().includes("mpegurl")) {
    return downloadHls(url, directory, relativeDirectory)
  }
  if ((contentType || "").toLowerCase().startsWith("text/")) {
    throw new Error("Source returned a web page instead of a media file")
  }
  const filename = `media${extensionFor(url, contentType)}`
  const size = await writeResponseToFile(response, path.join(directory, filename))
  return {
    filePath: toPosix(path.join(relativeDirectory, filename)),
    size,
    mimeType: contentType || mimeForPath(filename),
  }
}

function rewriteUriAttribute(line: string, replacement: string): string {
  return line.replace(/URI="([^"]+)"/i, `URI="${replacement}"`)
}

async function readPlaylist(url: string): Promise<string> {
  const response = await fetchChecked(url, 120_000)
  const declared = Number(response.headers.get("content-length") || 0)
  if (declared > MAX_PLAYLIST_BYTES) throw new Error("Playlist is too large")
  const text = await response.text()
  if (text.length > MAX_PLAYLIST_BYTES) throw new Error("Playlist is too large")
  if (!text.trimStart().startsWith("#EXTM3U")) throw new Error("Source is not an HLS playlist")
  return text
}

async function downloadHlsPlaylist(
  playlistUrl: string,
  directory: string,
  relativeDirectory: string,
  depth = 0
): Promise<OfflineFile> {
  if (depth > 4) throw new Error("HLS playlist nesting is too deep")
  const text = await readPlaylist(playlistUrl)
  const lines = text.split(/\r?\n/)

  const variants: Array<{ bandwidth: number; url: string }> = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line.startsWith("#EXT-X-STREAM-INF")) continue
    const bandwidth = Number(line.match(/BANDWIDTH=(\d+)/i)?.[1] || 0)
    const next = lines.slice(i + 1).find((candidate) => candidate.trim() && !candidate.trim().startsWith("#"))
    if (next) variants.push({ bandwidth, url: new URL(next.trim(), playlistUrl).toString() })
  }
  if (variants.length > 0) {
    variants.sort((a, b) => b.bandwidth - a.bandwidth)
    return downloadHlsPlaylist(variants[0].url, directory, relativeDirectory, depth + 1)
  }

  if (!text.includes("#EXT-X-ENDLIST")) {
    throw new Error("Live HLS streams cannot be saved offline")
  }

  const output: string[] = []
  const jobs: Promise<void>[] = []
  let segmentIndex = 0
  let keyIndex = 0
  let initIndex = 0
  let totalBytes = 0

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) {
      output.push("")
      continue
    }

    if (line.startsWith("#EXT-X-KEY")) {
      if (/METHOD=NONE/i.test(line)) {
        output.push(line)
        continue
      }
      const uri = line.match(/URI="([^"]+)"/i)?.[1]
      if (!uri) {
        output.push(line)
        continue
      }
      const absolute = absoluteHttpUrl(uri, playlistUrl)
      const filename = `key-${String(keyIndex++).padStart(5, "0")}.key`
      jobs.push(
        (async () => {
          const response = await fetchChecked(absolute, 120_000)
          await writeResponseToFile(response, path.join(directory, filename))
        })()
      )
      output.push(rewriteUriAttribute(line, filename))
      continue
    }

    if (line.startsWith("#EXT-X-MAP")) {
      const uri = line.match(/URI="([^"]+)"/i)?.[1]
      if (!uri) {
        output.push(line)
        continue
      }
      const absolute = absoluteHttpUrl(uri, playlistUrl)
      const filename = `init-${String(initIndex++).padStart(5, "0")}${extensionFor(absolute, null)}`
      jobs.push(
        (async () => {
          const response = await fetchChecked(absolute, 120_000)
          const written = await writeResponseToFile(response, path.join(directory, filename))
          totalBytes += written
        })()
      )
      output.push(rewriteUriAttribute(line, filename))
      continue
    }

    if (line.startsWith("#")) {
      output.push(line)
      continue
    }

    const absolute = absoluteHttpUrl(line, playlistUrl)
    const filename = `segment-${String(segmentIndex++).padStart(6, "0")}${extensionFor(absolute, null)}`
    jobs.push(
      (async () => {
        const response = await fetchChecked(absolute)
        const written = await writeResponseToFile(response, path.join(directory, filename))
        totalBytes += written
      })()
    )
    output.push(filename)
  }

  // Bounded concurrency so a long playlist does not open thousands of sockets.
  const concurrency = 6
  for (let index = 0; index < jobs.length; index += concurrency) {
    await Promise.all(jobs.slice(index, index + concurrency))
  }

  const filename = "index.m3u8"
  const playlist = `${output.join("\n")}\n`
  await writeFile(path.join(directory, filename), playlist, "utf8")
  return {
    filePath: toPosix(path.join(relativeDirectory, filename)),
    size: totalBytes + Buffer.byteLength(playlist),
    mimeType: "application/vnd.apple.mpegurl",
  }
}

async function downloadHls(
  url: string,
  directory: string,
  relativeDirectory: string
): Promise<OfflineFile> {
  return downloadHlsPlaylist(url, directory, relativeDirectory)
}

/**
 * Download a direct media file or a complete HLS presentation to disk.
 * `downloadId` should be the downloads row id; it is used as the folder name.
 */
export async function downloadToDisk(options: {
  userId: string
  downloadId: string
  sourceUrl: string
  sourceType: "hls" | "direct"
}): Promise<OfflineFile> {
  const relativeDirectory = toPosix(path.join(options.userId, options.downloadId))
  const directory = insideRoot(relativeDirectory)
  await mkdir(directory, { recursive: true })

  try {
    const result =
      options.sourceType === "hls"
        ? await downloadHls(options.sourceUrl, directory, relativeDirectory)
        : await downloadDirect(options.sourceUrl, directory, relativeDirectory)
    return result
  } catch (error) {
    await rm(directory, { recursive: true, force: true }).catch(() => {})
    throw error
  }
}

/** Remove the files belonging to a downloads row. */
export async function removeDownloadFiles(relativePath: string | null): Promise<void> {
  if (!relativePath) return
  const absolute = insideRoot(relativePath)
  const directory = path.dirname(absolute)
  if (path.extname(absolute) === ".m3u8") {
    await rm(directory, { recursive: true, force: true }).catch(() => {})
    return
  }
  await unlink(absolute).catch(() => {})
  await rm(directory, { recursive: true, force: true }).catch(() => {})
}

function parseRange(rangeHeader: string | null, size: number): { start: number; end: number } | null {
  if (!rangeHeader) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) return null
  const startText = match[1]
  const endText = match[2]
  let start = startText ? Number(startText) : 0
  let end = endText ? Number(endText) : size - 1
  if (!startText && endText) {
    const suffixLength = Number(endText)
    start = Math.max(0, size - suffixLength)
    end = size - 1
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null
  return { start, end: Math.min(end, size - 1) }
}

/** Resolve a playlist-relative file while keeping it inside the download folder. */
export async function resolveDownloadFile(
  storedFilePath: string,
  requestedSegments: string[],
  ownerId: string,
  downloadId: string
) {
  const expectedPrefix = `${ownerId}/${downloadId}/`
  if (!storedFilePath.startsWith(expectedPrefix)) throw new Error("Invalid stored path")
  if (requestedSegments.some((segment) => !segment || segment === "." || segment === ".." || segment.includes("\\"))) {
    throw new Error("Invalid file path")
  }

  const directoryRelative = path.posix.dirname(storedFilePath)
  const targetRelative = path.posix.join(directoryRelative, ...requestedSegments)
  const directoryAbsolute = insideRoot(directoryRelative)
  const targetAbsolute = insideRoot(targetRelative)
  if (!targetAbsolute.startsWith(`${directoryAbsolute}${path.sep}`)) {
    throw new Error("Invalid file path")
  }

  const info = await stat(targetAbsolute)
  if (!info.isFile()) throw new Error("Not a file")
  return { absolutePath: targetAbsolute, size: info.size, mimeType: mimeForPath(targetAbsolute) }
}

/** Build a Range-aware response for a downloaded file. */
export async function createFileResponse(options: {
  absolutePath: string
  size: number
  mimeType: string
  rangeHeader: string | null
}): Promise<Response> {
  const range = parseRange(options.rangeHeader, options.size)
  if (!range) {
    if (options.rangeHeader) {
      return new Response(null, {
        status: 416,
        headers: { "content-range": `bytes */${options.size}` },
      })
    }
    const stream = createReadStream(options.absolutePath)
    return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
      status: 200,
      headers: {
        "content-type": options.mimeType,
        "content-length": String(options.size),
        "accept-ranges": "bytes",
        "cache-control": "private, no-store",
      },
    })
  }

  const stream = createReadStream(options.absolutePath, { start: range.start, end: range.end })
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
    status: 206,
    headers: {
      "content-type": options.mimeType,
      "content-length": String(range.end - range.start + 1),
      "content-range": `bytes ${range.start}-${range.end}/${options.size}`,
      "accept-ranges": "bytes",
      "cache-control": "private, no-store",
    },
  })
}

export function downloadRoot(): string {
  return DOWNLOAD_ROOT
}

export async function existingDownload(relativePath: string): Promise<boolean> {
  try {
    const info = await stat(/* turbopackIgnore: true */ insideRoot(relativePath))
    return info.isFile()
  } catch {
    return false
  }
}

export async function readDownloadText(relativePath: string): Promise<string> {
  return readFile(insideRoot(relativePath), "utf8")
}
