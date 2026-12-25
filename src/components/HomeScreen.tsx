import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, Info, Play, Search, Star } from 'lucide-react';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Featured carousel slides (up to 5 featured/latest series)
  const heroSlides = useMemo(() => {
    const featured = seriesList.filter((s) => s.isFeatured);
    const others = seriesList.filter((s) => !s.isFeatured);
    return [...featured, ...others].slice(0, 5);
  }, [seriesList]);

  useEffect(() => {
    if (heroIndex >= heroSlides.length) setHeroIndex(0);
  }, [heroIndex, heroSlides.length]);

  // Auto-slide every 5s (pauses while user interacts)
  useEffect(() => {
    if (heroSlides.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((idx) => (idx + 1) % heroSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, carouselPaused]);

  const goHero = (delta: number) => {
    if (heroSlides.length <= 1) return;
    setHeroIndex((idx) => (idx + delta + heroSlides.length) % heroSlides.length);
  };

  const genres = useMemo(() => {
    const set = new Set<string>(['All']);
    seriesList.forEach((s) => s.genres.forEach((g) => set.add(g)));
    return Array.from(set).slice(0, 6);
  }, [seriesList]);

  const filteredSeries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seriesList.filter((s) => {
      const genreOk = selectedGenre === 'All' || s.genres.includes(selectedGenre);
      const searchOk =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.genres.some((g) => g.toLowerCase().includes(q));
      return genreOk && searchOk;
    });
  }, [seriesList, selectedGenre, searchQuery]);

  // Smart Continue Watching: if >= 95% watched and next episode exists, show "Up Next · Episode {n+1}"
  const continueWatchingItems = useMemo(() => {
    const entries = Object.values(userState.watchHistory || {});
    return entries
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((entry) => {
        const series = seriesList.find((s) => s.id === entry.seriesId);
        if (!series) return null;
        const idx = series.episodes.findIndex((ep) => ep.id === entry.episodeId);
        if (idx === -1) return null;
        const currentEp = series.episodes[idx];
        const nextEp = series.episodes[idx + 1] || null;
        const isUpNext = entry.progressPercent >= 95 && Boolean(nextEp);
        return {
          series,
          episode: isUpNext && nextEp ? nextEp : currentEp,
          progress: entry,
          isUpNext,
        };
      })
      .filter(Boolean) as {
      series: Series;
      episode: Episode;
      progress: UserState['watchHistory'][string];
      isUpNext: boolean;
    }[];
  }, [seriesList, userState.watchHistory]);

  const currentHero = heroSlides[heroIndex] || heroSlides[0];

  return (
    <div className="space-y-9 sm:space-y-11 pb-8">
      {/* OTT Sliding Hero Featured Carousel (up to 5 series) */}
      {currentHero && (
        <section
          className="relative w-full overflow-hidden rounded-2xl bg-[#16161E] border border-white/[0.06] select-none"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onTouchStart={(e) => {
            setCarouselPaused(true);
            touchStartXRef.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current !== null) {
              const dx = e.changedTouches[0].clientX - touchStartXRef.current;
              if (Math.abs(dx) > 45) goHero(dx < 0 ? 1 : -1);
            }
            touchStartXRef.current = null;
            setCarouselPaused(false);
          }}
        >
          <div className="relative min-h-[360px] sm:min-h-[420px] lg:min-h-[460px] flex items-end">
            <PosterImage
              key={currentHero.id}
              src={currentHero.bannerImage || currentHero.thumbnail}
              alt={currentHero.title}
              title={currentHero.title}
              className="absolute inset-0 w-full h-full object-cover object-center sm:object-right transition-opacity duration-500"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F] via-[#0B0B0F]/65 to-[#0B0B0F]/15"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B0B0F]/95 via-[#0B0B0F]/55 to-transparent"
              aria-hidden="true"
            />

            {/* Desktop Prev / Next Arrows */}
            {heroSlides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => goHero(-1)}
                  aria-label="Previous featured series"
                  className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-white absolute left-3 top-1/2 -translate-y-1/2 z-20 transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => goHero(1)}
                  aria-label="Next featured series"
                  className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-white absolute right-3 top-1/2 -translate-y-1/2 z-20 transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            <div className="relative z-10 w-full max-w-xl p-5 sm:p-8 lg:p-10 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
                <span className="text-[#F59E0B] font-semibold">Featured</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span>{currentHero.genres.slice(0, 2).join(' / ')}</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  {currentHero.rating}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.1] [text-wrap:balance]">
                {currentHero.title}
              </h1>

              <p className="text-sm sm:text-[15px] text-zinc-300 leading-relaxed line-clamp-2 max-w-lg">
                {currentHero.description}
              </p>

              <div className="text-xs text-zinc-400 tabular-nums">
                <span>{currentHero.episodes.length} Episodes</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>{currentHero.language || 'Hindi'}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const ep = currentHero.episodes[0];
                    if (ep) onWatchEpisode(currentHero, ep);
                    else onOpenSeries(currentHero.id);
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSeries(currentHero.id)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-sm text-white text-sm font-semibold border border-white/15 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Info className="w-4 h-4" />
                  <span>Series Details</span>
                </button>
              </div>
            </div>

            {/* Pagination Dots */}
            {heroSlides.length > 1 && (
              <div className="absolute bottom-4 right-5 z-20 flex items-center gap-1.5">
                {heroSlides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setHeroIndex(idx)}
                    aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === heroIndex
                        ? 'w-6 bg-[#F59E0B]'
                        : 'w-1.5 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Smart Continue Watching Row */}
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
            {continueWatchingItems.map(({ series, episode, progress, isUpNext }) => (
              <button
                key={`${series.id}-${episode.id}`}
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
                  {!isUpNext && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/15">
                      <div
                        className="h-full bg-[#F59E0B]"
                        style={{ width: `${progress.progressPercent}%` }}
                      />
                    </div>
                  )}
                </div>
                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    {isUpNext ? (
                      <span className="font-semibold text-[#F59E0B]">
                        Up Next · Episode {episode.episodeNumber}
                      </span>
                    ) : (
                      <>
                        <span className="text-zinc-400">Episode {episode.episodeNumber}</span>
                        <span className="text-zinc-400">{progress.progressPercent}% watched</span>
                      </>
                    )}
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

      {/* Series Catalogue Grid + Quick Search */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Original Series
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
              Bite-sized Hindi manhwa dramas built for mobile bingeing.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or genre..."
              aria-label="Search series"
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#16161E] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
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

        {filteredSeries.length === 0 ? (
          <div className="rounded-xl bg-[#16161E] border border-white/[0.06] p-8 text-center text-sm text-zinc-400">
            No series matched &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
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
        )}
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
