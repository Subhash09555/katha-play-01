import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, Eye, Info, Play, Search, Star } from 'lucide-react';
import type { AdConfig, Episode, Series, UserState } from '../types';
import { formatCompactViews, formatEpisodeCount } from '../utils/formatters';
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

  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollRafRef = useRef<number | null>(null);

  // Featured carousel slides (up to 5 featured/latest series)
  const heroSlides = useMemo(() => {
    const featured = seriesList.filter((s) => s.isFeatured);
    const others = seriesList.filter((s) => !s.isFeatured);
    return [...featured, ...others].slice(0, 5);
  }, [seriesList]);

  useEffect(() => {
    if (heroIndex >= heroSlides.length) setHeroIndex(0);
  }, [heroIndex, heroSlides.length]);

  const scrollToSlide = (targetIdx: number) => {
    const card = cardRefs.current[targetIdx];
    const track = trackRef.current;
    if (!card || !track) return;
    setHeroIndex(targetIdx);
    const targetLeft = card.offsetLeft - (track.clientWidth - card.clientWidth) / 2;
    track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  };

  // Smooth 5-second auto-advance (pauses while user interacts)
  useEffect(() => {
    if (heroSlides.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      const next = (heroIndex + 1) % heroSlides.length;
      scrollToSlide(next);
    }, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroSlides.length, carouselPaused, heroIndex]);

  // Keep active pagination dot synced with manual touch swipe
  const handleTrackScroll = () => {
    if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
    scrollRafRef.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      if (!track) return;
      const center = track.scrollLeft + track.clientWidth / 2;
      let closestIdx = 0;
      let minDist = Infinity;
      cardRefs.current.forEach((card, idx) => {
        if (!card) return;
        const cardCenter = card.offsetLeft + card.clientWidth / 2;
        const dist = Math.abs(cardCenter - center);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });
      setHeroIndex(closestIdx);
    });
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

  // Smart Continue Watching: >= 95% watched + next episode exists -> "Up Next · Episode {n+1}"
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

  return (
    <div className="space-y-9 sm:space-y-11 pb-8">
      {/* JioHotstar-Style Peeking Card Hero Carousel */}
      {heroSlides.length > 0 && (
        <section
          className="relative"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onTouchStart={() => setCarouselPaused(true)}
          onTouchEnd={() => setCarouselPaused(false)}
          aria-label="Featured Series"
        >
          {/* Desktop Left/Right Arrows */}
          {heroSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => scrollToSlide((heroIndex - 1 + heroSlides.length) % heroSlides.length)}
                aria-label="Previous featured series"
                className="hidden lg:inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white absolute left-2 top-1/2 -translate-y-6 z-20 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide((heroIndex + 1) % heroSlides.length)}
                aria-label="Next featured series"
                className="hidden lg:inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white absolute right-2 top-1/2 -translate-y-6 z-20 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          {/* Horizontal Peeking Scroll Track */}
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0"
          >
            {heroSlides.map((series, idx) => (
              <div
                key={series.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                className="w-[88vw] max-w-[380px] sm:w-[82vw] sm:max-w-[580px] lg:w-[720px] lg:max-w-none shrink-0 snap-center"
              >
                <div className="relative aspect-[4/5] sm:aspect-[16/9] rounded-2xl overflow-hidden border border-white/10 bg-[#0F1422] shadow-2xl">
                  <PosterImage
                    src={series.bannerImage || series.thumbnail}
                    alt={series.title}
                    title={series.title}
                    className="w-full h-full object-cover object-top"
                  />
                  {/* Rich Bottom Dark Gradient */}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#090C15] via-[#090C15]/75 to-transparent"
                    aria-hidden="true"
                  />

                  {/* Top-Left Subtle Glass Pill Badge */}
                  <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[10px] font-bold tracking-wide text-[#FBBF24]">
                      Featured
                    </span>
                    {series.genres[0] && (
                      <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-[10px] font-semibold text-zinc-200">
                        {series.genres[0]}
                      </span>
                    )}
                  </div>

                  {/* Bottom Content Overlay (zero overlap with dots) */}
                  <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-6 space-y-2.5">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight line-clamp-2">
                      {series.title}
                    </h1>

                    <p className="text-xs text-zinc-300 tabular-nums truncate flex items-center gap-1.5">
                      <span>{series.language || 'Hindi'}</span>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span>{formatEpisodeCount(series.episodes.length)}</span>
                      {Number(series.totalViews || 0) >= 1000 && (
                        <>
                          <span aria-hidden="true" className="text-zinc-500">·</span>
                          <span className="inline-flex items-center gap-1 text-zinc-200">
                            <Eye className="w-3 h-3 text-[#F59E0B]" />
                            {formatCompactViews(series.totalViews)} views
                          </span>
                        </>
                      )}
                      {series.genres[0] && (
                        <>
                          <span aria-hidden="true" className="text-zinc-500">·</span>
                          <span>{series.genres[0]}</span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span className="inline-flex items-center gap-0.5 text-zinc-100">
                        <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                        {series.rating}
                      </span>
                    </p>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const ep = series.episodes[0];
                          if (ep) onWatchEpisode(series, ep);
                          else onOpenSeries(series.id);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090C15] text-sm font-bold transition-colors whitespace-nowrap active:scale-[0.98]"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Watch Now</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenSeries(series.id)}
                        aria-label={`Series details for ${series.title}`}
                        title="Series Details"
                        className="inline-flex items-center justify-center w-[42px] h-[42px] rounded-xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/15 text-white shrink-0 transition-colors active:scale-[0.98]"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Slim Pagination Dots BELOW the Carousel Container */}
          {heroSlides.length > 1 && (
            <div className="mt-3 flex justify-center items-center gap-1.5">
              {heroSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === heroIndex
                      ? 'w-6 bg-[#F59E0B]'
                      : 'w-1.5 bg-white/25 hover:bg-white/50'
                  }`}
                />
              ))}
            </div>
          )}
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
                      className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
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
                      <span>{formatEpisodeCount(series.episodes.length)}</span>
                      {Number(series.totalViews || 0) >= 1000 ? (
                        <span className="inline-flex items-center gap-1 text-zinc-300">
                          <Eye className="w-3 h-3 text-[#F59E0B]" />
                          {formatCompactViews(series.totalViews)}
                        </span>
                      ) : (
                        <span>{series.language || 'Hindi'}</span>
                      )}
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
