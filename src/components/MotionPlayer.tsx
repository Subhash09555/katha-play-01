import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import type { BlurBoxConfig, MotionData, MotionPreset, SubtitleStyleConfig } from '../types';
import { normalizeSlideImageUrl } from '../utils/mediaUrl';

export const DEFAULT_BLUR_BOX: BlurBoxConfig = {
  enabled: false,
  x: 2,
  y: 3,
  w: 22,
  h: 12,
  blurPx: 12,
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

  // Preload next 2 slide images in background for zero flicker
  useEffect(() => {
    if (!activeSegment) return;
    for (let offset = 1; offset <= 2; offset += 1) {
      const next = segments[activeSegment.index + offset];
      const nextUrl = normalizeSlideImageUrl(next);
      if (nextUrl) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = nextUrl;
      }
    }
  }, [activeSegment, segments]);

  // Active subtitle cue
  const activeSubtitle = useMemo(() => {
    if (!showSubtitles) return null;
    return subtitles.find((cue) => currentTime >= cue.start && currentTime <= cue.end) || null;
  }, [subtitles, currentTime, showSubtitles]);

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
        nextTime = currentTime + dt;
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

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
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
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (isPlaying) {
      audio?.pause();
      setIsPlaying(false);
    } else {
      if (currentTime >= totalDuration - 0.1) {
        seekTo(0);
      }
      if (audio && hasAudio) {
        audio.currentTime = currentTime >= totalDuration - 0.1 ? 0 : currentTime;
        audio.play().catch(() => {});
      }
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const resolvedBlurBox: BlurBoxConfig = motionData.blurBox
    ? { ...DEFAULT_BLUR_BOX, ...motionData.blurBox }
    : { ...DEFAULT_BLUR_BOX, enabled: Boolean(motionData.cornerBlur) };

  const resolvedSubtitleStyle: SubtitleStyleConfig = motionData.subtitleStyle
    ? { ...DEFAULT_SUBTITLE_STYLE, ...motionData.subtitleStyle }
    : DEFAULT_SUBTITLE_STYLE;

  const progressPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-black overflow-hidden select-none"
    >
      {hasAudio && (
        <audio
          ref={audioRef}
          src={motionData.audioUrl}
          preload="auto"
          muted={isMuted}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(totalDuration);
            onProgress?.(totalDuration, totalDuration);
            onEnded?.();
          }}
        />
      )}

      {/* Slide Surface */}
      {activeSegment ? (
        <div
          className="absolute inset-0 overflow-hidden cursor-pointer"
          onClick={togglePlay}
          aria-label={title}
        >
          <img
            key={activeSegment.index}
            src={normalizeSlideImageUrl(activeSegment)}
            alt={`${title} - Panel ${activeSegment.index + 1}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover will-change-transform"
            style={{
              transform: getMotionTransform(activeSegment.motion, slideProgress),
            }}
          />

          {/* Configurable Watermark Blur Box (exact % position, size, and blurPx) */}
          {resolvedBlurBox.enabled && (
            <div
              className="pointer-events-none absolute rounded-md"
              style={{
                left: `${resolvedBlurBox.x}%`,
                top: `${resolvedBlurBox.y}%`,
                width: `${resolvedBlurBox.w}%`,
                height: `${resolvedBlurBox.h}%`,
                backdropFilter: `blur(${resolvedBlurBox.blurPx}px)`,
                WebkitBackdropFilter: `blur(${resolvedBlurBox.blurPx}px)`,
                backgroundColor: 'rgba(0,0,0,0.18)',
              }}
              aria-hidden="true"
            />
          )}
        </div>
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#16161E] text-xs text-zinc-400">
          No motion slides available
        </div>
      )}

      {/* Styled Subtitles (matching MotionEditor preview identically) */}
      {activeSubtitle && (
        <div
          className="pointer-events-none absolute inset-x-4 flex justify-center z-20"
          style={{ bottom: `${resolvedSubtitleStyle.bottomPercent}%` }}
        >
          <p className="max-w-[92%]" style={buildSubtitleCssStyle(resolvedSubtitleStyle)}>
            {activeSubtitle.text}
          </p>
        </div>
      )}

      {/* Center Play Overlay when paused */}
      {!isPlaying && activeSegment && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play motion episode"
          className="absolute inset-0 flex items-center justify-center bg-black/25 z-10"
        >
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B0B0F] shadow-2xl hover:bg-[#FBBF24] transition-transform active:scale-95">
            <Play className="w-7 h-7 fill-current ml-1" />
          </span>
        </button>
      )}

      {/* Custom Dark OTT Controls */}
      <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 sm:px-4 pt-8 pb-3 space-y-2">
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
  );
};
