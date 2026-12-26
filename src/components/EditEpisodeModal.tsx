import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { updateEpisode } from '../services/api.js';
import type { AccessType, Episode, Series } from '../types';

interface EditEpisodeModalProps {
  isOpen: boolean;
  episode: Episode | null;
  onClose: () => void;
  onSaved: (updatedSeriesList: Series[]) => void;
}

export const EditEpisodeModal: React.FC<EditEpisodeModalProps> = ({
  isOpen,
  episode,
  onClose,
  onSaved,
}) => {
  const [episodeNumber, setEpisodeNumber] = useState('1');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('04:00');
  const [accessType, setAccessType] = useState<AccessType>('free');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && episode) {
      setEpisodeNumber(String(episode.episodeNumber));
      setTitle(episode.title || '');
      setDescription(episode.synopsis || '');
      setDuration(episode.duration || '04:00');
      setAccessType(episode.accessType || 'free');
      setYoutubeUrl(
        episode.videoSource === 'youtube' && episode.youtubeId
          ? `https://www.youtube.com/watch?v=${episode.youtubeId}`
          : ''
      );
      setError(null);
    }
  }, [isOpen, episode]);

  if (!isOpen || !episode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        episodeNumber: Number(episodeNumber) || episode.episodeNumber,
        title: title.trim(),
        description: description.trim(),
        duration: duration.trim() || episode.duration,
        accessType,
      };
      if (episode.videoSource === 'youtube' && youtubeUrl.trim()) {
        payload.youtubeUrl = youtubeUrl.trim();
      }
      const res = await updateEpisode(episode.id, payload);
      onSaved(res.allSeries);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update episode.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-ep-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <h2 id="edit-ep-title" className="font-display text-lg font-bold text-white">
            Edit Episode {episode.episodeNumber}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit episode dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <p className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300" role="alert">
            {error}
          </p>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="edit-ep-num" className="block text-xs font-medium text-zinc-300">
              Episode #
            </label>
            <input
              id="edit-ep-num"
              type="number"
              min={1}
              required
              value={episodeNumber}
              onChange={(e) => setEpisodeNumber(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-ep-dur" className="block text-xs font-medium text-zinc-300">
              Duration
            </label>
            <input
              id="edit-ep-dur"
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="04:20"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-ep-access" className="block text-xs font-medium text-zinc-300">
              Access
            </label>
            <select
              id="edit-ep-access"
              value={accessType}
              onChange={(e) => setAccessType(e.target.value as AccessType)}
              className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
            >
              <option value="free">Free</option>
              <option value="locked">Locked</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-ep-title-input" className="block text-xs font-medium text-zinc-300">
            Title
          </label>
          <input
            id="edit-ep-title-input"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-ep-desc" className="block text-xs font-medium text-zinc-300">
            Description
          </label>
          <textarea
            id="edit-ep-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        {episode.videoSource === 'youtube' && (
          <div className="space-y-1.5">
            <label htmlFor="edit-ep-yt" className="block text-xs font-medium text-zinc-300">
              YouTube URL
            </label>
            <input
              id="edit-ep-yt"
              type="text"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[42px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#0B0B0F] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
