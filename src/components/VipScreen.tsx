import React, { useMemo, useState } from 'react';
import { Check, Crown, Search, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import type { Series, UserState } from '../types';

interface VipScreenProps {
  userState: UserState;
  seriesList: Series[];
  onPurchaseVip: () => void;
  onPurchaseSeriesPass: (series: Series) => void;
  onRevokeVipForTesting: () => void;
}

const VIP_PERKS = [
  'Instant unlock on every series and every locked episode',
  'Zero ads — no daily unlock limits or countdown waits',
  'Smooth HD streaming with fast loading',
  'Early access to weekly Hindi manhwa season drops',
];

export const VipScreen: React.FC<VipScreenProps> = ({
  userState,
  seriesList,
  onPurchaseVip,
  onPurchaseSeriesPass,
  onRevokeVipForTesting,
}) => {
  const [passSearch, setPassSearch] = useState('');

  const filteredSeries = useMemo(() => {
    const q = passSearch.trim().toLowerCase();
    if (!q) return seriesList;
    return seriesList.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.genres.some((g) => g.toLowerCase().includes(q))
    );
  }, [seriesList, passSearch]);

  return (
    <div className="space-y-8 pb-10">
      <section className="rounded-2xl bg-[#16161E] border border-[#F59E0B]/30 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F59E0B]">
            <Crown className="w-4 h-4 fill-current" />
            <span>{userState.isVip ? 'Active VIP Member' : 'KathaPlay VIP Membership'}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight [text-wrap:balance]">
            {userState.isVip
              ? 'All Hindi manhwa originals are unlocked for you.'
              : 'Binge every episode without ads or daily limits.'}
          </h1>

          <ul className="space-y-2 pt-2">
            {VIP_PERKS.map((perk) => (
              <li key={perk} className="flex items-start gap-2.5 text-sm text-zinc-300">
                <Check className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="w-full lg:w-[320px] shrink-0 rounded-2xl bg-[#0B0B0F] border border-white/[0.08] p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-xs text-zinc-400">Monthly VIP</p>
              <p className="font-display text-3xl font-bold text-white tabular-nums mt-0.5">
                ₹49
                <span className="text-sm font-normal text-zinc-400"> / month</span>
              </p>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#FBBF24] text-[10px] font-bold">
              BEST VALUE
            </span>
          </div>

          {userState.isVip ? (
            <div className="space-y-2.5">
              <div className="w-full min-h-[44px] rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm font-semibold flex items-center justify-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>VIP Plan Active</span>
              </div>
              <button
                type="button"
                onClick={onRevokeVipForTesting}
                className="w-full min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium transition-colors"
              >
                Switch back to Free (Test Mode)
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onPurchaseVip}
              className="w-full min-h-[48px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <Crown className="w-4 h-4 fill-current" />
              <span>Go VIP — ₹49/month</span>
            </button>
          )}

          <p className="text-[11px] text-zinc-500 text-center">
            Instant UPI &amp; Card checkout · Activate in seconds
          </p>
        </div>
      </section>

      {/* Daily Free Access Status */}
      <section className="rounded-xl bg-[#16161E] border border-white/[0.06] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#F59E0B]">
            <Zap className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-white">Daily Free Episode Unlocks</h2>
            <p className="text-xs text-zinc-400 tabular-nums">
              {userState.isVip
                ? 'Not needed — VIP unlocks every episode directly.'
                : `${userState.dailyAdUnlocksRemaining} of ${userState.maxDailyAdUnlocks} free episode unlocks remaining today.`}
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-zinc-300 tabular-nums">
          Resets daily at midnight
        </span>
      </section>

      {/* Individual Series Passes with Live Search */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F59E0B]" />
              <span>One-Time Series Passes</span>
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Prefer to own a single show forever? Unlock all episodes of one series with a one-time pass.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={passSearch}
              onChange={(e) => setPassSearch(e.target.value)}
              placeholder="Search series to check pass price..."
              aria-label="Search series passes"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#16161E] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
        </div>

        {filteredSeries.length === 0 ? (
          <div className="rounded-xl bg-[#16161E] border border-white/[0.06] p-6 text-center text-xs text-zinc-400">
            No series found for &ldquo;{passSearch}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {filteredSeries.map((series) => {
              const owned =
                userState.isVip || userState.unlockedSeries.includes(series.id);
              const isEmpty = series.episodes.length === 0;

              return (
                <div
                  key={series.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#16161E] border border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {series.title}
                    </h3>
                    <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
                      {isEmpty
                        ? 'Episodes coming soon'
                        : `${series.episodes.length} episodes · ${series.genres[0] || 'Original'}`}
                    </p>
                  </div>

                  {owned ? (
                    <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                      Unlocked
                    </span>
                  ) : isEmpty ? (
                    <button
                      type="button"
                      disabled
                      className="min-h-[38px] px-3.5 rounded-lg bg-white/[0.04] text-zinc-500 text-xs font-semibold cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      Coming Soon
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPurchaseSeriesPass(series)}
                      className="min-h-[38px] px-4 rounded-lg bg-white/[0.08] hover:bg-[#F59E0B] hover:text-[#0B0B0F] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 tabular-nums"
                    >
                      Buy ₹{series.seriesPassPrice}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
