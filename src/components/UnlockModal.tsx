import React, { useEffect, useState } from 'react';
import { Crown, Lock, PlayCircle, Sparkles, X } from 'lucide-react';
import type { Episode, Series, UserState } from '../types';

interface UnlockModalProps {
  isOpen: boolean;
  series: Series | null;
  episode: Episode | null;
  userState: UserState;
  onClose: () => void;
  onWatchAdComplete: (episode: Episode) => void;
  onChooseVip: () => void;
  onChooseSeriesPass: (series: Series) => void;
}

export const UnlockModal: React.FC<UnlockModalProps> = ({
  isOpen,
  series,
  episode,
  userState,
  onClose,
  onWatchAdComplete,
  onChooseVip,
  onChooseSeriesPass,
}) => {
  const [adActive, setAdActive] = useState(false);
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    if (!isOpen) {
      setAdActive(false);
      setCountdown(5);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!adActive || !episode) return;
    if (countdown <= 0) {
      setAdActive(false);
      onWatchAdComplete(episode);
      return;
    }
    const timer = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [adActive, countdown, episode, onWatchAdComplete]);

  if (!isOpen || !series) return null;

  const canWatchAd = Boolean(episode) && userState.dailyAdUnlocksRemaining > 0;
  const price = series.seriesPassPrice || 29;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Grab handle on mobile */}
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1" />

        {adActive && episode ? (
          <div className="py-6 text-center space-y-5">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center">
              <span className="font-display text-3xl font-bold text-[#F59E0B] tabular-nums">
                {countdown}
              </span>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-xl font-bold text-white">
                Playing sponsor ad...
              </h3>
              <p className="text-sm text-zinc-400">
                Episode {episode.episodeNumber} will unlock automatically in{' '}
                <span className="text-white font-semibold tabular-nums">{countdown}s</span>.
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#F59E0B] transition-all duration-1000 ease-linear"
                style={{ width: `${((5 - countdown) / 5) * 100}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-500">
              Simulated rewarded ad unit for prototype testing
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{episode ? `Episode ${episode.episodeNumber} Locked` : 'Unlock Full Series'}</span>
                </div>
                <h2
                  id="unlock-modal-title"
                  className="font-display text-xl font-bold text-white leading-snug"
                >
                  {episode ? episode.title : series.title}
                </h2>
                <p className="text-xs text-zinc-400">{series.title}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close unlock dialog"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Option 1: Watch Ad (Free) */}
              {episode && (
                <button
                  type="button"
                  disabled={!canWatchAd}
                  onClick={() => {
                    if (!canWatchAd) return;
                    setCountdown(5);
                    setAdActive(true);
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    canWatchAd
                      ? 'bg-[#0B0B0F] border-white/[0.12] hover:border-emerald-400/50 cursor-pointer'
                      : 'bg-[#0B0B0F]/50 border-white/[0.06] opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <PlayCircle
                        className={`w-5 h-5 shrink-0 ${
                          canWatchAd ? 'text-emerald-400' : 'text-zinc-500'
                        }`}
                      />
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Watch Ad to Unlock (Free)
                        </p>
                        <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
                          {canWatchAd
                            ? `${userState.dailyAdUnlocksRemaining} of ${userState.maxDailyAdUnlocks} free unlocks left today`
                            : 'Daily limit reached (0 left) — Upgrade to VIP'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-400 whitespace-nowrap shrink-0">
                      {canWatchAd ? '5s Ad' : 'Limit'}
                    </span>
                  </div>
                </button>
              )}

              {/* Option 2: Go VIP */}
              <button
                type="button"
                onClick={onChooseVip}
                className="w-full text-left p-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Crown className="w-5 h-5 fill-current shrink-0" />
                    <div>
                      <p className="text-sm font-bold">Go VIP — ₹49/month</p>
                      <p className="text-xs text-[#0B0B0F]/80 font-medium mt-0.5">
                        Unlock ALL series, unlimited episodes, 100% Ad-Free
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0B0B0F] text-[#F59E0B] shrink-0">
                    POPULAR
                  </span>
                </div>
              </button>

              {/* Option 3: Series Pass */}
              <button
                type="button"
                onClick={() => onChooseSeriesPass(series)}
                className="w-full text-left p-4 rounded-xl bg-[#0B0B0F] border border-[#F59E0B]/35 hover:border-[#F59E0B] transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-5 h-5 text-[#F59E0B] shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-white tabular-nums">
                        Series Pass — ₹{price} (One-time)
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Unlock all episodes of {series.title} forever
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#FBBF24] whitespace-nowrap shrink-0 tabular-nums">
                    ₹{price}
                  </span>
                </div>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
