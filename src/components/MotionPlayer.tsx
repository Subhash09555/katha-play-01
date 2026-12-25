import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type {
  BlurBoxConfig,
  BlurBoxItem,
  LogoOverlayConfig,
  LogoPosition,
  MotionData,
  MotionPreset,
  SubtitleStyleConfig,
} from '../types';
import { normalizeSlideImageUrl } from '../utils/mediaUrl';

export const DEFAULT_BLUR_BOX: BlurBoxConfig = {
  enabled: false,
  x: 2,
  y: 3,
  w: 22,
  h: 12,
  blurPx: 12,
};

export const DEFAULT_LOGO_OVERLAY: LogoOverlayConfig = {
  enabled: true,
  position: 'top-right',
  size: 12,
  opacity: 0.85,
};

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  textColor: '#FFFFFF',
  outlineEnabled: true,
  outlineColor: '#DC2626',
  outlineWidth: 2,
  bgEnabled: false,
  bgColor: '#000000',
  bgOpacity: 65,
  fontSize: 22,
  bottomPercent: 14,
};

export function getLogoPositionStyle(position: LogoPosition): React.CSSProperties {
  switch (position) {
    case 'top-left':
      return { top: '4%', left: '3%' };
    case 'bottom-right':
      return { bottom: '12%', right: '3%' };
    case 'bottom-left':
      return { bottom: '12%', left: '3%' };
    case 'top-right':
    default:
      return { top: '4%', right: '3%' };
  }
}

export const KathaPlayWatermarkLogo: React.FC<{ config: LogoOverlayConfig }> = ({ config }) => {
  if (!config.enabled) return null;
  const sizePct = Math.max(6, Math.min(24, Number(config.size ?? 12)));
  const opacity = Math.max(0.1, Math.min(1, Number(config.opacity ?? 0.85)));

  return (
    <div
      className="pointer-events-none absolute z-20 flex items-center gap-1 rounded-md bg-black/35 backdrop-blur-sm border border-white/10 px-1.5 py-0.5 select-none"
      style={{
        ...getLogoPositionStyle(config.position || 'top-right'),
        width: `${sizePct}%`,
        minWidth: '58px',
        maxWidth: '160px',
        opacity,
      }}
      aria-hidden="true"
    >
      <span className="inline-flex aspect-square w-[22%] min-w-[14px] items-center justify-center rounded bg-[#F59E0B] text-[#0B0B0F] shrink-0">
        <svg viewBox="0 0 24 24" className="w-[65%] h-[65%] fill-current">
          <path d="M6.5 4.75a.75.75 0 0 1 1.13-.65l11.5 7.25a.75.75 0 0 1 0 1.3l-11.5 7.25A.75.75 0 0 1 6.5 19.25V4.75Z" />
        </svg>
      </span>
      <span className="font-display font-bold tracking-tight text-white text-[clamp(8px,1.2vw,14px)] truncate leading-none">
        KathaPlay
      </span>
    </div>
  );
};

function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0,0,0,${opacityPercent / 100})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, opacityPercent / 100))})`;
}

export function buildSubtitleCssStyle(style: SubtitleStyleConfig): React.CSSProperties {
  const css: React.CSSProperties = {
    color: style.textColor || '#FFFFFF',
    fontSize: `${Math.max(14, Math.min(42, style.fontSize || 22))}px`,
    lineHeight: 1.25,
    fontWeight: 700,
    textAlign: 'center',
    padding: style.bgEnabled ? '4px 12px' : '2px 8px',
    borderRadius: style.bgEnabled ? '6px' : undefined,
    backgroundColor: style.bgEnabled
      ? hexToRgba(style.bgColor || '#000000', style.bgOpacity ?? 65)
      : undefined,
  };

  if (style.outlineEnabled) {
    const w = Math.max(0.5, Number(style.outlineWidth ?? 2));
    const col = style.outlineColor || '#DC2626';
    css.WebkitTextStroke = `${Math.min(w, 2.5)}px ${col}`;
    css.paintOrder = 'stroke fill';
    css.textShadow = `0 2px ${Math.round(w * 3 + 4)}px rgba(0,0,0,0.9), 0 0 ${Math.round(w * 4)}px ${col}`;
  } else {
    css.textShadow = '0 2px 6px rgba(0,0,0,0.9)';
  }

  return css;
}

export function getMotionTransform(preset: MotionPreset, progress: number): string {
  const t = Math.max(0, Math.min(1, progress));
  switch (preset) {
    case 'static':
      return 'none';
    case 'zoom-out':
      return `scale(${(1.16 - 0.14 * t).toFixed(4)})`;
    case 'pan-left':
      return `scale(1.14) translateX(${(4 - 8 * t).toFixed(3)}%)`;
    case 'pan-right':
      return `scale(1.14) translateX(${(-4 + 8 * t).toFixed(3)}%)`;
    case 'zoom-in':
    default:
      return `scale(${(1.02 + 0.14 * t).toFixed(4)})`;
  }
}

/**
 * Eagerly preloads & decodes every slide image in memory so slide transitions never flicker.
 */
export function usePreloadSlides(slides: { imageUrl?: string; url?: string; src?: string }[]) {
  useEffect(() => {
    const seen = new Set<string>();
    slides.forEach((s) => {
      const url = normalizeSlideImageUrl(s);
      if (!url || seen.has(url)) return;
      seen.add(url);
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });
  }, [slides]);
}

interface CrossfadeSlideStageProps {
  slideIndex: number;
  imageUrl: string;
  alt: string;
  transform: string;
  instant?: boolean;
  onClick?: () => void;
  onError?: (url: string) => void;
}

/**
 * Zero-flash dual-layer (outgoing + incoming) crossfade stage.
 * Keeps the outgoing slide at opacity: 1 underneath while the incoming slide fades 0 -> 1 over 360ms.
 */
export const CrossfadeSlideStage: React.FC<CrossfadeSlideStageProps> = ({
  slideIndex,
  imageUrl,
  alt,
  transform,
  instant = false,
  onClick,
  onError,
}) => {
  const [prevLayer, setPrevLayer] = useState<{
    index: number;
    url: string;
    transform: string;
  } | null>(null);
  const [incomingOpacity, setIncomingOpacity] = useState(1);

  const lastRenderedRef = useRef({ index: slideIndex, url: imageUrl, transform });
  const fadeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const prev = lastRenderedRef.current;
    const changed = prev.index !== slideIndex || prev.url !== imageUrl;

    if (changed) {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);

      if (instant || !prev.url) {
        setPrevLayer(null);
        setIncomingOpacity(1);
      } else {
        setPrevLayer({ index: prev.index, url: prev.url, transform: prev.transform });
        setIncomingOpacity(0);
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = requestAnimationFrame(() => {
            setIncomingOpacity(1);
          });
        });
        fadeTimerRef.current = window.setTimeout(() => {
          setPrevLayer(null);
        }, 420);
      }
    }

    lastRenderedRef.current = { index: slideIndex, url: imageUrl, transform };
  }, [slideIndex, imageUrl, transform, instant]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-black"
      onClick={onClick}
    >
      {/* Outgoing (Bottom) Layer — stays opacity: 1 holding its last transform */}
      {prevLayer && (
        <img
          src={prevLayer.url}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover z-0 will-change-transform pointer-events-none"
          style={{ transform: prevLayer.transform, opacity: 1 }}
        />
      )}

      {/* Incoming (Top) Layer — smooth 360ms ease-in-out opacity crossfade */}
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => onError?.(imageUrl)}
        className="absolute inset-0 w-full h-full object-cover z-[1] will-change-transform"
        style={{
          transform,
          opacity: incomingOpacity,
          transition: instant ? 'none' : 'opacity 360ms ease-in-out',
        }}
      />
    </div>
  );
};

interface MotionPlayerProps {
  motionData: MotionData;
  title: string;
  initialTime?: number;
  showSubtitles?: boolean;
  onProgress?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const MotionPlayer: React.FC<MotionPlayerProps> = ({
  motionData,
  title,
  initialTime = 0,
  showSubtitles = true,
  onProgress,
  onEnded,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastSavedRef = useRef<number>(0);
  const hideControlsTimerRef = useRef<number | null>(null);

  const slides = motionData.slides || [];
  const subtitles = motionData.subtitles || [];
  const hasAudio = Boolean(motionData.audioUrl);

  const { segments, totalDuration } = useMemo(() => {
    let cursor = 0;
    const list = slides.map((slide, index) => {
      const dur = Math.max(0.5, Number(slide.duration) || 3);
      const seg = { ...slide, index, start: cursor, end: cursor + dur, duration: dur };
      cursor += dur;
      return seg;
    });
    return { segments: list, totalDuration: Math.max(1, cursor) };
  }, [slides]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(() =>
    Math.max(0, Math.min(initialTime || 0, totalDuration))
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const clearHideTimer = () => {
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
  };

  const scheduleHideControls = useCallback(() => {
    clearHideTimer();
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2500);
  }, []);

  // Auto-hide controls after 2.5s while playing; keep visible when paused/ended
  useEffect(() => {
    if (isPlaying) {
      setControlsVisible(true);
      scheduleHideControls();
    } else {
      clearHideTimer();
      setControlsVisible(true);
    }
    return clearHideTimer;
  }, [isPlaying, scheduleHideControls]);

  // Determine current slide & local progress
  const activeSegment = useMemo(() => {
    if (segments.length === 0) return null;
    return (
      segments.find((s) => currentTime >= s.start && currentTime < s.end) ||
      segments[segments.length - 1]
    );
  }, [segments, currentTime]);

  const slideProgress = activeSegment
    ? Math.max(0, Math.min(1, (currentTime - activeSegment.start) / activeSegment.duration))
    : 0;

  // Eagerly preload & decode ALL slides as soon as motionData.slides loads
  usePreloadSlides(slides);

  // Active subtitle cue
  const activeSubtitle = useMemo(() => {
    if (!showSubtitles) return null;
    return subtitles.find((cue) => currentTime >= cue.start && currentTime <= cue.end) || null;
  }, [subtitles, currentTime, showSubtitles]);

  // Active blur boxes (per-clip blurBoxes first, backward-compatible with legacy blurBox/cornerBlur)
  const activeBlurBoxes: BlurBoxItem[] = useMemo(() => {
    if (activeSegment && Array.isArray(activeSegment.blurBoxes) && activeSegment.blurBoxes.length > 0) {
      return activeSegment.blurBoxes;
    }
    if (motionData.blurBox?.enabled) {
      return [
        {
          id: 'legacy-blur',
          x: motionData.blurBox.x ?? 2,
          y: motionData.blurBox.y ?? 3,
          w: motionData.blurBox.w ?? 22,
          h: motionData.blurBox.h ?? 12,
          blurPx: motionData.blurBox.blurPx ?? 12,
        },
      ];
    }
    if (motionData.cornerBlur) {
      return [{ id: 'legacy-corner', x: 2, y: 3, w: 22, h: 12, blurPx: 12 }];
    }
    return [];
  }, [activeSegment, motionData.blurBox, motionData.cornerBlur]);

  const resolvedSubtitleStyle: SubtitleStyleConfig = motionData.subtitleStyle
    ? { ...DEFAULT_SUBTITLE_STYLE, ...motionData.subtitleStyle }
    : DEFAULT_SUBTITLE_STYLE;

  const resolvedLogoOverlay: LogoOverlayConfig = motionData.logoOverlay
    ? { ...DEFAULT_LOGO_OVERLAY, ...motionData.logoOverlay }
    : DEFAULT_LOGO_OVERLAY;

  // Sync audio clock or fallback RAF timer when playing
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const audio = audioRef.current;
      let nextTime = currentTime;

      if (hasAudio && audio && !audio.paused) {
        nextTime = Math.min(totalDuration, audio.currentTime);
      } else {
        const dt = (now - lastFrameRef.current) / 1000;
        lastFrameRef.current = now;
        setCurrentTime((prev) => {
          const updated = prev + dt;
          if (updated >= totalDuration) {
            setIsPlaying(false);
            onProgress?.(totalDuration, totalDuration);
            onEnded?.();
            return totalDuration;
          }
          if (Math.abs(updated - lastSavedRef.current) >= 4) {
            lastSavedRef.current = updated;
            onProgress?.(updated, totalDuration);
          }
          return updated;
        });
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      setCurrentTime(nextTime);
      if (Math.abs(nextTime - lastSavedRef.current) >= 4) {
        lastSavedRef.current = nextTime;
        onProgress?.(nextTime, totalDuration);
      }
      if (nextTime >= totalDuration) {
        setIsPlaying(false);
        audio?.pause();
        onProgress?.(totalDuration, totalDuration);
        onEnded?.();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, hasAudio, totalDuration]);

  // Listen for fullscreen changes & unlock orientation on exit
  useEffect(() => {
    const onFs = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (!fsActive) {
        try {
          (screen.orientation as { unlock?: () => void })?.unlock?.();
        } catch {
          // Ignore unsupported orientation APIs
        }
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const seekTo = (time: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, time));
    setCurrentTime(clamped);
    if (audioRef.current && hasAudio) {
      audioRef.current.currentTime = clamped;
    }
    onProgress?.(clamped, totalDuration);
    if (isPlaying) scheduleHideControls();
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (isPlaying) {
      audio?.pause();
      setIsPlaying(false);
      setControlsVisible(true);
    } else {
      const startAt = currentTime >= totalDuration - 0.1 ? 0 : currentTime;
      if (currentTime >= totalDuration - 0.1) seekTo(0);
      if (audio && hasAudio) {
        audio.currentTime = startAt;
        audio.play().catch(() => {});
      }
      setIsPlaying(true);
      setControlsVisible(true);
      scheduleHideControls();
    }
  };

  const handleStageTap = () => {
    if (!isPlaying) {
      togglePlay();
      return;
    }
    if (controlsVisible) {
      clearHideTimer();
      setControlsVisible(false);
    } else {
      setControlsVisible(true);
      scheduleHideControls();
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
    if (isPlaying) scheduleHideControls();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
      try {
        (screen.orientation as { unlock?: () => void })?.unlock?.();
      } catch {
        // Ignore
      }
    } else if (el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        await (
          screen.orientation as { lock?: (mode: string) => Promise<void> }
        )?.lock?.('landscape');
      } catch {
        // Gracefully fall back to letterboxed 16:9 inside fullscreen container
      }
    }
    if (isPlaying) scheduleHideControls();
  };

  const progressPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;
  const showChrome = !isPlaying || controlsVisible;

  return (
    <div
      ref={containerRef}
      className={`bg-black overflow-hidden select-none flex items-center justify-center ${
        isFullscreen ? 'fixed inset-0 z-[100]' : 'relative w-full h-full'
      }`}
    >
      {hasAudio && (
        <audio
          ref={audioRef}
          src={motionData.audioUrl}
          preload="auto"
          muted={isMuted}
          onEnded={() => {
            setIsPlaying(false);
            setControlsVisible(true);
            setCurrentTime(totalDuration);
            onProgress?.(totalDuration, totalDuration);
            onEnded?.();
          }}
        />
      )}

      {/* Strictly 16:9 Stage (exact width & height fit — clean black pillarboxes on ultra-wide landscape) */}
      <div
        className={`relative overflow-hidden bg-black ${
          isFullscreen ? '' : 'aspect-video max-w-full max-h-full w-full'
        }`}
        style={
          isFullscreen
            ? {
                width: 'min(100vw, calc(100dvh * 16 / 9))',
                height: 'min(100dvh, calc(100vw * 9 / 16))',
              }
            : undefined
        }
      >
        {activeSegment ? (
          <div
            className="absolute inset-0 overflow-hidden cursor-pointer"
            onClick={handleStageTap}
            aria-label={title}
          >
            <CrossfadeSlideStage
              slideIndex={activeSegment.index}
              imageUrl={normalizeSlideImageUrl(activeSegment)}
              alt={`${title} - Panel ${activeSegment.index + 1}`}
              transform={getMotionTransform(activeSegment.motion, slideProgress)}
            />

            {/* Per-Clip Multi-Blur Boxes (exact % position, size, and blurPx) */}
            {activeBlurBoxes.map((box) => (
              <div
                key={box.id}
                className="pointer-events-none absolute rounded-md"
                style={{
                  left: `${box.x}%`,
                  top: `${box.y}%`,
                  width: `${box.w}%`,
                  height: `${box.h}%`,
                  backdropFilter: `blur(${box.blurPx}px)`,
                  WebkitBackdropFilter: `blur(${box.blurPx}px)`,
                  backgroundColor: 'rgba(0,0,0,0.18)',
                }}
                aria-hidden="true"
              />
            ))}
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#16161E] text-xs text-zinc-400">
            No motion slides available
          </div>
        )}

        {/* Default KathaPlay App Logo Watermark Overlay */}
        <KathaPlayWatermarkLogo config={resolvedLogoOverlay} />

        {/* Styled Subtitles (cleanly above bottom edge / seekbar) */}
        {activeSubtitle && (
          <div
            className="pointer-events-none absolute inset-x-4 flex justify-center z-20 transition-all duration-200"
            style={{
              bottom: `${Math.max(
                resolvedSubtitleStyle.bottomPercent,
                showChrome ? 15 : 6
              )}%`,
            }}
          >
            <p className="max-w-[92%]" style={buildSubtitleCssStyle(resolvedSubtitleStyle)}>
              {activeSubtitle.text}
            </p>
          </div>
        )}

        {/* Center Play/Pause Overlay (fades out after 2.5s while playing) */}
        {activeSegment && showChrome && (
          <div
            className={`absolute inset-0 flex items-center justify-center z-10 pointer-events-none transition-opacity duration-300 ${
              showChrome ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="Play motion episode"
                className="pointer-events-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B0B0F] shadow-2xl hover:bg-[#FBBF24] transition-transform active:scale-95"
              >
                <Play className="w-7 h-7 fill-current ml-1" />
              </button>
            )}
          </div>
        )}

        {/* YouTube-Style Auto-Hiding Bottom Control Bar */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 sm:px-4 pt-8 pb-3 space-y-2 transition-opacity duration-300 ${
            showChrome ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.1}
            value={Math.min(currentTime, totalDuration)}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Seek motion episode"
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 accent-[#F59E0B]"
            style={{
              background: `linear-gradient(to right, #F59E0B ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
            }}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10"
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
                onClick={() => seekTo(currentTime - 10)}
                className="inline-flex items-center justify-center gap-0.5 h-9 px-2 rounded-lg text-zinc-200 hover:bg-white/10 text-[11px] font-semibold tabular-nums"
                aria-label="Rewind 10 seconds"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={() => seekTo(currentTime + 10)}
                className="inline-flex items-center justify-center gap-0.5 h-9 px-2 rounded-lg text-zinc-200 hover:bg-white/10 text-[11px] font-semibold tabular-nums"
                aria-label="Forward 10 seconds"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>10</span>
              </button>

              {hasAudio && (
                <button
                  type="button"
                  onClick={toggleMute}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

              <span className="text-xs text-zinc-200 tabular-nums whitespace-nowrap">
                {formatTime(currentTime)} / {formatTime(totalDuration)}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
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
    </div>
  );
};
