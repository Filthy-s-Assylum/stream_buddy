"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Film, Search, Download, User } from "lucide-react"

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/movies", label: "Movies", icon: Film },
  { href: "/search", label: "Search", icon: Search },
  { href: "/downloads", label: "Downloads", icon: Download },
  { href: "/profile", label: "Profile", icon: User },
]

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

/** Mobile-first bottom navigation, mirroring NETFLY's phone information architecture. */
export function BottomNav() {
  const pathname = usePathname()

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-black/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-lg items-stretch justify-between px-2">
        {items.map((item) => {
          const Icon = item.icon
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-medium transition ${
                active ? "text-red-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              <Icon size={20} />
              {item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
