import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Maximize2,
  Pause,
  Play,
  SkipForward,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AdConfig, Episode, MotionData, Series, UserState } from '../types';
import { getEpisodePlaybackUrl, isEpisodeUnlocked, recordEpisodeView } from '../services/api.js';
import { formatSmartDuration } from '../utils/formatters';
import { AdSlot } from './AdSlot';
import { EpisodeComments } from './EpisodeComments';
import { MotionPlayer } from './MotionPlayer';
import { YouTubeOttPlayer } from './YouTubeOttPlayer';

interface VideoPlayerScreenProps {
  series: Series;
  episode: Episode;
  userState: UserState;
  adConfig: AdConfig | null;
  onBack: () => void;
  onSelectEpisode: (episode: Episode) => void;
  onSaveProgress: (
    seriesId: string,
    episode: Episode,
    currentTime: number,
    duration: number,
    force?: boolean
  ) => void;
  onOpenAuth?: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const VideoPlayerScreen: React.FC<VideoPlayerScreenProps> = ({
  series,
  episode,
  userState,
  adConfig,
  onBack,
  onSelectEpisode,
  onSaveProgress,
  onOpenAuth,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastSavedRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(episode.durationSeconds || 240);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [resolvedSource, setResolvedSource] = useState<{
    type: 'youtube' | 'r2' | 'motion';
    videoId?: string;
    streamUrl?: string;
    motionData?: MotionData;
  } | null>(null);
  const [loadingPlayback, setLoadingPlayback] = useState(true);

  const currentIdx = series.episodes.findIndex((e) => e.id === episode.id);
  const nextEpisode = currentIdx >= 0 ? series.episodes[currentIdx + 1] : null;
  const savedProgress = userState.watchHistory?.[episode.id];

  // Capture initial resume time ONCE per episode so progress saves never feed back into the player
  const capturedInitialTimeRef = useRef<{ episodeId: string; time: number }>({
    episodeId: episode.id,
    time: savedProgress?.currentTime || 0,
  });
  if (capturedInitialTimeRef.current.episodeId !== episode.id) {
    capturedInitialTimeRef.current = {
      episodeId: episode.id,
      time: savedProgress?.currentTime || 0,
    };
  }
  const initialResumeTime = capturedInitialTimeRef.current.time;

  const handleSaveProgressStable = useCallback(
    (t: number, d: number, force?: boolean) => {
      onSaveProgress(series.id, episode, t, d, force);
    },
    [onSaveProgress, series.id, episode]
  );

  const handleEpisodeEndedStable = useCallback(() => {
    const totalDur = episode.durationSeconds || duration || 240;
    onSaveProgress(series.id, episode, totalDur, totalDur, true);
  }, [onSaveProgress, series.id, episode, duration]);

  // Fetch protected playback payload (YouTube videoId or 15-min R2 presigned GET URL)
  useEffect(() => {
    let active = true;
    setLoadingPlayback(true);
    setPlaybackError(null);
    setVideoError(false);
    setResolvedSource(null);

    getEpisodePlaybackUrl(episode.id)
      .then((res) => {
        if (!active) return;
        setResolvedSource({
          type: res.type,
          videoId: res.videoId,
          streamUrl: res.streamUrl,
          motionData: res.motionData,
        });
      })
      .catch((err) => {
        if (!active) return;
        // Fallback for free YouTube episodes if the videoId is already present in metadata
        if (episode.accessType === 'free' && episode.videoSource === 'youtube' && episode.youtubeId) {
          setResolvedSource({ type: 'youtube', videoId: episode.youtubeId });
        } else {
          setPlaybackError(err instanceof Error ? err.message : 'Unable to authorize video playback.');
        }
      })
      .finally(() => {
        if (active) setLoadingPlayback(false);
      });

    return () => {
      active = false;
    };
  }, [episode.id, episode.accessType, episode.videoSource, episode.youtubeId]);

  // Record a deduplicated view ping (30-min server-side TTL) when an episode opens
  useEffect(() => {
    recordEpisodeView(episode.id);
  }, [episode.id]);

  // Reset player state when switching episodes
  useEffect(() => {
    setVideoError(false);
    setIsPlaying(false);
    lastSavedRef.current = 0;
  }, [episode.id]);

  // Restore saved timestamp when R2 video metadata loads
  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (Number.isFinite(vid.duration) && vid.duration > 0) {
      setDuration(vid.duration);
      if (
        savedProgress?.currentTime &&
        savedProgress.currentTime > 2 &&
        savedProgress.currentTime < vid.duration - 4
      ) {
        vid.currentTime = savedProgress.currentTime;
        setCurrentTime(savedProgress.currentTime);
      }
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setCurrentTime(vid.currentTime);
    const total = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
    if (Math.abs(vid.currentTime - lastSavedRef.current) >= 4) {
      lastSavedRef.current = vid.currentTime;
      onSaveProgress(series.id, episode, vid.currentTime, total);
    }
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {
        // Autoplay restriction fallback
      });
    } else {
      vid.pause();
    }
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = !vid.muted;
    setIsMuted(vid.muted);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vid = videoRef.current;
    const nextTime = Number(e.target.value);
    if (!vid) return;
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
    onSaveProgress(series.id, episode, nextTime, duration);
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Top navigation strip (clean OTT header — no source branding) */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-3 -ml-3 rounded-lg text-sm font-medium text-zinc-300 hover:text-white hover:bg-[#16161E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="truncate max-w-[200px] sm:max-w-none">{series.title}</span>
        </button>

        <span className="text-xs font-medium text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
          Episode {episode.episodeNumber}
        </span>
      </div>

      {/* Hybrid Video Player Surface */}
      <div
        ref={containerRef}
        className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/[0.08] shadow-2xl"
      >
        {loadingPlayback ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-6 text-center bg-[#16161E]">
            <Loader2 className="w-7 h-7 text-[#F59E0B] animate-spin" />
            <p className="text-sm font-medium text-zinc-300">Loading...</p>
          </div>
        ) : playbackError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#16161E]">
            <p className="font-display text-base font-semibold text-white">
              Playback unavailable
            </p>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm">{playbackError}</p>
          </div>
        ) : (resolvedSource?.type || episode.videoSource) === 'motion' ? (
          <MotionPlayer
            key={episode.id}
            motionData={
              resolvedSource?.motionData ||
              episode.motionData || { audioUrl: '', cornerBlur: false, slides: [], subtitles: [] }
            }
            title={`${series.title} - Episode ${episode.episodeNumber}: ${episode.title}`}
            initialTime={savedProgress?.currentTime || 0}
            onProgress={(t, d) => onSaveProgress(series.id, episode, t, d)}
            onEnded={() => {
              const totalDur = episode.durationSeconds || 240;
              onSaveProgress(series.id, episode, totalDur, totalDur);
            }}
          />
        ) : (resolvedSource?.type || episode.videoSource) === 'youtube' ? (
          <YouTubeOttPlayer
            key={episode.id}
            videoId={resolvedSource?.videoId || episode.youtubeId}
            title={`${series.title} - Episode ${episode.episodeNumber}: ${episode.title}`}
            poster={episode.thumbnail || series.bannerImage || series.thumbnail}
            initialTime={initialResumeTime}
            fallbackDuration={episode.durationSeconds || 0}
            onProgress={handleSaveProgressStable}
            onEnded={handleEpisodeEndedStable}
          />
        ) : videoError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#16161E]">
            <p className="font-display text-base font-semibold text-white">
              Unable to load video
            </p>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm">
              Please try again in a moment or switch to another episode below.
            </p>
          </div>
        ) : (
          <div className="relative w-full h-full group">
            <video
              key={episode.id}
              ref={videoRef}
              src={resolvedSource?.streamUrl || episode.videoUrl}
              poster={series.bannerImage || series.thumbnail}
              playsInline
              preload="metadata"
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              onPlay={() => setIsPlaying(true)}
              onPause={() => {
                setIsPlaying(false);
                const vid = videoRef.current;
                if (vid) {
                  onSaveProgress(series.id, episode, vid.currentTime, duration);
                }
              }}
              onEnded={() => {
                setIsPlaying(false);
                onSaveProgress(series.id, episode, duration, duration);
              }}
              onError={() => setVideoError(true)}
              onClick={togglePlay}
              className="w-full h-full object-contain bg-black cursor-pointer"
            />

            {/* Center Play overlay when paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="Play video"
                className="absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity"
              >
                <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B0B0F] shadow-xl hover:bg-[#FBBF24] transition-transform active:scale-95">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </span>
              </button>
            )}

            {/* Custom Controls Bar */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 sm:px-4 pt-8 pb-3 space-y-2">
              <div className="relative flex items-center">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.5}
                  value={currentTime}
                  onChange={handleSeek}
                  aria-label="Seek video"
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 accent-[#F59E0B]"
                  style={{
                    background: `linear-gradient(to right, #F59E0B ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 sm:gap-3">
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

                  <span className="text-xs text-zinc-200 tabular-nums whitespace-nowrap">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline text-[11px] text-amber-300 font-semibold px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/30">
                    HD
                  </span>
                  <button
                    type="button"
                    onClick={handleFullscreen}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10 transition-colors"
                    aria-label="Toggle Fullscreen"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Episode Metadata & Next Episode Action */}
      <section className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
            <span className="text-[#F59E0B] font-semibold">
              Episode {episode.episodeNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatSmartDuration(episode.durationSeconds, episode.duration)}</span>
            <span aria-hidden="true">·</span>
            <span>{episode.accessType === 'free' ? 'Free Access' : 'Unlocked'}</span>
            <span aria-hidden="true">·</span>
            <span>Progress auto-saved</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            {episode.title}
          </h1>
          <p className="text-sm text-zinc-300 leading-relaxed">{episode.synopsis}</p>
        </div>

        {nextEpisode && (
          <button
            type="button"
            onClick={() => onSelectEpisode(nextEpisode)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <span>Next Episode ({nextEpisode.episodeNumber})</span>
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        )}
      </section>

      {/* Below-Player 320x50 Banner Ad (strictly BELOW title/description; hidden for VIP/Pass owners) */}
      <AdSlot
        type="playerBanner"
        adConfig={adConfig}
        isVip={userState.isVip}
        ownsSeriesPass={userState.unlockedSeries.includes(series.id)}
      />

      {/* Episode Switcher Drawer */}
      <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] overflow-hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen((o) => !o)}
          className="w-full flex items-center justify-between px-4 sm:px-5 py-3.5 text-left hover:bg-[#1F1F29] transition-colors"
        >
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-white">
              Episode Switcher
            </h2>
            <p className="text-xs text-zinc-400 tabular-nums">
              {series.episodes.length} episodes in {series.title}
            </p>
          </div>
          {drawerOpen ? (
            <ChevronUp className="w-5 h-5 text-zinc-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-zinc-400" />
          )}
        </button>

        {drawerOpen && (
          <div className="p-3 sm:p-4 pt-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto border-t border-white/[0.06] pt-3">
            {series.episodes.map((ep) => {
              const isCurrent = ep.id === episode.id;
              const unlocked = isEpisodeUnlocked(userState, series.id, ep);

              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => onSelectEpisode(ep)}
                  className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                    isCurrent
                      ? 'bg-[#F59E0B]/15 border-[#F59E0B]/60 text-white'
                      : 'bg-[#0B0B0F]/70 border-white/[0.06] hover:border-white/20 text-zinc-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                      <span className={isCurrent ? 'text-[#F59E0B]' : 'text-zinc-400'}>
                        EP {ep.episodeNumber}
                      </span>
                      <span className="text-zinc-600" aria-hidden="true">·</span>
                      <span className="text-zinc-500">{formatSmartDuration(ep.durationSeconds, ep.duration)}</span>
                    </div>
                    <p className="text-xs font-medium truncate mt-0.5">{ep.title}</p>
                  </div>

                  <div className="shrink-0">
                    {isCurrent ? (
                      <span className="text-[10px] font-bold text-[#F59E0B]">PLAYING</span>
                    ) : ep.accessType === 'free' ? (
                      <span className="text-[10px] font-bold text-emerald-400">FREE</span>
                    ) : unlocked ? (
                      <Unlock className="w-3.5 h-3.5 text-[#F59E0B]" />
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#FBBF24] whitespace-nowrap">
                        <Lock className="w-3 h-3" />
                        <span>Watch Ad</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Episode Comments Section */}
      <EpisodeComments
        episodeId={episode.id}
        userState={userState}
        onOpenAuth={onOpenAuth}
      />
    </div>
  );
};
