import crypto from 'node:crypto';
import sharp from 'sharp';
import {
  MOVIE_FRAME_COUNT,
  MOVIE_FRAME_PENALTIES,
  MOVIE_FRAMES_CATEGORY,
  SERIES_FRAMES_CATEGORY,
} from '../src/shared/types.ts';
import type { MovieFrameClues, MovieFrameReveal, QuizQuestion } from '../src/shared/types.ts';
import { MOVIE_FRAMES_BY_ID, MOVIE_FRAMES_CATALOG } from './movieFramesCatalog.ts';
import type { MovieFrameEntry } from './movieFramesCatalog.ts';
import { SERIES_FRAMES_BY_ID, SERIES_FRAMES_CATALOG } from './seriesFramesCatalog.ts';
import type { SeriesFrameEntry } from './seriesFramesCatalog.ts';
import {
  getMovieFrameR2Url,
  startMovieFramesR2BackgroundSync,
  uploadFrameToR2,
} from './movieFramesR2.ts';

const ALLOWED_MOVIE_FRAME_PREFIX = 'https://film-grab.com/wp-content/uploads/';
const ALLOWED_SERIES_FRAME_PREFIX = 'https://static.tvmaze.com/uploads/images/';
const MAX_IMAGE_CACHE_ENTRIES = 200;
const FETCH_TIMEOUT_MS = 9000;
const WEBP_MAX_WIDTH = 1280;
const WEBP_QUALITY = 78;

/** Gentle progressive framing for TV series stills: challenging yet sharp & playable from Image 1. */
const SERIES_PROGRESSIVE_CROP_RATIOS: readonly number[] = [0.72, 0.86, 1, 1, 1];

export interface CachedMovieImage {
  buffer: Buffer;
  contentType: string;
  etag: string;
}

export interface UnifiedFrameEntry {
  id: string;
  kind: 'movie' | 'series';
  title: string;
  year: number;
  credit: string;
  frames: [string, string, string, string, string];
}

const imageCache = new Map<string, CachedMovieImage>();
const inFlightFetches = new Map<string, Promise<CachedMovieImage | null>>();

export function getMovieFrameEntryById(id: string | undefined): UnifiedFrameEntry | undefined {
  if (!id) return undefined;
  const movie = MOVIE_FRAMES_BY_ID.get(id);
  if (movie) {
    return {
      id: movie.id,
      kind: 'movie',
      title: movie.title,
      year: movie.year,
      credit: movie.director,
      frames: movie.frames,
    };
  }
  const series = SERIES_FRAMES_BY_ID.get(id);
  if (series) {
    return {
      id: series.id,
      kind: 'series',
      title: series.title,
      year: series.year,
      credit: series.network,
      frames: series.frames,
    };
  }
  return undefined;
}

export function buildMovieFrameClues(
  basePoints: number,
  maxSpeedBonus: number,
  revealedCount = 1,
  mediaKind: 'movie' | 'series' = 'movie',
): MovieFrameClues {
  return {
    frameCount: MOVIE_FRAME_COUNT,
    basePoints,
    maxSpeedBonus,
    framePenalties: [...MOVIE_FRAME_PENALTIES],
    revealedCount: Math.max(1, Math.min(MOVIE_FRAME_COUNT, revealedCount)),
    mediaKind,
  };
}

export function buildMovieFrameReveal(
  frameId: string | undefined,
  framesUsed?: number,
): MovieFrameReveal | undefined {
  const entry = getMovieFrameEntryById(frameId);
  if (!entry) return undefined;
  return {
    title: entry.title,
    year: entry.year,
    director: entry.credit,
    frameCount: MOVIE_FRAME_COUNT,
    framesUsed,
    mediaKind: entry.kind,
  };
}

function buildAcceptedVariants(title: string, aliases: string[]): string[] {
  const set = new Set<string>();
  const add = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed) set.add(trimmed);
  };
  add(title);
  for (const alias of aliases) {
    add(alias);
  }
  const colonIdx = title.indexOf(' : ');
  if (colonIdx >= 4) {
    add(title.slice(0, colonIdx));
  }
  return Array.from(set);
}

function toMovieQuestion(entry: MovieFrameEntry): QuizQuestion {
  return {
    id: entry.id,
    theme: 'Cinéma & Séries',
    category: MOVIE_FRAMES_CATEGORY,
    difficulty: entry.difficulty,
    prompt: 'Quel est ce film d’après ces images ?',
    answerMode: 'free',
    mediaType: 'none',
    acceptedAnswers: buildAcceptedVariants(entry.title, entry.aliases),
    correctAnswerDisplay: entry.title,
    movieFrameId: entry.id,
    explanation: `${entry.title} (${entry.year}) — réalisé par ${entry.director}.`,
  };
}

function toSeriesQuestion(entry: SeriesFrameEntry): QuizQuestion {
  return {
    id: entry.id,
    theme: 'Cinéma & Séries',
    category: SERIES_FRAMES_CATEGORY,
    difficulty: entry.difficulty,
    prompt: 'Quelle est cette série d’après ces images ?',
    answerMode: 'free',
    mediaType: 'none',
    acceptedAnswers: buildAcceptedVariants(entry.title, entry.aliases),
    correctAnswerDisplay: entry.title,
    movieFrameId: entry.id,
    explanation: `${entry.title} (${entry.year}) — diffusée sur ${entry.network}.`,
  };
}

export const MOVIE_FRAMES_QUESTIONS: QuizQuestion[] = MOVIE_FRAMES_CATALOG.map(toMovieQuestion);
export const SERIES_FRAMES_QUESTIONS: QuizQuestion[] = SERIES_FRAMES_CATALOG.map(toSeriesQuestion);

function setCachedImage(key: string, value: CachedMovieImage): void {
  if (imageCache.has(key)) {
    imageCache.delete(key);
  } else if (imageCache.size >= MAX_IMAGE_CACHE_ENTRIES) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey) imageCache.delete(oldestKey);
  }
  imageCache.set(key, value);
}

function computeRegionInterestScore(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
  left: number,
  top: number,
  boxW: number,
  boxH: number,
): number {
  let sum = 0;
  let sumSq = 0;
  let edgeSum = 0;
  let count = 0;
  const xEnd = Math.min(width - 1, left + boxW);
  const yEnd = Math.min(height - 1, top + boxH);
  for (let y = top; y < yEnd; y += 1) {
    for (let x = left; x < xEnd; x += 1) {
      const i = (y * width + x) * channels;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += lum;
      sumSq += lum * lum;
      if (x + 1 < xEnd) {
        const ir = i + channels;
        const lumR = 0.299 * data[ir] + 0.587 * data[ir + 1] + 0.114 * data[ir + 2];
        edgeSum += Math.abs(lum - lumR);
      }
      if (y + 1 < yEnd) {
        const ib = i + width * channels;
        const lumB = 0.299 * data[ib] + 0.587 * data[ib + 1] + 0.114 * data[ib + 2];
        edgeSum += Math.abs(lum - lumB);
      }
      count += 1;
    }
  }
  if (count === 0) return 0;
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const stdev = Math.sqrt(variance);
  const edgeMean = edgeSum / (count * 2);

  // Heavily penalize empty black shadows, letterbox bars, or blown-out white sky
  let exposureFactor = 1;
  if (mean < 22) exposureFactor = 0.15;
  else if (mean < 40) exposureFactor = 0.55;
  else if (mean > 232) exposureFactor = 0.25;
  else if (mean > 210) exposureFactor = 0.65;

  return (stdev * 0.55 + edgeMean * 1.65) * exposureFactor;
}

/**
 * Selects a crisp off-center region avoiding the dead-center hero face where TVmaze stills
 * typically place the main character. Returns extract coordinates in original image pixels.
 */
export async function computeSeriesProgressiveCrop(
  rawBuffer: Buffer,
  frameId: string,
  frameIndex: number,
): Promise<{ left: number; top: number; width: number; height: number } | null> {
  const ratio = SERIES_PROGRESSIVE_CROP_RATIOS[frameIndex] ?? 1;
  if (ratio >= 0.99) return null;

  const meta = await sharp(rawBuffer).metadata();
  const origW = meta.width ?? 0;
  const origH = meta.height ?? 0;
  if (origW < 320 || origH < 180) return null;

  const cropW = Math.max(160, Math.min(origW, Math.round(origW * ratio)));
  const cropH = Math.max(90, Math.min(origH, Math.round(origH * ratio)));
  const maxX = Math.max(0, origW - cropW);
  const maxY = Math.max(0, origH - cropH);

  // Analyze on a tiny raw thumbnail for speed (zero perceptible CPU impact)
  const sampleW = 96;
  const sampleH = Math.max(40, Math.round((origH / origW) * sampleW));
  const { data, info } = await sharp(rawBuffer)
    .resize(sampleW, sampleH, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const seedHash = crypto
    .createHash('sha1')
    .update(`${frameId}:${frameIndex}`)
    .digest()[0];

  // Balanced candidate regions that prefer crisp, legible subjects over empty dark corners or bokeh
  const anchors: Array<[number, number]> =
    frameIndex === 0
      ? [
          [0.0, 0.45], // left-weighted wide crop
          [1.0, 0.45], // right-weighted wide crop
          [0.5, 0.25], // upper-center
          [0.5, 0.45], // mid-center
          [0.5, 0.35], // balanced upper-mid fallback
        ]
      : [
          [0.15, 0.5],
          [0.85, 0.5],
          [0.5, 0.5],
        ];

  let bestScore = -1;
  let bestRect = {
    left: Math.round(maxX * 0.5),
    top: Math.round(maxY * 0.5),
    width: cropW,
    height: cropH,
  };

  for (let i = 0; i < anchors.length; i += 1) {
    const [fx, fy] = anchors[(i + seedHash) % anchors.length];
    const left = Math.max(0, Math.min(maxX, Math.round(maxX * fx)));
    const top = Math.max(0, Math.min(maxY, Math.round(maxY * fy)));

    const sLeft = Math.floor((left / origW) * info.width);
    const sTop = Math.floor((top / origH) * info.height);
    const sBoxW = Math.max(8, Math.round((cropW / origW) * info.width));
    const sBoxH = Math.max(6, Math.round((cropH / origH) * info.height));

    const score = computeRegionInterestScore(
      data,
      info.width,
      info.height,
      info.channels,
      sLeft,
      sTop,
      sBoxW,
      sBoxH,
    );
    if (score > bestScore) {
      bestScore = score;
      bestRect = { left, top, width: cropW, height: cropH };
    }
  }

  return bestRect;
}

async function optimizeToWebp(
  rawBuffer: Buffer,
  fallbackMime: string,
  cropRect?: { left: number; top: number; width: number; height: number } | null,
): Promise<{ buffer: Buffer; contentType: string }> {
  try {
    let pipeline = sharp(rawBuffer);
    if (cropRect) {
      pipeline = pipeline.extract(cropRect);
    }
    const optimized = await pipeline
      .resize({ width: WEBP_MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY, effort: 4 })
      .toBuffer();
    if (optimized.byteLength > 0 && (Boolean(cropRect) || optimized.byteLength < rawBuffer.byteLength)) {
      return { buffer: optimized, contentType: 'image/webp' };
    }
  } catch {
    // Fallback to original buffer only when no progressive crop was required
    if (cropRect) {
      throw new Error('Progressive crop failed');
    }
  }
  return { buffer: rawBuffer, contentType: fallbackMime };
}

export async function fetchMovieFrameImage(
  frameId: string,
  frameIndex: number,
  options?: { skipR2Upload?: boolean },
): Promise<CachedMovieImage | null> {
  if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex >= MOVIE_FRAME_COUNT) {
    return null;
  }
  const entry = getMovieFrameEntryById(frameId);
  if (!entry) return null;
  const sourceUrl = entry.frames[frameIndex];
  const allowedPrefix =
    entry.kind === 'series' ? ALLOWED_SERIES_FRAME_PREFIX : ALLOWED_MOVIE_FRAME_PREFIX;
  if (!sourceUrl || !sourceUrl.startsWith(allowedPrefix)) {
    return null;
  }

  const cacheKey = `${frameId}:${frameIndex}`;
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
          ...(entry.kind === 'movie' ? { Referer: 'https://film-grab.com/' } : {}),
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const mime = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
      if (!mime.startsWith('image/')) return null;
      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 8 * 1024 * 1024) return null;

      const rawBuffer = Buffer.from(arrayBuf);
      const cropRect =
        entry.kind === 'series'
          ? await computeSeriesProgressiveCrop(rawBuffer, frameId, frameIndex)
          : null;
      const { buffer, contentType } = await optimizeToWebp(rawBuffer, mime, cropRect);
      const etag = `"mf-${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16)}"`;
      const result: CachedMovieImage = { buffer, contentType, etag };
      setCachedImage(cacheKey, result);

      // Opportunistically push to R2 if configured and not already triggered by background sync
      if (!options?.skipR2Upload && contentType === 'image/webp' && !getMovieFrameR2Url(frameId, frameIndex)) {
        void uploadFrameToR2(frameId, frameIndex, buffer);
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
  startMovieFramesR2BackgroundSync((frameId, frameIndex) =>
    fetchMovieFrameImage(frameId, frameIndex, { skipR2Upload: true }),
  );
}
