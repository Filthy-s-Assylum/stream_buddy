import { NextResponse } from "next/server"
import { MediaProviderError } from "@/lib/internet-archive"
import { getWikimediaCommonsItem } from "@/lib/wikimedia-commons"

export const dynamic = "force-dynamic"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ identifier: string }> }
) {
  const { identifier } = await params

  try {
    const item = await getWikimediaCommonsItem(identifier)
    return NextResponse.json(
      { item },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } }
    )
  } catch (error) {
    const status = error instanceof MediaProviderError ? error.status : 502
    const message = error instanceof MediaProviderError
      ? error.message
      : "Wikimedia Commons item details are temporarily unavailable."
    return NextResponse.json({ error: message }, { status })
  }
}
