import type { Metadata } from "next"
import { MediaBrowser } from "@/components/archive/MediaBrowser"

export const metadata: Metadata = {
  title: "Open Film Collection | FlameTv",
  description: "Search Internet Archive and Wikimedia Commons for freely available films with supported public-domain or Creative Commons licensing."
}

export default function ArchivePage() {
  return <MediaBrowser />
}
