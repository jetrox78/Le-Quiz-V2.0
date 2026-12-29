import crypto from 'node:crypto';
import sharp from 'sharp';
import {
  MOVIE_FRAME_COUNT,
  MOVIE_FRAME_PENALTIES,
  MOVIE_FRAMES_CATEGORY,
} from '../src/shared/types.ts';
import type { MovieFrameClues, MovieFrameReveal, QuizQuestion } from '../src/shared/types.ts';
import { MOVIE_FRAMES_BY_ID, MOVIE_FRAMES_CATALOG } from './movieFramesCatalog.ts';
import type { MovieFrameEntry } from './movieFramesCatalog.ts';
import {
  getMovieFrameR2Url,
  startMovieFramesR2BackgroundSync,
  uploadFrameToR2,
} from './movieFramesR2.ts';

const ALLOWED_FRAME_PREFIX = 'https://film-grab.com/wp-content/uploads/';
const MAX_IMAGE_CACHE_ENTRIES = 160;
const FETCH_TIMEOUT_MS = 9000;
const WEBP_MAX_WIDTH = 1280;
const WEBP_QUALITY = 78;

export interface CachedMovieImage {
  buffer: Buffer;
  contentType: string;
  etag: string;
}

const imageCache = new Map<string, CachedMovieImage>();
const inFlightFetches = new Map<string, Promise<CachedMovieImage | null>>();

export function getMovieFrameEntryById(id: string | undefined): MovieFrameEntry | undefined {
  if (!id) return undefined;
  return MOVIE_FRAMES_BY_ID.get(id);
}

export function buildMovieFrameClues(
  basePoints: number,
  maxSpeedBonus: number,
  revealedCount = 1,
): MovieFrameClues {
  return {
    frameCount: MOVIE_FRAME_COUNT,
    basePoints,
    maxSpeedBonus,
    framePenalties: [...MOVIE_FRAME_PENALTIES],
    revealedCount: Math.max(1, Math.min(MOVIE_FRAME_COUNT, revealedCount)),
  };
}

export function buildMovieFrameReveal(
  movieFrameId: string | undefined,
  framesUsed?: number,
): MovieFrameReveal | undefined {
  const entry = getMovieFrameEntryById(movieFrameId);
  if (!entry) return undefined;
  return {
    title: entry.title,
    year: entry.year,
    director: entry.director,
    frameCount: MOVIE_FRAME_COUNT,
    framesUsed,
  };
}

function buildMovieAcceptedAnswers(entry: MovieFrameEntry): string[] {
  const set = new Set<string>();
  const add = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed) set.add(trimmed);
  };
  add(entry.title);
  for (const alias of entry.aliases) {
    add(alias);
  }
  const colonIdx = entry.title.indexOf(' : ');
  if (colonIdx >= 4) {
    add(entry.title.slice(0, colonIdx));
  }
  return Array.from(set);
}

export const MOVIE_FRAMES_QUESTIONS: QuizQuestion[] = MOVIE_FRAMES_CATALOG.map((entry) => ({
  id: entry.id,
  theme: 'Divertissement',
  category: MOVIE_FRAMES_CATEGORY,
  difficulty: entry.difficulty,
  prompt: 'Quel est ce film d’après ces images ?',
  answerMode: 'free',
  mediaType: 'none',
  acceptedAnswers: buildMovieAcceptedAnswers(entry),
  correctAnswerDisplay: entry.title,
  movieFrameId: entry.id,
  explanation: `${entry.title} (${entry.year}) — réalisé par ${entry.director}.`,
}));

function setCachedImage(key: string, value: CachedMovieImage): void {
  if (imageCache.has(key)) {
    imageCache.delete(key);
  } else if (imageCache.size >= MAX_IMAGE_CACHE_ENTRIES) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey) imageCache.delete(oldestKey);
  }
  imageCache.set(key, value);
}

async function optimizeToWebp(rawBuffer: Buffer, fallbackMime: string): Promise<{ buffer: Buffer; contentType: string }> {
  try {
    const optimized = await sharp(rawBuffer)
      .resize({ width: WEBP_MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY, effort: 4 })
      .toBuffer();
    if (optimized.byteLength > 0 && optimized.byteLength < rawBuffer.byteLength) {
      return { buffer: optimized, contentType: 'image/webp' };
    }
  } catch {
    // Fallback to original buffer if sharp cannot decode this image
  }
  return { buffer: rawBuffer, contentType: fallbackMime };
}

export async function fetchMovieFrameImage(
  movieId: string,
  frameIndex: number,
  options?: { skipR2Upload?: boolean },
): Promise<CachedMovieImage | null> {
  if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex >= MOVIE_FRAME_COUNT) {
    return null;
  }
  const entry = MOVIE_FRAMES_BY_ID.get(movieId);
  if (!entry) return null;
  const sourceUrl = entry.frames[frameIndex];
  if (!sourceUrl || !sourceUrl.startsWith(ALLOWED_FRAME_PREFIX)) {
    return null;
  }

  const cacheKey = `${movieId}:${frameIndex}`;
  const cached = imageCache.get(cacheKey);
  if (cached) {
    imageCache.delete(cacheKey);
    imageCache.set(cacheKey, cached);
    return cached;
  }

  const existing = inFlightFetches.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<CachedMovieImage | null> => {
    try {
      const res = await fetch(sourceUrl, {
        headers: {
          Accept: 'image/jpeg,image/webp,image/png,image/*;q=0.8',
          Referer: 'https://film-grab.com/',
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const mime = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
      if (!mime.startsWith('image/')) return null;
      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 5 * 1024 * 1024) return null;

      const rawBuffer = Buffer.from(arrayBuf);
      const { buffer, contentType } = await optimizeToWebp(rawBuffer, mime);
      const etag = `"mf-${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16)}"`;
      const result: CachedMovieImage = { buffer, contentType, etag };
      setCachedImage(cacheKey, result);

      // Opportunistically push to R2 if configured and not already triggered by background sync
      if (!options?.skipR2Upload && contentType === 'image/webp' && !getMovieFrameR2Url(movieId, frameIndex)) {
        void uploadFrameToR2(movieId, frameIndex, buffer);
      }

      return result;
    } catch {
      return null;
    } finally {
      inFlightFetches.delete(cacheKey);
    }
  })();

  inFlightFetches.set(cacheKey, task);
  return task;
}

export { getMovieFrameR2Url };

export function initMovieFramesR2Sync(): void {
  startMovieFramesR2BackgroundSync((movieId, frameIndex) =>
    fetchMovieFrameImage(movieId, frameIndex, { skipR2Upload: true }),
  );
}
