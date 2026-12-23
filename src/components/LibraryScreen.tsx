import React from 'react';
import { Bookmark, CheckCircle2, Play, Unlock } from 'lucide-react';
import type { Episode, Series, UserState } from '../types';
import { PosterImage } from './PosterImage';

interface LibraryScreenProps {
  seriesList: Series[];
  userState: UserState;
  onOpenSeries: (seriesId: string) => void;
  onWatchEpisode: (series: Series, episode: Episode) => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  seriesList,
  userState,
  onOpenSeries,
  onWatchEpisode,
}) => {
  const savedSeries = seriesList.filter((s) => userState.savedSeries.includes(s.id));
  const unlockedSeries = seriesList.filter(
    (s) => userState.isVip || userState.unlockedSeries.includes(s.id)
  );
  const historyItems = Object.values(userState.watchHistory || {})
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map((entry) => {
      const series = seriesList.find((s) => s.id === entry.seriesId);
      const episode = series?.episodes.find((ep) => ep.id === entry.episodeId);
      return series && episode ? { series, episode, progress: entry } : null;
    })
    .filter(Boolean) as {
    series: Series;
    episode: Episode;
    progress: UserState['watchHistory'][string];
  }[];

  return (
    <div className="space-y-9 pb-10">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          My Library
        </h1>
        <p className="text-sm text-zinc-400">
          Your saved shows, unlocked series passes, and watch history.
        </p>
      </div>

      {/* Watch History */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-white">Recently Watched</h2>
        {historyItems.length === 0 ? (
          <div className="rounded-xl bg-[#16161E] border border-white/[0.06] p-6 text-sm text-zinc-400">
            Episodes you start watching will appear here with saved timestamps.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {historyItems.map(({ series, episode, progress }) => (
              <button
                key={episode.id}
                type="button"
                onClick={() => onWatchEpisode(series, episode)}
                className="group flex items-center gap-3.5 p-3 rounded-xl bg-[#16161E] border border-white/[0.06] hover:border-[#F59E0B]/40 text-left transition-colors"
              >
                <div className="relative w-16 aspect-[3/4] shrink-0 rounded-lg overflow-hidden bg-[#1F1F29]">
                  <PosterImage
                    src={series.thumbnail}
                    alt={series.title}
                    title={series.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20">
                    <Play className="w-4 h-4 text-white fill-current" />
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h3 className="text-sm font-semibold text-white truncate">
                    {series.title}
                  </h3>
                  <p className="text-xs text-zinc-400 truncate">
                    Ep {episode.episodeNumber} · {episode.title}
                  </p>
                  <div className="space-y-1">
                    <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#F59E0B]"
                        style={{ width: `${progress.progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {progress.progressPercent}% completed
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Unlocked Access */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Unlock className="w-4 h-4 text-[#F59E0B]" />
            <span>Unlocked Series</span>
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">
            {unlockedSeries.length} full access · {userState.unlockedEpisodes.length} single episodes
          </span>
        </div>

        {unlockedSeries.length === 0 ? (
          <div className="rounded-xl bg-[#16161E] border border-white/[0.06] p-6 text-sm text-zinc-400">
            No Series Passes or VIP access active yet. Unlock episodes with daily free ads, a ₹29 Series Pass, or VIP.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5">
            {unlockedSeries.map((series) => (
              <button
                key={series.id}
                type="button"
                onClick={() => onOpenSeries(series.id)}
                className="group text-left rounded-xl overflow-hidden bg-[#16161E] border border-[#F59E0B]/25 hover:border-[#F59E0B]/60 transition-colors"
              >
                <div className="relative aspect-[3/4] overflow-hidden bg-[#1F1F29]">
                  <PosterImage
                    src={series.thumbnail}
                    alt={series.title}
                    title={series.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B0B0F] text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{userState.isVip ? 'VIP' : 'OWNED'}</span>
                  </span>
                </div>
                <div className="p-3">
                  <h3 className="text-sm font-semibold text-white truncate">{series.title}</h3>
                  <p className="text-xs text-zinc-400 tabular-nums">
                    All {series.episodes.length} episodes
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Saved Watchlist */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-[#F59E0B]" />
          <span>Saved Watchlist</span>
        </h2>

        {savedSeries.length === 0 ? (
          <div className="rounded-xl bg-[#16161E] border border-white/[0.06] p-6 text-sm text-zinc-400">
            Tap Save on any series page to keep it in your watchlist.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5">
            {savedSeries.map((series) => (
              <button
                key={series.id}
                type="button"
                onClick={() => onOpenSeries(series.id)}
                className="group text-left rounded-xl overflow-hidden bg-[#16161E] border border-white/[0.06] hover:border-white/25 transition-colors"
              >
                <div className="aspect-[3/4] overflow-hidden bg-[#1F1F29]">
                  <PosterImage
                    src={series.thumbnail}
                    alt={series.title}
                    title={series.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3">
                  <h3 className="text-sm font-semibold text-white truncate">{series.title}</h3>
                  <p className="text-xs text-zinc-400 truncate">
                    {series.genres.slice(0, 2).join(' · ')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
