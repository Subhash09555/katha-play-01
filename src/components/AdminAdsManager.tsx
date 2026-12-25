import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, DollarSign, Save } from 'lucide-react';
import { getAdConfig, updateAdConfig } from '../services/api.js';
import type { AdConfig, AdProvider } from '../types';

const PROVIDERS: { id: AdProvider; label: string }[] = [
  { id: 'adsterra', label: 'Adsterra' },
  { id: 'monetag', label: 'Monetag' },
  { id: 'adsense', label: 'Google AdSense' },
  { id: 'custom', label: 'Custom' },
];

const DEFAULT_AD_CONFIG: AdConfig = {
  adsEnabled: true,
  provider: 'adsterra',
  homeNativeCode: '',
  playerBannerCode: '',
  rewardedBannerCode: '',
  rewardedDirectLink: '',
  rewardedWaitSeconds: 10,
  unlockDurationHours: 24,
  customSponsor: {
    enabled: false,
    imageUrl: '',
    targetUrl: '',
    label: 'Sponsored',
  },
};

export const AdminAdsManager: React.FC<{ onSaved?: (config: AdConfig) => void }> = ({
  onSaved,
}) => {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<AdConfig>(DEFAULT_AD_CONFIG);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);

  useEffect(() => {
    getAdConfig()
      .then((res) => {
        if (res) {
          setConfig({
            ...DEFAULT_AD_CONFIG,
            ...res,
            customSponsor: { ...DEFAULT_AD_CONFIG.customSponsor, ...res.customSponsor },
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const saved = await updateAdConfig(config);
      if (saved) {
        setConfig(saved);
        onSaved?.(saved);
      }
      setStatus({ kind: 'ok', msg: 'Ad settings saved and applied live.' });
      window.setTimeout(() => setStatus(null), 3500);
    } catch (err) {
      setStatus({
        kind: 'err',
        msg: err instanceof Error ? err.message : 'Failed to save ad settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex w-9 h-9 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] shrink-0">
            <DollarSign className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              Monetization &amp; Ads Manager
            </h2>
            <p className="text-xs text-zinc-400 truncate">
              Configure Adsterra, Monetag, AdSense, or Custom Sponsor banners and rewarded unlocks.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
              config.adsEnabled
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-white/[0.06] text-zinc-400'
            }`}
          >
            {config.adsEnabled ? `ON · ${config.provider}` : 'OFF'}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      {open && (
        <form onSubmit={handleSave} className="p-5 pt-4 border-t border-white/[0.06] space-y-5">
          {status && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                status.kind === 'ok'
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border border-red-500/30 text-red-300'
              }`}
            >
              {status.kind === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{status.msg}</span>
            </div>
          )}

          {/* Master Toggle + Provider Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.adsEnabled}
                onChange={(e) => setConfig((c) => ({ ...c, adsEnabled: e.target.checked }))}
                className="accent-[#F59E0B] w-4 h-4"
              />
              <span className="text-sm font-semibold text-white">Enable Ads Globally</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, provider: p.id }))}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    config.provider === p.id
                      ? 'bg-[#F59E0B] text-[#0B0B0F]'
                      : 'bg-[#0B0B0F] text-zinc-300 border border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ad Script Snippets */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="ad-home-native" className="block text-xs font-medium text-zinc-300">
                Home / Series Native Banner Code
              </label>
              <textarea
                id="ad-home-native"
                rows={4}
                value={config.homeNativeCode}
                onChange={(e) => setConfig((c) => ({ ...c, homeNativeCode: e.target.value }))}
                placeholder="<script ...></script> (Adsterra / AdSense native snippet)"
                className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ad-player-banner" className="block text-xs font-medium text-zinc-300">
                Below-Player Banner Code (320x50)
              </label>
              <textarea
                id="ad-player-banner"
                rows={4}
                value={config.playerBannerCode}
                onChange={(e) => setConfig((c) => ({ ...c, playerBannerCode: e.target.value }))}
                placeholder="<script ...></script> (320x50 banner snippet)"
                className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>

          {/* In-App Rewarded Popup Ad Code (300x250) */}
          <div className="space-y-1.5">
            <label htmlFor="ad-rewarded-banner" className="block text-xs font-medium text-zinc-300">
              In-App Rewarded Popup Ad Code (300x250)
            </label>
            <textarea
              id="ad-rewarded-banner"
              rows={4}
              value={config.rewardedBannerCode}
              onChange={(e) =>
                setConfig((c) => ({ ...c, rewardedBannerCode: e.target.value }))
              }
              placeholder="<script ...></script> (Adsterra 300x250 Banner snippet)"
              className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
            <p className="text-[11px] text-zinc-500">
              Recommended: Paste Adsterra 300x250 Banner code so users stay inside KathaPlay during the 10s unlock timer.
            </p>
          </div>

          {/* Rewarded Unlock Direct Link + Timers */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px_130px] gap-3">
            <div className="space-y-1.5">
              <label htmlFor="ad-direct-link" className="block text-xs font-medium text-zinc-300">
                Rewarded Unlock Direct Link URL
              </label>
              <input
                id="ad-direct-link"
                type="url"
                value={config.rewardedDirectLink}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, rewardedDirectLink: e.target.value }))
                }
                placeholder="https://..."
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ad-wait-sec" className="block text-xs font-medium text-zinc-300">
                Wait Timer (s)
              </label>
              <input
                id="ad-wait-sec"
                type="number"
                min={3}
                max={60}
                value={config.rewardedWaitSeconds}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, rewardedWaitSeconds: Number(e.target.value) || 10 }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ad-unlock-hrs" className="block text-xs font-medium text-zinc-300">
                Unlock Valid (h)
              </label>
              <input
                id="ad-unlock-hrs"
                type="number"
                min={1}
                max={168}
                value={config.unlockDurationHours}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, unlockDurationHours: Number(e.target.value) || 24 }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>

          {/* Optional Custom Sponsor Fallback */}
          <div className="rounded-xl bg-[#0B0B0F] border border-white/[0.08] p-4 space-y-3">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.customSponsor.enabled}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    customSponsor: { ...c.customSponsor, enabled: e.target.checked },
                  }))
                }
                className="accent-[#F59E0B] w-4 h-4"
              />
              <span className="text-xs font-semibold text-zinc-200">
                Custom Sponsor Fallback (used when provider is Custom or no script is pasted)
              </span>
            </label>

            {config.customSponsor.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="url"
                  value={config.customSponsor.imageUrl}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      customSponsor: { ...c.customSponsor, imageUrl: e.target.value },
                    }))
                  }
                  placeholder="Banner Image URL"
                  className="min-h-[38px] px-3 rounded-lg bg-[#16161E] border border-white/[0.08] text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
                />
                <input
                  type="url"
                  value={config.customSponsor.targetUrl}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      customSponsor: { ...c.customSponsor, targetUrl: e.target.value },
                    }))
                  }
                  placeholder="Click Target URL"
                  className="min-h-[38px] px-3 rounded-lg bg-[#16161E] border border-white/[0.08] text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
                />
                <input
                  type="text"
                  value={config.customSponsor.label}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      customSponsor: { ...c.customSponsor, label: e.target.value },
                    }))
                  }
                  placeholder="Label (e.g. Sponsored)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#16161E] border border-white/[0.08] text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#0B0B0F] text-xs font-bold transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Ad Settings'}</span>
          </button>
        </form>
      )}
    </section>
  );
};
