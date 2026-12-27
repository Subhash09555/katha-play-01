import React, { useEffect, useState } from 'react';
import { ImagePlus, Loader2, Save, X } from 'lucide-react';
import { updateSeries, uploadThumbnailToImageKit } from '../services/api.js';
import type { Series } from '../types';

interface EditSeriesModalProps {
  isOpen: boolean;
  series: Series;
  onClose: () => void;
  onSaved: (updatedList: Series[]) => void;
}

export const EditSeriesModal: React.FC<EditSeriesModalProps> = ({
  isOpen,
  series,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState(series.title);
  const [tagline, setTagline] = useState(series.hindiTagline || '');
  const [description, setDescription] = useState(series.description || '');
  const [genres, setGenres] = useState((series.genres || []).join(', '));
  const [passPrice, setPassPrice] = useState(String(series.seriesPassPrice || 29));
  const [dailyAdLimit, setDailyAdLimit] = useState(String(series.dailyAdUnlockLimit ?? 0));
  const [posterUrl, setPosterUrl] = useState(series.thumbnail || '');
  const [localPreview, setLocalPreview] = useState('');
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(series.title);
      setTagline(series.hindiTagline || '');
      setDescription(series.description || '');
      setGenres((series.genres || []).join(', '));
      setPassPrice(String(series.seriesPassPrice || 29));
      setDailyAdLimit(String(series.dailyAdUnlockLimit ?? 0));
      setPosterUrl(series.thumbnail || '');
      setLocalPreview('');
      setError(null);
    }
  }, [isOpen, series]);

  if (!isOpen) return null;

  const handlePosterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(URL.createObjectURL(file));
    setError(null);
    setUploadingPoster(true);
    try {
      const uploadedUrl = await uploadThumbnailToImageKit(file, '/kathaplay/thumbnails');
      setPosterUrl(uploadedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Poster upload failed.');
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || uploadingPoster) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updateSeries(series.id, {
        title: title.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        posterUrl: posterUrl.trim() || undefined,
        genres: genres
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
        passPrice: Number(passPrice) || 29,
        dailyAdUnlockLimit: Math.max(0, Math.floor(Number(dailyAdLimit) || 0)),
      });
      onSaved(res.allSeries);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save series changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-series-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <h2 id="edit-series-title" className="font-display text-lg font-bold text-white">
            Edit Series
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit dialog"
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

        {/* Poster Direct Upload */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-zinc-300">Series Poster</span>
          <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-white/[0.2] bg-[#0B0B0F] hover:border-[#F59E0B] cursor-pointer transition-colors">
            <div className="w-14 h-[84px] rounded-lg overflow-hidden bg-[#16161E] border border-white/[0.08] flex items-center justify-center shrink-0">
              {uploadingPoster ? (
                <Loader2 className="w-5 h-5 text-[#F59E0B] animate-spin" />
              ) : localPreview || posterUrl ? (
                <img
                  src={localPreview || posterUrl}
                  alt="Series poster"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImagePlus className="w-5 h-5 text-[#F59E0B]" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-white">
                {uploadingPoster ? 'Uploading poster...' : 'Click to replace poster image'}
              </p>
              <p className="text-[11px] text-zinc-400">
                Recommended Poster Ratio: 2:3 Portrait (e.g. 800×1200 px)
              </p>
            </div>
            <input
              type="file"
              accept="image/*"
              disabled={uploadingPoster}
              onChange={handlePosterChange}
              className="sr-only"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-s-title" className="block text-xs font-medium text-zinc-300">
            Title
          </label>
          <input
            id="edit-s-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-s-tagline" className="block text-xs font-medium text-zinc-300">
            Tagline
          </label>
          <input
            id="edit-s-tagline"
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-s-desc" className="block text-xs font-medium text-zinc-300">
            Description
          </label>
          <textarea
            id="edit-s-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="edit-s-genres" className="block text-xs font-medium text-zinc-300">
              Genres (comma separated)
            </label>
            <input
              id="edit-s-genres"
              type="text"
              value={genres}
              onChange={(e) => setGenres(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-s-price" className="block text-xs font-medium text-zinc-300">
              Pass Price (₹)
            </label>
            <input
              id="edit-s-price"
              type="number"
              min={9}
              max={999}
              value={passPrice}
              onChange={(e) => setPassPrice(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-s-ad-limit" className="block text-xs font-medium text-zinc-300">
            Daily Ad-Unlock Limit <span className="text-zinc-500 font-normal">(0 = Unlimited)</span>
          </label>
          <input
            id="edit-s-ad-limit"
            type="number"
            min={0}
            max={100}
            value={dailyAdLimit}
            onChange={(e) => setDailyAdLimit(e.target.value)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
          />
        </div>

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
            disabled={saving || uploadingPoster}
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
