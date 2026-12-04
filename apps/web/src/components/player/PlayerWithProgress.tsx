"use client"

import { useCallback, useRef } from "react"
import { MobilePlayer, type MobilePlayerProps } from "./MobilePlayer"

const MIN_INTERVAL_MS = 15_000

/**
 * Wraps MobilePlayer and persists resume position to /api/progress.
 * Throttled so a 2-hour film does not spam the API.
 */
export function PlayerWithProgress({
  contentId,
  onProgress: onProgressProp,
  ...props
}: MobilePlayerProps & { contentId: string }) {
  const lastSent = useRef(0)

  const handleProgress = useCallback(
    (current: number, duration: number) => {
      onProgressProp?.(current, duration)
      if (!duration || !Number.isFinite(current) || !Number.isFinite(duration)) return

      const now = Date.now()
      // Always send the final position when playback ends; otherwise throttle.
      const isFinal = duration > 0 && current >= duration - 2
      if (!isFinal && now - lastSent.current < MIN_INTERVAL_MS) return
      lastSent.current = now

      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentId, position: current, duration }),
        keepalive: true,
      }).catch(() => {
        // Progress is best-effort; never interrupt playback for a failed ping.
      })
    },
    [contentId, onProgressProp]
  )

  return <MobilePlayer {...props} onProgress={handleProgress} />
}
