"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Mail, Lock, Play, ArrowRight } from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [mode, setMode] = useState<"signin" | "signup">("signin")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Authentication failed")
        return
      }
      router.push("/")
    } catch (err: any) {
      setError(err.message || "Authentication failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center px-4 pb-4 pt-20">
      <div className="w-full max-w-md bg-surface rounded-2xl p-8 border border-border shadow-xl">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-8 h-8 rounded bg-[#E50914] flex items-center justify-center text-white font-bold text-xs">
            N
          </div>
          <span className="font-bold text-xl">FlameTv</span>
        </div>

        <h1 className="text-2xl font-bold mb-1">{mode === "signin" ? "Sign in" : "Create account"}</h1>
        <p className="text-text-muted text-sm mb-6">
          {mode === "signin" ? "Welcome back to FlameTv." : "Join to save your watchlist."}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-900/20 border border-red-900/50 text-red-400 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-text">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text placeholder-text-muted focus:outline-none focus:border-primary transition"
              placeholder="you@example.com"
            />
          </div>
          {mode === "signup" && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-text">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-border text-text placeholder-text-muted focus:outline-none focus:border-primary transition"
                placeholder="••••••••"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#E50914] text-white font-semibold flex items-center justify-center gap-2 hover:bg-red-600 transition disabled:opacity-60"
          >
            {loading ? null : <Play size={18} />}
            {mode === "signin" ? "Sign in" : "Create account"}
            {!loading && <ArrowRight size={18} />}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-text-muted">
          {mode === "signin" ? "Don't have an account?" : "Already have an account?"}
          <button
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="text-[#E50914] font-medium hover:underline ml-1"
          >
            {mode === "signin" ? "Sign up" : "Sign in"}
          </button>
        </p>

        <p className="mt-4 text-center text-xs text-text-muted">
          By continuing you agree to our <a href="/terms" className="text-[#E50914] hover:underline">Terms of Service</a> and
          <a href="/privacy" className="text-[#E50914] hover:underline">Privacy Policy</a>.
        </p>
      </div>
    </div>
  )
}
