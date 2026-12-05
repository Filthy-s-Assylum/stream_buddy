import { getLiveData } from "@/lib/content"
import LivePlayer from "./LivePlayer"

export const dynamic = "force-dynamic"

export default async function LivePage() {
  const { channels, epg } = await getLiveData()
  return <LivePlayer channels={channels} epg={epg} />
}
