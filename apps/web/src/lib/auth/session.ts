import { compare, hash } from "bcryptjs"
import { cookies } from "next/headers"
import { signToken, verifyToken, type TokenPayload } from "@/lib/auth/tokens"
import { query, queryOne, queryOneWithUser } from "@/lib/db/pool"

const SESSION_COOKIE = "flametv_session"
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7, // 7 days
} as const

export async function hashPassword(password: string): Promise<string> {
  return hash(password, 12)
}

export async function verifyPassword(
  plain: string,
  hashed: string
): Promise<boolean> {
  return compare(plain, hashed)
}

/**
 * Create a session cookie for a user.
 */
export async function createSession(userId: string, email?: string, role?: string) {
  const token = signToken({ userId, email, role })
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, COOKIE_OPTIONS)
  return token
}

/**
 * Remove the session cookie (sign out).
 */
export async function destroySession() {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, "", {
    ...COOKIE_OPTIONS,
    maxAge: 0,
  })
}

/**
 * Get the current session user from the cookie.
 * Returns { userId, email, role } or null.
 */
export async function getSession(): Promise<TokenPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null
  return verifyToken<TokenPayload>(token)
}

/**
 * Require a valid session; throw if not authenticated.
 */
export async function requireSession(): Promise<TokenPayload> {
  const session = await getSession()
  if (!session) {
    const err = new Error("Unauthorized") as Error & { status?: number }
    err.status = 401
    throw err
  }
  return session
}

/**
 * Require admin role; throw if not admin.
 */
export async function requireAdmin(): Promise<TokenPayload> {
  const session = await requireSession()
  if (session.role !== "admin") {
    const err = new Error("Forbidden") as Error & { status?: number }
    err.status = 403
    throw err
  }
  return session
}

/**
 * Look up a user profile by email.
 */
export async function getUserByEmail(email: string) {
  return queryOne<{
    id: string
    email: string
    full_name: string | null
    avatar_url: string | null
    role: string
    created_at: Date
  }>("SELECT id, email, full_name, avatar_url, role, created_at FROM profiles WHERE email = $1", [
    email,
  ])
}

/**
 * Look up a user profile by id.
 */
export async function getUserById(userId: string) {
  // Set RLS context to the user being fetched so policies keyed on
  // app.current_user_id (id = current_setting) correctly apply.
  return queryOneWithUser<{
    id: string
    email: string
    full_name: string | null
    avatar_url: string | null
    role: string
    created_at: Date
  }>(
    "SELECT id, email, full_name, avatar_url, role, created_at FROM profiles WHERE id = $1",
    [userId],
    userId
  )
}
