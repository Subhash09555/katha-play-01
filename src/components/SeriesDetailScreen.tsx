import React, { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Eye,
  Lock,
  Pencil,
  Play,
  Share2,
  Star,
  Unlock,
} from 'lucide-react';
import type { AdConfig, Episode, Series, UserState } from '../types';
import { isEpisodeUnlocked } from '../services/api.js';
import { formatCompactViews, formatEpisodeCount, formatSmartDuration } from '../utils/formatters';
import { AdSlot } from './AdSlot';
import { EditEpisodeModal } from './EditEpisodeModal';
import { EditSeriesModal } from './EditSeriesModal';
import { PosterImage } from './PosterImage';

interface SeriesDetailScreenProps {
  series: Series;
  userState: UserState;
  adConfig: AdConfig | null;
  onBack: () => void;
  onToggleSave: (seriesId: string) => void;
  onSelectEpisode: (episode: Episode) => void;
  onUnlockFullSeries: (series: Series) => void;
  onSeriesUpdated?: (updatedList: Series[]) => void;
}

export const SeriesDetailScreen: React.FC<SeriesDetailScreenProps> = ({
  series,
  userState,
  adConfig,
  onBack,
  onToggleSave,
  onSelectEpisode,
  onSeriesUpdated,
}) => {
  const [editOpen, setEditOpen] = useState(false);
  const [editingEpisode, setEditingEpisode] = useState<Episode | null>(null);
  const [shareToast, setShareToast] = useState(false);
  const isStaff = userState.role === 'admin' || userState.role === 'editor';

  const handleShareSeries = async () => {
    const baseUrl = String(import.meta.env.VITE_SHARE_BASE_URL || window.location.origin).replace(
      /\/+$/,
      ''
    );
    const shareUrl = `${baseUrl}/s/${encodeURIComponent(series.slug || series.id)}`;
    const shareText = `Watch ${series.title} on KathaPlay!\n${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: series.title,
          text: shareText,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User cancelled share sheet or unsupported — ignore
      return;
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setShareToast(true);
      window.setTimeout(() => setShareToast(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };
  const isSaved = userState.savedSeries.includes(series.id);
  const hasFullAccess =
    userState.isVip || userState.unlockedSeries.includes(series.id);

  return (
    <div className="space-y-8 pb-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 min-h-[40px] px-3 -ml-3 rounded-lg text-sm font-medium text-zinc-300 hover:text-white hover:bg-[#16161E] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Browse</span>
      </button>

      {/* Series Header Info */}
      <section className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 sm:gap-8 items-start">
        <div className="w-full max-w-[220px] md:max-w-none mx-auto md:mx-0 aspect-[3/4] rounded-2xl overflow-hidden bg-[#16161E] border border-white/[0.08]">
          <PosterImage
            src={series.thumbnail}
            alt={series.title}
            title={series.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span>{series.language}</span>
            <span aria-hidden="true">·</span>
            <span>{series.releaseYear}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-zinc-200 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              {series.rating}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatEpisodeCount(series.episodes.length)}</span>
            {Number(series.totalViews || 0) >= 1000 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-zinc-200 tabular-nums">
                  <Eye className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {formatCompactViews(series.totalViews)} views
                </span>
              </>
            )}
          </div>

          <div>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight">
              {series.title}
            </h1>
            <p className="text-sm text-[#F59E0B] mt-1 font-medium">
              {series.hindiTagline}
            </p>
          </div>

          <p className="text-xs text-zinc-400 font-medium">
            {series.genres.join(' · ')}
          </p>

          <p className="text-sm sm:text-[15px] text-zinc-300 leading-relaxed max-w-2xl">
            {series.description}
          </p>

          <p className="text-xs text-zinc-400">
            Created by <span className="text-zinc-200 font-medium">{series.creator}</span>
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {series.episodes[0] && (
              <button
                type="button"
                onClick={() => onSelectEpisode(series.episodes[0])}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Episode 1</span>
              </button>
            )}

            {hasFullAccess && (
              <span className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>{userState.isVip ? 'Unlocked via VIP' : 'Series Pass Active'}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => onToggleSave(series.id)}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isSaved
                  ? 'bg-white/10 border-white/25 text-white'
                  : 'bg-[#16161E] border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`} />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareSeries}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#16161E] border border-white/[0.08] text-zinc-300 hover:text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4" />
              <span>{shareToast ? 'Link copied!' : 'Share'}</span>
            </button>

            {isStaff && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#16161E] hover:bg-[#1F1F29] border border-[#F59E0B]/40 text-[#FBBF24] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit Series</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Episode List */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white tabular-nums">
            Episodes ({series.episodes.length})
          </h2>
        </div>

        {series.episodes.length === 0 ? (
          <div className="rounded-xl bg-[#16161E] border border-white/[0.06] p-8 text-center text-sm text-zinc-400">
            No episodes added yet. Add episodes from the Admin tab.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#16161E] border border-white/[0.06] overflow-hidden">
            {series.episodes.map((episode) => {
              const unlocked = isEpisodeUnlocked(userState, series.id, episode);
              const isFree = episode.accessType === 'free';
              const watched = userState.watchHistory?.[episode.id];

              return (
                <button
                  key={episode.id}
                  type="button"
                  onClick={() => onSelectEpisode(episode)}
                  className="w-full text-left flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 hover:bg-[#1F1F29] transition-colors focus:outline-none focus-visible:bg-[#1F1F29]"
                >
                  <div className="relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-xl bg-[#0B0B0F] border border-white/[0.08] flex items-center justify-center">
                    {unlocked ? (
                      <Play className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
                    ) : (
                      <Lock className="w-4 h-4 text-zinc-500" />
                    )}
                    <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded bg-[#262632] text-[10px] font-bold text-zinc-200 tabular-nums">
                      {episode.episodeNumber}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        Ep {episode.episodeNumber}. {episode.title}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 line-clamp-1">
                      {episode.synopsis}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums">
                      <span>{formatSmartDuration(episode.durationSeconds, episode.duration)}</span>
                      <span aria-hidden="true">·</span>
                      <span>HD</span>
                      {watched && watched.progressPercent > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#F59E0B] font-medium">
                            {watched.progressPercent}% watched
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {isFree ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold tracking-wide">
                        FREE
                      </span>
                    ) : episode.unlockedViaAd ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold tracking-wide whitespace-nowrap">
                        <Unlock className="w-3 h-3" />
                        <span>Unlocked via Ad</span>
                      </span>
                    ) : unlocked ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#FBBF24] text-[10px] font-bold tracking-wide">
                        <Unlock className="w-3 h-3" />
                        <span>OPEN</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#FBBF24] text-[10px] font-bold tracking-wide whitespace-nowrap">
                        <Lock className="w-3 h-3" />
                        <span>Free · Watch Ad</span>
                      </span>
                    )}

                    {isStaff && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingEpisode(episode);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingEpisode(episode);
                          }
                        }}
                        aria-label={`Edit Episode ${episode.episodeNumber}`}
                        title="Edit Episode"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-[#F59E0B]/20 text-zinc-300 hover:text-[#FBBF24] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Native Ad Slot below Episode List (hidden for VIP / Series Pass owners) */}
      <AdSlot
        type="homeNative"
        adConfig={adConfig}
        isVip={userState.isVip}
        ownsSeriesPass={userState.unlockedSeries.includes(series.id)}
      />

      {isStaff && (
        <>
          <EditSeriesModal
            isOpen={editOpen}
            series={series}
            onClose={() => setEditOpen(false)}
            onSaved={(updatedList) => onSeriesUpdated?.(updatedList)}
          />
          <EditEpisodeModal
            isOpen={Boolean(editingEpisode)}
            episode={editingEpisode}
            onClose={() => setEditingEpisode(null)}
            onSaved={(updatedList) => onSeriesUpdated?.(updatedList)}
          />
        </>
      )}
    </div>
  );
};
