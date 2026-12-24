const FALLBACK_IMAGEKIT_ENDPOINT = 'https://ik.imagekit.io/kxhctg5mr';

export function resolveImageKitEndpoint(): string {
  const raw = (import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT || FALLBACK_IMAGEKIT_ENDPOINT).trim();
  return raw.replace(/\/+$/, '');
}

/**
 * Normalizes a slide image URL from a draft or published episode.
 * - Accepts `imageUrl`, `url`, or `src` fields on a slide object.
 * - If the value starts with `/` (ImageKit relative filePath), prepends VITE_IMAGEKIT_URL_ENDPOINT.
 */
export function normalizeSlideImageUrl(
  slideOrUrl?: string | { imageUrl?: string; url?: string; src?: string } | null
): string {
  const raw =
    typeof slideOrUrl === 'string'
      ? slideOrUrl
      : slideOrUrl?.imageUrl || slideOrUrl?.url || slideOrUrl?.src || '';

  const trimmed = String(raw).trim();
  if (!trimmed) return '';

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${resolveImageKitEndpoint()}${trimmed}`;
  }

  return trimmed;
}
