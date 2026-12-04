/**
 * Server-side download + torrent engine.
 *
 * FlameTv runs on the device, so downloads are performed by the Next.js
 * process itself and written to a local directory. No external download
 * service is involved.
 *
 * - HTTP(S) sources are streamed to disk with progress updates.
 * - Magnet sources are handled by WebTorrent, which stores the files in the
 *   same directory and can also serve them for playback.
 *
 * Jobs are kept in a process-wide map so repeated requests reuse the same
 * torrent/abort controller. Progress is persisted in `public.downloads`.
 */

import path from "node:path"
import fs from "node:fs"
import fsp from "node:fs/promises"
import { once } from "node:events"
import { Readable } from "node:stream"

import { queryWithUser } from "@/lib/db/pool"
import type { Torrent, TorrentFile } from "webtorrent"

export interface StartDownloadInput {
  downloadId: string
  userId: string
  contentId: string
  sourceId?: string | null
  kind: string
  url: string
  title?: string
}

interface DownloadJob {
  input: StartDownloadInput
  abort?: AbortController
  torrent?: Torrent
  file?: TorrentFile
  filePath?: string
  lastUpdate: number
  cancelled: boolean
}

interface TorrentHandle {
  magnet: string
  torrent: Torrent
  ready: Promise<Torrent>
}

interface DownloadState {
  jobs: Map<string, DownloadJob>
  torrents: Map<string, TorrentHandle>
  torrentClient?: import("webtorrent").default
}

const globalState = globalThis as typeof globalThis & {
  __flametvDownloads?: DownloadState
}

function state(): DownloadState {
  if (!globalState.__flametvDownloads) {
    globalState.__flametvDownloads = {
      jobs: new Map(),
      torrents: new Map(),
    }
  }
  return globalState.__flametvDownloads
}

const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) FlameTv/1.0"

export function downloadDir(): string {
  return process.env.DOWNLOAD_DIR || path.join(process.cwd(), "downloads")
}

async function ensureDownloadDir(): Promise<string> {
  const dir = downloadDir()
  await fsp.mkdir(dir, { recursive: true })
  return dir
}

const ALLOWED_FIELDS = new Set([
  "status",
  "source_id",
  "source_kind",
  "source_url",
  "file_path",
  "file_name",
  "file_size_bytes",
  "bytes_downloaded",
  "progress",
  "error",
  "downloaded_at",
])

async function updateRow(
  userId: string,
  downloadId: string,
  fields: Record<string, unknown>
): Promise<void> {
  const keys = Object.keys(fields).filter((key) => ALLOWED_FIELDS.has(key))
  if (keys.length === 0) return
  const values = keys.map((key) => fields[key])
  const assignments = keys.map((key, index) => `${key} = $${index + 3}`).join(", ")
  try {
    await queryWithUser(
      `UPDATE downloads SET ${assignments}, updated_at = now() WHERE id = $1 AND user_id = $2`,
      [downloadId, userId, ...values],
      userId
    )
  } catch (err) {
    console.warn("[downloads] progress update failed:", (err as Error).message)
  }
}

async function updateProgress(job: DownloadJob, bytes: number, total: number | null) {
  const now = Date.now()
  if (now - job.lastUpdate < 1500) return
  job.lastUpdate = now
  const progress = total && total > 0 ? Math.min(bytes / total, 0.999) : 0
  await updateRow(job.input.userId, job.input.downloadId, {
    status: "downloading",
    bytes_downloaded: bytes,
    progress,
  })
}

function safeFileName(value: string, fallback: string): string {
  const cleaned = value
    .split("?")[0]
    .split("#")[0]
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-120)
  return cleaned || fallback
}

function fileNameFromUrl(url: string, fallback: string): string {
  try {
    const pathname = new URL(url).pathname
    const base = decodeURIComponent(pathname.split("/").pop() || "")
    return safeFileName(base, fallback)
  } catch {
    return fallback
  }
}

export function isHlsSource(kind: string, url: string, contentType?: string | null): boolean {
  if (kind === "hls") return true
  if (contentType && /mpegurl/i.test(contentType)) return true
  return /\.m3u8($|\?)/i.test(url)
}

/** Start (or restart) a download. Returns immediately; progress is async. */
export function startDownload(input: StartDownloadInput): void {
  const s = state()
  const existing = s.jobs.get(input.downloadId)
  existing?.abort?.abort()
  if (existing?.torrent) {
    try {
      existing.torrent.destroy()
    } catch {
      /* already destroyed */
    }
  }

  const job: DownloadJob = { input, lastUpdate: 0, cancelled: false }
  s.jobs.set(input.downloadId, job)
  void runDownload(job).catch(async (err) => {
    if (job.cancelled) return
    await updateRow(input.userId, input.downloadId, {
      status: "failed",
      error: (err as Error).message?.slice(0, 500) || "Download failed",
    })
  })
}

async function runDownload(job: DownloadJob): Promise<void> {
  const { input } = job
  const dir = await ensureDownloadDir()
  await updateRow(input.userId, input.downloadId, {
    status: "downloading",
    error: null,
    bytes_downloaded: 0,
    progress: 0,
  })

  if (input.kind === "torrent" || input.url.startsWith("magnet:")) {
    await downloadTorrent(job, dir)
    return
  }

  await downloadHttp(job, dir)
}

async function downloadHttp(job: DownloadJob, dir: string): Promise<void> {
  const { input } = job
  if (isHlsSource(input.kind, input.url)) {
    throw new Error("HLS streams cannot be saved as one file. Pick an MP4 or torrent source.")
  }

  const controller = new AbortController()
  job.abort = controller

  const res = await fetch(input.url, {
    headers: { "User-Agent": USER_AGENT, Accept: "video/*,application/octet-stream,*/*" },
    redirect: "follow",
    signal: controller.signal,
  })
  if (!res.ok || !res.body) {
    throw new Error(`Source responded ${res.status} ${res.statusText}`)
  }

  const contentType = res.headers.get("content-type")
  if (isHlsSource(input.kind, input.url, contentType)) {
    throw new Error("HLS streams cannot be saved as one file. Pick an MP4 or torrent source.")
  }

  const total = Number(res.headers.get("content-length")) || null
  const fallback = `${input.downloadId}.mp4`
  const name = fileNameFromUrl(input.url, fallback)
  const filePath = path.join(dir, `${input.downloadId}-${name}`)

  const nodeStream = Readable.fromWeb(res.body as unknown as import("node:stream/web").ReadableStream)
  const writeStream = fs.createWriteStream(filePath)

  let bytes = 0
  try {
    for await (const chunk of nodeStream) {
      if (job.cancelled) throw new Error("cancelled")
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      bytes += buffer.length
      if (!writeStream.write(buffer)) {
        await once(writeStream, "drain")
      }
      await updateProgress(job, bytes, total)
    }
    writeStream.end()
    await once(writeStream, "finish")
  } catch (err) {
    writeStream.destroy()
    await fsp.rm(filePath, { force: true })
    throw err
  }

  job.filePath = filePath
  const stat = await fsp.stat(filePath)
  await updateRow(input.userId, input.downloadId, {
    status: "completed",
    file_path: filePath,
    file_name: name,
    file_size_bytes: stat.size,
    bytes_downloaded: stat.size,
    progress: 1,
    downloaded_at: new Date().toISOString(),
    error: null,
  })
}

async function torrentClient(): Promise<import("webtorrent").default> {
  const s = state()
  if (s.torrentClient) return s.torrentClient
  const mod = await import("webtorrent")
  s.torrentClient = new mod.default()
  return s.torrentClient
}

const VIDEO_RE = /\.(mp4|m4v|webm|mkv|mov|ogv|avi)$/i

function pickVideoFile(torrent: Torrent): TorrentFile | null {
  const files = torrent.files.filter((file) => VIDEO_RE.test(file.name) && file.length > 0)
  const pool = files.length > 0 ? files : torrent.files.filter((file) => file.length > 0)
  if (pool.length === 0) return null
  return pool.reduce((largest, file) => (file.length > largest.length ? file : largest), pool[0])
}

function torrentStoredPath(dir: string, torrent: Torrent, file: TorrentFile): string {
  // WebTorrent stores files at `<path>/<file.path>` (file.path already includes
  // the torrent's root directory).
  const full = path.join(dir, file.path)
  const relative = path.relative(dir, full)
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return path.join(dir, safeFileName(file.name, `${torrent.infoHash}.mp4`))
  }
  return full
}

/** Open (and cache) a torrent by magnet URI. */
export async function openTorrent(magnet: string): Promise<{ torrent: Torrent; file: TorrentFile }> {
  const s = state()
  const cached = s.torrents.get(magnet)
  if (cached) {
    const torrent = await cached.ready
    const file = pickVideoFile(torrent)
    if (!file) throw new Error("Torrent has no playable video file")
    return { torrent, file }
  }

  const dir = await ensureDownloadDir()
  const client = await torrentClient()
  const torrent = client.add(magnet, { path: dir, addUID: false })

  const handle: TorrentHandle = {
    magnet,
    torrent,
    ready: new Promise<Torrent>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Torrent metadata timed out — no peers responded")),
        45_000
      )
      torrent.once("ready", () => {
        clearTimeout(timer)
        resolve(torrent)
      })
      torrent.once("error", (err: Error) => {
        clearTimeout(timer)
        reject(err)
      })
    }),
  }
  s.torrents.set(magnet, handle)

  try {
    await handle.ready
  } catch (err) {
    s.torrents.delete(magnet)
    try {
      client.remove(torrent, () => {})
    } catch {
      /* ignore */
    }
    throw err
  }

  const file = pickVideoFile(torrent)
  if (!file) throw new Error("Torrent has no playable video file")
  return { torrent, file }
}

async function downloadTorrent(job: DownloadJob, dir: string): Promise<void> {
  const { input } = job
  const { torrent, file } = await openTorrent(input.url)
  job.torrent = torrent
  job.file = file
  const filePath = torrentStoredPath(dir, torrent, file)
  job.filePath = filePath

  await updateRow(input.userId, input.downloadId, {
    file_path: filePath,
    file_name: file.name,
    file_size_bytes: file.length,
  })

  file.select()

  await new Promise<void>((resolve, reject) => {
    let lastProgress = -1
    const tick = async () => {
      if (job.cancelled) {
        cleanup()
        reject(new Error("cancelled"))
        return
      }
      const progress = torrent.progress
      if (progress !== lastProgress) {
        lastProgress = progress
        await updateRow(input.userId, input.downloadId, {
          status: "downloading",
          progress: Math.min(progress, 0.999),
          bytes_downloaded: file.length ? Math.floor(progress * torrent.length) : 0,
        })
      }
      if (progress >= 0.999 || torrent.done) {
        cleanup()
        resolve()
      }
    }
    const interval = setInterval(tick, 2000)
    const onDone = () => {
      cleanup()
      resolve()
    }
    const cleanup = () => {
      clearInterval(interval)
      torrent.removeListener("done", onDone)
    }
    torrent.on("done", onDone)
    void tick()
  })

  const stat = await fsp.stat(filePath).catch(() => null)
  await updateRow(input.userId, input.downloadId, {
    status: "completed",
    file_path: filePath,
    file_name: file.name,
    file_size_bytes: stat?.size ?? file.length,
    bytes_downloaded: stat?.size ?? file.length,
    progress: 1,
    downloaded_at: new Date().toISOString(),
    error: null,
  })
}

/** Cancel a running download and remove its partial file. */
export async function cancelDownload(userId: string, downloadId: string): Promise<void> {
  const s = state()
  const job = s.jobs.get(downloadId)
  if (job) {
    job.cancelled = true
    job.abort?.abort()
    if (job.torrent) {
      try {
        job.torrent.destroy()
      } catch {
        /* ignore */
      }
    }
    if (job.filePath) {
      await fsp.rm(job.filePath, { force: true }).catch(() => {})
    }
    s.jobs.delete(downloadId)
  }
  await updateRow(userId, downloadId, {
    status: "cancelled",
    error: null,
    progress: 0,
    bytes_downloaded: 0,
  })
}

/** Path to a completed download, or null when it is missing. */
export async function completedFilePath(filePath: string | null): Promise<string | null> {
  if (!filePath) return null
  try {
    const stat = await fsp.stat(filePath)
    return stat.isFile() ? filePath : null
  } catch {
    return null
  }
}
