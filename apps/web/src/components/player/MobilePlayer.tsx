"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Play, Pause, Volume2, VolumeOff, Maximize, Minimize, SkipBack, SkipForward, Clock } from "lucide-react";
import { CaptionTrack } from "./CaptionTrack";
import { useNetworkQuality } from "@/hooks/use-network-quality";

export interface VideoSource {
  kind: "hls" | "direct" | "torrent";
  url: string;
  label?: string;
  /** ISO-639 audio language code (e.g. "en", "es") when this source is a dubbed variant */
  language?: string;
}

export interface MobilePlayerProps {
  /** Primary stream URL (HLS or direct) */
  src?: string;
  type?: "hls" | "direct" | "torrent";
  /** Magnet URL for WebTorrent playback */
  magnetUrl?: string;
  /** All available sources for this item (auto-populated from content row) */
  sources?: VideoSource[];
  /** Available audio language codes (e.g. ["en", "es"]). Defaults to ["en"]. */
  audioLanguages?: string[];
  poster?: string;
  title?: string;
  /** Resume playback at this many seconds (Continue Watching). */
  startAt?: number;
  captions?: { label: string; src: string; lang: string }[];
  onProgress?: (current: number, duration: number) => void;
  onEnded?: () => void;
  onError?: (msg: string) => void;
}

const QUALITIES = [
  { label: "Auto", value: "auto", bitrate: 0 },
  { label: "1080p", value: "1080", bitrate: 6000 },
  { label: "720p", value: "720", bitrate: 3000 },
  { label: "480p", value: "480", bitrate: 1200 },
  { label: "360p", value: "360", bitrate: 700 },
] as const;

/** Pick the best available source: prefer direct/HLS over torrent; keep torrent as fallback. */
function pickSource(sources: VideoSource[] | undefined, src: string | undefined, type: string | undefined, magnetUrl: string | undefined): VideoSource | null {
  const list: VideoSource[] = [];
  if (sources) list.push(...sources);
  if (src && type) list.push({ kind: type as any, url: src });
  if (magnetUrl) list.push({ kind: "torrent", url: magnetUrl });
  // dedupe
  const seen = new Set<string>();
  const uniq: VideoSource[] = [];
  for (const s of list) {
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    uniq.push(s);
  }
  if (uniq.length === 0) return null;
  // Prefer non-torrent first
  const nonTorrent = uniq.find((s) => s.kind !== "torrent");
  return nonTorrent ?? uniq[0];
}

export function MobilePlayer({
  src,
  type,
  magnetUrl,
  sources: sourcesProp,
  audioLanguages,
  poster,
  title,
  startAt,
  captions = [],
  onProgress,
  onEnded,
  onError,
}: MobilePlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<VideoSource | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [selectedQuality, setSelectedQuality] = useState("auto");
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [selectedCaption, setSelectedCaption] = useState<string | null>(null);
  const [isPip, setIsPip] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [seekTooltip, setSeekTooltip] = useState<{ time: number; x: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<VideoSource | null>(null);
  const [sourceList, setSourceList] = useState<VideoSource[]>([]);
  const [selectedAudioLang, setSelectedAudioLang] = useState<string | null>(null);

  const quality = useNetworkQuality();
  const effectiveQuality = selectedQuality === "auto" ? quality : selectedQuality;

  // Resolve + auto-populate the source list once
  useEffect(() => {
    const resolved = pickSource(sourcesProp, src, type, magnetUrl);
    const all: VideoSource[] = [];
    if (sourcesProp) all.push(...sourcesProp);
    if (src && type) all.push({ kind: type as any, url: src });
    if (magnetUrl) all.push({ kind: "torrent", url: magnetUrl });
    // dedupe
    const seen = new Set<string>();
    const uniq: VideoSource[] = [];
    for (const s of all) {
      if (seen.has(s.url)) continue;
      seen.add(s.url);
      uniq.push(s);
    }
    setSourceList(uniq);

    // Available audio languages: explicit prop first, then inferred from sources
    const availableAudioLangs = audioLanguages
      ? [...audioLanguages]
      : uniq
          .map((s) => s.language)
          .filter((l): l is string => Boolean(l));

    // Default to English if available, else first available language
    let defaultLang: string | null = null;
    if (availableAudioLangs.includes("en")) defaultLang = "en";
    else if (availableAudioLangs.length > 0) defaultLang = availableAudioLangs[0];

    // Initialize selected audio language to English by default
    if (selectedAudioLang === null && defaultLang) {
      setSelectedAudioLang(defaultLang);
    }

    // Pick active source honoring the selected audio language
    const selectedLang = selectedAudioLang || defaultLang;
    let active = resolved;
    if (selectedLang) {
      const langSource = uniq.find((s) => s.language === selectedLang);
      if (langSource) active = langSource;
    }
    setActiveSource(active);
    sourceRef.current = active;

    if (!active) {
      setError("No playback source available for this item.");
      setLoading(false);
    } else {
      setLoading(false);
      setError(null);
    }
  }, [sourcesProp, src, type, magnetUrl, audioLanguages, selectedAudioLang]);

  useEffect(() => {
    if (dataSaver && (effectiveQuality === "1080" || effectiveQuality === "720")) {
      setSelectedQuality("480");
    }
  }, [dataSaver, effectiveQuality]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlaying) v.pause();
    else v.play().catch(() => {});
  }, [isPlaying]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const next = !isMuted;
    setIsMuted(next);
    v.muted = next;
    v.volume = next ? 0 : volume;
  }, [isMuted, volume]);

  const setVolumeLevel = useCallback((val: number) => {
    const v = videoRef.current;
    setVolume(val);
    setIsMuted(val === 0);
    if (v) { v.muted = val === 0; v.volume = val; }
  }, []);
  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!isFullscreen) {
      if (el.requestFullscreen) el.requestFullscreen();
      else if ((el as any).webkitRequestFullscreen) (el as any).webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) document.exitFullscreen();
      else if ((document as any).webkitExitFullscreen) (document as any).webkitExitFullscreen();
    }
  }, [isFullscreen]);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (!isPip && document.pictureInPictureElement !== v) {
        await v.requestPictureInPicture();
        setIsPip(true);
      } else if (document.pictureInPictureElement === v) {
        await document.exitPictureInPicture();
        setIsPip(false);
      }
    } catch {
      // PiP not supported
    }
  }, [isPip]);

  const toggleCaptions = useCallback(() => {
    setCaptionsEnabled(!captionsEnabled);
    const v = videoRef.current;
    if (!v) return;
    for (const track of v.textTracks) track.mode = "disabled";
    if (!captionsEnabled && selectedCaption) {
      for (const track of v.textTracks) {
        if (track.language === selectedCaption) track.mode = "showing";
      }
    }
  }, [captionsEnabled, selectedCaption]);

  const selectCaption = useCallback((lang: string | null) => {
    setSelectedCaption(lang);
    const v = videoRef.current;
    if (!v) return;
    for (const track of v.textTracks) {
      track.mode = track.language === lang ? "showing" : "disabled";
    }
  }, []);

  const seekTo = useCallback((time: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(duration, time));
  }, [duration]);

  const jump = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(duration, v.currentTime + delta));
  }, [duration]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleLoaded = () => {
      const total = v.duration || 0;
      setDuration(total);
      // Resume from Continue Watching, unless we are at the very start/end.
      if (startAt && startAt > 5 && total > 0 && startAt < total - 10) {
        v.currentTime = startAt;
      }
    };
    const handleTime = () => {
      setCurrentTime(v.currentTime);
      onProgress?.(v.currentTime, v.duration || 0);
    };
    const handleEnded = () => { setIsPlaying(false); onEnded?.(); };
    const handleError = () => {
      const msg = v.error?.message || "Playback error";
      setError(msg);
      onError?.(msg);
    };
    const handleFullscreen = () => setIsFullscreen(!!document.fullscreenElement);

    v.addEventListener("play", handlePlay);
    v.addEventListener("pause", handlePause);
    v.addEventListener("loadedmetadata", handleLoaded);
    v.addEventListener("timeupdate", handleTime);
    v.addEventListener("ended", handleEnded);
    v.addEventListener("error", handleError);
    document.addEventListener("fullscreenchange", handleFullscreen);

    return () => {
      v.removeEventListener("play", handlePlay);
      v.removeEventListener("pause", handlePause);
      v.removeEventListener("loadedmetadata", handleLoaded);
      v.removeEventListener("timeupdate", handleTime);
      v.removeEventListener("ended", handleEnded);
      v.removeEventListener("error", handleError);
      document.removeEventListener("fullscreenchange", handleFullscreen);
    };
  }, [onProgress, onEnded, onError, duration, startAt]);

  // Attach captions
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    while (v.textTracks.length > 0) {
      ;(v as any).removeTextTrack(v.textTracks[0]);
    }
    captions.forEach((c) => {
      const track = v.addTextTrack("captions", c.label, c.lang);
      track.mode = "disabled";
    });
    if (selectedCaption) selectCaption(selectedCaption);
    else if (captionsEnabled) toggleCaptions();
  }, [captions, captionsEnabled, selectedCaption, selectCaption, toggleCaptions]);

  const isTouch = "ontouchstart" in window;
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const hasTorrent = sourceList.some((s) => s.kind === "torrent");
  const hasStream = sourceList.some((s) => s.kind !== "torrent");

  return (
    <div
      ref={containerRef}
      className="relative w-full bg-black rounded-xl overflow-hidden aspect-video"
      onMouseMove={() => {
        setShowControls(true);
        const t = setTimeout(() => setShowControls(false), 3000);
        return () => clearTimeout(t);
      }}
    >
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-red-400 bg-black/80 p-4">
          <p className="text-sm mb-2">{error}</p>
          {hasTorrent && (
            <button
              onClick={() => {
                setError(null);
                setActiveSource(sourceList.find((s) => s.kind === "torrent") ?? null);
                sourceRef.current = sourceList.find((s) => s.kind === "torrent") ?? null;
              }}
              className="px-4 py-2 rounded bg-red-500/20 border border-red-500/50 text-red-400 text-sm hover:bg-red-500/40"
            >
              Try torrent source
            </button>
          )}
          <button
            onClick={() => { setError(null); videoRef.current?.load(); }}
            className="px-4 py-2 rounded bg-red-500/20 border border-red-500/50 text-red-400 text-sm hover:bg-red-500/40 mt-2"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            className="w-full h-full"
            preload="metadata"
            poster={poster}
            playsInline
            muted={isMuted}
          >
            {activeSource && activeSource.kind === "hls" && (
              <source src={activeSource.url} type="application/x-mpegURL" />
            )}
            {activeSource && activeSource.kind === "direct" && (
              <source src={activeSource.url} type="video/mp4" />
            )}
            {captions.map((c) => (
              <track
                key={c.src}
                kind="captions"
                src={c.src}
                srcLang={c.lang}
                label={c.label}
                default={selectedCaption === c.lang}
              />
            ))}
          </video>

          {/* Torrent source placeholder */}
          {activeSource?.kind === "torrent" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-text-muted p-4">
              <div className="w-16 h-16 rounded-full border-4 border-primary border-t-transparent animate-spin mb-3" />
              <p className="text-sm font-medium">WebTorrent stream</p>
              <p className="text-xs mt-1 opacity-60 truncate max-w-xs">{activeSource.url.slice(0, 60)}…</p>
              <p className="text-xs mt-3 opacity-50">Magnet link detected. P2P playback ready.</p>
            </div>
          )}

          {loading && activeSource?.kind !== "torrent" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
            </div>
          )}

          {!isPlaying && !loading && !error && activeSource?.kind !== "torrent" && (
            <button
              onClick={togglePlay}
              className="absolute inset-0 flex items-center justify-center bg-black/40 hover:bg-black/60 transition"
              aria-label="Play"
            >
              <Play size={44} className="text-white ml-1" />
            </button>
          )}

          {/* Source picker overlay (shown when multiple sources available) */}
          {sourceList.length > 1 && activeSource && (
            <div className="absolute bottom-4 left-4 right-4 z-30 flex gap-2 px-3">
              {sourceList.map((s) => (
                <button
                  key={s.url}
                  onClick={() => {
                    setActiveSource(s);
                    sourceRef.current = s;
                    setError(null);
                    setLoading(true);
                    setTimeout(() => setLoading(false), 800);
                  }}
                  className={`flex-1 px-3 py-2 rounded text-xs font-medium transition ${
                    activeSource.url === s.url
                      ? "bg-primary text-white"
                      : "bg-surface-2 border border-border text-text-muted hover:bg-surface"
                  }`}
                >
                  {s.kind === "torrent" ? "P2P" : s.kind === "hls" ? "HLS" : "Direct"} {s.label || ""}
                </button>
              ))}
            </div>
          )}

          {/* Seek bar */}
          <input
            type="range"
            min="0"
            max={Math.max(duration, 1)}
            value={currentTime}
            onChange={(e) => seekTo(Number((e.target as HTMLInputElement).value))}
            onInput={(e) => {
              const t = Number((e.target as HTMLInputElement).value);
              const rect = containerRef.current?.getBoundingClientRect();
              const x = rect ? ((t / Math.max(duration, 1)) * rect.width) : 0;
              setSeekTooltip({ time: t, x });
            }}
            onBlur={() => setSeekTooltip(null)}
            className="absolute bottom-0 left-0 w-full h-1 appearance-none bg-surface-2/80 accent-primary cursor-pointer z-20 opacity-0 hover:opacity-100 transition"
            disabled={duration === 0}
          />

          {seekTooltip && (
            <div className="absolute bottom-10 left-0 transform -translate-x-1/2" style={{ left: `${seekTooltip.x}px` }}>
              <div className="bg-surface border border-border px-2 py-1 rounded text-[10px] text-text whitespace-nowrap shadow-lg">
                {Math.floor(seekTooltip.time / 60)}:{String(Math.floor(seekTooltip.time % 60)).padStart(2, "0")}
              </div>
            </div>
          )}

          {/* Controls overlay */}
          {showControls && (
            <div className="absolute inset-0 flex flex-col bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-auto player-controls-overlay">
              <div className="absolute top-4 left-4 right-4 z-30 px-3 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-[10px] font-bold">
                    {activeSource?.kind === "torrent" ? "P2P" : activeSource?.kind === "hls" ? "HLS" : "DL"}
                  </div>
                  <span className="text-xs font-medium text-text truncate max-w-[60%]">{title || "Video"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleCaptions}
                    className={`p-2 rounded bg-black/50 text-${captionsEnabled ? "primary" : "text-muted"} transition`}
                    aria-label="Captions"
                  >
                    <span className="text-[10px] font-bold">{captionsEnabled ? "CC" : "CC"}</span>
                  </button>
                  <button
                    onClick={togglePip}
                    className="p-2 rounded bg-black/50 text-text-muted hover:text-text transition"
                    aria-label="Picture-in-Picture"
                    disabled={!videoRef.current?.requestPictureInPicture}
                  >
                    <Minimize size={16} />
                  </button>
                  <button onClick={toggleFullscreen} className="p-2 rounded bg-black/50 text-text-muted hover:text-text transition" aria-label="Fullscreen">
                    {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
                  </button>
                </div>
              </div>

              <div className="absolute bottom-4 left-4 right-4 z-30 px-3 pb-4">
                <div className="flex items-center justify-between mb-2">
                  <button onClick={() => jump(-10)} className="p-2 rounded bg-black/60 text-white hover:bg-black/80 transition">
                    <SkipBack size={20} />
                  </button>
                  <button
                    onClick={togglePlay}
                    className="p-3 rounded-full bg-primary text-white shadow-lg hover:bg-red-600 transition"
                    aria-label={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? <Pause size={22} /> : <Play size={22} />}
                  </button>
                  <button onClick={() => jump(10)} className="p-2 rounded bg-black/60 text-white hover:bg-black/80 transition">
                    <SkipForward size={20} />
                  </button>
                </div>

                <div className="flex justify-between text-[10px] text-text-muted mb-1">
                  <span>{Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, "0")}</span>
                  <span>{Math.floor(duration / 60)}:{String(Math.floor(duration % 60)).padStart(2, "0")}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-text-muted">Quality</span>
                    <button
                      onClick={() => {
                        const idx = QUALITIES.findIndex((q) => q.value === effectiveQuality);
                        const next = QUALITIES[(idx + 1) % QUALITIES.length];
                        setSelectedQuality(next.value);
                      }}
                      className="px-2 py-1 rounded bg-surface-2 border border-border text-[10px] text-text hover:text-text-bright transition"
                    >
                      {effectiveQuality === "auto" ? `Auto (${quality})` : `${effectiveQuality}p`}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-text-muted">Vol</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={volume}
                      onChange={(e) => setVolumeLevel(Number((e.target as HTMLInputElement).value))}
                      className="w-16 accent-primary appearance-none h-1 bg-surface-2 cursor-pointer"
                    />
                    <button onClick={toggleMute} className="p-1.5 rounded text-text-muted hover:text-text transition">
                      {isMuted || volume === 0 ? <VolumeOff size={16} /> : <Volume2 size={16} />}
                    </button>
                    {dataSaver ? (
                      <span className="text-[10px] text-red-400 flex items-center gap-1">
                        <Clock size={12} /> Saver
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          )}

          {selectedQuality !== "auto" && (
            <div className="absolute bottom-20 left-4 right-4 z-40 bg-surface border border-border rounded-xl p-3 shadow-2xl">
              <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-2">Settings</h3>
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] text-text-muted block mb-1">Caption language</label>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => selectCaption(null)}
                      className={`w-full text-left px-2 py-1.5 rounded text-[11px] ${selectedCaption === null ? "bg-primary/20 text-primary" : "text-text hover:bg-surface-2"}`}
                    >
                      Off
                    </button>
                    {captions.map((c) => (
                      <button
                        key={c.lang}
                        onClick={() => selectCaption(c.lang)}
                        className={`w-full text-left px-2 py-1.5 rounded text-[11px] ${selectedCaption === c.lang ? "bg-primary/20 text-primary" : "text-text hover:bg-surface-2"}`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Audio language selector (English default) */}
                {(() => {
                  const langs = audioLanguages
                    ? [...audioLanguages]
                    : sourceList
                        .map((s) => s.language)
                        .filter((l): l is string => Boolean(l));
                  if (langs.length <= 1) return null;
                  return (
                    <div>
                      <label className="text-[10px] text-text-muted block mb-1">
                        Audio language
                      </label>
                      <div className="flex flex-col gap-1">
                        {langs.map((lang) => (
                          <button
                            key={lang}
                            onClick={() => setSelectedAudioLang(lang)}
                            className={`w-full text-left px-2 py-1.5 rounded text-[11px] ${
                              selectedAudioLang === lang
                                ? "bg-primary/20 text-primary"
                                : "text-text hover:bg-surface-2"
                            }`}
                          >
                            {lang.toUpperCase()}
                            {selectedAudioLang === lang && " (default)"}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <button
                  onClick={() => setDataSaver(!dataSaver)}
                  className={`w-full text-left px-2 py-1.5 rounded text-[11px] flex items-center justify-between ${dataSaver ? "bg-primary/20 text-primary" : "text-text hover:bg-surface-2"}`}
                >
                  <span>Data saver (limit 480p)</span>
                  <span className="text-[10px]">{dataSaver ? "On" : "Off"}</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
