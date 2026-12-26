import React from 'react';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import type { AccessType } from '../types';

export interface PrePublishSummary {
  seriesName: string;
  episodeNumber: number;
  title: string;
  description?: string;
  accessType: AccessType;
  modeSummary: string;
}

interface PrePublishModalProps {
  isOpen: boolean;
  summary: PrePublishSummary | null;
  publishing: boolean;
  onBackToEdit: () => void;
  onConfirmPublish: () => void;
}

export const PrePublishModal: React.FC<PrePublishModalProps> = ({
  isOpen,
  summary,
  publishing,
  onBackToEdit,
  onConfirmPublish,
}) => {
  if (!isOpen || !summary) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-publish-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0F1422] border border-white/10 p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <h2 id="pre-publish-title" className="font-display text-lg font-bold text-white">
            Review Before Publishing
          </h2>
          <button
            type="button"
            disabled={publishing}
            onClick={onBackToEdit}
            aria-label="Close review dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.06] text-zinc-400 hover:text-white disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#090C15] border border-white/[0.08] p-4 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-3">
            <span className="text-zinc-400 shrink-0">Series</span>
            <span className="text-white font-semibold text-right">{summary.seriesName}</span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-zinc-400 shrink-0">Chapter / Episode</span>
            <span className="text-[#FBBF24] font-bold tabular-nums">
              Episode {summary.episodeNumber}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-zinc-400 shrink-0">Episode Title</span>
            <span className="text-white font-semibold text-right">{summary.title}</span>
          </div>
          {summary.description && (
            <div className="flex items-start justify-between gap-3">
              <span className="text-zinc-400 shrink-0">Description</span>
              <span className="text-zinc-300 text-right line-clamp-2 max-w-[240px]">
                {summary.description}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
            <span className="text-zinc-400 shrink-0">Access Type</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                summary.accessType === 'free'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/30'
              }`}
            >
              {summary.accessType === 'free' ? 'Free' : 'Locked / VIP'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400 shrink-0">Mode / Summary</span>
            <span className="text-zinc-200 font-medium tabular-nums">{summary.modeSummary}</span>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={publishing}
            onClick={onBackToEdit}
            className="flex-1 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Go Back &amp; Edit</span>
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={onConfirmPublish}
            className="flex-1 min-h-[42px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#090C15] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            {publishing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>{publishing ? 'Publishing...' : 'Confirm & Publish'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
