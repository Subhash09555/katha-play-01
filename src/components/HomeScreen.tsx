import React, { useMemo, useState } from 'react';
import { Crown, Info, Play, Star } from 'lucide-react';
import type { AdConfig, Episode, Series, UserState } from '../types';
import { AdSlot } from './AdSlot';
import { PosterImage } from './PosterImage';

interface HomeScreenProps {
  seriesList: Series[];
  userState: UserState;
  adConfig: AdConfig | null;
  onOpenSeries: (seriesId: string) => void;
  onWatchEpisode: (series: Series, episode: Episode) => void;
  onOpenVip: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  seriesList,
  userState,
  adConfig,
  onOpenSeries,
  onWatchEpisode,
  onOpenVip,
}) => {
  const [selectedGenre, setSelectedGenre] = useState<string>('All');

  const featuredSeries = useMemo(
    () => seriesList.find((s) => s.isFeatured) || seriesList[0],
    [seriesList]
  );

  const genres = useMemo(() => {
    const set = new Set<string>(['All']);
    seriesList.forEach((s) => s.genres.forEach((g) => set.add(g)));
    return Array.from(set).slice(0, 6);
  }, [seriesList]);

  const filteredSeries = useMemo(() => {
    if (selectedGenre === 'All') return seriesList;
    return seriesList.filter((s) => s.genres.includes(selectedGenre));
  }, [seriesList, selectedGenre]);

  const continueWatchingItems = useMemo(() => {
    const entries = Object.values(userState.watchHistory || {});
    return entries
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((entry) => {
        const series = seriesList.find((s) => s.id === entry.seriesId);
        if (!series) return null;
        const episode = series.episodes.find((ep) => ep.id === entry.episodeId);
        if (!episode) return null;
        return { series, episode, progress: entry };
      })
      .filter(Boolean) as {
      series: Series;
      episode: Episode;
      progress: UserState['watchHistory'][string];
    }[];
  }, [seriesList, userState.watchHistory]);

  return (
    <div className="space-y-9 sm:space-y-11 pb-8">
      {/* Featured Hero Banner */}
      {featuredSeries && (
        <section className="relative w-full overflow-hidden rounded-2xl bg-[#16161E] border border-white/[0.06]">
          <div className="relative min-h-[360px] sm:min-h-[420px] lg:min-h-[460px] flex items-end">
            <PosterImage
              src={featuredSeries.bannerImage || featuredSeries.thumbnail}
              alt={featuredSeries.title}
              title={featuredSeries.title}
              className="absolute inset-0 w-full h-full object-cover object-center sm:object-right"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F] via-[#0B0B0F]/65 to-[#0B0B0F]/15"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B0B0F]/95 via-[#0B0B0F]/55 to-transparent"
              aria-hidden="true"
            />

            <div className="relative z-10 w-full max-w-xl p-5 sm:p-8 lg:p-10 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
                <span className="text-[#F59E0B] font-semibold">Featured Original</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span>{featuredSeries.genres.slice(0, 2).join(' / ')}</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  {featuredSeries.rating}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.1] [text-wrap:balance]">
                {featuredSeries.title}
              </h1>

              <p className="text-sm sm:text-[15px] text-zinc-300 leading-relaxed line-clamp-3 max-w-lg">
                {featuredSeries.description}
              </p>

              <div className="text-xs text-zinc-400 tabular-nums">
                <span>{featuredSeries.episodes.length} Episodes</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>{featuredSeries.language || 'Hindi'}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const ep = featuredSeries.episodes[0];
                    if (ep) onWatchEpisode(featuredSeries, ep);
                    else onOpenSeries(featuredSeries.id);
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSeries(featuredSeries.id)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-sm text-white text-sm font-semibold border border-white/15 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Info className="w-4 h-4" />
                  <span>Series Details</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Continue Watching Row */}
      {continueWatchingItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Continue Watching
            </h2>
            <span className="text-xs text-zinc-400 tabular-nums">
              {continueWatchingItems.length} in progress
            </span>
          </div>

          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
            {continueWatchingItems.map(({ series, episode, progress }) => (
              <button
                key={episode.id}
                type="button"
                onClick={() => onWatchEpisode(series, episode)}
                className="group shrink-0 w-[260px] sm:w-[290px] text-left rounded-xl overflow-hidden bg-[#16161E] border border-white/[0.06] hover:border-[#F59E0B]/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-[#1F1F29]">
                  <PosterImage
                    src={series.bannerImage || series.thumbnail}
                    alt={`${series.title} Episode ${episode.episodeNumber}`}
                    title={series.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F]/85 via-transparent to-transparent" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#0B0B0F]/75 border border-white/20 text-white group-hover:bg-[#F59E0B] group-hover:text-[#0B0B0F] group-hover:border-[#F59E0B] transition-colors">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </span>
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/15">
                    <div
                      className="h-full bg-[#F59E0B]"
                      style={{ width: `${progress.progressPercent}%` }}
                    />
                  </div>
                </div>
                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-400 tabular-nums">
                    <span>Episode {episode.episodeNumber}</span>
                    <span>{progress.progressPercent}% watched</span>
                  </div>
                  <h3 className="text-sm font-semibold text-white truncate">
                    {series.title}
                  </h3>
                  <p className="text-xs text-zinc-400 truncate">{episode.title}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Home Native Ad Slot (hidden automatically for VIP users) */}
      <AdSlot type="homeNative" adConfig={adConfig} isVip={userState.isVip} />

      {/* Series Catalogue Grid */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Original Series
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
              Bite-sized Hindi manhwa dramas built for vertical & mobile bingeing.
            </p>
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
            role="tablist"
            aria-label="Filter series by genre"
          >
            {genres.map((genre) => {
              const active = selectedGenre === genre;
              return (
                <button
                  key={genre}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedGenre(genre)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#F59E0B] text-[#0B0B0F]'
                      : 'bg-[#16161E] text-zinc-300 hover:bg-[#1F1F29] border border-white/[0.06]'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-5">
          {filteredSeries.map((series) => {
            const isSeriesUnlocked =
              userState.isVip || userState.unlockedSeries.includes(series.id);

            return (
              <button
                key={series.id}
                type="button"
                onClick={() => onOpenSeries(series.id)}
                className="group text-left flex flex-col rounded-xl overflow-hidden bg-[#16161E] border border-white/[0.06] hover:border-[#F59E0B]/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#1F1F29]">
                  <PosterImage
                    src={series.thumbnail}
                    alt={series.title}
                    title={series.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#16161E] via-[#16161E]/40 to-transparent" />
                  {isSeriesUnlocked && (
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B0B0F] text-[10px] font-bold tracking-wide">
                        UNLOCKED
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3 sm:p-3.5 space-y-1 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h3 className="font-display text-sm sm:text-[15px] font-semibold text-white leading-snug line-clamp-2 group-hover:text-[#FBBF24] transition-colors">
                      {series.title}
                    </h3>
                    <p className="text-xs text-zinc-400 truncate">
                      {series.genres.slice(0, 2).join(' · ')}
                    </p>
                  </div>
                  <div className="pt-2 flex items-center justify-between text-[11px] text-zinc-400 tabular-nums border-t border-white/[0.05] mt-2">
                    <span>{series.episodes.length} Episodes</span>
                    <span>{series.language || 'Hindi'}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact VIP Upgrade Strip (only for free users) */}
      {!userState.isVip && (
        <section className="rounded-2xl bg-[#16161E] border border-[#F59E0B]/25 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#F59E0B] text-xs font-semibold">
              <Crown className="w-4 h-4 fill-current" />
              <span>KathaPlay VIP</span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              Stream every Hindi manhwa original ad-free in HD
            </h3>
            <p className="text-xs sm:text-sm text-zinc-400">
              Skip daily unlock limits with instant access to the full catalogue.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVip}
            className="min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold transition-colors whitespace-nowrap shrink-0"
          >
            Explore VIP
          </button>
        </section>
      )}
    </div>
  );
};
