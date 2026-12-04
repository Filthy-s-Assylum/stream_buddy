/**
 * Minimal type surface for the `webtorrent` ESM package (it ships no types).
 * Only the members FlameTv uses are described.
 */
declare module "webtorrent" {
  import type { Readable } from "node:stream"

  export interface TorrentFile {
    name: string
    path: string
    length: number
    createReadStream(opts?: { start?: number; end?: number }): Readable
  }

  export interface Torrent {
    infoHash: string
    name: string
    length: number
    progress: number
    numPeers: number
    files: TorrentFile[]
    on(event: string, fn: (...args: any[]) => void): this
    once(event: string, fn: (...args: any[]) => void): this
    destroy(): void
  }

  export default class WebTorrent {
    constructor(opts?: Record<string, unknown>)
    add(torrentId: string, opts?: Record<string, unknown>, cb?: (torrent: Torrent) => void): Torrent
    get(torrentId: string): Torrent | null
    remove(torrentId: string, cb?: () => void): void
    destroy(cb?: () => void): void
    on(event: string, fn: (...args: any[]) => void): this
  }
}
