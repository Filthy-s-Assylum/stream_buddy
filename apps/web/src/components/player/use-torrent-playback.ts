"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { Torrent, TorrentFile, WebTorrentServer } from "webtorrent"

export type TorrentPlaybackState = "idle" | "starting" | "connecting" | "streaming" | "error"

interface TorrentPlaybackSnapshot {
  state: TorrentPlaybackState
  progress: number
  peers: number
  downloadSpeed: number
  magnetUri: string | null
  fileName: string | null
  error: string | null
  downloadProgress: number | null
  downloadError: string | null
}

type SaveFileWindow = Window & {
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<{
    createWritable: () => Promise<{
      write: (chunk: Uint8Array) => Promise<void>
      close: () => Promise<void>
      abort: (reason?: unknown) => Promise<void>
    }>
  }>
}

function isSupportedTorrentId(value: string): boolean {
  if (/^magnet:\?xt=urn:btih:(?:[a-f\d]{40}|[a-z2-7]{32})(?:&|$)/i.test(value)) return true

  try {
    const url = new URL(value)
    return (
      url.protocol === "https:" &&
      url.hostname === "archive.org" &&
      url.pathname.startsWith("/download/") &&
      url.pathname.endsWith(".torrent") &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

function readableError(value: unknown): string {
  return value instanceof Error ? value.message : "The torrent could not be started."
}

export function useTorrentPlayback(
  torrentId: string | null,
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  preferredFilePath?: string | null
) {
  const fileRef = useRef<TorrentFile | null>(null)
  const snapshotRef = useRef<Torrent | null>(null)
  const [snapshot, setSnapshot] = useState<TorrentPlaybackSnapshot>({
    state: "idle",
    progress: 0,
    peers: 0,
    downloadSpeed: 0,
    magnetUri: null,
    fileName: null,
    error: null,
    downloadProgress: null,
    downloadError: null,
  })

  useEffect(() => {
    if (!enabled || !torrentId) {
      fileRef.current = null
      snapshotRef.current = null
      setSnapshot((current) => ({
        ...current,
        state: "idle",
        progress: 0,
        peers: 0,
        downloadSpeed: 0,
        magnetUri: null,
        fileName: null,
        error: null,
        downloadProgress: null,
        downloadError: null,
      }))
      return
    }

    const activeTorrentId = torrentId
    let cancelled = false
    let client: InstanceType<typeof import("webtorrent").default> | null = null
    let server: WebTorrentServer | null = null

    const fail = (value: unknown) => {
      if (cancelled) return
      setSnapshot((current) => ({ ...current, state: "error", error: readableError(value) }))
    }

    setSnapshot({
      state: "starting",
      progress: 0,
      peers: 0,
      downloadSpeed: 0,
      magnetUri: null,
      fileName: null,
      error: null,
      downloadProgress: null,
      downloadError: null,
    })

    async function start() {
      if (!isSupportedTorrentId(activeTorrentId)) {
        fail(new Error("Only valid magnet links and Internet Archive torrent files are supported."))
        return
      }
      if (!navigator.serviceWorker) {
        fail(new Error("This browser does not support the service worker required for torrent playback."))
        return
      }

      try {
        const { default: WebTorrent } = await import("webtorrent")
        if (!WebTorrent.WEBRTC_SUPPORT) {
          fail(new Error("This browser does not support WebRTC peer connections."))
          return
        }

        const registration = await navigator.serviceWorker.register("/sw.min.js", { scope: "/" })
        await navigator.serviceWorker.ready
        if (cancelled) return

        client = new WebTorrent()
        client.on("error", fail)
        server = client.createServer({ controller: registration })

        client.add(activeTorrentId, (torrent) => {
          if (cancelled) return
          snapshotRef.current = torrent
          torrent.on("error", fail)

          const videoExtensions = /\.(?:mp4|m4v|webm|mov|ogv)$/i
          const file = (preferredFilePath
            ? torrent.files.find((candidate) => candidate.path === preferredFilePath || candidate.name === preferredFilePath)
            : undefined) ?? torrent.files
            .filter((candidate) => videoExtensions.test(candidate.name))
            .sort((left, right) => right.length - left.length)[0]

          if (!file || !videoRef.current) {
            fail(new Error("This torrent does not contain a browser-playable video file."))
            return
          }

          fileRef.current = file
          const update = () => {
            if (cancelled) return
            setSnapshot((current) => ({
              ...current,
              state: "streaming",
              progress: torrent.progress,
              peers: torrent.numPeers,
              downloadSpeed: torrent.downloadSpeed,
              magnetUri: torrent.magnetURI || (activeTorrentId.startsWith("magnet:") ? activeTorrentId : null),
              fileName: file.name.split("/").pop() ?? file.name,
              error: null,
            }))
          }

          torrent.on("download", update)
          torrent.on("wire", update)
          torrent.on("done", update)
          file.streamTo(videoRef.current)
          update()
        })

        setSnapshot((current) => current.state === "starting" ? { ...current, state: "connecting" } : current)
      } catch (error) {
        fail(error)
      }
    }

    void start()

    return () => {
      cancelled = true
      fileRef.current = null
      snapshotRef.current = null
      server?.close()
      client?.destroy()
    }
  }, [enabled, preferredFilePath, torrentId, videoRef])

  const saveFile = useCallback(async () => {
    const file = fileRef.current
    if (!file) return

    const picker = (window as SaveFileWindow).showSaveFilePicker
    if (!picker) {
      setSnapshot((current) => ({
        ...current,
        downloadError: "This browser cannot save a streamed torrent directly to disk. Use the source download link instead.",
      }))
      return
    }

    let writable: Awaited<ReturnType<NonNullable<SaveFileWindow["showSaveFilePicker"]>>> extends infer Handle
      ? Handle extends { createWritable: () => Promise<infer Writer> } ? Writer : never
      : never
    try {
      const handle = await picker({ suggestedName: file.name.split("/").pop() ?? "video" })
      writable = await handle.createWritable()
      const reader = file.stream().getReader()
      let written = 0
      setSnapshot((current) => ({ ...current, downloadProgress: 0, downloadError: null }))

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writable.write(value)
          written += value.byteLength
          setSnapshot((current) => ({
            ...current,
            downloadProgress: file.length > 0 ? Math.min(1, written / file.length) : 0,
          }))
        }
        await writable.close()
        setSnapshot((current) => ({ ...current, downloadProgress: 1, downloadError: null }))
      } catch (error) {
        await writable.abort(error).catch(() => undefined)
        throw error
      } finally {
        reader.releaseLock()
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setSnapshot((current) => ({ ...current, downloadProgress: null, downloadError: null }))
        return
      }
      setSnapshot((current) => ({
        ...current,
        downloadProgress: null,
        downloadError: readableError(error),
      }))
    }
  }, [])

  return { ...snapshot, saveFile }
}
