"use client";

import { useEffect } from "react";

export interface CaptionTrackProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  tracks: { label: string; src: string; lang: string }[];
  enabled: boolean;
  selectedLang: string | null;
  onToggle: () => void;
  onSelect: (lang: string | null) => void;
}

export function CaptionTrack({
  videoRef,
  tracks,
  enabled,
  selectedLang,
  onToggle,
  onSelect,
}: CaptionTrackProps) {
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // remove existing text tracks (cast to any for removeTextTrack which may not exist in TS lib)
    while (v.textTracks.length > 0) {
      ;(v as any).removeTextTrack(v.textTracks[0]);
    }
    tracks.forEach((t) => {
      const track = v.addTextTrack("captions", t.label, t.lang);
      track.mode = t.lang === selectedLang ? "showing" : "disabled";
    });
    if (selectedLang) {
      for (const tr of v.textTracks) tr.mode = tr.language === selectedLang ? "showing" : "disabled";
    } else if (enabled) {
      for (const tr of v.textTracks) tr.mode = "showing";
    } else {
      for (const tr of v.textTracks) tr.mode = "disabled";
    }
  }, [videoRef, tracks, enabled, selectedLang]);

  return null;
}
