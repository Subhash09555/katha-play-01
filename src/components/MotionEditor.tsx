import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Film,
  ImagePlus,
  Loader2,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Settings2,
  Shuffle,
  Sparkles,
  Subtitles,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { uploadThumbnailToImageKit } from '../services/api.js';
import type {
  AccessType,
  CreateEpisodePayload,
  DraftEpisode,
  MotionPreset,
  MotionSlide,
  Series,
  SubtitleCue,
} from '../types';
import { normalizeSlideImageUrl } from '../utils/mediaUrl';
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

interface EditorSnapshot {
  slides: MotionSlide[];
  subtitles: SubtitleCue[];
  audioUrl: string;
  cornerBlur: boolean;
}

const MOTION_PRESETS: { id: MotionPreset; label: string }[] = [
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
  { id: 'static', label: 'Static' },
];

const QUICK_DURATIONS = [2.0, 2.5, 3.0, 4.5];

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

function parseSubtitles(raw: string): SubtitleCue[] {
  const text = raw.replace(/\r/g, '').trim();
  if (!text) return [];
  const blocks = text.split(/\n\s*\n/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const srtLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (srtLineIdx !== -1) {
      const [startStr, endStr] = lines[srtLineIdx].split('-->');
      const start = parseTimestamp(startStr);
      const end = Math.max(start + 0.5, parseTimestamp(endStr));
      const cueText = lines.slice(srtLineIdx + 1).join(' ').trim();
      if (cueText) {
        cues.push({
          start: Number(start.toFixed(2)),
          end: Number(end.toFixed(2)),
          text: cueText,
        });
      }
      continue;
    }

    for (const line of lines) {
      const m = line.match(/^([\d:,.]+)\s*[-–]\s*([\d:,.]+)\s+(.+)$/);
      if (m) {
        const start = parseTimestamp(m[1]);
        const end = Math.max(start + 0.5, parseTimestamp(m[2]));
        cues.push({
          start: Number(start.toFixed(2)),
          end: Number(end.toFixed(2)),
          text: m[3].trim(),
        });
      }
    }
  }

  return cues.sort((a, b) => a.start - b.start);
}

/* -------------------------------------------------------------------------- */
/* Reusable UI Primitives                                                     */
/* -------------------------------------------------------------------------- */

const CollapsibleDropdown: React.FC<{
  icon: React.ReactNode;
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ icon, title, summary, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full h-[42px] px-3 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition-colors"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="text-zinc-400 shrink-0">{icon}</span>
          <span className="text-xs font-semibold text-zinc-100 truncate">{title}</span>
        </span>
        <span className="inline-flex items-center gap-2 shrink-0">
          <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-medium text-zinc-300 tabular-nums whitespace-nowrap">
            {summary}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>
      {open && (
        <div className="p-3 pt-2.5 border-t border-white/[0.08] space-y-3">{children}</div>
      )}
    </div>
  );
};

const HorizontalChipRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">{children}</div>
);

/* -------------------------------------------------------------------------- */
/* StoryMotion-Style Pro Motion Editor                                        */
/* -------------------------------------------------------------------------- */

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
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);

  const [seriesId, setSeriesId] = useState(
    draftEpisode?.seriesId || initialSeriesId || seriesList[0]?.id || ''
  );
  const [episodeNumber, setEpisodeNumber] = useState(
    draftEpisode?.episodeNumber ? String(draftEpisode.episodeNumber) : ''
  );
  const [title, setTitle] = useState(draftEpisode?.title || 'Untitled Episode');
  const [editingTitle, setEditingTitle] = useState(false);
  const [accessType, setAccessType] = useState<AccessType>(
    draftEpisode?.accessType || 'free'
  );

  const [slides, setSlides] = useState<MotionSlide[]>(() => {
    const rawSlides = draftEpisode?.motionData?.slides || [];
    if (draftEpisode) {
      console.log('[MotionEditor] draft motionData.slides[0]:', rawSlides[0]);
    }
    return rawSlides.map((s) => ({
      imageUrl: normalizeSlideImageUrl(s as { imageUrl?: string; url?: string; src?: string }),
      duration: Math.max(0.5, Number(s.duration) || 3),
      motion: (['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'static'].includes(s.motion)
        ? s.motion
        : 'zoom-in') as MotionPreset,
    }));
  });

  const [selectedSlideIdx, setSelectedSlideIdx] = useState(0);
  const [audioUrl, setAudioUrl] = useState(draftEpisode?.motionData?.audioUrl || '');
  const [audioFileName, setAudioFileName] = useState(
    draftEpisode?.motionData?.audioUrl ? 'Attached voiceover.mp3' : ''
  );
  const [audioDuration, setAudioDuration] = useState(0);
  const [cornerBlur, setCornerBlur] = useState(Boolean(draftEpisode?.motionData?.cornerBlur));

  const [showSubtitles, setShowSubtitles] = useState(true);
  const [rawSubsText, setRawSubsText] = useState('');
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>(
    draftEpisode?.motionData?.subtitles || []
  );

  // Undo / Redo History
  const [past, setPast] = useState<EditorSnapshot[]>([]);
  const [future, setFuture] = useState<EditorSnapshot[]>([]);

  const pushHistory = useCallback(() => {
    setPast((prev) => [
      ...prev.slice(-24),
      {
        slides: slides.map((s) => ({ ...s })),
        subtitles: subtitles.map((c) => ({ ...c })),
        audioUrl,
        cornerBlur,
      },
    ]);
    setFuture([]);
  }, [slides, subtitles, audioUrl, cornerBlur]);

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const prevSnapshot = past[past.length - 1];
    setFuture((f) => [
      {
        slides: slides.map((s) => ({ ...s })),
        subtitles: subtitles.map((c) => ({ ...c })),
        audioUrl,
        cornerBlur,
      },
      ...f.slice(0, 24),
    ]);
    setPast((p) => p.slice(0, -1));
    setSlides(prevSnapshot.slides);
    setSubtitles(prevSnapshot.subtitles);
    setAudioUrl(prevSnapshot.audioUrl);
    setCornerBlur(prevSnapshot.cornerBlur);
  }, [past, slides, subtitles, audioUrl, cornerBlur]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const nextSnapshot = future[0];
    setPast((p) => [
      ...p.slice(-24),
      {
        slides: slides.map((s) => ({ ...s })),
        subtitles: subtitles.map((c) => ({ ...c })),
        audioUrl,
        cornerBlur,
      },
    ]);
    setFuture((f) => f.slice(1));
    setSlides(nextSnapshot.slides);
    setSubtitles(nextSnapshot.subtitles);
    setAudioUrl(nextSnapshot.audioUrl);
    setCornerBlur(nextSnapshot.cornerBlur);
  }, [future, slides, subtitles, audioUrl, cornerBlur]);

  const [activeTab, setActiveTab] = useState<EditorTab>('clips');
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(44);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [uploadingClips, setUploadingClips] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [imgErrorUrl, setImgErrorUrl] = useState<string | null>(null);
  const [imgRetryNonce, setImgRetryNonce] = useState(0);
  const [statusToast, setStatusToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(
    null
  );

  const flash = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setStatusToast({ kind, msg });
    window.setTimeout(() => {
      setStatusToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3000);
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

  const timelineWidth = Math.max(320, Math.ceil(totalDuration * pxPerSec) + 24);

  const activePreviewSegment = useMemo(() => {
    if (segments.length === 0) return null;
    return (
      segments.find((s) => currentTime >= s.start && currentTime < s.end) ||
      segments[Math.min(selectedSlideIdx, segments.length - 1)]
    );
  }, [segments, currentTime, selectedSlideIdx]);

  const activePreviewUrl = activePreviewSegment
    ? normalizeSlideImageUrl(activePreviewSegment)
    : '';

  useEffect(() => {
    setImgErrorUrl(null);
  }, [activePreviewUrl]);

  const slideProgress = activePreviewSegment
    ? Math.max(
        0,
        Math.min(1, (currentTime - activePreviewSegment.start) / activePreviewSegment.duration)
      )
    : 0;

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

  const seekTo = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(totalDuration, t));
      setCurrentTime(clamped);
      if (audioRef.current && audioUrl) {
        audioRef.current.currentTime = clamped;
      }
    },
    [totalDuration, audioUrl]
  );

  const togglePlay = useCallback(() => {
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
  }, [slides.length, isPlaying, currentTime, totalDuration, audioUrl]);

  // Desktop keyboard shortcuts: Space, ArrowLeft, ArrowRight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - 1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekTo, currentTime]);

  // Timeline scrubbing via pointer events
  const scrubFromClientX = (clientX: number) => {
    const ruler = rulerRef.current;
    if (!ruler) return;
    const rect = ruler.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    seekTo(x / pxPerSec);
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!scrubbingRef.current) return;
      scrubFromClientX(e.clientX);
    };
    const onUp = () => {
      scrubbingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  // Upload handlers
  const handleUploadClips = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingClips(true);
    try {
      const uploaded: MotionSlide[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const url = await uploadThumbnailToImageKit(files[i], '/kathaplay/panels');
        uploaded.push({
          imageUrl: url,
          duration: 3.0,
          motion: MOTION_PRESETS[(slides.length + i) % 4].id,
        });
      }
      pushHistory();
      setSlides((prev) => [...prev, ...uploaded]);
      flash(`Uploaded ${uploaded.length} clip${uploaded.length > 1 ? 's' : ''}`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Upload failed', 'err');
    } finally {
      setUploadingClips(false);
      e.target.value = '';
    }
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAudio(true);
    try {
      const url = await uploadThumbnailToImageKit(file, '/kathaplay/audio');
      pushHistory();
      setAudioUrl(url);
      setAudioFileName(file.name);
      flash('Voiceover MP3 uploaded');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Audio upload failed', 'err');
    } finally {
      setUploadingAudio(false);
      e.target.value = '';
    }
  };

  const selectedSlide = slides[selectedSlideIdx] || null;

  const updateSelectedSlide = (patch: Partial<MotionSlide>, recordHistory = true) => {
    if (recordHistory) pushHistory();
    setSlides((prev) =>
      prev.map((s, idx) => (idx === selectedSlideIdx ? { ...s, ...patch } : s))
    );
  };

  const stepDuration = (delta: number) => {
    if (!selectedSlide) return;
    const next = Math.max(0.8, Math.min(12.0, Number((selectedSlide.duration + delta).toFixed(1))));
    updateSelectedSlide({ duration: next });
  };

  const applyDurationToAll = () => {
    if (!selectedSlide) return;
    pushHistory();
    setSlides((prev) => prev.map((s) => ({ ...s, duration: selectedSlide.duration })));
    flash(`Applied ${selectedSlide.duration.toFixed(1)}s to all ${slides.length} clips`);
  };

  const autoVaryMotionAll = () => {
    pushHistory();
    setSlides((prev) =>
      prev.map((s, idx) => ({
        ...s,
        motion: MOTION_PRESETS[idx % 4].id,
      }))
    );
    flash('Auto-varied camera motion');
  };

  const autoSyncToVoiceover = () => {
    if (slides.length === 0) return flash('Upload clips first', 'err');
    if (!audioDuration || audioDuration <= 0) return flash('Upload MP3 voiceover first', 'err');
    pushHistory();
    const perSlide = Math.max(0.8, Number((audioDuration / slides.length).toFixed(2)));
    setSlides((prev) => prev.map((s) => ({ ...s, duration: perSlide })));
    flash(`Synced ${slides.length} clips (${perSlide}s each)`);
  };

  const moveSlide = (from: number, dir: -1 | 1) => {
    const to = from + dir;
    if (to < 0 || to >= slides.length) return;
    pushHistory();
    setSlides((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
    setSelectedSlideIdx(to);
  };

  const deleteSlide = (idx: number) => {
    pushHistory();
    setSlides((prev) => prev.filter((_, i) => i !== idx));
    setSelectedSlideIdx((prev) => Math.max(0, Math.min(prev, slides.length - 2)));
  };

  const handleParseSubtitles = () => {
    const parsed = parseSubtitles(rawSubsText);
    if (parsed.length === 0) {
      return flash('No valid SRT or timed lines found', 'err');
    }
    pushHistory();
    setSubtitles(parsed);
    flash(`Parsed ${parsed.length} cues`);
  };

  const submitEpisode = async (publishNow: boolean) => {
    if (!seriesId) return flash('Select a series first', 'err');
    if (!title.trim()) return flash('Enter an episode title', 'err');
    if (slides.length === 0) return flash('Upload at least one clip', 'err');

    const targetSeries = seriesList.find((s) => s.id === seriesId);
    const nextNum = Number(episodeNumber) || (targetSeries ? targetSeries.episodes.length + 1 : 1);
    const motionPayload = {
      audioUrl,
      cornerBlur,
      slides,
      subtitles: showSubtitles ? subtitles : [],
    };

    if (publishNow) setPublishing(true);
    else setSavingDraft(true);

    try {
      if (draftEpisode && onPublishDraft) {
        await onPublishDraft(draftEpisode.id, {
          title: title.trim(),
          episodeNumber: nextNum,
          accessType,
          durationSeconds: Math.max(1, Math.round(totalDuration)),
          thumbnailUrl: slides[0]?.imageUrl,
          motionData: motionPayload,
          isPublished: publishNow,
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
      if (publishNow) {
        onBack();
      } else {
        flash('Draft saved');
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Save failed', 'err');
    } finally {
      setPublishing(false);
      setSavingDraft(false);
    }
  };

  // Ruler tick marks (every 2 seconds)
  const rulerTicks = useMemo(() => {
    const step = pxPerSec < 34 ? 4 : 2;
    const ticks: number[] = [];
    for (let t = 0; t <= Math.ceil(totalDuration); t += step) {
      ticks.push(t);
    }
    return ticks;
  }, [totalDuration, pxPerSec]);

  const currentMotionLabel =
    MOTION_PRESETS.find((m) => m.id === selectedSlide?.motion)?.label || 'Zoom In';

  const tabBar = (
    <div className="grid grid-cols-3 bg-[#0D111C] border-t lg:border-t-0 lg:border-b border-white/10 shrink-0">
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
            onClick={() => {
              setActiveTab(tab.id);
              setInspectorCollapsed(false);
            }}
            className={`flex items-center justify-center gap-1.5 h-11 text-xs font-semibold transition-colors border-b-2 whitespace-nowrap ${
              active
                ? 'border-[#F59E0B] text-[#FBBF24] bg-white/[0.03]'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  const inspectorContent = (
    <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#0F1422]">
      {/* TAB 1: CLIPS */}
      {activeTab === 'clips' && (
        <>
          {selectedSlide ? (
            <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3 space-y-3">
              {/* Slim Clip Header */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-white whitespace-nowrap">
                    Clip #{selectedSlideIdx + 1}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/25 text-blue-200 text-[10px] font-bold tabular-nums">
                    {selectedSlide.duration.toFixed(1)}s
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={selectedSlideIdx === 0}
                    onClick={() => moveSlide(selectedSlideIdx, -1)}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 text-zinc-200"
                    aria-label="Move clip left"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedSlideIdx >= slides.length - 1}
                    onClick={() => moveSlide(selectedSlideIdx, 1)}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 text-zinc-200"
                    aria-label="Move clip right"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSlide(selectedSlideIdx)}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-400"
                    aria-label="Delete clip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Hold Duration: Slider + Stepper + Preset Pills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-300">Hold Duration</span>
                  <span className="text-[#F59E0B] font-bold tabular-nums">
                    {selectedSlide.duration.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={12.0}
                  step={0.1}
                  value={selectedSlide.duration}
                  onChange={(e) =>
                    updateSelectedSlide({ duration: Number(e.target.value) }, false)
                  }
                  className="w-full h-1.5 rounded-full accent-[#F59E0B] bg-white/15 cursor-pointer"
                />

                {/* Inline Stepper */}
                <div className="grid grid-cols-5 gap-1">
                  <button
                    type="button"
                    onClick={() => stepDuration(-0.5)}
                    className="h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-300 tabular-nums"
                  >
                    -0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => stepDuration(-0.1)}
                    className="h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-300 tabular-nums"
                  >
                    -0.1s
                  </button>
                  <div className="h-7 rounded-lg bg-[#090C15] border border-white/[0.08] flex items-center justify-center text-[11px] font-bold text-[#F59E0B] tabular-nums">
                    {selectedSlide.duration.toFixed(1)}s
                  </div>
                  <button
                    type="button"
                    onClick={() => stepDuration(0.1)}
                    className="h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-300 tabular-nums"
                  >
                    +0.1s
                  </button>
                  <button
                    type="button"
                    onClick={() => stepDuration(0.5)}
                    className="h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-300 tabular-nums"
                  >
                    +0.5s
                  </button>
                </div>

                {/* Quick Duration Presets */}
                <HorizontalChipRow>
                  {QUICK_DURATIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updateSelectedSlide({ duration: d })}
                      className={`h-7 px-3 rounded-full text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                        Math.abs(selectedSlide.duration - d) < 0.05
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
                      }`}
                    >
                      {d.toFixed(1)}s
                    </button>
                  ))}
                </HorizontalChipRow>
              </div>

              {/* Camera Motion HorizontalChipRow */}
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-zinc-300">Camera Motion</span>
                <HorizontalChipRow>
                  {MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateSelectedSlide({ motion: preset.id })}
                      className={`h-8 px-3 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        selectedSlide.motion === preset.id
                          ? 'bg-[#F59E0B] text-[#090C15]'
                          : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </HorizontalChipRow>
              </div>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.15] bg-white/[0.03] p-6 text-center cursor-pointer hover:border-[#F59E0B]/60 transition-colors">
              {uploadingClips ? (
                <Loader2 className="w-6 h-6 text-[#F59E0B] animate-spin" />
              ) : (
                <ImagePlus className="w-6 h-6 text-[#F59E0B]" />
              )}
              <span className="text-xs font-semibold text-white">
                {uploadingClips ? 'Uploading panels...' : 'Upload Panel Images'}
              </span>
              <span className="text-[11px] text-zinc-500">Multi-select JPG / PNG / WebP</span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploadingClips}
                onChange={handleUploadClips}
                className="sr-only"
              />
            </label>
          )}

          {/* Collapsed-by-default Dropdown: Batch, Upload & Frame Tools */}
          <CollapsibleDropdown
            icon={<Settings2 className="w-3.5 h-3.5" />}
            title="Batch, Upload & Frame Tools"
            summary={`${slides.length} clips · ${currentMotionLabel} · Blur ${cornerBlur ? 'On' : 'Off'}`}
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 flex items-center justify-center gap-2 h-9 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090C15] text-xs font-bold cursor-pointer">
                {uploadingClips ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" />
                )}
                <span>{uploadingClips ? 'Uploading...' : '+ Upload Panels (Multi)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingClips}
                  onChange={handleUploadClips}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                disabled={!selectedSlide}
                onClick={applyDurationToAll}
                className="h-9 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-[11px] font-semibold text-zinc-100 whitespace-nowrap truncate"
              >
                Apply {selectedSlide ? `${selectedSlide.duration.toFixed(1)}s` : ''} to All ({slides.length})
              </button>

              <button
                type="button"
                disabled={slides.length < 2}
                onClick={autoVaryMotionAll}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-[11px] font-semibold text-zinc-100 whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Auto-Vary All</span>
              </button>
            </div>

            <label className="flex items-center justify-between h-9 px-3 rounded-lg bg-[#090C15] border border-white/[0.08] cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">Corner Watermark Blur</span>
              <input
                type="checkbox"
                checked={cornerBlur}
                onChange={(e) => {
                  pushHistory();
                  setCornerBlur(e.target.checked);
                }}
                className="accent-[#F59E0B] w-4 h-4"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <select
                value={seriesId}
                onChange={(e) => setSeriesId(e.target.value)}
                className="h-8 px-2 rounded-lg bg-[#090C15] border border-white/[0.08] text-[11px] text-zinc-200"
              >
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as AccessType)}
                className="h-8 px-2 rounded-lg bg-[#090C15] border border-white/[0.08] text-[11px] text-zinc-200"
              >
                <option value="free">Free Episode</option>
                <option value="locked">Locked (VIP/Pass)</option>
              </select>
            </div>
          </CollapsibleDropdown>
        </>
      )}

      {/* TAB 2: AUDIO */}
      {activeTab === 'audio' && (
        <div className="space-y-3">
          {audioUrl ? (
            <div className="rounded-xl bg-white/[0.04] border border-teal-500/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {audioFileName || 'voiceover.mp3'}
                  </p>
                  <p className="text-[11px] text-teal-300 tabular-nums mt-0.5">
                    Duration: {formatClock(audioDuration)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="inline-flex items-center h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-zinc-200 cursor-pointer">
                    Replace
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
                    onClick={() => {
                      pushHistory();
                      setAudioUrl('');
                      setAudioFileName('');
                      setAudioDuration(0);
                    }}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                    aria-label="Remove audio"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-teal-500/35 bg-teal-950/20 p-5 text-center cursor-pointer hover:border-teal-400 transition-colors">
              {uploadingAudio ? (
                <Loader2 className="w-6 h-6 text-teal-400 animate-spin" />
              ) : (
                <Music className="w-6 h-6 text-teal-400" />
              )}
              <span className="text-xs font-bold text-white">
                {uploadingAudio ? 'Uploading MP3...' : 'Upload MP3 Voiceover'}
              </span>
              <span className="text-[11px] text-zinc-400">Direct upload to ImageKit</span>
              <input
                type="file"
                accept="audio/mpeg,audio/mp3,audio/*"
                disabled={uploadingAudio}
                onChange={handleUploadAudio}
                className="sr-only"
              />
            </label>
          )}

          <button
            type="button"
            disabled={!audioUrl || slides.length === 0}
            onClick={autoSyncToVoiceover}
            className="w-full h-10 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-40 text-[#090C15] text-xs font-bold transition-colors"
          >
            Auto-Sync Clips to Voiceover
          </button>
        </div>
      )}

      {/* TAB 3: SUBS */}
      {activeTab === 'subs' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={showSubtitles}
                onChange={(e) => setShowSubtitles(e.target.checked)}
                className="accent-[#F59E0B] w-4 h-4"
              />
              <span>Show Subtitles</span>
            </label>

            <button
              type="button"
              onClick={() => {
                pushHistory();
                setSubtitles((prev) => [
                  ...prev,
                  {
                    start: Number(currentTime.toFixed(1)),
                    end: Number((currentTime + 2.5).toFixed(1)),
                    text: '',
                  },
                ]);
              }}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-blue-500 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Cue</span>
            </button>
          </div>

          {subtitles.length > 0 ? (
            <div className="space-y-1.5">
              {subtitles.map((cue, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-white/[0.04] border border-white/[0.08] p-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => seekTo(cue.start)}
                      className="px-2 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-[10px] font-bold text-amber-200 tabular-nums hover:bg-amber-800/60"
                    >
                      {cue.start.toFixed(1)}s → {cue.end.toFixed(1)}s
                    </button>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step={0.1}
                        value={cue.start}
                        onChange={(e) =>
                          setSubtitles((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, start: Number(e.target.value) } : c
                            )
                          )
                        }
                        className="w-12 px-1 py-0.5 rounded bg-[#090C15] text-[10px] text-zinc-200 tabular-nums"
                        aria-label="Cue start"
                      />
                      <input
                        type="number"
                        step={0.1}
                        value={cue.end}
                        onChange={(e) =>
                          setSubtitles((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, end: Number(e.target.value) } : c
                            )
                          )
                        }
                        className="w-12 px-1 py-0.5 rounded bg-[#090C15] text-[10px] text-zinc-200 tabular-nums"
                        aria-label="Cue end"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          pushHistory();
                          setSubtitles((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="text-zinc-500 hover:text-red-400 p-0.5"
                        aria-label="Delete cue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={cue.text}
                    onChange={(e) =>
                      setSubtitles((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, text: e.target.value } : c))
                      )
                    }
                    placeholder="Subtitle dialogue..."
                    className="w-full px-2 py-1 rounded bg-[#090C15] border border-white/[0.06] text-xs text-white focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500 py-2">
              No subtitle cues yet. Add one above or paste SRT below.
            </p>
          )}

          {/* Collapsed-by-default Dropdown: Paste & Parse SRT / Script */}
          <CollapsibleDropdown
            icon={<Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />}
            title="Paste & Parse SRT / Script"
            summary={`${subtitles.length} cues`}
          >
            <textarea
              rows={3}
              value={rawSubsText}
              onChange={(e) => setRawSubsText(e.target.value)}
              placeholder={'00:00 - 00:03 Samay ka pahiya ghooma hai.\n00:03 - 00:06 Ab sab badlega.'}
              className="w-full p-2.5 rounded-lg bg-[#090C15] border border-white/[0.1] text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
            <button
              type="button"
              onClick={handleParseSubtitles}
              className="w-full h-9 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090C15] text-xs font-bold"
            >
              Parse &amp; Replace Cues
            </button>
          </CollapsibleDropdown>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden flex flex-col bg-[#090C15] text-white">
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

      {/* Top Header Bar (h-13) */}
      <header className="h-[52px] px-3 border-b border-white/10 bg-[#0D111C] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 shrink-0"
            aria-label="Back to Studio"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {editingTitle ? (
                <input
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingTitle(false);
                  }}
                  className="min-w-0 flex-1 bg-[#090C15] border border-[#F59E0B] rounded px-1.5 py-0.5 text-xs sm:text-sm font-bold text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  className="text-xs sm:text-sm font-bold text-white truncate hover:text-[#FBBF24] text-left"
                  title="Click to rename episode"
                >
                  {title || 'Untitled Episode'}
                </button>
              )}
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-[#2563EB]/25 text-blue-200 text-[10px] font-bold shrink-0">
                Motion
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 tabular-nums truncate">
              {slides.length} clips · {formatClock(totalDuration)}
              {episodeNumber ? ` · EP ${episodeNumber}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {statusToast && (
            <span
              className={`hidden md:inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                statusToast.kind === 'err'
                  ? 'bg-red-500/20 text-red-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {statusToast.msg}
            </span>
          )}
          <button
            type="button"
            disabled={savingDraft || publishing || uploadingClips || uploadingAudio}
            onClick={() => submitEpisode(false)}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 text-[11px] font-semibold text-zinc-100 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{savingDraft ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            disabled={publishing || savingDraft || uploadingClips || uploadingAudio}
            onClick={() => submitEpisode(true)}
            className="h-8 px-3.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-50 text-[#090C15] text-xs font-bold whitespace-nowrap"
          >
            {publishing ? 'Publishing...' : 'Publish'}
          </button>
        </div>
      </header>

      {/* Main Upper Workspace: Mobile stack / Desktop 60-40 split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: 16:9 Live Preview Canvas + 36px Slim Transport Bar */}
        <div className="lg:w-[60%] flex flex-col min-h-0 shrink-0 lg:shrink bg-[#090C15]">
          <div className="flex-1 min-h-0 flex items-center justify-center p-2.5 sm:p-4">
            <div className="relative w-full max-h-full aspect-video bg-black rounded-lg overflow-hidden border border-white/10 shadow-2xl">
              {activePreviewSegment ? (
                imgErrorUrl === activePreviewUrl ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#0F1422] gap-2">
                    <p className="text-xs font-semibold text-amber-300">
                      Panel failed to load (Clip {activePreviewSegment.index + 1})
                    </p>
                    <p className="text-[10px] text-zinc-400 break-all max-w-sm font-mono">
                      {activePreviewUrl || '(empty URL)'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setImgErrorUrl(null);
                        setImgRetryNonce((n) => n + 1);
                      }}
                      className="h-7 px-3 rounded-lg bg-[#F59E0B] text-[#090C15] text-[11px] font-bold"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <img
                    key={`${activePreviewUrl}-${imgRetryNonce}`}
                    src={activePreviewUrl}
                    alt={`Clip ${activePreviewSegment.index + 1}`}
                    referrerPolicy="no-referrer"
                    onClick={togglePlay}
                    onError={() => {
                      console.error('[MotionEditor img error]', activePreviewUrl);
                      setImgErrorUrl(activePreviewUrl);
                    }}
                    className="w-full h-full object-cover cursor-pointer will-change-transform"
                    style={{
                      transform: getMotionTransform(activePreviewSegment.motion, slideProgress),
                    }}
                  />
                )
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-zinc-500 gap-1.5">
                  <ImagePlus className="w-7 h-7" />
                  <span className="text-[11px]">Upload panels in Clips tab</span>
                </div>
              )}

              {/* Subtle centered translucent Play icon when paused */}
              {!isPlaying && activePreviewSegment && imgErrorUrl !== activePreviewUrl && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="Play preview"
                  className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/20"
                >
                  <span className="inline-flex w-12 h-12 sm:w-14 sm:h-14 items-center justify-center rounded-full bg-black/55 border border-white/20 text-white backdrop-blur-sm">
                    <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
                  </span>
                </button>
              )}

              {/* Corner Watermark Blur Overlay */}
              {cornerBlur && (
                <div
                  className="pointer-events-none absolute top-2 left-2 w-20 h-8 sm:w-24 sm:h-9 rounded backdrop-blur-lg bg-black/25"
                  aria-hidden="true"
                />
              )}

              {/* Bottom-Center Subtitles */}
              {activeSubtitle && (
                <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
                  <p
                    className="max-w-[90%] text-center text-xs sm:text-base font-bold text-white leading-snug"
                    style={{
                      textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(220,38,38,0.65)',
                    }}
                  >
                    {activeSubtitle.text}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 36px Slim Transport Bar */}
          <div className="h-9 px-3 bg-[#0E1320] border-y border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-medium text-zinc-300 tabular-nums whitespace-nowrap">
              {formatClock(currentTime)} / {formatClock(totalDuration)}
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => seekTo(currentTime - 1)}
                className="inline-flex items-center gap-0.5 h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-200 tabular-nums"
              >
                <RotateCcw className="w-3 h-3" />
                <span>-1s</span>
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090C15]"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => seekTo(currentTime + 1)}
                className="inline-flex items-center gap-0.5 h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-200 tabular-nums"
              >
                <span>+1s</span>
                <RotateCw className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={past.length === 0}
                onClick={handleUndo}
                aria-label="Undo"
                className="inline-flex items-center justify-center w-7 h-6 rounded bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-30 text-zinc-200"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={handleRedo}
                aria-label="Redo"
                className="inline-flex items-center justify-center w-7 h-6 rounded bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-30 text-zinc-200"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setInspectorCollapsed((c) => !c)}
                aria-label={inspectorCollapsed ? 'Expand inspector' : 'Collapse inspector'}
                className="lg:hidden inline-flex items-center justify-center w-7 h-6 rounded bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200"
              >
                {inspectorCollapsed ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right (Desktop) / Middle (Mobile): Inspector + 3-Tab Bar */}
        <div
          className={`flex flex-col lg:w-[40%] lg:border-l lg:border-white/10 min-h-0 overflow-hidden ${
            inspectorCollapsed ? 'hidden lg:flex' : 'flex-1'
          }`}
        >
          {/* Desktop puts 3-Tab bar at top of right column */}
          <div className="hidden lg:block">{tabBar}</div>
          {inspectorContent}
        </div>
      </div>

      {/* Mobile Fixed 3-Tab Bar above timeline */}
      <div className="lg:hidden shrink-0">{tabBar}</div>

      {/* Bottom Synchronized 3-Track Interactive Timeline */}
      <div className="h-40 lg:h-44 shrink-0 border-t border-white/10 bg-[#0D111C] flex flex-col overflow-hidden">
        {/* Timeline Sub-Header */}
        <div className="h-8 px-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
            {formatClock(currentTime)} / {formatClock(totalDuration)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.max(24, z - 8))}
              aria-label="Zoom out timeline"
              className="inline-flex items-center justify-center w-6 h-6 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-semibold text-zinc-300 tabular-nums w-12 text-center">
              {pxPerSec}px/s
            </span>
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.min(120, z + 8))}
              aria-label="Zoom in timeline"
              className="inline-flex items-center justify-center w-6 h-6 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPxPerSec(44)}
              aria-label="Reset zoom"
              className="hidden sm:inline-flex items-center justify-center w-6 h-6 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400"
            >
              <Minus className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Scrollable Track Area */}
        <div
          ref={timelineScrollRef}
          className="flex-1 overflow-x-auto overflow-y-hidden no-scrollbar px-3 py-1.5"
        >
          <div className="relative h-full flex flex-col gap-1.5" style={{ width: timelineWidth }}>
            {/* Playhead Needle */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-white z-30"
              style={{ left: currentTime * pxPerSec }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] rounded-full bg-white shadow" />
            </div>

            {/* Interactive Time Ruler */}
            <div
              ref={rulerRef}
              onPointerDown={(e) => {
                scrubbingRef.current = true;
                scrubFromClientX(e.clientX);
              }}
              className="relative h-4 border-b border-white/[0.08] cursor-ew-resize select-none shrink-0"
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 flex flex-col justify-end"
                  style={{ left: t * pxPerSec }}
                >
                  <span className="text-[9px] text-zinc-500 tabular-nums leading-none pl-1">
                    {formatClock(t)}
                  </span>
                </div>
              ))}
            </div>

            {/* Track 1: Clips */}
            <div className="relative h-12 shrink-0 flex items-center">
              {segments.length === 0 ? (
                <span className="text-[10px] text-zinc-600">Clips track — upload images</span>
              ) : (
                segments.map((seg) => {
                  const selected = selectedSlideIdx === seg.index;
                  return (
                    <button
                      key={seg.index}
                      type="button"
                      onClick={() => {
                        setSelectedSlideIdx(seg.index);
                        seekTo(seg.start);
                        setActiveTab('clips');
                      }}
                      style={{
                        left: seg.start * pxPerSec,
                        width: Math.max(24, seg.duration * pxPerSec - 2),
                      }}
                      className={`absolute top-0 bottom-0 rounded-md overflow-hidden border transition-all ${
                        selected
                          ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/70 z-10'
                          : 'border-white/15 hover:border-white/40'
                      }`}
                    >
                      <img
                        src={normalizeSlideImageUrl(seg)}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/75 text-[9px] font-bold text-white tabular-nums">
                        {seg.duration.toFixed(1)}s
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Track 2: Audio */}
            <div className="relative h-6 shrink-0 rounded bg-white/[0.03] overflow-hidden">
              {audioUrl ? (
                <div
                  onClick={() => setActiveTab('audio')}
                  style={{ width: Math.max(40, (audioDuration || totalDuration) * pxPerSec) }}
                  className="h-full rounded bg-teal-900/60 border border-teal-500/40 px-2 flex items-center text-[10px] font-medium text-teal-200 truncate cursor-pointer"
                >
                  {audioFileName || 'Voiceover MP3'}
                </div>
              ) : (
                <span className="text-[10px] text-zinc-600 px-2 leading-6">Audio track</span>
              )}
            </div>

            {/* Track 3: Subtitles */}
            <div className="relative h-6 shrink-0 rounded bg-white/[0.03] overflow-hidden">
              {subtitles.length === 0 ? (
                <span className="text-[10px] text-zinc-600 px-2 leading-6">Subtitles track</span>
              ) : (
                subtitles.map((cue, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      seekTo(cue.start);
                      setActiveTab('subs');
                    }}
                    style={{
                      left: cue.start * pxPerSec,
                      width: Math.max(24, (cue.end - cue.start) * pxPerSec),
                    }}
                    className="absolute top-0.5 bottom-0.5 rounded bg-amber-900/50 border border-amber-500/40 px-1.5 text-left text-[9px] font-medium text-amber-100 truncate hover:bg-amber-800/60"
                    title={cue.text}
                  >
                    {cue.text}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
