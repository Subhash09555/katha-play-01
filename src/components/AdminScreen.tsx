import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileEdit,
  Film,
  ImagePlus,
  IndianRupee,
  Layers,
  Loader2,
  Lock,
  PlayCircle,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  addAllowedEditor,
  deleteEpisodeById,
  deleteSeriesById,
  getAdminMediaStatus,
  getAllowedEditors,
  getDraftEpisodes,
  removeAllowedEditor,
  requestR2UploadUrl,
  updateEpisode,
  uploadThumbnailToImageKit,
  uploadVideoToR2,
} from '../services/api.js';
import { AdminAdsManager } from './AdminAdsManager';
import { AdminViewsAnalytics } from './AdminViewsAnalytics';
import { MotionEditor } from './MotionEditor';
import { PrePublishModal, type PrePublishSummary } from './PrePublishModal';
import type {
  AccessType,
  AdConfig,
  AdminStats,
  AllowedEditorItem,
  CreateEpisodePayload,
  CreateSeriesPayload,
  DraftEpisode,
  Series,
  UserRole,
  VideoSource,
} from '../types';

interface AdminScreenProps {
  userRole: UserRole;
  stats: AdminStats;
  seriesList: Series[];
  onCreateSeries: (payload: CreateSeriesPayload) => Promise<void>;
  onAddEpisode: (payload: CreateEpisodePayload) => Promise<void>;
  onSeriesDeleted: (updatedSeries: Series[]) => Promise<void>;
  onResetDemoData: () => Promise<void>;
  onOpenSeries: (seriesId: string) => void;
  onAdConfigUpdated?: (config: AdConfig) => void;
}

export const AdminScreen: React.FC<AdminScreenProps> = ({
  userRole,
  stats,
  seriesList,
  onCreateSeries,
  onAddEpisode,
  onSeriesDeleted,
  onResetDemoData,
  onOpenSeries,
  onAdConfigUpdated,
}) => {
  const isAdmin = userRole === 'admin';
  const [feedback, setFeedback] = useState<string | null>(null);
  const [episodeMode, setEpisodeMode] = useState<'select' | 'motion' | 'legacy' | 'youtube'>('select');
  const [ytSeriesId, setYtSeriesId] = useState(seriesList[0]?.id || '');
  const [ytNumber, setYtNumber] = useState('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytDesc, setYtDesc] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytDuration, setYtDuration] = useState('04:20');
  const [ytAccess, setYtAccess] = useState<AccessType>('free');
  const [savingYt, setSavingYt] = useState(false);
  const [ytReviewSummary, setYtReviewSummary] = useState<PrePublishSummary | null>(null);

  const extractYtId = (input: string) => {
    const clean = input.trim();
    const m = clean.match(
      /(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{11}$/.test(clean) ? clean : '';
  };

  const ytPreviewId = extractYtId(ytUrl);

  const handleYouTubeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = ytSeriesId || seriesList[0]?.id;
    if (!targetId || !ytTitle.trim() || !ytPreviewId) return;
    const targetSeries = seriesList.find((s) => s.id === targetId);
    const nextNum = Number(ytNumber) || (targetSeries ? targetSeries.episodes.length + 1 : 1);
    setYtReviewSummary({
      seriesName: targetSeries?.title || 'Series',
      episodeNumber: nextNum,
      title: ytTitle.trim(),
      description: ytDesc.trim() || undefined,
      accessType: ytAccess,
      modeSummary: `YouTube Embed · ${ytDuration.trim() || '04:20'}`,
    });
  };

  const confirmYouTubePublish = async () => {
    const targetId = ytSeriesId || seriesList[0]?.id;
    if (!targetId || !ytTitle.trim() || !ytPreviewId) return;
    setSavingYt(true);
    try {
      const targetSeries = seriesList.find((s) => s.id === targetId);
      const nextNum = Number(ytNumber) || (targetSeries ? targetSeries.episodes.length + 1 : 1);
      await onAddEpisode({
        seriesId: targetId,
        episodeNumber: nextNum,
        title: ytTitle.trim(),
        synopsis: ytDesc.trim() || undefined,
        duration: ytDuration.trim() || '04:20',
        accessType: ytAccess,
        videoSource: 'youtube',
        sourceValue: ytUrl.trim(),
      });
      setYtReviewSummary(null);
      setYtNumber('');
      setYtTitle('');
      setYtDesc('');
      setYtUrl('');
      setEpisodeMode('select');
      showFeedback(`Episode ${nextNum} published via YouTube Embed.`);
    } finally {
      setSavingYt(false);
    }
  };
  const [r2Configured, setR2Configured] = useState(false);
  const [drafts, setDrafts] = useState<DraftEpisode[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<DraftEpisode | null>(null);

  const handleDeleteDraft = async (draft: DraftEpisode) => {
    const confirmed = window.confirm(
      `Delete "${draft.title}" (EP ${draft.episodeNumber})? This cannot be undone.`
    );
    if (!confirmed) return;
    setDeletingDraftId(draft.id);
    try {
      await deleteEpisodeById(draft.id);
      setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      showFeedback(`Deleted draft "${draft.title}".`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to delete draft.');
    } finally {
      setDeletingDraftId(null);
    }
  };

  const loadDrafts = () => {
    setLoadingDrafts(true);
    getDraftEpisodes()
      .then((list) => setDrafts(list))
      .catch(() => setDrafts([]))
      .finally(() => setLoadingDrafts(false));
  };

  useEffect(() => {
    getAdminMediaStatus()
      .then((res) => setR2Configured(Boolean(res.r2Configured)))
      .catch(() => setR2Configured(false));
    loadDrafts();
  }, []);

  // Manage Team / Editors (Admin ONLY)
  const [superAdminEmail, setSuperAdminEmail] = useState('subhashjgb9555@gmail.com');
  const [editors, setEditors] = useState<AllowedEditorItem[]>([]);
  const [editorEmailInput, setEditorEmailInput] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [savingEditor, setSavingEditor] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    getAllowedEditors()
      .then((res) => {
        setSuperAdminEmail(res.superAdminEmail || 'subhashjgb9555@gmail.com');
        setEditors(res.editors || []);
      })
      .catch(() => {
        // Ignore if backend is offline during UI inspection
      });
  }, [isAdmin]);

  // Create New Series form state
  const [seriesTitle, setSeriesTitle] = useState('');
  const [seriesDesc, setSeriesDesc] = useState('');
  const [seriesThumbnailUrl, setSeriesThumbnailUrl] = useState('');
  const [seriesLocalPreview, setSeriesLocalPreview] = useState('');
  const [seriesThumbFileName, setSeriesThumbFileName] = useState('');
  const [uploadingSeriesThumb, setUploadingSeriesThumb] = useState(false);
  const [seriesThumbError, setSeriesThumbError] = useState<string | null>(null);
  const [seriesGenres, setSeriesGenres] = useState('Action, Drama');
  const [seriesPrice, setSeriesPrice] = useState('29');
  const [seriesAdLimit, setSeriesAdLimit] = useState('0');
  const [savingSeries, setSavingSeries] = useState(false);

  // Add Episode form state
  const [epSeriesId, setEpSeriesId] = useState(seriesList[0]?.id || '');
  const [epNumber, setEpNumber] = useState('');
  const [epTitle, setEpTitle] = useState('');
  const [epDuration, setEpDuration] = useState('04:15');
  const [epAccessType, setEpAccessType] = useState<AccessType>('free');
  const [epSourceType, setEpSourceType] = useState<VideoSource>('youtube');
  const [epSourceValue, setEpSourceValue] = useState('');
  const [epThumbnailUrl, setEpThumbnailUrl] = useState('');
  const [epLocalPreview, setEpLocalPreview] = useState('');
  const [epThumbFileName, setEpThumbFileName] = useState('');
  const [uploadingEpThumb, setUploadingEpThumb] = useState(false);
  const [epThumbError, setEpThumbError] = useState<string | null>(null);
  const [epVideoFile, setEpVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingEpisode, setSavingEpisode] = useState(false);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleSeriesThumbChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (seriesLocalPreview) URL.revokeObjectURL(seriesLocalPreview);
    const localUrl = URL.createObjectURL(file);
    setSeriesLocalPreview(localUrl);
    setSeriesThumbError(null);
    setSeriesThumbFileName(file.name);
    setUploadingSeriesThumb(true);
    try {
      const url = await uploadThumbnailToImageKit(file, '/kathaplay/thumbnails');
      setSeriesThumbnailUrl(url);
      showFeedback('Series thumbnail uploaded to ImageKit.');
    } catch (err) {
      setSeriesThumbnailUrl('');
      setSeriesThumbError(err instanceof Error ? err.message : 'Thumbnail upload failed.');
    } finally {
      setUploadingSeriesThumb(false);
    }
  };

  const handleEpisodeThumbChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (epLocalPreview) URL.revokeObjectURL(epLocalPreview);
    const localUrl = URL.createObjectURL(file);
    setEpLocalPreview(localUrl);
    setEpThumbError(null);
    setEpThumbFileName(file.name);
    setUploadingEpThumb(true);
    try {
      const url = await uploadThumbnailToImageKit(file, '/kathaplay/thumbnails');
      setEpThumbnailUrl(url);
      showFeedback('Episode thumbnail uploaded to ImageKit.');
    } catch (err) {
      setEpThumbnailUrl('');
      setEpThumbError(err instanceof Error ? err.message : 'Episode thumbnail upload failed.');
    } finally {
      setUploadingEpThumb(false);
    }
  };

  const handleSeriesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seriesTitle.trim() || !seriesDesc.trim() || uploadingSeriesThumb) return;
    setSavingSeries(true);
    setSeriesThumbError(null);
    try {
      await onCreateSeries({
        title: seriesTitle,
        description: seriesDesc,
        thumbnail: seriesThumbnailUrl,
        genres: seriesGenres
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
        seriesPassPrice: Number(seriesPrice) || 29,
        dailyAdUnlockLimit: Math.max(0, Math.floor(Number(seriesAdLimit) || 0)),
      });
      setSeriesTitle('');
      setSeriesDesc('');
      if (seriesLocalPreview) URL.revokeObjectURL(seriesLocalPreview);
      setSeriesLocalPreview('');
      setSeriesThumbnailUrl('');
      setSeriesThumbFileName('');
      setSeriesPrice('29');
      setSeriesAdLimit('0');
      showFeedback('New series created and added to catalogue.');
    } catch (err) {
      setSeriesThumbError(
        err instanceof Error ? err.message : 'Failed to create series.'
      );
    } finally {
      setSavingSeries(false);
    }
  };

  const handleEpisodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = epSeriesId || seriesList[0]?.id;
    if (!targetId || !epTitle.trim()) return;
    setSavingEpisode(true);
    setUploadError(null);
    setUploadProgress(null);
    try {
      const targetSeries = seriesList.find((s) => s.id === targetId);
      const nextNum = Number(epNumber) || (targetSeries ? targetSeries.episodes.length + 1 : 1);
      let finalR2Key = '';

      // Direct browser upload to Cloudflare R2 via presigned PUT URL
      if (epSourceType === 'r2' && epVideoFile) {
        const contentType = epVideoFile.type || 'video/mp4';
        const signed = await requestR2UploadUrl({
          seriesId: targetId,
          episodeNumber: nextNum,
          fileName: epVideoFile.name,
          contentType,
        });
        setUploadProgress(0);
        await uploadVideoToR2({
          uploadUrl: signed.uploadUrl,
          file: epVideoFile,
          contentType: signed.contentType,
          onProgress: (pct) => setUploadProgress(pct),
        });
        finalR2Key = signed.objectKey;
      }

      await onAddEpisode({
        seriesId: targetId,
        episodeNumber: nextNum,
        title: epTitle,
        duration: epDuration,
        accessType: epAccessType,
        videoSource: epSourceType,
        sourceValue: epSourceType === 'r2' ? finalR2Key || epSourceValue : epSourceValue,
        r2ObjectKey: epSourceType === 'r2' ? finalR2Key || epSourceValue : undefined,
        thumbnailUrl: epThumbnailUrl || undefined,
      });
      setEpNumber('');
      setEpTitle('');
      setEpSourceValue('');
      if (epLocalPreview) URL.revokeObjectURL(epLocalPreview);
      setEpLocalPreview('');
      setEpThumbnailUrl('');
      setEpThumbFileName('');
      setEpVideoFile(null);
      setUploadProgress(null);
      showFeedback(`Episode ${nextNum} added successfully.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload episode.');
    } finally {
      setSavingEpisode(false);
    }
  };

  const statCards = [
    {
      label: 'Total Series',
      value: stats.totalSeries.toLocaleString('en-IN'),
      icon: Layers,
      sub: 'Live in catalogue',
    },
    {
      label: 'Total Episodes',
      value: stats.totalEpisodes.toLocaleString('en-IN'),
      icon: Film,
      sub: `${stats.freeEpisodes} free · ${stats.lockedEpisodes} locked`,
    },
    {
      label: 'VIP Users',
      value: stats.mockVipUsers.toLocaleString('en-IN'),
      icon: Users,
      sub: `${stats.adUnlocksToday} unlocks today`,
    },
    {
      label: 'Total Revenue',
      value: `₹${stats.mockRevenue.toLocaleString('en-IN')}`,
      icon: IndianRupee,
      sub: 'VIP & Series Passes',
    },
  ];

  const handleAddEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = editorEmailInput.trim().toLowerCase();
    if (!email) return;
    setEditorError(null);
    setSavingEditor(true);
    try {
      const res = await addAllowedEditor(email);
      setEditors((prev) => [res.editor, ...prev]);
      setEditorEmailInput('');
      showFeedback(`Added ${email} as an Editor.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Unable to add editor.');
    } finally {
      setSavingEditor(false);
    }
  };

  const handleRemoveEditor = async (email: string) => {
    setEditorError(null);
    try {
      await removeAllowedEditor(email);
      setEditors((prev) => prev.filter((ed) => ed.email !== email));
      showFeedback(`Removed ${email} from Editors.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Unable to remove editor.');
    }
  };

  const handleDeleteSeries = async (series: Series) => {
    if (!isAdmin) return;
    try {
      const updated = await deleteSeriesById(series.id);
      await onSeriesDeleted(updated);
      showFeedback(`Deleted "${series.title}".`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to delete series.');
    }
  };

  if (episodeMode === 'motion') {
    return (
      <MotionEditor
        seriesList={seriesList}
        initialSeriesId={epSeriesId || seriesList[0]?.id}
        draftEpisode={activeDraft}
        onBack={() => {
          setActiveDraft(null);
          setEpisodeMode('select');
        }}
        onPublish={async (payload) => {
          await onAddEpisode(payload);
          loadDrafts();
          showFeedback('Motion episode published successfully.');
        }}
        onPublishDraft={async (episodeId, payload) => {
          await updateEpisode(episodeId, payload);
          await onResetDemoData();
          setActiveDraft(null);
          loadDrafts();
          showFeedback('Draft episode published live.');
        }}
      />
    );
  }

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {isAdmin ? 'Owner Panel' : 'Admin Panel'}
          </h1>
          <p className="text-sm text-zinc-400">
            {isAdmin
              ? 'Full owner access to catalogue, revenue, monetization, and team permissions.'
              : 'Create and edit Hindi manhwa series and publish new episodes.'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={async () => {
              await onResetDemoData();
              showFeedback('Catalogue and stats refreshed from server.');
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#16161E] hover:bg-[#1F1F29] border border-white/[0.08] text-xs font-semibold text-zinc-300 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Refresh Data</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className="flex items-center gap-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-3 text-sm font-medium text-emerald-300"
          role="status"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Quick Stats Grid (Admin ONLY — hidden from Editors) */}
      {isAdmin && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl bg-[#16161E] border border-white/[0.06] p-4 sm:p-5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>{card.label}</span>
                  <Icon className="w-4 h-4 text-[#F59E0B]" />
                </div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                  {card.value}
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">{card.sub}</p>
              </div>
            );
          })}
        </section>
      )}

      {/* Admin Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form 1: Create New Series */}
        <form
          onSubmit={handleSeriesSubmit}
          className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-4"
        >
          <div className="pb-3 border-b border-white/[0.06]">
            <h2 className="font-display text-lg font-bold text-white">
              Create New Series
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Appears immediately on the Home catalogue grid.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="series-title" className="block text-xs font-medium text-zinc-300">
              Series Title
            </label>
            <input
              id="series-title"
              type="text"
              required
              value={seriesTitle}
              onChange={(e) => setSeriesTitle(e.target.value)}
              placeholder="e.g., Maya Nagri: The Last Seal"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="series-desc" className="block text-xs font-medium text-zinc-300">
              Description / Synopsis
            </label>
            <textarea
              id="series-desc"
              rows={3}
              required
              value={seriesDesc}
              onChange={(e) => setSeriesDesc(e.target.value)}
              placeholder="Write a crisp hook for viewers..."
              className="w-full p-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="series-thumb-file" className="block text-xs font-medium text-zinc-300">
              Series Poster / Thumbnail
            </label>
            <label
              htmlFor="series-thumb-file"
              className="flex items-center gap-3 w-full p-3 rounded-xl border border-dashed border-white/[0.2] bg-[#0B0B0F] hover:border-[#F59E0B] cursor-pointer transition-colors"
            >
              {uploadingSeriesThumb ? (
                <span className="inline-flex w-12 h-16 items-center justify-center rounded-lg bg-[#16161E] border border-[#F59E0B]/40 text-[#F59E0B] shrink-0">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </span>
              ) : seriesLocalPreview || seriesThumbnailUrl ? (
                <img
                  src={seriesLocalPreview || seriesThumbnailUrl}
                  alt="Uploaded series thumbnail"
                  className="w-12 h-16 rounded-lg object-cover border border-emerald-500/40 shrink-0"
                />
              ) : (
                <span className="inline-flex w-12 h-16 items-center justify-center rounded-lg bg-[#16161E] border border-white/[0.08] text-[#F59E0B] shrink-0">
                  <ImagePlus className="w-5 h-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-200 truncate">
                  {uploadingSeriesThumb
                    ? 'Uploading to ImageKit...'
                    : seriesThumbnailUrl
                      ? seriesThumbFileName || 'Thumbnail uploaded'
                      : 'Select poster image to upload'}
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                  {seriesThumbnailUrl
                    ? 'Ready — saved to /kathaplay/thumbnails'
                    : 'Direct upload via ImageKit (JPG, PNG, WebP)'}
                </p>
              </div>
              <input
                id="series-thumb-file"
                type="file"
                accept="image/*"
                disabled={uploadingSeriesThumb}
                className="sr-only"
                onChange={handleSeriesThumbChange}
              />
            </label>
            {seriesThumbError && (
              <p className="text-xs text-red-400" role="alert">
                {seriesThumbError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="series-genres" className="block text-xs font-medium text-zinc-300">
                Genres (comma separated)
              </label>
              <input
                id="series-genres"
                type="text"
                value={seriesGenres}
                onChange={(e) => setSeriesGenres(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="series-price" className="block text-xs font-medium text-zinc-300">
                Series Pass Price (₹)
              </label>
              <input
                id="series-price"
                type="number"
                min={9}
                max={499}
                value={seriesPrice}
                onChange={(e) => setSeriesPrice(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="series-ad-limit" className="block text-xs font-medium text-zinc-300">
              Daily Ad-Unlock Limit <span className="text-zinc-500 font-normal">(0 = Unlimited)</span>
            </label>
            <input
              id="series-ad-limit"
              type="number"
              min={0}
              max={100}
              value={seriesAdLimit}
              onChange={(e) => setSeriesAdLimit(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          <button
            type="submit"
            disabled={savingSeries || uploadingSeriesThumb}
            className="w-full min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{savingSeries ? 'Creating...' : 'Create Series'}</span>
          </button>
        </form>

        {/* Right Column: Episode Creation Mode Selector OR Direct Upload Form */}
        {episodeMode === 'select' ? (
          <div className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-4">
            <div className="pb-3 border-b border-white/[0.06]">
              <h2 className="font-display text-lg font-bold text-white">
                Add Episode
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Choose a publishing mode to add a new episode to any series.
              </p>
            </div>

            {/* Card 1: Motion Episode Editor (Admin & Editor) */}
            <button
              type="button"
              onClick={() => setEpisodeMode('motion')}
              className="w-full text-left rounded-2xl bg-[#0B0B0F] hover:bg-[#1F1F29] border border-[#F59E0B]/40 p-4 sm:p-5 space-y-2 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-white group-hover:text-[#FBBF24]">
                  <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                  <span>Motion Episode Editor</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                  Recommended
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Upload manhwa panels, add MP3 voiceover, auto-sync timing, and add crisp subtitles with the simple 3-tab editor.
              </p>
            </button>

            {/* Card 2: Direct MP4 Upload (Cloudflare R2) — ADMIN ONLY */}
            {isAdmin && (
              r2Configured ? (
                <button
                  type="button"
                  onClick={() => setEpisodeMode('legacy')}
                  className="w-full text-left rounded-2xl bg-[#0B0B0F] hover:bg-[#1F1F29] border border-white/[0.1] p-4 sm:p-5 space-y-2 transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-white group-hover:text-[#FBBF24]">
                      <Upload className="w-4 h-4 text-[#F59E0B]" />
                      <span>Direct MP4 Upload (Cloudflare R2)</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                      Active
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Upload MP4 episodes directly to private Cloudflare R2 storage or link a YouTube Video ID.
                  </p>
                </button>
              ) : (
                <div className="w-full rounded-2xl bg-[#0B0B0F]/70 border border-dashed border-white/[0.12] p-4 sm:p-5 space-y-2 opacity-80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-300">
                      <Lock className="w-4 h-4 text-zinc-500" />
                      <span>Direct MP4 Upload (Cloudflare R2)</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/[0.06] text-zinc-400 text-[10px] font-bold">
                      Coming Soon
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    Configure R2 Billing &amp; set <code className="text-zinc-400">R2_BUCKET_NAME</code> on the backend to unlock direct presigned MP4 uploads.
                  </p>
                </div>
              )
            )}
            {/* Card 3: YouTube Embed Episode (Owner & Admin) */}
            <button
              type="button"
              onClick={() => setEpisodeMode('youtube')}
              className="w-full text-left rounded-2xl bg-[#0B0B0F] hover:bg-[#1F1F29] border border-red-500/35 p-4 sm:p-5 space-y-2 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-white group-hover:text-red-300">
                  <PlayCircle className="w-4 h-4 text-red-400" />
                  <span>YouTube Embed Episode</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                  Fast Upload
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Paste any YouTube watch, Shorts, or share URL to publish an episode instantly with live thumbnail preview.
              </p>
            </button>
          </div>
        ) : episodeMode === 'youtube' ? (
          <form
            onSubmit={handleYouTubeSubmit}
            className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.06]">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  YouTube Embed Episode
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Supports youtube.com/watch, youtu.be, embed, and Shorts links.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEpisodeMode('select')}
                className="text-xs font-semibold text-zinc-400 hover:text-white shrink-0"
              >
                Change Mode
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="yt-series" className="block text-xs font-medium text-zinc-300">
                Select Series
              </label>
              <select
                id="yt-series"
                value={ytSeriesId || seriesList[0]?.id || ''}
                onChange={(e) => setYtSeriesId(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
              >
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.episodes.length} eps)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="yt-num" className="block text-xs font-medium text-zinc-300">
                  Episode #
                </label>
                <input
                  id="yt-num"
                  type="number"
                  min={1}
                  value={ytNumber}
                  onChange={(e) => setYtNumber(e.target.value)}
                  placeholder="Auto"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="yt-dur" className="block text-xs font-medium text-zinc-300">
                  Duration
                </label>
                <input
                  id="yt-dur"
                  type="text"
                  value={ytDuration}
                  onChange={(e) => setYtDuration(e.target.value)}
                  placeholder="04:20"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="yt-access" className="block text-xs font-medium text-zinc-300">
                  Access
                </label>
                <select
                  id="yt-access"
                  value={ytAccess}
                  onChange={(e) => setYtAccess(e.target.value as AccessType)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
                >
                  <option value="free">Free</option>
                  <option value="locked">Locked</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="yt-title" className="block text-xs font-medium text-zinc-300">
                Episode Title
              </label>
              <input
                id="yt-title"
                type="text"
                required
                value={ytTitle}
                onChange={(e) => setYtTitle(e.target.value)}
                placeholder="e.g., Chapter 1: Awakening"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="yt-desc" className="block text-xs font-medium text-zinc-300">
                Short Description
              </label>
              <textarea
                id="yt-desc"
                rows={2}
                value={ytDesc}
                onChange={(e) => setYtDesc(e.target.value)}
                placeholder="Optional synopsis for viewers..."
                className="w-full p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="yt-url" className="block text-xs font-medium text-zinc-300">
                YouTube Video URL
              </label>
              <input
                id="yt-url"
                type="text"
                required
                value={ytUrl}
                onChange={(e) => setYtUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
              {ytPreviewId && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#0B0B0F] border border-emerald-500/30">
                  <img
                    src={`https://img.youtube.com/vi/${ytPreviewId}/mqdefault.jpg`}
                    alt="YouTube thumbnail preview"
                    className="w-24 h-14 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-emerald-300">Valid YouTube link detected</p>
                    <p className="text-[11px] text-zinc-400 font-mono truncate">ID: {ytPreviewId}</p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingYt || !ytPreviewId}
              className="w-full min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-50 text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{savingYt ? 'Publishing...' : 'Publish YouTube Episode'}</span>
            </button>
          </form>
        ) : (
        <form
          onSubmit={handleEpisodeSubmit}
          className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.06]">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Add Episode (R2 / YouTube)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Supports Cloudflare R2 direct MP4 upload and YouTube Video IDs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEpisodeMode('select')}
              className="text-xs font-semibold text-zinc-400 hover:text-white shrink-0"
            >
              Change Mode
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ep-series" className="block text-xs font-medium text-zinc-300">
              Target Series
            </label>
            <select
              id="ep-series"
              value={epSeriesId || seriesList[0]?.id || ''}
              onChange={(e) => setEpSeriesId(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
            >
              {seriesList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.episodes.length} eps)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="ep-number" className="block text-xs font-medium text-zinc-300">
                Episode #
              </label>
              <input
                id="ep-number"
                type="number"
                min={1}
                value={epNumber}
                onChange={(e) => setEpNumber(e.target.value)}
                placeholder="Auto"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="col-span-2 space-y-1.5">
              <label htmlFor="ep-duration" className="block text-xs font-medium text-zinc-300">
                Duration
              </label>
              <input
                id="ep-duration"
                type="text"
                value={epDuration}
                onChange={(e) => setEpDuration(e.target.value)}
                placeholder="04:15"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white tabular-nums focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ep-title" className="block text-xs font-medium text-zinc-300">
              Episode Title
            </label>
            <input
              id="ep-title"
              type="text"
              required
              value={epTitle}
              onChange={(e) => setEpTitle(e.target.value)}
              placeholder="e.g., Aakhri Daav (Special Episode)"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="ep-access" className="block text-xs font-medium text-zinc-300">
                Access Type
              </label>
              <select
                id="ep-access"
                value={epAccessType}
                onChange={(e) => setEpAccessType(e.target.value as AccessType)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="free">Free</option>
                <option value="locked">Locked</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ep-source" className="block text-xs font-medium text-zinc-300">
                Source Type
              </label>
              <select
                id="ep-source"
                value={epSourceType}
                onChange={(e) => setEpSourceType(e.target.value as VideoSource)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="youtube">YouTube Video ID</option>
                <option value="r2">Cloudflare R2 Video URL</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ep-source-val" className="block text-xs font-medium text-zinc-300">
              {epSourceType === 'youtube' ? 'YouTube Video ID or URL' : 'R2 Object Key (optional if uploading MP4)'}
            </label>
            <input
              id="ep-source-val"
              type="text"
              value={epSourceValue}
              onChange={(e) => setEpSourceValue(e.target.value)}
              placeholder={
                epSourceType === 'youtube'
                  ? 'e.g., aqz-KE-bpKQ'
                  : 'series/<id>/ep-4.mp4'
              }
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>

          {epSourceType === 'r2' && (
            <div className="space-y-2">
              <label
                htmlFor="ep-video-file"
                className="flex items-center justify-center gap-2 w-full min-h-[48px] px-3.5 rounded-xl border border-dashed border-white/[0.2] bg-[#0B0B0F] hover:border-[#F59E0B] text-xs font-medium text-zinc-300 cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <span className="truncate">
                  {epVideoFile ? epVideoFile.name : 'Select MP4 to upload directly to Cloudflare R2'}
                </span>
                <input
                  id="ep-video-file"
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setEpVideoFile(file);
                    setUploadError(null);
                  }}
                />
              </label>

              {uploadProgress !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                    <span>Uploading directly to R2...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#F59E0B] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadError && (
                <p className="text-xs text-red-400" role="alert">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="ep-thumb-file" className="block text-xs font-medium text-zinc-300">
              Episode Thumbnail (Optional)
            </label>
            <label
              htmlFor="ep-thumb-file"
              className="flex items-center gap-3 w-full p-2.5 rounded-xl border border-dashed border-white/[0.2] bg-[#0B0B0F] hover:border-[#F59E0B] cursor-pointer transition-colors"
            >
              {uploadingEpThumb ? (
                <span className="inline-flex w-14 h-10 items-center justify-center rounded-lg bg-[#16161E] border border-[#F59E0B]/40 text-[#F59E0B] shrink-0">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </span>
              ) : epLocalPreview || epThumbnailUrl ? (
                <img
                  src={epLocalPreview || epThumbnailUrl}
                  alt="Uploaded episode thumbnail"
                  className="w-14 h-10 rounded-lg object-cover border border-emerald-500/40 shrink-0"
                />
              ) : (
                <span className="inline-flex w-14 h-10 items-center justify-center rounded-lg bg-[#16161E] border border-white/[0.08] text-[#F59E0B] shrink-0">
                  <ImagePlus className="w-4 h-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-200 truncate">
                  {uploadingEpThumb
                    ? 'Uploading to ImageKit...'
                    : epThumbnailUrl
                      ? epThumbFileName || 'Thumbnail uploaded'
                      : 'Upload episode thumbnail'}
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {epThumbnailUrl ? 'Saved to /kathaplay/thumbnails' : 'Defaults to series poster'}
                </p>
              </div>
              <input
                id="ep-thumb-file"
                type="file"
                accept="image/*"
                disabled={uploadingEpThumb}
                className="sr-only"
                onChange={handleEpisodeThumbChange}
              />
            </label>
            {epThumbError && (
              <p className="text-xs text-red-400" role="alert">
                {epThumbError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={savingEpisode || uploadingEpThumb}
            className="w-full min-h-[44px] rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-60 text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{savingEpisode ? 'Adding...' : 'Add Episode'}</span>
          </button>
        </form>
        )}
      </div>

      {/* Saved Drafts (from StoryMotion Studio or unfinished episodes) */}
      <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <FileEdit className="w-4 h-4 text-[#F59E0B]" />
              <span>Saved Drafts</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Unpublished episodes exported from StoryMotion Studio. Open any draft to add MP3 audio, Auto-Sync, and publish.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDrafts}
            className="min-h-[34px] px-3 rounded-lg bg-[#0B0B0F] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-zinc-300 whitespace-nowrap shrink-0"
          >
            Refresh
          </button>
        </div>

        {loadingDrafts ? (
          <div className="py-6 text-center text-xs text-zinc-400 animate-pulse">
            Loading saved drafts...
          </div>
        ) : drafts.length === 0 ? (
          <p className="py-4 text-xs text-zinc-500">
            No saved drafts yet. Export an episode from StoryMotion Studio to see it here.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {drafts.map((draft) => {
              const panelCount = draft.motionData?.slides?.length || 0;
              return (
                <div
                  key={draft.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#0B0B0F] border border-white/[0.08] p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-[#F59E0B] tabular-nums">
                      <span className="truncate">{draft.seriesTitle}</span>
                      <span className="text-zinc-600" aria-hidden="true">·</span>
                      <span>EP {draft.episodeNumber}</span>
                    </div>
                    <p className="text-sm font-semibold text-white truncate">{draft.title}</p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {panelCount} panel{panelCount === 1 ? '' : 's'}
                      {draft.motionData?.audioUrl ? ' · Audio attached' : ' · Needs MP3 audio'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDraft(draft);
                        setEpisodeMode('motion');
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      Open in Motion Editor
                    </button>
                    <button
                      type="button"
                      disabled={deletingDraftId === draft.id}
                      onClick={() => handleDeleteDraft(draft)}
                      aria-label={`Delete draft ${draft.title}`}
                      title={`Delete "${draft.title}"`}
                      className="inline-flex items-center justify-center w-[38px] h-[38px] rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-60 transition-colors shrink-0"
                    >
                      {deletingDraftId === draft.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Catalogue Table */}
      <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06]">
          <h2 className="font-display text-base font-bold text-white">
            Catalogue Overview
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-xs text-zinc-400">
                <th className="px-5 py-3 font-medium">Series</th>
                <th className="px-4 py-3 font-medium">Episodes</th>
                <th className="px-4 py-3 font-medium">Free</th>
                <th className="px-4 py-3 font-medium">Pass Price</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {seriesList.map((series) => {
                const freeCount = series.episodes.filter((e) => e.accessType === 'free').length;
                return (
                  <tr key={series.id} className="hover:bg-[#1F1F29]/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-white whitespace-nowrap">{series.title}</p>
                      <p className="text-xs text-zinc-500">{series.genres.join(', ')}</p>
                    </td>
                    <td className="px-4 py-3.5 text-zinc-300 tabular-nums">
                      {series.episodes.length}
                    </td>
                    <td className="px-4 py-3.5 text-emerald-400 tabular-nums">{freeCount}</td>
                    <td className="px-4 py-3.5 text-zinc-200 tabular-nums">
                      ₹{series.seriesPassPrice}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenSeries(series.id)}
                          className="text-xs font-semibold text-[#F59E0B] hover:text-[#FBBF24] whitespace-nowrap"
                        >
                          Manage
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSeries(series)}
                            aria-label={`Delete ${series.title}`}
                            className="text-zinc-500 hover:text-red-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Series & Views Analytics (Owner ONLY — hidden from Editors) */}
      {isAdmin && <AdminViewsAnalytics />}

      {/* Monetization & Ads Manager (Owner ONLY — hidden from Editors) */}
      {isAdmin && <AdminAdsManager onSaved={onAdConfigUpdated} />}

      {/* Pre-Publish Review Modal for YouTube Embed Episodes */}
      <PrePublishModal
        isOpen={Boolean(ytReviewSummary)}
        summary={ytReviewSummary}
        publishing={savingYt}
        onBackToEdit={() => setYtReviewSummary(null)}
        onConfirmPublish={confirmYouTubePublish}
      />

      {/* Manage Team / Editors (Admin ONLY — hidden from Editors) */}
      {isAdmin && (
        <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/[0.06]">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#F59E0B]" />
                <span>Manage Team / Editors</span>
              </h2>
              <p className="text-xs text-zinc-400">
                Added emails automatically receive Editor access on sign up or sign in. Editors can create/edit series and upload episodes only.
              </p>
            </div>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-[#F59E0B]/15 text-[#FBBF24] text-[11px] font-semibold whitespace-nowrap">
              Super Admin: {superAdminEmail}
            </span>
          </div>

          <form onSubmit={handleAddEditor} className="flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              required
              value={editorEmailInput}
              onChange={(e) => setEditorEmailInput(e.target.value)}
              placeholder="editor@example.com"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0B0B0F] border border-white/[0.1] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F59E0B]"
            />
            <button
              type="submit"
              disabled={savingEditor}
              className="min-h-[42px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-60 text-[#0B0B0F] text-sm font-bold transition-colors whitespace-nowrap shrink-0"
            >
              {savingEditor ? 'Adding...' : 'Add Editor'}
            </button>
          </form>

          {editorError && (
            <p className="text-xs text-red-400" role="alert">
              {editorError}
            </p>
          )}

          {editors.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No editors added yet. Add an email above to grant Editor Studio access.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl bg-[#0B0B0F] border border-white/[0.06]">
              {editors.map((editor) => (
                <div
                  key={editor.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{editor.email}</p>
                    <p className="text-[11px] text-zinc-500">
                      Role: editor · Added {new Date(editor.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveEditor(editor.email)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-white/[0.05] hover:bg-red-500/20 text-xs font-semibold text-zinc-300 hover:text-red-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
