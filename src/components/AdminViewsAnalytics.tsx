import React, { useEffect, useState } from 'react';
import { BarChart3, ChevronDown, Eye, RefreshCw, Users } from 'lucide-react';
import { getViewsAnalytics } from '../services/api.js';
import type { ViewsAnalyticsResponse } from '../types';

export const AdminViewsAnalytics: React.FC = () => {
  const [data, setData] = useState<ViewsAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    getViewsAnalytics()
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex w-9 h-9 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] shrink-0">
            <BarChart3 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              Series &amp; Views Analytics
            </h2>
            <p className="text-xs text-zinc-400 truncate">
              Exact view counts across all series and individual episodes.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#0B0B0F] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-zinc-300 disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Platform Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-[#0B0B0F] border border-white/[0.06] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Eye className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>Total Platform Views</span>
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {data ? data.totalPlatformViews.toLocaleString('en-IN') : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-[#0B0B0F] border border-white/[0.06] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Users className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>Active Users</span>
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {data ? data.totalUsers.toLocaleString('en-IN') : '—'}
          </p>
        </div>
      </div>

      {/* Ranked Series List with Expandable Episode Breakdown */}
      {loading && !data ? (
        <div className="py-6 text-center text-xs text-zinc-400 animate-pulse">
          Loading analytics...
        </div>
      ) : !data || data.series.length === 0 ? (
        <p className="text-xs text-zinc-500">No series analytics available yet.</p>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-xl bg-[#0B0B0F] border border-white/[0.06] overflow-hidden">
          {data.series.map((series, idx) => {
            const isOpen = expandedId === series.id;
            return (
              <div key={series.id}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : series.id)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-bold text-zinc-500 w-5 tabular-nums shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{series.title}</p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {series.episodeCount} {series.episodeCount === 1 ? 'episode' : 'episodes'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-bold text-[#FBBF24] tabular-nums whitespace-nowrap">
                      {series.totalViews.toLocaleString('en-IN')}{' '}
                      {series.totalViews === 1 ? 'view' : 'views'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-400 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {isOpen && (
                  <div className="bg-[#12121A] border-t border-white/[0.05] px-4 py-2 space-y-1">
                    {series.episodes.length === 0 ? (
                      <p className="text-[11px] text-zinc-500 py-2">No episodes yet.</p>
                    ) : (
                      series.episodes.map((ep) => (
                        <div
                          key={ep.id}
                          className="flex items-center justify-between gap-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-zinc-500 font-semibold tabular-nums shrink-0">
                              EP {ep.episodeNumber}
                            </span>
                            <span className="text-zinc-200 truncate">{ep.title}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                ep.accessType === 'free'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-[#F59E0B]/15 text-[#FBBF24]'
                              }`}
                            >
                              {ep.accessType}
                            </span>
                          </div>
                          <span className="text-zinc-300 font-semibold tabular-nums whitespace-nowrap shrink-0">
                            {ep.views.toLocaleString('en-IN')} {ep.views === 1 ? 'view' : 'views'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
