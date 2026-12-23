import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';

declare global {
  interface Window {
    YT?: {
      Player: new (element: HTMLElement | string, config: YTPlayerConfig) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
    __ytApiPromise?: Promise<void>;
  }
}

interface YTPlayerConfig {
  videoId: string;
  width?: string | number;
  height?: string | number;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
  };
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface CustomYouTubePlayerProps {
  videoId: string;
  poster?: string;
  title: string;
  initialTime?: number;
  fallbackDuration?: number;
  onProgress?: (currentTime: number, duration: number) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (window.__ytApiPromise) return window.__ytApiPromise;

  window.__ytApiPromise = new Promise<void>((resolve) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousCallback === 'function') previousCallback();
      resolve();
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return window.__ytApiPromise;
}

export const CustomYouTubePlayer: React.FC<CustomYouTubePlayerProps> = ({
  videoId,
  poster,
  title,
  initialTime = 0,
  fallbackDuration = 240,
  onProgress,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' | 'center' }>({
    time: 0,
    side: 'center',
  });
  const singleTapTimerRef = useRef<number | null>(null);
  const hideControlsTimerRef = useRef<number | null>(null);
  const lastSavedRef = useRef<number>(0);

  const [ready, setReady] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialTime || 0);
  const [duration, setDuration] = useState(fallbackDuration || 240);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<'left' | 'right' | null>(null);

  const scheduleHideControls = () => {
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
    }
    setShowControls(true);
    hideControlsTimerRef.current = window.setTimeout(() => {
      setShowControls(false);
    }, 3200);
  };

  // Initialize YouTube IFrame Player API
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setHasStarted(false);
    setIsPlaying(false);
    setCurrentTime(initialTime || 0);
    setDuration(fallbackDuration || 240);
    lastSavedRef.current = 0;

    loadYouTubeIframeAPI().then(() => {
      if (cancelled || !mountRef.current || !window.YT?.Player) return;

      // Clear previous mount node safely
      mountRef.current.innerHTML = '';
      const target = document.createElement('div');
      target.style.width = '100%';
      target.style.height = '100%';
      mountRef.current.appendChild(target);

      const player = new window.YT.Player(target, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          controls: 0,
          rel: 0,
          disablekb: 1,
          iv_load_policy: 3,
          playsinline: 1,
          modestbranding: 1,
          fs: 0,
          showinfo: 0,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            playerRef.current = event.target;
            setReady(true);
            const dur = event.target.getDuration();
            if (Number.isFinite(dur) && dur > 0) {
              setDuration(dur);
            }
            if (initialTime > 2 && (!dur || initialTime < dur - 5)) {
              event.target.seekTo(initialTime, true);
              setCurrentTime(initialTime);
            }
          },
          onStateChange: (event) => {
            if (cancelled || !window.YT) return;
            const state = event.data;
            if (state === window.YT.PlayerState.PLAYING) {
              setHasStarted(true);
              setIsPlaying(true);
              const dur = event.target.getDuration();
              if (Number.isFinite(dur) && dur > 0) setDuration(dur);
              scheduleHideControls();
            } else if (state === window.YT.PlayerState.PAUSED) {
              setIsPlaying(false);
              setShowControls(true);
            } else if (state === window.YT.PlayerState.ENDED) {
              setIsPlaying(false);
              setShowControls(true);
              const dur = event.target.getDuration() || duration;
              setCurrentTime(dur);
              onProgress?.(dur, dur);
            }
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      cancelled = true;
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Poll current time while playing and emit periodic progress updates
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const t = p.getCurrentTime?.() || 0;
      const d = p.getDuration?.() || duration;
      setCurrentTime(t);
      if (Number.isFinite(d) && d > 0) setDuration(d);
      if (onProgress && Math.abs(t - lastSavedRef.current) >= 5) {
        lastSavedRef.current = t;
        onProgress(t, d > 0 ? d : duration);
      }
    }, 500);

    return () => window.clearInterval(interval);
  }, [isPlaying, duration, onProgress]);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (isPlaying) {
      p.pauseVideo();
      setIsPlaying(false);
      setShowControls(true);
    } else {
      setHasStarted(true);
      p.playVideo();
      setIsPlaying(true);
      scheduleHideControls();
    }
  };

  const seekBy = (delta: number) => {
    const p = playerRef.current;
    if (!p || !ready) return;
    const next = Math.max(0, Math.min(duration, (p.getCurrentTime?.() || currentTime) + delta));
    p.seekTo(next, true);
    setCurrentTime(next);
    onProgress?.(next, duration);
    scheduleHideControls();
  };

  const triggerSeekFeedback = (side: 'left' | 'right') => {
    setSeekFeedback(side);
    window.setTimeout(() => {
      setSeekFeedback((prev) => (prev === side ? null : prev));
    }, 650);
  };

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasStarted) {
      togglePlay();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const side: 'left' | 'right' | 'center' =
      xRatio < 0.33 ? 'left' : xRatio > 0.67 ? 'right' : 'center';
    const now = Date.now();

    if (
      side !== 'center' &&
      lastTapRef.current.side === side &&
      now - lastTapRef.current.time < 280
    ) {
      // Double tap left/right -> -10s / +10s
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: 0, side: 'center' };
      seekBy(side === 'left' ? -10 : 10);
      triggerSeekFeedback(side);
      return;
    }

    lastTapRef.current = { time: now, side };
    if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = window.setTimeout(() => {
      togglePlay();
      singleTapTimerRef.current = null;
    }, 240);
  };

  const handleSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const p = playerRef.current;
    const next = Number(e.target.value);
    setCurrentTime(next);
    if (p && ready) {
      p.seekTo(next, true);
      onProgress?.(next, duration);
    }
    scheduleHideControls();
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
    scheduleHideControls();
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    scheduleHideControls();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-black overflow-hidden select-none"
      onMouseMove={() => {
        if (hasStarted && isPlaying) scheduleHideControls();
      }}
      onMouseLeave={() => {
        if (hasStarted && isPlaying) setShowControls(false);
      }}
    >
      {/* YouTube IFrame Mount */}
      <div
        ref={mountRef}
        className="w-full h-full pointer-events-none"
        aria-label={title}
      />

      {/* Pre-playback custom thumbnail cover (hides YouTube's title/logo chrome) */}
      {!hasStarted && (
        <div className="absolute inset-0 z-20 bg-[#0B0B0F]">
          {poster && (
            <img
              src={poster}
              alt={title}
              className="w-full h-full object-cover opacity-85"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/30" />
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play episode"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 cursor-pointer"
          >
            <span className="inline-flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B0B0F] shadow-2xl hover:bg-[#FBBF24] transition-transform active:scale-95">
              <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current ml-1" />
            </span>
            {!ready && (
              <span className="text-[11px] font-medium text-zinc-200 bg-black/50 px-2.5 py-1 rounded-full">
                Loading stream...
              </span>
            )}
          </button>
        </div>
      )}

      {/* Transparent click-blocking overlay: single-tap Play/Pause, double-tap seek */}
      {hasStarted && (
        <div
          className="absolute inset-0 z-10 cursor-pointer"
          onClick={handleOverlayClick}
          aria-hidden="true"
        />
      )}

      {/* Double-tap seek feedback pills */}
      {seekFeedback === 'left' && (
        <div className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1 rounded-2xl bg-black/70 px-4 py-3 text-white">
          <RotateCcw className="w-6 h-6 text-[#F59E0B]" />
          <span className="text-xs font-bold tabular-nums">-10s</span>
        </div>
      )}
      {seekFeedback === 'right' && (
        <div className="pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1 rounded-2xl bg-black/70 px-4 py-3 text-white">
          <RotateCw className="w-6 h-6 text-[#F59E0B]" />
          <span className="text-xs font-bold tabular-nums">+10s</span>
        </div>
      )}

      {/* Center Play overlay when paused after start */}
      {hasStarted && !isPlaying && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Resume video"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 pointer-events-none"
        >
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B0B0F] shadow-xl">
            <Play className="w-7 h-7 fill-current ml-1" />
          </span>
        </button>
      )}

      {/* Custom Dark OTT Controls Bar */}
      {hasStarted && (
        <div
          className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 sm:px-4 pt-10 pb-3 space-y-2 transition-opacity duration-200 ${
            showControls || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Custom Amber Seekbar */}
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={Math.min(currentTime, duration || 100)}
            onChange={handleSeekInput}
            aria-label="Seek video"
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 accent-[#F59E0B]"
            style={{
              background: `linear-gradient(to right, #F59E0B ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
            }}
          />

          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10 transition-colors"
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
                onClick={() => seekBy(-10)}
                className="inline-flex items-center justify-center gap-0.5 h-9 px-2 rounded-lg text-zinc-200 hover:bg-white/10 transition-colors text-[11px] font-semibold tabular-nums"
                aria-label="Rewind 10 seconds"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={() => seekBy(10)}
                className="inline-flex items-center justify-center gap-0.5 h-9 px-2 rounded-lg text-zinc-200 hover:bg-white/10 transition-colors text-[11px] font-semibold tabular-nums"
                aria-label="Forward 10 seconds"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={toggleMute}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10 transition-colors"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <span className="text-xs text-zinc-200 tabular-nums whitespace-nowrap ml-0.5">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10 transition-colors"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
