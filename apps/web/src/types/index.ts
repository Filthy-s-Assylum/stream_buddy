export type ContentType = "movie" | "series" | "anime" | "kids"

export type SourceKind = "hls" | "http" | "https" | "torrent"

/** One playable/downloadable location for a title. */
export interface ContentSource {
  id: string
  content_id: string
  kind: SourceKind
  url: string
  label?: string | null
  quality?: string | null
  language?: string | null
  priority: number
  is_verified: boolean
  status_code?: number | null
  content_type?: string | null
  file_size_bytes?: number | string | null
  checked_at?: string | null
}

export type DownloadStatus =
  | "pending"
  | "downloading"
  | "completed"
  | "failed"
  | "cancelled"

/** A server-side offline download job (files live on the device). */
export interface DownloadRecord {
  id: string
  user_id: string
  content_id: string
  status: DownloadStatus
  source_id?: string | null
  source_kind?: SourceKind | null
  source_url?: string | null
  file_path?: string | null
  file_name?: string | null
  file_size_bytes?: number | string | null
  bytes_downloaded?: number | string | null
  progress: number
  error?: string | null
  downloaded_at?: string | null
  created_at: string
  updated_at: string
}

export type ReportStatus = "pending" | "reviewed" | "removed" | "dismissed"
export type TakedownStatus = "pending" | "reviewed" | "actioned" | "rejected"

export interface Profile {
  id: string
  email?: string
  full_name?: string
  avatar_url?: string
  role: "user" | "admin"
  created_at: string
  updated_at: string
}

export interface Content {
  id: string
  source_hash: string
  title: string
  description?: string | null
  type: ContentType
  license: string
  source_url: string
  poster?: string | null
  attribution?: string | null
  duration_minutes?: number | null
  rating?: string | null
  year?: number | null
  genres: string[]
  tags: string[]
  mood: string[]
  magnet_url?: string | null
  hls_url?: string | null
  stream_url?: string | null
  embedding?: number[] | null
  caption_url?: string | null
  caption_languages: string[]
  is_reported: boolean
  is_removed: boolean
  removed_at?: string | null
  removed_reason?: string | null
  created_at: string
  updated_at: string
  /** Populated by the Continue Watching query; not a database column. */
  position_seconds?: number | null
  duration_seconds?: number | null
}

export interface WatchlistItem {
  id: string
  user_id: string
  content_id: string
  created_at: string
  content?: Content
}

export interface Report {
  id: string
  reporter_id: string
  content_id: string
  reason: string
  status: ReportStatus
  created_at: string
  reviewed_by?: string | null
  reviewed_at?: string | null
}

export interface Takedown {
  id: string
  claimant_name: string
  claimant_email: string
  copyright_owner: string
  copyrighted_work: string
  infringing_url: string
  statement: string
  signature: string
  status: TakedownStatus
  created_at: string
  reviewed_by?: string | null
  reviewed_at?: string | null
  content_id?: string | null
}

export interface LiveChannel {
  id: string
  slug: string
  name: string
  group_title?: string | null
  logo?: string | null
  epg_id?: string | null
  stream_url: string
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface EpgEntry {
  id: string
  channel_id: string
  title: string
  description?: string | null
  starts_at: string
  ends_at: string
  created_at: string
}

export interface Episode {
  id: string
  content_id: string
  season: number
  episode: number
  title: string
  description?: string | null
  still_url?: string | null
  runtime_seconds?: number | null
  hls_url?: string | null
  stream_url?: string | null
  magnet_url?: string | null
  caption_url?: string | null
  caption_languages?: string[]
  air_date?: string | null
  created_at: string
  updated_at: string
}

export interface Track {
  label: string
  lang?: string | null
  language?: string | null
}

export interface Collection {
  id: string
  slug: string
  title: string
  subtitle: string | null
  tab: string
  sort_order: number
  more_path: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CollectionRow {
  id: string
  slug: string
  title: string
  subtitle: string | null
  tab: string
  sort_order: number
  more_path: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  items: Content[]
}
