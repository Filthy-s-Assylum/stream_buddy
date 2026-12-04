import { NextResponse } from "next/server"
import { verifyPassword, createSession, destroySession } from "@/lib/auth/session"
import { queryOne } from "@/lib/db/pool"

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json()
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required" }, { status: 400 })
    }

    const user = await queryOne<{ id: string; email: string; password_hash: string; role: string }>(
      "SELECT id, email, password_hash, role FROM profiles WHERE email = $1",
      [email]
    )

    if (!user || !user.password_hash) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
    }

    const valid = await verifyPassword(password, user.password_hash)
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
    }

    await createSession(user.id, user.email, user.role)
    return NextResponse.json({ user: { id: user.id, email: user.email, role: user.role } })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
