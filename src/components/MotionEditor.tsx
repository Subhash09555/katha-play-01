import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Film,
  ImagePlus,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Shuffle,
  Subtitles,
  Trash2,
} from 'lucide-react';
import { uploadThumbnailToImageKit } from '../services/api.js';
import { normalizeSlideImageUrl } from '../utils/mediaUrl';
import type {
  AccessType,
  CreateEpisodePayload,
  DraftEpisode,
  MotionPreset,
  MotionSlide,
  Series,
  SubtitleCue,
} from '../types';
import { getMotionTransform } from './MotionPlayer';

interface MotionEditorProps {
  seriesList: Series[];
  initialSeriesId?: string;
  draftEpisode?: DraftEpisode | null;
  onBack: () => void;
  onPublish: (payload: CreateEpisodePayload) => Promise<void>;
  onPublishDraft?: (episodeId: string, payload: Record<string, unknown>) => Promise<void>;
}

type EditorTab = 'clips' | 'audio' | 'subs';

const MOTION_PRESETS: { id: MotionPreset; label: string }[] = [
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
];

const QUICK_DURATIONS = [2.0, 3.0, 4.5];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function parseTimestamp(str: string): number {
  const clean = str.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

/**
 * Parses standard SRT blocks OR simple timed lines like `00:01 - 00:04 Hello world`.
 */
function parseSubtitles(raw: string): SubtitleCue[] {
  const text = raw.replace(/\r/g, '').trim();
  if (!text) return [];

  const blocks = text.split(/\n\s*\n/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    // SRT format: index line (optional) + `HH:MM:SS,mmm --> HH:MM:SS,mmm` + text lines
    const srtLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (srtLineIdx !== -1) {
      const [startStr, endStr] = lines[srtLineIdx].split('-->');
      const start = parseTimestamp(startStr);
      const end = Math.max(start + 0.5, parseTimestamp(endStr));
      const cueText = lines.slice(srtLineIdx + 1).join(' ').trim();
      if (cueText) cues.push({ start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), text: cueText });
      continue;
    }

    // Simple line format: `00:01 - 00:04 Dialogue line`
    for (const line of lines) {
      const m = line.match(/^([\d:,.]+)\s*[-–]\s*([\d:,.]+)\s+(.+)$/);
      if (m) {
        const start = parseTimestamp(m[1]);
        const end = Math.max(start + 0.5, parseTimestamp(m[2]));
        cues.push({ start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), text: m[3].trim() });
      }
    }
  }

  return cues.sort((a, b) => a.start - b.start);
}

export const MotionEditor: React.FC<MotionEditorProps> = ({
  seriesList,
  initialSeriesId,
  draftEpisode,
  onBack,
  onPublish,
  onPublishDraft,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  const [seriesId, setSeriesId] = useState(
    draftEpisode?.seriesId || initialSeriesId || seriesList[0]?.id || ''
  );
  const [episodeNumber, setEpisodeNumber] = useState(
    draftEpisode?.episodeNumber ? String(draftEpisode.episodeNumber) : ''
  );
  const [title, setTitle] = useState(draftEpisode?.title || '');
  const [accessType, setAccessType] = useState<AccessType>(
    draftEpisode?.accessType || 'free'
  );

  const [slides, setSlides] = useState<MotionSlide[]>(() => {
    const rawSlides = draftEpisode?.motionData?.slides || [];
    if (draftEpisode) {
      // Temporary debug log to verify saved draft slide URL format
      console.log('[MotionEditor] draft motionData.slides[0]:', rawSlides[0]);
    }
    return rawSlides.map((s) => ({
      imageUrl: normalizeSlideImageUrl(s as { imageUrl?: string; url?: string; src?: string }),
      duration: Math.max(0.5, Number(s.duration) || 3),
      motion: s.motion || 'zoom-in',
    }));
  });
  const [selectedSlideIdx, setSelectedSlideIdx] = useState(0);
  const [audioUrl, setAudioUrl] = useState(draftEpisode?.motionData?.audioUrl || '');
  const [audioFileName, setAudioFileName] = useState(
    draftEpisode?.motionData?.audioUrl ? 'Attached draft audio' : ''
  );
  const [audioDuration, setAudioDuration] = useState(0);
  const [cornerBlur, setCornerBlur] = useState(Boolean(draftEpisode?.motionData?.cornerBlur));

  const [showSubtitles, setShowSubtitles] = useState(true);
  const [rawSubsText, setRawSubsText] = useState('');
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>(
    draftEpisode?.motionData?.subtitles || []
  );

  const [activeTab, setActiveTab] = useState<EditorTab>('clips');
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [uploadingClips, setUploadingClips] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [imgErrorUrl, setImgErrorUrl] = useState<string | null>(null);
  const [imgRetryNonce, setImgRetryNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 3000);
  };

  const { segments, totalDuration } = useMemo(() => {
    let cursor = 0;
    const segs = slides.map((s, idx) => {
      const dur = Math.max(0.5, Number(s.duration) || 3);
      const item = { ...s, index: idx, start: cursor, end: cursor + dur, duration: dur };
      cursor += dur;
      return item;
    });
    return { segments: segs, totalDuration: Math.max(audioDuration, cursor, 1) };
  }, [slides, audioDuration]);

  const activePreviewSegment = useMemo(() => {
    if (segments.length === 0) return null;
    return (
      segments.find((s) => currentTime >= s.start && currentTime < s.end) ||
      segments[Math.min(selectedSlideIdx, segments.length - 1)]
    );
  }, [segments, currentTime, selectedSlideIdx]);

  const slideProgress = activePreviewSegment
    ? Math.max(
        0,
        Math.min(1, (currentTime - activePreviewSegment.start) / activePreviewSegment.duration)
      )
    : 0;

  const activePreviewUrl = activePreviewSegment
    ? normalizeSlideImageUrl(activePreviewSegment)
    : '';

  useEffect(() => {
    setImgErrorUrl(null);
  }, [activePreviewUrl]);

  const activeSubtitle = useMemo(() => {
    if (!showSubtitles) return null;
    return subtitles.find((c) => currentTime >= c.start && currentTime <= c.end) || null;
  }, [subtitles, currentTime, showSubtitles]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const audio = audioRef.current;
      if (audioUrl && audio && !audio.paused) {
        const t = Math.min(totalDuration, audio.currentTime);
        setCurrentTime(t);
        if (t >= totalDuration) {
          setIsPlaying(false);
          audio.pause();
          return;
        }
      } else {
        const dt = (now - lastFrameRef.current) / 1000;
        lastFrameRef.current = now;
        setCurrentTime((prev) => {
          const next = prev + dt;
          if (next >= totalDuration) {
            setIsPlaying(false);
            return totalDuration;
          }
          return next;
        });
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, audioUrl, totalDuration]);

  const seekTo = (t: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, t));
    setCurrentTime(clamped);
    if (audioRef.current && audioUrl) {
      audioRef.current.currentTime = clamped;
    }
  };

  const togglePlay = () => {
    if (slides.length === 0) return;
    const audio = audioRef.current;
    if (isPlaying) {
      audio?.pause();
      setIsPlaying(false);
    } else {
      const startAt = currentTime >= totalDuration - 0.1 ? 0 : currentTime;
      setCurrentTime(startAt);
      if (audio && audioUrl) {
        audio.currentTime = startAt;
        audio.play().catch(() => {});
      }
      setIsPlaying(true);
    }
  };

  // Multi-image upload directly to ImageKit
  const handleUploadClips = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setUploadingClips(true);
    try {
      const uploaded: MotionSlide[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const url = await uploadThumbnailToImageKit(files[i], '/kathaplay/panels');
        uploaded.push({
          imageUrl: url,
          duration: 3.0,
          motion: MOTION_PRESETS[(slides.length + i) % MOTION_PRESETS.length].id,
        });
      }
      setSlides((prev) => [...prev, ...uploaded]);
      flashNotice(`Uploaded ${uploaded.length} clip${uploaded.length > 1 ? 's' : ''}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload clip images.');
    } finally {
      setUploadingClips(false);
      e.target.value = '';
    }
  };

  // MP3 voiceover upload directly to ImageKit
  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingAudio(true);
    try {
      const url = await uploadThumbnailToImageKit(file, '/kathaplay/audio');
      setAudioUrl(url);
      setAudioFileName(file.name);
      flashNotice('Voiceover uploaded to ImageKit.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload MP3 audio.');
    } finally {
      setUploadingAudio(false);
      e.target.value = '';
    }
  };

  const selectedSlide = slides[selectedSlideIdx] || null;

  const updateSelectedSlide = (patch: Partial<MotionSlide>) => {
    setSlides((prev) =>
      prev.map((s, idx) => (idx === selectedSlideIdx ? { ...s, ...patch } : s))
    );
  };

  const applyDurationToAll = () => {
    if (!selectedSlide) return;
    setSlides((prev) => prev.map((s) => ({ ...s, duration: selectedSlide.duration })));
    flashNotice(`Applied ${selectedSlide.duration.toFixed(1)}s to all clips.`);
  };

  const autoVaryMotionAll = () => {
    setSlides((prev) =>
      prev.map((s, idx) => ({
        ...s,
        motion: MOTION_PRESETS[idx % MOTION_PRESETS.length].id,
      }))
    );
    flashNotice('Auto-varied camera motion across all clips.');
  };

  const autoSyncToVoiceover = () => {
    if (slides.length === 0) {
      setError('Upload at least one clip first.');
      return;
    }
    if (!audioDuration || audioDuration <= 0) {
      setError('Upload a voiceover MP3 first to auto-sync.');
      return;
    }
    const perSlide = Number((audioDuration / slides.length).toFixed(2));
    setSlides((prev) => prev.map((s) => ({ ...s, duration: Math.max(0.5, perSlide) })));
    flashNotice(`Synced ${slides.length} clips (${perSlide}s each) to ${formatClock(audioDuration)} audio.`);
  };

  const moveSlide = (from: number, dir: -1 | 1) => {
    const to = from + dir;
    if (to < 0 || to >= slides.length) return;
    setSlides((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
    setSelectedSlideIdx(to);
  };

  const deleteSlide = (idx: number) => {
    setSlides((prev) => prev.filter((_, i) => i !== idx));
    setSelectedSlideIdx((prev) => Math.max(0, Math.min(prev, slides.length - 2)));
  };

  const handleParseSubtitles = () => {
    const parsed = parseSubtitles(rawSubsText);
    if (parsed.length === 0) {
      setError('No valid cues found. Use SRT format or lines like: 00:01 - 00:04 Dialogue');
      return;
    }
    setError(null);
    setSubtitles(parsed);
    flashNotice(`Parsed ${parsed.length} subtitle cue${parsed.length > 1 ? 's' : ''}.`);
  };

  const handlePublish = async () => {
    setError(null);
    if (!seriesId) return setError('Select a series first.');
    if (!title.trim()) return setError('Enter an episode title before publishing.');
    if (slides.length === 0) return setError('Upload at least one clip image.');

    const targetSeries = seriesList.find((s) => s.id === seriesId);
    const nextNum = Number(episodeNumber) || (targetSeries ? targetSeries.episodes.length + 1 : 1);

    setPublishing(true);
    try {
      const motionPayload = {
        audioUrl,
        cornerBlur,
        slides,
        subtitles: showSubtitles ? subtitles : [],
      };

      if (draftEpisode && onPublishDraft) {
        await onPublishDraft(draftEpisode.id, {
          title: title.trim(),
          episodeNumber: nextNum,
          accessType,
          durationSeconds: Math.max(1, Math.round(totalDuration)),
          thumbnailUrl: slides[0]?.imageUrl,
          motionData: motionPayload,
          isPublished: true,
        });
      } else {
        await onPublish({
          seriesId,
          episodeNumber: nextNum,
          title: title.trim(),
          accessType,
          videoSource: 'motion',
          sourceValue: '',
          durationSeconds: Math.max(1, Math.round(totalDuration)),
          thumbnailUrl: slides[0]?.imageUrl,
          motionData: motionPayload,
        });
      }
      onBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish motion episode.');
    } finally {
      setPublishing(false);
    }
  };

  const playheadPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div className="space-y-4 pb-10">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setAudioDuration(d);
          }}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#16161E] border border-white/[0.08] p-3 sm:p-4">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#0B0B0F] hover:bg-white/[0.08] text-zinc-200 shrink-0"
            aria-label="Back to Studio"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Episode title..."
            className="min-w-0 flex-1 bg-transparent text-sm sm:text-base font-bold text-white placeholder:text-zinc-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden sm:inline text-xs text-zinc-400 tabular-nums">
            {slides.length} clips · {formatClock(totalDuration)}
          </span>
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || uploadingClips || uploadingAudio}
            className="min-h-[38px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#0B0B0F] text-xs font-bold whitespace-nowrap"
          >
            {publishing ? 'Publishing...' : 'Publish Episode'}
          </button>
        </div>
      </div>

      {/* Compact Series / Access Meta Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <select
          value={seriesId}
          onChange={(e) => setSeriesId(e.target.value)}
          className="min-h-[38px] px-3 rounded-xl bg-[#16161E] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#F59E0B]"
        >
          {seriesList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={1}
          value={episodeNumber}
          onChange={(e) => setEpisodeNumber(e.target.value)}
          placeholder="Episode # (Auto)"
          className="min-h-[38px] px-3 rounded-xl bg-[#16161E] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 tabular-nums focus:outline-none focus:border-[#F59E0B]"
        />

        <select
          value={accessType}
          onChange={(e) => setAccessType(e.target.value as AccessType)}
          className="min-h-[38px] px-3 rounded-xl bg-[#16161E] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#F59E0B]"
        >
          <option value="free">Free Access</option>
          <option value="locked">Locked (VIP / Pass / Ad)</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-300" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs text-emerald-300" role="status">
          {notice}
        </div>
      )}

      {/* 16:9 Live Preview Player */}
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/[0.1] shadow-2xl">
        {activePreviewSegment ? (
          imgErrorUrl === activePreviewUrl ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-[#16161E] gap-2.5">
              <p className="text-xs font-semibold text-amber-300">
                Panel image failed to load (Clip {activePreviewSegment.index + 1})
              </p>
              <p className="text-[11px] text-zinc-400 break-all max-w-md font-mono">
                {activePreviewUrl || '(empty URL)'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setImgErrorUrl(null);
                  setImgRetryNonce((n) => n + 1);
                }}
                className="min-h-[34px] px-4 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-xs font-bold"
              >
                Retry Image
              </button>
            </div>
          ) : (
            <img
              key={`${activePreviewUrl}-${imgRetryNonce}`}
              src={activePreviewUrl}
              alt={`Clip ${activePreviewSegment.index + 1}`}
              referrerPolicy="no-referrer"
              onError={() => {
                console.error('[MotionEditor img error]', activePreviewUrl);
                setImgErrorUrl(activePreviewUrl);
              }}
              className="w-full h-full object-cover will-change-transform"
              style={{
                transform: getMotionTransform(activePreviewSegment.motion, slideProgress),
              }}
            />
          )
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-500 gap-2">
            <ImagePlus className="w-8 h-8" />
            <p className="text-xs">Upload panel images in the Clips tab to preview</p>
          </div>
        )}

        {/* Optional Corner Watermark Blur */}
        {cornerBlur && (
          <div
            className="pointer-events-none absolute top-2 left-2 w-24 h-9 rounded-md backdrop-blur-lg bg-black/25"
            aria-hidden="true"
          />
        )}

        {/* Corner Blur Quick Toggle */}
        <label className="absolute top-2.5 right-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/65 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={cornerBlur}
            onChange={(e) => setCornerBlur(e.target.checked)}
            className="accent-[#F59E0B]"
          />
          <span>Corner Blur</span>
        </label>

        {/* Bottom-Center Subtitle Overlay */}
        {activeSubtitle && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
            <p
              className="max-w-[90%] text-center text-sm sm:text-base font-bold text-white leading-snug px-2"
              style={{
                textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(220,38,38,0.65)',
              }}
            >
              {activeSubtitle.text}
            </p>
          </div>
        )}
      </div>

      {/* Transport Bar: 00:00 / Total, -1s, Play/Pause, +1s */}
      <div className="flex items-center justify-center gap-3 rounded-xl bg-[#16161E] border border-white/[0.08] px-4 py-2.5">
        <span className="text-xs text-zinc-300 tabular-nums mr-auto">
          {formatClock(currentTime)} / {formatClock(totalDuration)}
        </span>

        <button
          type="button"
          onClick={() => seekTo(currentTime - 1)}
          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#0B0B0F] hover:bg-white/[0.08] text-xs font-semibold text-zinc-200 tabular-nums"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>-1s</span>
        </button>

        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F]"
          aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={() => seekTo(currentTime + 1)}
          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#0B0B0F] hover:bg-white/[0.08] text-xs font-semibold text-zinc-200 tabular-nums"
        >
          <span>+1s</span>
          <RotateCw className="w-3.5 h-3.5" />
        </button>

        <span className="hidden sm:inline text-xs text-zinc-500 tabular-nums ml-auto">
          {slides.length} clips
        </span>
      </div>

      {/* 3 Simple Tabs: Clips | Audio | Subs */}
      <div className="rounded-2xl bg-[#16161E] border border-white/[0.08] overflow-hidden">
        <div className="grid grid-cols-3 border-b border-white/[0.06] bg-[#0B0B0F]/60">
          {[
            { id: 'clips' as const, label: 'Clips', icon: Film },
            { id: 'audio' as const, label: 'Audio', icon: Music },
            { id: 'subs' as const, label: 'Subs', icon: Subtitles },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 min-h-[44px] text-xs font-bold transition-colors border-b-2 ${
                  active
                    ? 'border-[#F59E0B] text-[#FBBF24] bg-[#16161E]'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-4 space-y-4">
          {/* TAB 1: CLIPS */}
          {activeTab === 'clips' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-xs font-bold cursor-pointer">
                  {uploadingClips ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4" />
                  )}
                  <span>{uploadingClips ? 'Uploading...' : 'Upload Panels (Multi)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingClips}
                    onChange={handleUploadClips}
                    className="sr-only"
                  />
                </label>

                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={autoVaryMotionAll}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#0B0B0F] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-zinc-200"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>Auto-Vary All Clips</span>
                  </button>
                )}
              </div>

              {selectedSlide && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-[#0B0B0F] border border-white/[0.06] p-3.5">
                  {/* Reorder + Delete */}
                  <div className="flex items-center justify-between gap-2 md:col-span-2 pb-2.5 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-white">
                      Selected: Clip {selectedSlideIdx + 1} of {slides.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={selectedSlideIdx === 0}
                        onClick={() => moveSlide(selectedSlideIdx, -1)}
                        className="inline-flex items-center gap-0.5 min-h-[32px] px-2.5 rounded-lg bg-[#16161E] disabled:opacity-40 text-xs text-zinc-200"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Left</span>
                      </button>
                      <button
                        type="button"
                        disabled={selectedSlideIdx >= slides.length - 1}
                        onClick={() => moveSlide(selectedSlideIdx, 1)}
                        className="inline-flex items-center gap-0.5 min-h-[32px] px-2.5 rounded-lg bg-[#16161E] disabled:opacity-40 text-xs text-zinc-200"
                      >
                        <span>Right</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSlide(selectedSlideIdx)}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300"
                        aria-label="Delete clip"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Hold Duration */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-300 font-medium">Hold Duration</span>
                      <span className="text-[#F59E0B] font-bold tabular-nums">
                        {selectedSlide.duration.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={selectedSlide.duration}
                      onChange={(e) => updateSelectedSlide({ duration: Number(e.target.value) })}
                      className="w-full accent-[#F59E0B]"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUICK_DURATIONS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => updateSelectedSlide({ duration: d })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums ${
                            selectedSlide.duration === d
                              ? 'bg-[#F59E0B] text-[#0B0B0F]'
                              : 'bg-[#16161E] text-zinc-300'
                          }`}
                        >
                          {d.toFixed(1)}s
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={applyDurationToAll}
                        className="ml-auto px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-semibold text-white"
                      >
                        Apply to All
                      </button>
                    </div>
                  </div>

                  {/* Camera Motion Presets */}
                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-zinc-300">Camera Motion</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {MOTION_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updateSelectedSlide({ motion: preset.id })}
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                            selectedSlide.motion === preset.id
                              ? 'bg-[#F59E0B] text-[#0B0B0F]'
                              : 'bg-[#16161E] text-zinc-300 hover:bg-[#1F1F29]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: AUDIO */}
          {activeTab === 'audio' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-xs font-bold cursor-pointer">
                  {uploadingAudio ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Music className="w-4 h-4" />
                  )}
                  <span>{uploadingAudio ? 'Uploading MP3...' : 'Upload Voiceover (MP3)'}</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/*"
                    disabled={uploadingAudio}
                    onChange={handleUploadAudio}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={autoSyncToVoiceover}
                  disabled={!audioUrl || slides.length === 0}
                  className="min-h-[42px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-40 text-xs font-semibold text-white"
                >
                  Auto-Sync Clips to Voiceover
                </button>
              </div>

              {audioUrl ? (
                <div className="rounded-xl bg-[#0B0B0F] border border-white/[0.08] p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {audioFileName || 'Uploaded voiceover.mp3'}
                    </p>
                    <p className="text-[11px] text-emerald-400 tabular-nums">
                      Duration: {formatClock(audioDuration)} · Ready
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAudioUrl('');
                      setAudioFileName('');
                      setAudioDuration(0);
                    }}
                    className="text-xs font-semibold text-red-300 hover:text-red-200 shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">
                  No voiceover uploaded yet. Clips will still play using their hold durations.
                </p>
              )}
            </div>
          )}

          {/* TAB 3: SUBS */}
          {activeTab === 'subs' && (
            <div className="space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSubtitles}
                  onChange={(e) => setShowSubtitles(e.target.checked)}
                  className="accent-[#F59E0B]"
                />
                <span>Show Subtitles</span>
              </label>

              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={rawSubsText}
                  onChange={(e) => setRawSubsText(e.target.value)}
                  placeholder={'Paste SRT or timed lines:\n00:00 - 00:03 Samay ka pahiya ghooma hai.\n00:03 - 00:06 Ab sab kuch badal jayega.'}
                  className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleParseSubtitles}
                    className="min-h-[36px] px-4 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-xs font-bold"
                  >
                    Parse
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSubtitles((prev) => [
                        ...prev,
                        { start: Number(currentTime.toFixed(1)), end: Number((currentTime + 2.5).toFixed(1)), text: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#0B0B0F] border border-white/[0.1] text-xs font-semibold text-zinc-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Cue</span>
                  </button>
                </div>
              </div>

              {subtitles.length > 0 && (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {subtitles.map((cue, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-lg bg-[#0B0B0F] border border-white/[0.06] p-2"
                    >
                      <input
                        type="number"
                        step={0.1}
                        value={cue.start}
                        onChange={(e) =>
                          setSubtitles((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, start: Number(e.target.value) } : c))
                          )
                        }
                        className="w-16 px-2 py-1 rounded bg-[#16161E] text-[11px] text-zinc-200 tabular-nums"
                        aria-label="Subtitle start seconds"
                      />
                      <input
                        type="number"
                        step={0.1}
                        value={cue.end}
                        onChange={(e) =>
                          setSubtitles((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, end: Number(e.target.value) } : c))
                          )
                        }
                        className="w-16 px-2 py-1 rounded bg-[#16161E] text-[11px] text-zinc-200 tabular-nums"
                        aria-label="Subtitle end seconds"
                      />
                      <input
                        type="text"
                        value={cue.text}
                        onChange={(e) =>
                          setSubtitles((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, text: e.target.value } : c))
                          )
                        }
                        placeholder="Subtitle text..."
                        className="min-w-0 flex-1 px-2 py-1 rounded bg-[#16161E] text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setSubtitles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-zinc-500 hover:text-red-400"
                        aria-label="Delete subtitle cue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact Bottom Timeline (3 Clean Tracks + Playhead) */}
      <div className="relative rounded-2xl bg-[#16161E] border border-white/[0.08] p-3 space-y-2 overflow-hidden">
        {/* Static Playhead */}
        <div
          className="pointer-events-none absolute top-2 bottom-2 w-[2px] bg-[#F59E0B] z-20"
          style={{ left: `calc(${playheadPct}% - 1px)` }}
          aria-hidden="true"
        />

        {/* Track 1: Clips */}
        <div className="flex items-center gap-1 h-10 rounded-lg bg-[#0B0B0F] overflow-hidden p-0.5">
          {segments.length === 0 ? (
            <span className="text-[10px] text-zinc-600 px-2">Clips track</span>
          ) : (
            segments.map((seg) => (
              <button
                key={seg.index}
                type="button"
                onClick={() => {
                  setSelectedSlideIdx(seg.index);
                  seekTo(seg.start);
                }}
                style={{ width: `${(seg.duration / totalDuration) * 100}%` }}
                className={`relative h-full min-w-[28px] rounded overflow-hidden border transition-colors ${
                  selectedSlideIdx === seg.index ? 'border-[#F59E0B]' : 'border-transparent'
                }`}
              >
                <img
                  src={normalizeSlideImageUrl(seg)}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))
          )}
        </div>

        {/* Track 2: Audio */}
        <div className="h-5 rounded bg-[#0B0B0F] flex items-center px-2">
          {audioUrl ? (
            <div
              className="h-2.5 rounded-full bg-emerald-500/70"
              style={{ width: `${Math.min(100, ((audioDuration || totalDuration) / totalDuration) * 100)}%` }}
            />
          ) : (
            <span className="text-[10px] text-zinc-600">Audio track</span>
          )}
        </div>

        {/* Track 3: Subtitle Cues */}
        <div className="relative h-5 rounded bg-[#0B0B0F] overflow-hidden">
          {subtitles.length === 0 ? (
            <span className="text-[10px] text-zinc-600 px-2 leading-5">Subtitles track</span>
          ) : (
            subtitles.map((cue, idx) => (
              <div
                key={idx}
                className="absolute top-1 bottom-1 rounded bg-[#F59E0B]/60"
                style={{
                  left: `${(cue.start / totalDuration) * 100}%`,
                  width: `${Math.max(1.5, ((cue.end - cue.start) / totalDuration) * 100)}%`,
                }}
                title={cue.text}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};
