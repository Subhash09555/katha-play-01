import React, { useEffect, useState } from 'react';
import { Crown, Lock, PlayCircle, Sparkles, X } from 'lucide-react';
import type { AdConfig, Episode, Series, UserState } from '../types';

interface UnlockModalProps {
  isOpen: boolean;
  series: Series | null;
  episode: Episode | null;
  userState: UserState;
  adConfig: AdConfig | null;
  onClose: () => void;
  onWatchAdComplete: (episode: Episode) => void;
  onChooseVip: () => void;
  onChooseSeriesPass: (series: Series) => void;
}

export const UnlockModal: React.FC<UnlockModalProps> = ({
  isOpen,
  series,
  episode,
  adConfig,
  onClose,
  onWatchAdComplete,
  onChooseVip,
  onChooseSeriesPass,
}) => {
  const waitSeconds = Math.max(3, Number(adConfig?.rewardedWaitSeconds ?? 10));
  const unlockHours = Math.max(1, Number(adConfig?.unlockDurationHours ?? 24));
  const directLink = (adConfig?.rewardedDirectLink || '').trim();
  const canWatchAd = Boolean(episode && adConfig?.adsEnabled && directLink);

  const [adActive, setAdActive] = useState(false);
  const [countdown, setCountdown] = useState(waitSeconds);

  useEffect(() => {
    if (!isOpen) {
      setAdActive(false);
      setCountdown(waitSeconds);
    }
  }, [isOpen, waitSeconds]);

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

  const price = series.seriesPassPrice || 29;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] p-5 sm:p-6 space-y-5 shadow-2xl">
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
                Verifying ad... {countdown}s
              </h3>
              <p className="text-sm text-zinc-400">
                Episode {episode.episodeNumber} will unlock free for {unlockHours}h automatically.
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#F59E0B] transition-all duration-1000 ease-linear"
                style={{ width: `${((waitSeconds - countdown) / waitSeconds) * 100}%` }}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {episode ? `Episode ${episode.episodeNumber} Locked` : 'Unlock Full Series'}
                  </span>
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
              {/* Primary Option: Watch Ad to Unlock (24h Free) */}
              {canWatchAd && (
                <button
                  type="button"
                  onClick={() => {
                    window.open(directLink, '_blank', 'noopener,noreferrer');
                    setCountdown(waitSeconds);
                    setAdActive(true);
                  }}
                  className="w-full text-left p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 hover:border-emerald-400 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <PlayCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-white">
                          Watch Ad to Unlock ({unlockHours}h Free)
                        </p>
                        <p className="text-xs text-emerald-200/80 mt-0.5">
                          Opens sponsor tab · Unlocks instantly in {waitSeconds}s
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-300 whitespace-nowrap shrink-0">
                      FREE
                    </span>
                  </div>
                </button>
              )}

              {/* Secondary Option: Go VIP — Watch All Ad-Free */}
              <button
                type="button"
                onClick={onChooseVip}
                className="w-full text-left p-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Crown className="w-5 h-5 fill-current shrink-0" />
                    <div>
                      <p className="text-sm font-bold">Go VIP — Watch All Ad-Free</p>
                      <p className="text-xs text-[#0B0B0F]/80 font-medium mt-0.5">
                        Unlock ALL series, zero ads, instant HD access
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0B0B0F] text-[#F59E0B] shrink-0">
                    POPULAR
                  </span>
                </div>
              </button>

              {/* Series Pass */}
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
                        Unlock all episodes of {series.title} forever, ad-free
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
