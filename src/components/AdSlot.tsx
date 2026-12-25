import React from 'react';
import type { AdConfig } from '../types';

interface AdSlotProps {
  type: 'homeNative' | 'playerBanner';
  adConfig: AdConfig | null;
  isVip?: boolean;
  ownsSeriesPass?: boolean;
  className?: string;
}

/**
 * Isolated, layout-shift-safe ad slot component.
 * - Immediately returns null if ads are disabled, user is VIP, or user owns the Series Pass.
 * - Executes third-party <script> snippets inside a sandboxed srcDoc iframe so React SPA
 *   navigation never breaks ad scripts or blocks the main thread.
 * - Falls back to Custom Sponsor banner when provider === 'custom' or no script is pasted.
 */
export const AdSlot: React.FC<AdSlotProps> = ({
  type,
  adConfig,
  isVip = false,
  ownsSeriesPass = false,
  className = '',
}) => {
  if (!adConfig || !adConfig.adsEnabled) return null;
  if (isVip || ownsSeriesPass) return null;

  const snippet =
    type === 'homeNative'
      ? (adConfig.homeNativeCode || '').trim()
      : (adConfig.playerBannerCode || '').trim();

  const useCustomSponsor =
    adConfig.customSponsor?.enabled &&
    adConfig.customSponsor?.imageUrl &&
    (adConfig.provider === 'custom' || !snippet);

  if (!useCustomSponsor && !snippet) return null;

  const isPlayerBanner = type === 'playerBanner';
  const minHeightClass = isPlayerBanner ? 'min-h-[60px]' : 'min-h-[96px]';

  const iframeDoc = snippet
    ? `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        background: transparent;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100%;
        overflow: hidden;
      }
      img, iframe { max-width: 100%; }
    </style>
  </head>
  <body>${snippet}</body>
</html>`
    : '';

  return (
    <div
      className={`rounded-xl bg-[#12121A] border border-white/[0.08] px-3 py-2 space-y-1.5 ${className}`}
      aria-label="Sponsored content"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          {useCustomSponsor ? adConfig.customSponsor.label || 'Sponsored' : 'Sponsored'}
        </span>
      </div>

      {useCustomSponsor ? (
        <a
          href={adConfig.customSponsor.targetUrl || '#'}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className={`flex items-center justify-center rounded-lg overflow-hidden bg-[#0B0B0F] ${minHeightClass}`}
        >
          <img
            src={adConfig.customSponsor.imageUrl}
            alt={adConfig.customSponsor.label || 'Sponsor Banner'}
            className={
              isPlayerBanner
                ? 'max-h-[70px] w-auto object-contain'
                : 'max-h-[160px] w-full object-contain'
            }
          />
        </a>
      ) : (
        <iframe
          key={`${adConfig.provider}-${type}-${snippet.length}`}
          title={isPlayerBanner ? 'Sponsored banner' : 'Sponsored native content'}
          srcDoc={iframeDoc}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className={`w-full border-0 bg-transparent ${
            isPlayerBanner ? 'h-[60px]' : 'h-[110px]'
          } ${minHeightClass}`}
          loading="lazy"
        />
      )}
    </div>
  );
};
