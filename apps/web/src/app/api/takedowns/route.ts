import { NextResponse } from "next/server"
import { query } from "@/lib/db/pool"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      claimant_name,
      claimant_email,
      copyright_owner,
      copyrighted_work,
      infringing_url,
      statement,
      signature,
    } = body

    if (!claimant_name || !claimant_email || !copyright_owner || !copyrighted_work || !infringing_url || !statement || !signature) {
      return NextResponse.json({ error: "All fields required" }, { status: 400 })
    }

    await query(
      `INSERT INTO takedowns (claimant_name, claimant_email, copyright_owner, copyrighted_work, infringing_url, statement, signature, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
      [claimant_name, claimant_email, copyright_owner, copyrighted_work, infringing_url, statement, signature]
    )

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
