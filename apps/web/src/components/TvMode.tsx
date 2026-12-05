"use client"

import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { Tv } from "lucide-react"

type TvModeContextValue = {
  enabled: boolean
  toggle: () => void
}

const TvModeContext = createContext<TvModeContextValue | null>(null)

function focusableElements(): HTMLElement[] {
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",")
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter((el) => {
    const style = window.getComputedStyle(el)
    if (style.display === "none" || style.visibility === "hidden") return false
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  })
}

function moveFocus(direction: "left" | "right" | "up" | "down") {
  const elements = focusableElements()
  if (elements.length === 0) return
  const active = document.activeElement as HTMLElement | null
  const current = active && elements.includes(active) ? active : elements[0]
  const origin = current.getBoundingClientRect()
  const cx = origin.left + origin.width / 2
  const cy = origin.top + origin.height / 2

  let best: HTMLElement | null = null
  let bestScore = Number.POSITIVE_INFINITY

  for (const el of elements) {
    if (el === current) continue
    const rect = el.getBoundingClientRect()
    const ex = rect.left + rect.width / 2
    const ey = rect.top + rect.height / 2
    const dx = ex - cx
    const dy = ey - cy

    const inDirection =
      (direction === "right" && dx > 8) ||
      (direction === "left" && dx < -8) ||
      (direction === "down" && dy > 8) ||
      (direction === "up" && dy < -8)
    if (!inDirection) continue

    const primary = direction === "left" || direction === "right" ? Math.abs(dx) : Math.abs(dy)
    const secondary = direction === "left" || direction === "right" ? Math.abs(dy) * 3 : Math.abs(dx) * 3
    const score = primary + secondary
    if (score < bestScore) {
      bestScore = score
      best = el
    }
  }

  if (best) {
    best.focus({ preventScroll: true })
    best.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" })
  }
}

export function TvModeProvider({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const stored = window.localStorage.getItem("flametv_tv_mode")
    const next = stored === "1"
    setEnabled(next)
    document.documentElement.dataset.tv = next ? "on" : "off"
  }, [])

  useEffect(() => {
    document.documentElement.dataset.tv = enabled ? "on" : "off"
    window.localStorage.setItem("flametv_tv_mode", enabled ? "1" : "0")
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase()
      const typing = tag === "input" || tag === "textarea" || tag === "select"
      if (typing) return

      if (event.key === "ArrowRight") {
        event.preventDefault()
        moveFocus("right")
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        moveFocus("left")
      } else if (event.key === "ArrowDown") {
        event.preventDefault()
        moveFocus("down")
      } else if (event.key === "ArrowUp") {
        event.preventDefault()
        moveFocus("up")
      } else if (event.key === "Enter") {
        const active = document.activeElement as HTMLElement | null
        if (active && active !== document.body) {
          // Let native click happen for links/buttons; for focused cards, click them.
          if (active.tagName !== "A" && active.tagName !== "BUTTON" && active.tagName !== "INPUT") {
            event.preventDefault()
            active.click()
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled])

  const value = useMemo(() => ({ enabled, toggle: () => setEnabled((v) => !v) }), [enabled])

  return <TvModeContext.Provider value={value}>{children}</TvModeContext.Provider>
}

export function useTvMode() {
  const ctx = useContext(TvModeContext)
  if (!ctx) throw new Error("useTvMode must be used inside TvModeProvider")
  return ctx
}

export function TvModeToggle() {
  const { enabled, toggle } = useTvMode()
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      className={`hidden items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition sm:inline-flex ${
        enabled
          ? "border-red-400/60 bg-[#E50914]/20 text-red-300"
          : "border-gray-600 bg-gray-800 text-gray-300 hover:text-white"
      }`}
      title="Toggle TV / D-pad mode"
    >
      <Tv size={14} />
      {enabled ? "TV On" : "TV"}
    </button>
  )
}
