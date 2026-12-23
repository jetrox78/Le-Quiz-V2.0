const LEGACY_MEDIA_HOST = 'media.lequizz.online';
const PRIMARY_MEDIA_HOST = 'media.le-quiz.fr';

/**
 * Rewrites legacy media.lequizz.online URLs to media.le-quiz.fr so assets are
 * served from the primary domain directly by Cloudflare (bypassing corporate
 * firewalls that block .online domains while keeping zero load on the app server).
 */
export function normalizeMediaUrl(raw: string | undefined | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/')) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.toLowerCase() === LEGACY_MEDIA_HOST
    ) {
      parsed.protocol = 'https:';
      parsed.hostname = PRIMARY_MEDIA_HOST;
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}
