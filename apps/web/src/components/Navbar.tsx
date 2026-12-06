"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Search, User, Play, Home, Film, Tv, Download, LogOut, Cpu, Archive } from "lucide-react"
import { TvModeToggle } from "@/components/TvMode"

const navItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/movies", label: "Movies", icon: Film },
  { href: "/series", label: "Series", icon: Tv },
  { href: "/anime", label: "Anime", icon: Play },
  { href: "/kids", label: "Kids", icon: Film },
  { href: "/live", label: "Live TV", icon: Tv },
  { href: "/archive", label: "Open Archive", icon: Archive },
]
]

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

export default function Navbar() {
  const [session, setSession] = useState<{ user?: { id?: string; email?: string; role?: string } } | null>(null)
  const [loading, setLoading] = useState(true)
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        setSession(data.authenticated ? { user: data.user } : null)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    setSession(null)
    router.push("/")
    router.refresh()
  }

  return (
    <nav className="fixed left-0 right-0 top-0 z-50 border-b border-white/10 bg-black/85 px-4 py-2.5 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-[#E50914] text-xs font-bold tracking-wider text-white">
            F
          </div>
          <span className="text-xl font-bold tracking-tighter text-white">FlameTv</span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition ${
                  active ? "bg-[#E50914]/20 text-red-300" : "text-gray-400 hover:text-white"
                }`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            )
          })}
          {session?.user?.role === "admin" && (
            <Link
              href="/workers"
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition ${
                isActive(pathname, "/workers") ? "bg-[#E50914]/20 text-red-300" : "text-gray-400 hover:text-white"
              }`}
            >
              <Cpu size={17} aria-hidden="true" />
              <span>Workers</span>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-2">
          <TvModeToggle />
          <Link
            href="/search"
            aria-label="Search"
            className={`rounded-md p-2 transition ${
              isActive(pathname, "/search") ? "bg-[#E50914]/20 text-red-300" : "text-gray-400 hover:text-white"
            }`}
          >
            <Search size={19} />
          </Link>
          <Link
            href="/archive"
            aria-label="Open public-domain archive"
            title="Open public-domain archive"
            className={`rounded-md p-2 transition md:hidden ${
              isActive(pathname, "/archive") ? "bg-[#E50914]/20 text-red-300" : "text-gray-400 hover:text-white"
            }`}
          >
            <Archive size={19} />
          </Link>
          <Link
            href="/downloads"
            aria-label="Downloads"
            className={`hidden rounded-md p-2 transition sm:block ${
              isActive(pathname, "/downloads") ? "bg-[#E50914]/20 text-red-300" : "text-gray-400 hover:text-white"
            }`}
          >
            <Download size={19} />
          </Link>

          {loading ? (
            <div className="h-8 w-8 animate-pulse rounded-full bg-surface-2" />
          ) : session?.user ? (
            <div className="group relative">
              <button className="flex items-center gap-2 rounded-md border border-gray-600 bg-gray-800 px-2.5 py-1.5 text-gray-300 transition hover:text-white">
                <User size={17} />
                <span className="hidden max-w-28 truncate text-xs sm:inline">{session.user.email}</span>
              </button>
              <div className="invisible absolute right-0 mt-2 w-48 rounded-md border border-gray-600 bg-gray-800 opacity-0 shadow-xl transition group-hover:visible group-hover:opacity-100">
                <Link href="/profile" className="block px-4 py-3 text-sm text-gray-300 transition hover:bg-gray-700">
                  Profile
                </Link>
                <Link href="/watchlist" className="block px-4 py-3 text-sm text-gray-300 transition hover:bg-gray-700">
                  My list
                </Link>
                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-gray-300 transition hover:bg-gray-700"
                >
                  <LogOut size={14} /> Sign out
                </button>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-2 rounded-md bg-[#E50914] px-4 py-2 text-sm font-bold text-white transition hover:bg-red-600"
            >
              <Play size={15} /> <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
        </div>
      </div>
    </nav>
  )
}
