/**
 * useNetworkQuality — estimates connection quality for adaptive bitrate.
 * Reads navigator.connection (Network Information API) when available,
 * falls back to "auto". Returns a quality label used by MobilePlayer.
 */

import { useState, useEffect } from "react";

type Quality = "1080" | "720" | "480" | "360" | "auto";

interface NetworkInformation {
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  onchange?: ((this: NetworkInformation, ev: Event) => void) | null;
  addEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

function mapConnection(c: NetworkInformation): Quality {
  const downlink = c.downlink || 0; // Mbps
  const rtt = c.rtt || 0;
  const save = c.saveData || false;

  if (save) return "480";
  if (downlink >= 8 && rtt < 100) return "1080";
  if (downlink >= 4 && rtt < 200) return "720";
  if (downlink >= 1.5) return "480";
  return "360";
}

export function useNetworkQuality(): Quality {
  const [quality, setQuality] = useState<Quality>("auto");

  useEffect(() => {
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (!conn) {
      setQuality("auto");
      return;
    }
    setQuality(mapConnection(conn));
    const handler = () => setQuality(mapConnection(conn));
    conn.addEventListener("change", handler);
    return () => conn.removeEventListener("change", handler);
  }, []);

  return quality;
}
