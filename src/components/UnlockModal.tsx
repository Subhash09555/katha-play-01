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

  // In-app ad script priority: rewardedBannerCode -> homeNativeCode -> customSponsor
  const rewardedSnippet = (adConfig?.rewardedBannerCode || '').trim();
  const fallbackSnippet = (adConfig?.homeNativeCode || '').trim();
  const activeSnippet = rewardedSnippet || fallbackSnippet;
  const useCustomSponsor =
    Boolean(adConfig?.customSponsor?.enabled && adConfig?.customSponsor?.imageUrl) &&
    (adConfig?.provider === 'custom' || !activeSnippet);

  const canWatchAd = Boolean(
    episode &&
      adConfig?.adsEnabled &&
      (activeSnippet || useCustomSponsor || adConfig?.rewardedDirectLink)
  );

  const [adActive, setAdActive] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(waitSeconds);
  const [unlocking, setUnlocking] = useState(false);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setAdActive(false);
      setSecondsLeft(waitSeconds);
      setUnlocking(false);
    }
  }, [isOpen, waitSeconds]);

  // Countdown timer: pauses automatically when tab is hidden (`document.hidden`)
  useEffect(() => {
    if (!adActive || secondsLeft <= 0) return;

    const interval = window.setInterval(() => {
      if (document.hidden) return;
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [adActive, secondsLeft]);

  if (!isOpen || !series) return null;

  const price = series.seriesPassPrice || 29;
  const progressPct = Math.min(100, Math.max(0, ((waitSeconds - secondsLeft) / waitSeconds) * 100));

  const iframeDoc = activeSnippet
    ? `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #0F1422;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      img, iframe { max-width: 100%; max-height: 100%; }
    </style>
  </head>
  <body>${activeSnippet}</body>
</html>`
    : '';

  // Full-Screen Real-App In-App Rewarded Interstitial Popup
  if (adActive && episode) {
    const canSkipAndUnlock = secondsLeft === 0;

    return (
      <div
        className="fixed inset-0 z-[100] bg-[#070A12]/98 backdrop-blur-md flex flex-col select-none"
        role="dialog"
        aria-modal="true"
        aria-label="Sponsored rewarded ad"
      >
        {/* Sleek Top Edge Amber Progress Bar */}
        <div className="w-full h-1 bg-white/10 shrink-0">
          <div
            className="h-full bg-[#F59E0B] transition-all duration-1000 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-bold tracking-wider text-zinc-400">
              SPONSORED AD
            </span>
            <button
              type="button"
              onClick={() => {
                setAdActive(false);
                onClose();
              }}
              className="text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Cancel
            </button>
          </div>

          {canSkipAndUnlock ? (
            <button
              type="button"
              disabled={unlocking}
              onClick={() => {
                setUnlocking(true);
                onWatchAdComplete(episode);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#0B0B0F] text-xs font-bold shadow-lg transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>{unlocking ? 'Unlocking...' : 'Skip & Unlock'}</span>
            </button>
          ) : (
            <span
              className="inline-flex items-center min-h-[36px] px-3.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold text-zinc-300 tabular-nums"
              aria-live="polite"
            >
              Reward in {secondsLeft}s
            </span>
          )}
        </div>

        {/* Center Stage: Isolated 300x250 Ad Container */}
        <div className="flex-1 flex flex-col items-center justify-center px-4 gap-4">
          <div className="min-w-[300px] min-h-[250px] max-w-[340px] rounded-xl overflow-hidden bg-[#0F1422] border border-white/10 flex items-center justify-center shadow-2xl">
            {useCustomSponsor && adConfig?.customSponsor ? (
              <a
                href={adConfig.customSponsor.targetUrl || '#'}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="w-[300px] h-[250px] flex items-center justify-center bg-[#0F1422]"
              >
                <img
                  src={adConfig.customSponsor.imageUrl}
                  alt={adConfig.customSponsor.label || 'Sponsor Ad'}
                  className="w-full h-full object-contain"
                />
              </a>
            ) : activeSnippet ? (
              <iframe
                key={`rewarded-${episode.id}-${activeSnippet.length}`}
                title="Rewarded sponsor banner"
                srcDoc={iframeDoc}
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                className="w-[300px] h-[250px] border-0 bg-transparent"
              />
            ) : (
              <div className="w-[300px] h-[250px] flex flex-col items-center justify-center p-6 text-center gap-2">
                <Crown className="w-8 h-8 text-[#F59E0B]" />
                <p className="text-sm font-bold text-white">KathaPlay Sponsor Break</p>
                <p className="text-xs text-zinc-400">
                  Your free unlock will be ready in a moment.
                </p>
              </div>
            )}
          </div>

          <p className="text-xs text-zinc-400 text-center">
            {canSkipAndUnlock
              ? 'Ad complete! Tap Skip & Unlock to start watching.'
              : 'Stay on this screen to claim your free episode unlock.'}
          </p>
        </div>

        {/* Bottom Bar */}
        <div className="px-4 py-3.5 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left shrink-0">
          <p className="text-xs text-zinc-300 truncate">
            Unlocking <span className="font-semibold text-white">Ep {episode.episodeNumber}: {episode.title}</span> for {unlockHours}h
          </p>
          <button
            type="button"
            onClick={() => {
              setAdActive(false);
              onChooseVip();
            }}
            className="text-xs font-semibold text-[#F59E0B] hover:text-[#FBBF24] whitespace-nowrap shrink-0"
          >
            Go VIP — Watch Ad-Free
          </button>
        </div>
      </div>
    );
  }

  // Standard Unlock Options Sheet
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1" />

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
          {/* Primary Option: In-App Rewarded Ad (zero external tab redirect) */}
          {/* Primary Option: In-App Rewarded Ad (bright amber CTA, zero external redirect) */}
          {canWatchAd && (
            <button
              type="button"
              onClick={() => {
                setSecondsLeft(waitSeconds);
                setUnlocking(false);
                setAdActive(true);
              }}
              className="w-full text-left p-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] transition-colors cursor-pointer shadow-lg"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <PlayCircle className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">
                      Watch {waitSeconds}s Ad — Unlock Free
                    </p>
                    <p className="text-xs text-[#0B0B0F]/80 font-medium mt-0.5">
                      Unlock for {unlockHours}h right inside KathaPlay
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0B0B0F] text-[#F59E0B] shrink-0">
                  FREE
                </span>
              </div>
            </button>
          )}

          {/* Secondary Option: Go VIP */}
          <button
            type="button"
            onClick={onChooseVip}
            className="w-full text-left p-4 rounded-xl bg-[#0B0B0F] border border-[#F59E0B]/40 hover:border-[#F59E0B] text-white transition-colors"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Crown className="w-5 h-5 text-[#F59E0B] fill-current shrink-0" />
                <div>
                  <p className="text-sm font-bold">Go VIP — Watch Ad-Free</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Unlock ALL series, zero ads, instant HD access
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#FBBF24] shrink-0">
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
      </div>
    </div>
  );
};
