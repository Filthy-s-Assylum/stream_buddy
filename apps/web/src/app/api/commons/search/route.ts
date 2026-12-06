import { NextResponse, type NextRequest } from "next/server"
import { MediaProviderError } from "@/lib/internet-archive"
import { searchWikimediaCommons } from "@/lib/wikimedia-commons"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? ""
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json(
      { error: "Enter a title between 2 and 100 characters." },
      { status: 400 }
    )
  }

  try {
    const results = await searchWikimediaCommons(query)
    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    )
  } catch (error) {
    const status = error instanceof MediaProviderError ? error.status : 502
    const message = error instanceof MediaProviderError
      ? error.message
      : "Wikimedia Commons search is temporarily unavailable."
    return NextResponse.json({ error: message }, { status })
  }
}
