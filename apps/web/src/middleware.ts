import { NextResponse, type NextRequest } from "next/server"
import { verifyToken } from "@/lib/auth/tokens"

const SESSION_COOKIE = "flametv_session"

/** Origin (scheme+host) of the current request. */
function requestOrigin(request: NextRequest): string {
  return `${request.nextUrl.protocol}//${request.nextUrl.host}`
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // ---- CSRF protection for state-changing API routes ----
  // Browser same-origin requests always send an `Origin` header matching the app.
  // Cross-site form/fetch POSTs carry a different origin -> reject them.
  // Requests without an Origin header (server-side, curl, dev tools) are allowed.
  const isStateChanging =
    ["POST", "PUT", "PATCH", "DELETE"].includes(request.method) &&
    pathname.startsWith("/api/")
  if (isStateChanging) {
    const origin = request.headers.get("origin")
    if (origin && origin !== requestOrigin(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value
  const response = NextResponse.next()

  if (token) {
    const payload = verifyToken<{ userId: string; email?: string; role?: string }>(
      token
    )
    if (payload) {
      response.headers.set("x-user-id", payload.userId)
      response.headers.set("x-user-role", payload.role || "user")
      response.headers.set("x-user-email", payload.email || "")
    }
  }

  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}
