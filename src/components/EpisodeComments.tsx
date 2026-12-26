import React, { useEffect, useState } from 'react';
import { Heart, Loader2, MessageSquare, Pin, Send, Trash2 } from 'lucide-react';
import type { EpisodeComment, UserState } from '../types';
import {
  deleteComment,
  getEpisodeComments,
  postEpisodeComment,
  toggleCommentLike,
  toggleCommentPin,
} from '../services/api.js';

interface EpisodeCommentsProps {
  episodeId: string;
  userState: UserState;
  onOpenAuth?: () => void;
}

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const EpisodeComments: React.FC<EpisodeCommentsProps> = ({
  episodeId,
  userState,
  onOpenAuth,
}) => {
  const [comments, setComments] = useState<EpisodeComment[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isStaff = userState.role === 'admin' || userState.role === 'editor';
  const isAuthenticated = Boolean(userState.isAuthenticated);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    getEpisodeComments(episodeId)
      .then((res) => {
        if (!active) return;
        setComments(Array.isArray(res.comments) ? res.comments : []);
        setTotal(typeof res.total === 'number' ? res.total : res.comments?.length || 0);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load comments.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [episodeId]);

  const sortComments = (list: EpisodeComment[]) =>
    [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.length > 300) {
      setError('Comment must be 300 characters or fewer.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await postEpisodeComment(episodeId, trimmed);
      setComments((prev) => sortComments([res.comment, ...prev]));
      setTotal((prev) => prev + 1);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (comment: EpisodeComment) => {
    if (!isAuthenticated) {
      onOpenAuth?.();
      return;
    }
    setBusyId(comment.id);
    try {
      const res = await toggleCommentLike(comment.id);
      setComments((prev) => prev.map((c) => (c.id === comment.id ? res.comment : c)));
    } catch {
      // Ignore transient error
    } finally {
      setBusyId(null);
    }
  };

  const handlePin = async (comment: EpisodeComment) => {
    setBusyId(comment.id);
    try {
      const res = await toggleCommentPin(comment.id);
      setComments((prev) =>
        sortComments(
          prev.map((c) => {
            if (c.id === comment.id) return res.comment;
            if (res.comment.isPinned && c.isPinned) return { ...c, isPinned: false };
            return c;
          })
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update pin state.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (comment: EpisodeComment) => {
    const confirmed = window.confirm('Delete this comment? This cannot be undone.');
    if (!confirmed) return;
    setBusyId(comment.id);
    try {
      await deleteComment(comment.id);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete comment.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl bg-[#16161E] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquare className="w-4 h-4 text-[#F59E0B]" />
        <h2 className="font-display text-sm sm:text-base font-bold text-white tabular-nums">
          Comments ({total})
        </h2>
      </div>

      {/* Input box or guest CTA */}
      {isAuthenticated ? (
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="flex items-start gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/30 text-xs font-bold text-[#F59E0B] uppercase mt-0.5">
              {(userState.name || userState.email || 'U').slice(0, 1)}
            </span>
            <div className="flex-1 min-w-0">
              <textarea
                rows={2}
                maxLength={300}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Add a comment..."
                className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] focus:border-[#F59E0B]/60 focus:outline-none px-3 py-2 text-sm text-white placeholder:text-zinc-500 resize-none"
              />
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[11px] text-zinc-500 tabular-nums">{text.length}/300</span>
                <button
                  type="submit"
                  disabled={submitting || !text.trim()}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-45 disabled:cursor-not-allowed text-[#0B0B0F] text-xs font-bold transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Post</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => onOpenAuth?.()}
          className="w-full py-2.5 px-4 rounded-xl bg-[#0B0B0F] hover:bg-[#1F1F29] border border-white/[0.08] text-xs sm:text-sm font-medium text-zinc-300 transition-colors"
        >
          Sign in to join the discussion
        </button>
      )}

      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Comments List */}
      {loading ? (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="w-5 h-5 text-[#F59E0B] animate-spin" />
        </div>
      ) : comments.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-5">
          No comments yet. Be the first to share your thoughts!
        </p>
      ) : (
        <div className="space-y-2.5">
          {comments.map((c) => {
            const isAuthor = Boolean(userState.id && String(userState.id) === String(c.userId));
            const canDelete = isAuthor || isStaff;
            const initial = (c.userName || 'V').slice(0, 1).toUpperCase();
            const isBusy = busyId === c.id;

            return (
              <div
                key={c.id}
                className={`rounded-xl p-3 border transition-colors ${
                  c.isPinned
                    ? 'bg-[#F59E0B]/[0.06] border-[#F59E0B]/30'
                    : 'bg-[#0B0B0F]/75 border-white/[0.06]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-zinc-200">
                    {initial}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-white truncate max-w-[160px]">
                        {c.userName}
                      </span>

                      {c.userRole === 'admin' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[10px] font-bold text-[#F59E0B]">
                          Owner
                        </span>
                      )}
                      {c.userRole === 'editor' && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/20 border border-blue-400/35 text-[10px] font-bold text-blue-300">
                          Admin
                        </span>
                      )}
                      {c.isPinned && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-semibold text-amber-300">
                          <Pin className="w-2.5 h-2.5" />
                          Pinned
                        </span>
                      )}

                      <span className="text-[11px] text-zinc-500">
                        {formatRelativeTime(c.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-zinc-200 mt-1 whitespace-pre-wrap break-words leading-relaxed">
                      {c.text}
                    </p>

                    <div className="flex items-center gap-3 mt-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleLike(c)}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums transition-colors ${
                          c.likedByMe ? 'text-rose-400' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${c.likedByMe ? 'fill-current' : ''}`} />
                        <span>{c.likesCount}</span>
                      </button>

                      {isStaff && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePin(c)}
                          title={c.isPinned ? 'Unpin comment' : 'Pin comment'}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
                            c.isPinned ? 'text-[#F59E0B]' : 'text-zinc-400 hover:text-[#F59E0B]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                          <span>{c.isPinned ? 'Unpin' : 'Pin'}</span>
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(c)}
                          title="Delete comment"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
