import { getSession, getUserById } from "@/lib/auth/session"
import { getClient, setUserContext } from "@/lib/db/pool"
import { redirect } from "next/navigation"
import { Film } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function ProfilePage() {
  const session = await getSession()
  if (!session) {
    redirect("/login")
  }

  const user = await getUserById(session.userId)
  if (!user) {
    redirect("/login")
  }

  const isAdmin = user.role === "admin"

  let contents: any[] = []
  if (isAdmin) {
    const client = await getClient()
    if (!client) {
      // Database unavailable (e.g. VPN tunnel down) — render empty admin queue
      contents = []
    } else {
      try {
        await setUserContext(client, session.userId)
        const result = await client.query<any>(
          `SELECT id, title, type, license, source_url, attribution, is_reported, is_removed, created_at
           FROM content
           ORDER BY created_at DESC
           LIMIT 50`
        )
        contents = result.rows
      } finally {
        client.release()
      }
    }
  }

  return (
    <div className="min-h-screen bg-bg px-4 pb-4 pt-20">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 rounded-full bg-[#E50914] flex items-center justify-center text-white font-bold">
            {(user.full_name || user.email || "U")[0].toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{user.full_name || user.email}</h1>
            <p className="text-text-muted text-sm">{user.email}</p>
            {isAdmin && (
              <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E50914]/10 text-[#E50914] text-xs border border-[#E50914]/20">
                <span role="img" aria-label="shield" className="mr-1">🛡️</span> Admin
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-6">
          <div className="bg-surface rounded-xl p-5 border border-border">
            <h2 className="font-semibold mb-4">Account</h2>
            <p className="text-sm text-text-muted">Role: {user.role}</p>
            <p className="text-sm text-text-muted mt-1">
              Member since: {new Date(user.created_at).toLocaleDateString()}
            </p>
          </div>

          {isAdmin ? (
            <div className="bg-surface rounded-xl p-5 border border-border">
              <h2 className="font-semibold mb-4 flex items-center gap-2">
                <Film size={18} className="mr-1" /> Admin Content Queue
              </h2>
              <p className="text-sm text-text-muted mb-4">Manage reported content.</p>
              <div className="space-y-2">
                {contents.slice(0, 10).map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded bg-surface-2 border border-border/50">
                    <div className="flex items-center gap-3">
                      <Film size={16} className="text-text-muted" />
                      <span className="text-sm">{c.title}</span>
                    </div>
                    <a href={`/content/${c.id}`} className="text-xs text-[#E50914] hover:underline">
                      Review
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-surface rounded-xl p-5 border border-border">
              <h2 className="font-semibold mb-4 flex items-center gap-2">
                <Film size={18} className="mr-1" /> Your watchlist
              </h2>
              <p className="text-sm text-text-muted">Saved content appears here.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
