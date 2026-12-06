/**
 * Minimal type surface for the `webtorrent` ESM package (it ships no types).
 * Only the members FlameTv uses are described.
 */
declare module "webtorrent" {
  export interface TorrentFile {
    name: string
    path: string
    length: number
    streamTo(element: HTMLMediaElement): void
    stream(): ReadableStream<Uint8Array>
  }

  export interface Torrent {
    infoHash: string
    name: string
    magnetURI: string
    length: number
    progress: number
    numPeers: number
    downloadSpeed: number
    files: TorrentFile[]
    on(event: string, fn: (...args: unknown[]) => void): this
  }

  export interface WebTorrentServer {
    close(): void
  }

  export default class WebTorrent {
    static WEBRTC_SUPPORT: boolean
    constructor(opts?: Record<string, unknown>)
    createServer(options: { controller: ServiceWorkerRegistration }): WebTorrentServer
    add(torrentId: string, callback?: (torrent: Torrent) => void): Torrent
    on(event: string, fn: (...args: unknown[]) => void): this
    destroy(callback?: () => void): void
  }
}
