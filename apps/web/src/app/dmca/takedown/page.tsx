"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { FileText, Mail, ArrowLeft } from "lucide-react"

export default function TakedownFormPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [form, setForm] = useState({
    claimant_name: "",
    claimant_email: "",
    copyright_owner: "",
    copyrighted_work: "",
    infringing_url: "",
    statement: "",
    signature: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/api/takedowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error || "Submission failed")
        return
      }
      router.push("/dmca")
    } catch (err: any) {
      setError(err.message || "Submission failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg px-4 pb-4 pt-20 md:px-8 md:pb-8">
      <div className="max-w-2xl mx-auto">
        <nav className="mb-6">
          <button onClick={() => router.back()} className="flex items-center gap-2 text-[#E50914] hover:underline">
            <ArrowLeft size={16} /> Back to DMCA page
          </button>
        </nav>

        <div className="bg-surface rounded-2xl p-6 md:p-8 border border-border shadow-xl">
          <div className="flex items-center gap-3 mb-2">
            <span role="img" aria-label="shield" className="text-red-400">🛡️</span>
            <h1 className="text-2xl font-bold">Submit Takedown Notice</h1>
          </div>
          <p className="text-text-muted text-sm mb-6">
            Report copyright infringement. All fields required.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded bg-red-900/20 border border-red-900/50 text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Your full name</label>
              <input
                type="text" required
                value={form.claimant_name}
                onChange={(e) => setForm({ ...form, claimant_name: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Your email</label>
              <input
                type="email" required
                value={form.claimant_email}
                onChange={(e) => setForm({ ...form, claimant_email: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Copyright owner</label>
              <input
                type="text" required
                value={form.copyright_owner}
                onChange={(e) => setForm({ ...form, copyright_owner: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Copyrighted work (title / description)</label>
              <input
                type="text" required
                value={form.copyrighted_work}
                onChange={(e) => setForm({ ...form, copyrighted_work: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Infringing URL</label>
              <input
                type="url" required
                value={form.infringing_url}
                onChange={(e) => setForm({ ...form, infringing_url: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
                placeholder="https://flametv.example/content/..."
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Statement</label>
              <textarea
                required
                value={form.statement}
                onChange={(e) => setForm({ ...form, statement: e.target.value })}
                rows={4}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
                placeholder="I have a good-faith belief that use of the material is not authorized..."
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Digital signature</label>
              <input
                type="text" required
                value={form.signature}
                onChange={(e) => setForm({ ...form, signature: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary transition"
                placeholder="Your full name"
              />
            </div>
            <div className="pt-2 text-[11px] text-text-muted">
              <FileText size={14} className="mr-1" /> Submitting a false claim may result in legal liability.
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 transition disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <FileText size={18} /> Submit Takedown Notice
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
