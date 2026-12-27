import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YouTubeOttPlayerProps {
  videoId: string;
  title: string;
  poster?: string;
  initialTime?: number;
  fallbackDuration?: number;
  onProgress?: (currentTime: number, duration: number, force?: boolean) => void;
  onEnded?: () => void;
}

const SPEEDS = [1, 1.25, 1.5, 2] as const;

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === 'function') prevCallback();
      resolve();
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const YT_LOCAL_POS_PREFIX = 'kathaplay_yt_pos_';

function readLocalYtPosition(videoId: string): number {
  try {
    const raw = window.localStorage.getItem(`${YT_LOCAL_POS_PREFIX}${videoId}`);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeLocalYtPosition(videoId: string, seconds: number) {
  try {
    if (!videoId || !Number.isFinite(seconds) || seconds < 0) return;
    window.localStorage.setItem(`${YT_LOCAL_POS_PREFIX}${videoId}`, String(Math.floor(seconds)));
  } catch {
    // Ignore storage errors
  }
}

const YouTubeOttPlayerInner: React.FC<YouTubeOttPlayerProps> = ({
  videoId,
  title,
  poster,
  initialTime = 0,
  fallbackDuration = 0,
  onProgress,
  onEnded,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' }>({ time: 0, side: 'left' });
  const lastLocalSaveRef = useRef<number>(0);
  const lastBackendSyncRef = useRef<number>(0);
  const lastLiveTimeRef = useRef<number>(0);
  const lastLiveDurationRef = useRef<number>(fallbackDuration > 0 ? fallbackDuration : 0);
  const hasSeekedInitialRef = useRef<boolean>(false);

  // Store callbacks & initialTime in refs so updates NEVER re-run player lifecycle effects
  const initialTimeRef = useRef<number>(initialTime);
  const fallbackDurationRef = useRef<number>(fallbackDuration);
  const playbackRateRef = useRef<number>(1);
  const onProgressRef = useRef(onProgress);
  const onEndedRef = useRef(onEnded);

  initialTimeRef.current = initialTime;
  fallbackDurationRef.current = fallbackDuration;
  onProgressRef.current = onProgress;
  onEndedRef.current = onEnded;

  // Captured once per videoId for the pre-play "Resume from..." pill & initial seek
  const capturedResumeRef = useRef<number>(
    Math.max(initialTime > 0 ? initialTime : 0, readLocalYtPosition(videoId))
  );

  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [currentTime, setCurrentTime] = useState(capturedResumeRef.current);
  const [duration, setDuration] = useState(fallbackDuration > 0 ? fallbackDuration : 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<{ label: string; side: 'left' | 'right' } | null>(
    null
  );
  playbackRateRef.current = playbackRate;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
      setSpeedMenuOpen(false);
    }, 2500);
  }, [clearHideTimer]);

  useEffect(() => {
    if (!started) return;
    if (isPlaying) {
      scheduleHideControls();
    } else {
      clearHideTimer();
      setControlsVisible(true);
    }
    return clearHideTimer;
  }, [started, isPlaying, scheduleHideControls, clearHideTimer]);

  // Reset state ONLY when videoId actually changes to a different episode
  useEffect(() => {
    const resumeAt = Math.max(
      initialTimeRef.current > 0 ? initialTimeRef.current : 0,
      readLocalYtPosition(videoId)
    );
    capturedResumeRef.current = resumeAt;
    lastLiveTimeRef.current = resumeAt;
    lastLiveDurationRef.current = fallbackDurationRef.current > 0 ? fallbackDurationRef.current : 0;
    lastLocalSaveRef.current = 0;
    lastBackendSyncRef.current = 0;
    hasSeekedInitialRef.current = false;

    setStarted(false);
    setReady(false);
    setIsPlaying(false);
    setIsBuffering(false);
    setHasError(false);
    setSpeedMenuOpen(false);
    setControlsVisible(true);
    setCurrentTime(resumeAt);
    setDuration(fallbackDurationRef.current > 0 ? fallbackDurationRef.current : 0);
  }, [videoId]);

  // Track fullscreen changes & unlock orientation on exit
  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active) {
        try {
          (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
        } catch {
          // Ignore unsupported orientation API
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Initialize YT.Player only after user taps the facade Play button
  useEffect(() => {
    if (!started || !videoId) return;
    let cancelled = false;

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !mountRef.current || !window.YT?.Player) return;

      // Clear container before creating fresh player node
      mountRef.current.innerHTML = '';
      const host = document.createElement('div');
      host.className = 'w-full h-full';
      mountRef.current.appendChild(host);

      const PlayerCtor = window.YT.Player as unknown as new (
        el: HTMLElement | string,
        cfg: Record<string, unknown>
      ) => YTPlayerInstance;
      const player = new PlayerCtor(host, {
        videoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1,
          disablekb: 1,
          fs: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: { target: YTPlayerInstance }) => {
            if (cancelled) return;
            const p = event.target;
            playerRef.current = p;
            setReady(true);
            setIsBuffering(false);
            const dur = Number(p.getDuration?.() || 0);
            if (dur > 0) {
              lastLiveDurationRef.current = dur;
              setDuration(dur);
            }

            const resumeAt = capturedResumeRef.current;
            if (!hasSeekedInitialRef.current && resumeAt > 2 && (dur === 0 || resumeAt < dur - 5)) {
              hasSeekedInitialRef.current = true;
              p.seekTo(resumeAt, true);
              setCurrentTime(resumeAt);
              lastLiveTimeRef.current = resumeAt;
            }
            p.setPlaybackRate(playbackRateRef.current);
            p.playVideo();
          },
          onStateChange: (event: { data: number; target: YTPlayerInstance }) => {
            if (cancelled) return;
            const PS = window.YT?.PlayerState;
            const state = event.data;
            if (state === (PS?.PLAYING ?? 1)) {
              setIsPlaying(true);
              setIsBuffering(false);
              const dur = Number(event.target.getDuration?.() || 0);
              if (dur > 0) setDuration(dur);
            } else if (state === (PS?.PAUSED ?? 2)) {
              setIsPlaying(false);
              setIsBuffering(false);
              const t = Number(event.target.getCurrentTime?.() || 0);
              const dur = Number(event.target.getDuration?.() || lastLiveDurationRef.current || 0);
              if (Number.isFinite(t)) {
                lastLiveTimeRef.current = t;
                setCurrentTime(t);
                writeLocalYtPosition(videoId, t);
              }
              if (dur > 0) {
                lastLiveDurationRef.current = dur;
                setDuration(dur);
                lastBackendSyncRef.current = Date.now();
                onProgressRef.current?.(t, dur, true);
              }
            } else if (state === (PS?.BUFFERING ?? 3)) {
              setIsBuffering(true);
            } else if (state === (PS?.ENDED ?? 0)) {
              setIsPlaying(false);
              setIsBuffering(false);
              setControlsVisible(true);
              const dur = Number(event.target.getDuration?.() || lastLiveDurationRef.current || 0);
              if (dur > 0) {
                lastLiveTimeRef.current = dur;
                setCurrentTime(dur);
                writeLocalYtPosition(videoId, dur);
                lastBackendSyncRef.current = Date.now();
                onProgressRef.current?.(dur, dur, true);
              }
              onEndedRef.current?.();
            }
          },
          onError: () => {
            if (!cancelled) {
              setHasError(true);
              setIsBuffering(false);
            }
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      cancelled = true;
      // Flush final watched timestamp silently on unmount / episode switch
      if (lastLiveTimeRef.current > 2 && lastLiveDurationRef.current > 0) {
        writeLocalYtPosition(videoId, lastLiveTimeRef.current);
        onProgressRef.current?.(lastLiveTimeRef.current, lastLiveDurationRef.current, true);
      }
      try {
        playerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
    };
  }, [started, videoId]);

  // Smooth UI time update (500ms) + silent localStorage save every 12s + backend sync every 30s
  useEffect(() => {
    if (!started || !ready) return;
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const t = Number(p.getCurrentTime?.() || 0);
        const dur = Number(p.getDuration?.() || 0);
        if (dur > 0) {
          lastLiveDurationRef.current = dur;
          setDuration(dur);
        }
        if (Number.isFinite(t)) {
          lastLiveTimeRef.current = t;
          setCurrentTime(t);
        }

        if (isPlaying && dur > 0) {
          const now = Date.now();
          // 1) Silent localStorage save every 12s (zero React state / parent re-render)
          if (now - lastLocalSaveRef.current >= 12000) {
            lastLocalSaveRef.current = now;
            writeLocalYtPosition(videoId, t);
          }
          // 2) Backend API sync only every 30s while playing
          if (now - lastBackendSyncRef.current >= 30000) {
            lastBackendSyncRef.current = now;
            onProgressRef.current?.(t, dur, false);
          }
        }
      } catch {
        // Player might be tearing down
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [started, ready, isPlaying, videoId]);

  const showSeekFlash = (label: string, side: 'left' | 'right') => {
    setSeekFeedback({ label, side });
    window.setTimeout(() => {
      setSeekFeedback((prev) => (prev?.label === label && prev?.side === side ? null : prev));
    }, 650);
  };

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (isPlaying) {
      p.pauseVideo();
      setControlsVisible(true);
    } else {
      p.playVideo();
      scheduleHideControls();
    }
  };

  const seekBy = (delta: number) => {
    const p = playerRef.current;
    if (!p || !ready) return;
    const max = duration || Number(p.getDuration?.() || 0);
    const next = Math.max(0, max > 0 ? Math.min(max, currentTime + delta) : currentTime + delta);
    p.seekTo(next, true);
    setCurrentTime(next);
    if (max > 0) {
      lastLiveTimeRef.current = next;
      lastLiveDurationRef.current = max;
      writeLocalYtPosition(videoId, next);
      lastBackendSyncRef.current = Date.now();
      onProgressRef.current?.(next, max, false);
    }
    showSeekFlash(delta < 0 ? '-10s' : '+10s', delta < 0 ? 'left' : 'right');
    if (isPlaying) {
      setControlsVisible(true);
      scheduleHideControls();
    }
  };

  const handleSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const p = playerRef.current;
    const next = Number(e.target.value);
    if (!p || !ready) return;
    p.seekTo(next, true);
    setCurrentTime(next);
    if (duration > 0) {
      lastLiveTimeRef.current = next;
      writeLocalYtPosition(videoId, next);
      lastBackendSyncRef.current = Date.now();
      onProgressRef.current?.(next, duration, false);
    }
    if (isPlaying) scheduleHideControls();
  };

  const toggleMute = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (isMuted) {
      p.unMute();
      setIsMuted(false);
    } else {
      p.mute();
      setIsMuted(true);
    }
    if (isPlaying) scheduleHideControls();
  };

  const handleSpeedSelect = (rate: number) => {
    setPlaybackRate(rate);
    setSpeedMenuOpen(false);
    try {
      playerRef.current?.setPlaybackRate(rate);
    } catch {
      // Ignore if not ready
    }
    if (isPlaying) scheduleHideControls();
  };

  const handleFullscreen = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen()
        .then(() => {
          try {
            (screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> })
              ?.lock?.('landscape')
              ?.catch(() => {});
          } catch {
            // Ignore unsupported orientation API
          }
        })
        .catch(() => {});
    }
  };

  const handleShieldClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const side: 'left' | 'right' = x < rect.width / 2 ? 'left' : 'right';
    const now = Date.now();

    if (now - lastTapRef.current.time < 280 && lastTapRef.current.side === side) {
      seekBy(side === 'left' ? -10 : 10);
      lastTapRef.current = { time: 0, side };
      return;
    }

    lastTapRef.current = { time: now, side };
    setSpeedMenuOpen(false);
    setControlsVisible((prev) => {
      const next = !prev;
      if (next && isPlaying) scheduleHideControls();
      if (!next) clearHideTimer();
      return next;
    });
  };

  const posterSrc = poster || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={rootRef}
      className={
        isFullscreen
          ? 'fixed inset-0 bg-black flex items-center justify-center overflow-hidden z-50'
          : 'relative w-full h-full bg-black overflow-hidden'
      }
    >
      <div
        className="relative bg-black overflow-hidden select-none"
        style={
          isFullscreen
            ? {
                width: 'min(100vw, calc(100dvh * 16 / 9))',
                height: 'min(100dvh, calc(100vw * 9 / 16))',
              }
            : { width: '100%', height: '100%' }
        }
      >
        {/* Pre-play facade (hides YouTube's default red play button & branding) */}
        {!started ? (
          <button
            type="button"
            onClick={() => {
              setStarted(true);
              setIsBuffering(true);
            }}
            aria-label={`Play ${title}`}
            className="group relative w-full h-full flex items-center justify-center bg-black focus:outline-none"
          >
            <img
              src={posterSrc}
              alt={title}
              className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]"
            />
            <div className="absolute inset-0 bg-black/35 group-hover:bg-black/25 transition-colors" />
            <span className="relative z-10 inline-flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B0B0F] shadow-2xl transition-transform group-hover:scale-105 active:scale-95">
              <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current ml-1" />
            </span>
            {capturedResumeRef.current > 5 && (
              <span className="absolute bottom-3 left-3 z-10 px-2.5 py-1 rounded-md bg-black/80 border border-white/15 text-[11px] font-semibold text-amber-300 tabular-nums">
                Resume from {formatTimecode(capturedResumeRef.current)}
              </span>
            )}
          </button>
        ) : hasError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#16161E]">
            <p className="font-display text-base font-semibold text-white">Playback unavailable</p>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm">
              This video could not be loaded. Please try again shortly.
            </p>
          </div>
        ) : (
          <>
            {/* Official YT IFrame Host */}
            <div ref={mountRef} className="w-full h-full pointer-events-none" />

            {/* Transparent interaction shield (blocks external YouTube clicks) */}
            <div
              onClick={handleShieldClick}
              role="button"
              tabIndex={0}
              aria-label="Toggle player controls"
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  togglePlay();
                } else if (e.key === 'ArrowLeft') {
                  seekBy(-10);
                } else if (e.key === 'ArrowRight') {
                  seekBy(10);
                }
              }}
              className="absolute inset-0 z-10 cursor-pointer"
            />

            {/* Buffering spinner */}
            {(isBuffering || !ready) && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25">
                <Loader2 className="w-9 h-9 text-[#F59E0B] animate-spin" />
              </div>
            )}

            {/* Double-tap seek feedback */}
            {seekFeedback && (
              <div
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 px-4 py-2 rounded-full bg-black/75 border border-white/15 text-xs font-bold text-white tabular-nums ${
                  seekFeedback.side === 'left' ? 'left-8' : 'right-8'
                }`}
              >
                {seekFeedback.label}
              </div>
            )}

            {/* Center Play/Pause overlay (fades with controls) */}
            <div
              className={`absolute inset-0 z-20 flex items-center justify-center gap-6 pointer-events-none transition-opacity duration-200 ${
                controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  seekBy(-10);
                }}
                aria-label="Rewind 10 seconds"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 border border-white/15 text-white hover:bg-black/80 transition-transform active:scale-95 ${
                  controlsVisible || !isPlaying ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F59E0B]/95 text-[#0B0B0F] shadow-xl hover:bg-[#FBBF24] transition-transform active:scale-95 ${
                  controlsVisible || !isPlaying ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  seekBy(10);
                }}
                aria-label="Forward 10 seconds"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 border border-white/15 text-white hover:bg-black/80 transition-transform active:scale-95 ${
                  controlsVisible || !isPlaying ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom Custom OTT Control Bar */}
            <div
              className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 sm:px-4 pt-8 pb-2.5 space-y-1.5 transition-opacity duration-200 ${
                controlsVisible || !isPlaying
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Amber Seekbar */}
              <div className="relative flex items-center">
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 100}
                  step={0.5}
                  value={Math.min(currentTime, duration > 0 ? duration : 100)}
                  onChange={handleSeekInput}
                  aria-label="Seek video"
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 accent-[#F59E0B]"
                  style={{
                    background: `linear-gradient(to right, #F59E0B ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%)`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 sm:gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white hover:bg-white/10 transition-colors"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white hover:bg-white/10 transition-colors"
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  <span className="text-[11px] sm:text-xs text-zinc-200 tabular-nums whitespace-nowrap pl-1">
                    {formatTimecode(currentTime)} / {formatTimecode(duration)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Playback Speed Selector */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setSpeedMenuOpen((o) => !o)}
                      className="h-7 px-2 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-white tabular-nums transition-colors"
                      aria-label="Playback speed"
                    >
                      {playbackRate}x
                    </button>
                    {speedMenuOpen && (
                      <div className="absolute bottom-9 right-0 rounded-lg bg-[#0F1422] border border-white/15 shadow-xl py-1 min-w-[72px] z-40">
                        {SPEEDS.map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => handleSpeedSelect(spd)}
                            className={`w-full px-3 py-1.5 text-left text-xs tabular-nums transition-colors ${
                              playbackRate === spd
                                ? 'bg-[#F59E0B]/20 text-[#F59E0B] font-bold'
                                : 'text-zinc-200 hover:bg-white/10'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Fullscreen Toggle */}
                  <button
                    type="button"
                    onClick={handleFullscreen}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white hover:bg-white/10 transition-colors"
                    aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const YouTubeOttPlayer = React.memo(
  YouTubeOttPlayerInner,
  (prev, next) =>
    prev.videoId === next.videoId &&
    prev.title === next.title &&
    prev.poster === next.poster &&
    prev.fallbackDuration === next.fallbackDuration
);
