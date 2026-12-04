import { NextResponse } from "next/server"
import { hashPassword } from "@/lib/auth/session"
import { query, queryOne } from "@/lib/db/pool"
import { createSession } from "@/lib/auth/session"

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json()
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required" }, { status: 400 })
    }

    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM profiles WHERE email = $1",
      [email]
    )
    if (existing) {
      return NextResponse.json({ error: "User already exists" }, { status: 409 })
    }

    const passwordHash = await hashPassword(password)
    const user = await queryOne<{ id: string; email: string; role: string }>(
      `INSERT INTO profiles (email, password_hash, role)
       VALUES ($1, $2, 'user')
       RETURNING id, email, role`,
      [email, passwordHash]
    )

    if (!user) {
      return NextResponse.json({ error: "Failed to create user" }, { status: 500 })
    }

    await createSession(user.id, user.email, user.role)
    return NextResponse.json({ user: { id: user.id, email: user.email, role: user.role } })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
