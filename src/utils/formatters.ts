/**
 * Formats view counts cleanly for public 1K+ badges (1K, 1.2K, 10.5K, 1M).
 */
export function formatCompactViews(count = 0): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return n.toLocaleString('en-IN');
}

/**
 * Proper singular/plural label for episode counts ("1 Episode" vs "12 Episodes").
 */
export function formatEpisodeCount(count = 0): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return `${n} ${n === 1 ? 'Episode' : 'Episodes'}`;
}

/**
 * Smart duration formatter:
 *  - >= 60 mins -> "1h 53m" (or "2h")
 *  - < 60 mins  -> "MM:SS"
 */
export function formatSmartDuration(durationSeconds?: number, fallbackStr?: string): string {
  let total = Number(durationSeconds || 0);
  if ((!Number.isFinite(total) || total <= 0) && fallbackStr) {
    const parts = fallbackStr.split(':').map((p) => Number(p));
    if (parts.length === 2 && parts.every((p) => Number.isFinite(p))) {
      total = parts[0] * 60 + parts[1];
    } else if (parts.length === 3 && parts.every((p) => Number.isFinite(p))) {
      total = parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  if (!Number.isFinite(total) || total <= 0) return fallbackStr || '04:00';
  const secs = Math.floor(total);
  if (secs >= 3600) {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
