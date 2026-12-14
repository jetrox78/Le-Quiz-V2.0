import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  ALL_BLINDTEST_V2_GENRE_IDS,
  ALL_DIFFICULTIES,
  BLINDTEST_V2_GENRES,
  ORDER_MUSIC_CATEGORY,
} from '../src/shared/types.ts';
import type {
  BlindtestV2AnswerMode,
  BlindtestV2GuessTarget,
  DeezerTrackDto,
  OrderMusicItem,
  QuestionDifficulty,
  QuizQuestion,
} from '../src/shared/types.ts';

interface CachedPreviewEntry {
  url: string;
  expiresAt: number;
}

interface GenreTrackEntry extends DeezerTrackDto {
  rank: number;
  cleanTitle: string;
  cleanArtist: string;
  genreId: string;
  difficulty: QuestionDifficulty;
}

interface CachedGenrePool {
  tracks: GenreTrackEntry[];
  fetchedAt: number;
  expiresAt: number;
}

interface GenrePlaylistSource {
  playlistIds: string[];
  fallbackQuery: string;
  targetTopCount: number;
  allowInstrumental?: boolean;
  preferTitleGuess?: boolean;
}

const PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const GENRE_POOL_CACHE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_ESTIMATED_GENRE_COUNT = 50;
const DEEZER_API_BASE = 'https://api.deezer.com';

const BLINDTEST_V2_SOURCES: Record<string, GenrePlaylistSource> = {
  // International
  intl_70s: {
    playlistIds: ['15902830623', '11379645844'],
    fallbackQuery: '70s greatest hits disco funk',
    targetTopCount: 60,
  },
  intl_80s: {
    playlistIds: ['16070083103'],
    fallbackQuery: '80s greatest hits',
    targetTopCount: 60,
  },
  intl_90s: {
    playlistIds: ['16003895063'],
    fallbackQuery: '90s greatest hits',
    targetTopCount: 60,
  },
  intl_2000s: {
    playlistIds: ['16082337223'],
    fallbackQuery: '2000s greatest hits',
    targetTopCount: 60,
  },
  intl_2010s: {
    playlistIds: ['10926593862', '8987657362'],
    fallbackQuery: '2010s greatest hits pop',
    targetTopCount: 60,
  },
  intl_pop: {
    playlistIds: ['16061010043'],
    fallbackQuery: 'greatest pop hits',
    targetTopCount: 60,
  },
  intl_rap_us: {
    playlistIds: ['12575067583'],
    fallbackQuery: 'rap us classics',
    targetTopCount: 60,
  },
  intl_rock: {
    playlistIds: ['4722338804'],
    fallbackQuery: 'classic rock hits',
    targetTopCount: 60,
  },
  intl_electro: {
    playlistIds: ['11093771822'],
    fallbackQuery: 'electro dance hits',
    targetTopCount: 60,
  },

  // Français
  fr_70s: {
    playlistIds: ['16048980843', '4745105464'],
    fallbackQuery: 'chanson francaise annees 70',
    targetTopCount: 60,
  },
  fr_80s: {
    playlistIds: ['13444312463'],
    fallbackQuery: 'tubes francais annees 80',
    targetTopCount: 60,
  },
  fr_90s: {
    playlistIds: ['16074489543', '6002098584'],
    fallbackQuery: 'tubes francais annees 90',
    targetTopCount: 60,
  },
  fr_2000s: {
    playlistIds: ['16035730283'],
    fallbackQuery: 'hits francais annees 2000',
    targetTopCount: 60,
  },
  fr_2010s: {
    playlistIds: ['16038222143'],
    fallbackQuery: 'hits francais 2010',
    targetTopCount: 60,
  },
  fr_variete: {
    playlistIds: ['15937071503'],
    fallbackQuery: 'variete francaise classiques',
    targetTopCount: 60,
  },
  fr_rap: {
    playlistIds: ['2897264566'],
    fallbackQuery: 'classiques rap francais',
    targetTopCount: 60,
  },
  fr_pop_rock: {
    playlistIds: ['10264369442'],
    fallbackQuery: 'classiques pop rock francais',
    targetTopCount: 60,
  },

  // Écrans & Cultures
  screen_cinema: {
    playlistIds: ['3251545986'],
    fallbackQuery: 'musiques de films cultes',
    targetTopCount: 60,
    allowInstrumental: true,
    preferTitleGuess: true,
  },
  screen_anime: {
    playlistIds: ['12564358403'],
    fallbackQuery: 'generique manga dessin anime',
    targetTopCount: 60,
    preferTitleGuess: true,
  },
  screen_games: {
    playlistIds: ['2221238426', '11891397541'],
    fallbackQuery: 'musique jeux video culte',
    targetTopCount: 60,
    allowInstrumental: true,
    preferTitleGuess: true,
  },
};

const GENRE_META_BY_ID = new Map(BLINDTEST_V2_GENRES.map((g) => [g.id, g]));

const NOISE_TRACK_RE =
  /\b(karaoke|karaoké|instrumental|tribute|cover version|lullaby|8-bit|ringtone|sped up|slowed|nightcore|re-recorded|in the style of|made famous by|originally performed)\b/i;

const SOUNDTRACK_NOISE_RE =
  /\b(karaoke|karaoké|tribute|lullaby|ringtone|sped up|slowed|nightcore|in the style of)\b/i;

const globalDeezer = globalThis as typeof globalThis & {
  __deezerPreviewCache?: Map<string, CachedPreviewEntry>;
  __deezerGenrePoolCache?: Map<string, CachedGenrePool>;
  __deezerGenreInFlight?: Map<string, Promise<GenreTrackEntry[]>>;
  __deezerWarmupPromise?: Promise<void> | null;
};

const previewUrlCache = (globalDeezer.__deezerPreviewCache ??= new Map<
  string,
  CachedPreviewEntry
>());

const genrePoolCache = (globalDeezer.__deezerGenrePoolCache ??= new Map<
  string,
  CachedGenrePool
>());

const genreInFlight = (globalDeezer.__deezerGenreInFlight ??= new Map<
  string,
  Promise<GenreTrackEntry[]>
>());

function prunePreviewCache(): void {
  if (previewUrlCache.size <= 800) return;
  const now = Date.now();
  for (const [key, entry] of previewUrlCache.entries()) {
    if (entry.expiresAt <= now) {
      previewUrlCache.delete(key);
    }
  }
  if (previewUrlCache.size > 800) {
    const excess = previewUrlCache.size - 600;
    let deleted = 0;
    for (const key of previewUrlCache.keys()) {
      previewUrlCache.delete(key);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
}

interface RawDeezerTrack {
  id?: unknown;
  readable?: unknown;
  title?: unknown;
  title_short?: unknown;
  duration?: unknown;
  rank?: unknown;
  preview?: unknown;
  link?: unknown;
  artist?: {
    name?: unknown;
  };
  album?: {
    title?: unknown;
    cover_small?: unknown;
    cover_medium?: unknown;
    cover_big?: unknown;
  };
}

function mapRawTrack(raw: RawDeezerTrack): (DeezerTrackDto & { rank: number }) | null {
  const id = typeof raw.id === 'number' && Number.isFinite(raw.id) ? Math.trunc(raw.id) : 0;
  const preview = typeof raw.preview === 'string' ? raw.preview.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const artist = typeof raw.artist?.name === 'string' ? raw.artist.name.trim() : '';

  if (!id || !preview || !title || !artist || raw.readable === false) {
    return null;
  }

  prunePreviewCache();
  previewUrlCache.set(String(id), {
    url: preview,
    expiresAt: Date.now() + PREVIEW_CACHE_TTL_MS,
  });

  const titleShort =
    typeof raw.title_short === 'string' && raw.title_short.trim()
      ? raw.title_short.trim()
      : title;
  const album =
    typeof raw.album?.title === 'string' && raw.album.title.trim()
      ? raw.album.title.trim()
      : titleShort;
  const coverSmall = typeof raw.album?.cover_small === 'string' ? raw.album.cover_small : '';
  const coverMedium =
    typeof raw.album?.cover_medium === 'string' ? raw.album.cover_medium : coverSmall;
  const coverBig =
    typeof raw.album?.cover_big === 'string' ? raw.album.cover_big : coverMedium;
  const durationSec =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration)
      ? Math.max(0, Math.round(raw.duration))
      : 30;
  const rank =
    typeof raw.rank === 'number' && Number.isFinite(raw.rank) ? Math.max(0, raw.rank) : 0;
  const deezerLink =
    typeof raw.link === 'string' && raw.link.trim()
      ? raw.link.trim()
      : `https://www.deezer.com/track/${id}`;

  return {
    id,
    title,
    titleShort,
    artist,
    album,
    coverSmall,
    coverMedium,
    coverBig,
    durationSec,
    rank,
    previewUrl: `/api/deezer/preview/${id}.mp3`,
    deezerLink,
  };
}

function cleanTrackTitleForQuiz(rawTitle: string, rawShort?: string): string {
  const base = (rawShort && rawShort.trim()) || rawTitle.trim();
  const stripped = base
    .replace(
      /\s*[\(\[](?:feat\.?|ft\.?|featuring|with|remaster(?:ed)?(?:\s*\d{2,4})?|\d{4}\s*remaster(?:ed)?|radio edit|single version|album version|original mix|live|acoustic|explicit|clean|bonus track|version\s+[^)\]]*|soundtrack|from\s+"[^"]+")[^\)\]]*[\)\]]/gi,
      '',
    )
    .replace(
      /\s*[-–—]\s*(?:remaster(?:ed)?(?:\s*\d{2,4})?|\d{4}\s*remaster(?:ed)?|radio edit|single version|album version|live|from\s+["«].*)$/i,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.length >= 2 ? stripped : base;
}

function cleanArtistForQuiz(rawArtist: string): string {
  return rawArtist
    .replace(/\s*[\(\[]?(?:feat\.?|ft\.?|featuring)\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim() || rawArtist.trim();
}

function normalizeDedupKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function fetchJsonTrackList(url: string): Promise<RawDeezerTrack[]> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) {
    throw new Error(`Deezer API HTTP ${response.status}`);
  }
  const json = (await response.json()) as {
    data?: RawDeezerTrack[];
    error?: { message?: string };
  };
  if (json.error) {
    throw new Error(json.error.message || 'Erreur API Deezer');
  }
  return Array.isArray(json.data) ? json.data : [];
}

async function loadGenreTopPoolFromDeezer(genreId: string): Promise<GenreTrackEntry[]> {
  const source = BLINDTEST_V2_SOURCES[genreId];
  if (!source) return [];

  const collected: Array<DeezerTrackDto & { rank: number }> = [];

  for (const playlistId of source.playlistIds) {
    try {
      const rawList = await fetchJsonTrackList(
        `${DEEZER_API_BASE}/playlist/${playlistId}/tracks?limit=200`,
      );
      for (const raw of rawList) {
        const mapped = mapRawTrack(raw);
        if (mapped) collected.push(mapped);
      }
    } catch (err) {
      console.warn(`[deezer] playlist ${playlistId} (${genreId}) failed:`, err);
    }
  }

  if (collected.length < 15) {
    try {
      const rawSearch = await fetchJsonTrackList(
        `${DEEZER_API_BASE}/search?q=${encodeURIComponent(source.fallbackQuery)}&limit=50`,
      );
      for (const raw of rawSearch) {
        const mapped = mapRawTrack(raw);
        if (mapped) collected.push(mapped);
      }
    } catch (err) {
      console.warn(`[deezer] fallback search (${genreId}) failed:`, err);
    }
  }

  // Filter noise / karaoke / covers and sort by Deezer popularity rank desc
  const noiseRe = source.allowInstrumental ? SOUNDTRACK_NOISE_RE : NOISE_TRACK_RE;
  const filtered = collected
    .filter(
      (t) =>
        !noiseRe.test(t.title) &&
        !noiseRe.test(t.artist) &&
        !noiseRe.test(t.album),
    )
    .sort((a, b) => b.rank - a.rank);

  const deduped: Array<DeezerTrackDto & { rank: number; cleanTitle: string; cleanArtist: string }> =
    [];
  const seenKeys = new Set<string>();
  const seenIds = new Set<number>();

  for (const t of filtered) {
    if (seenIds.has(t.id)) continue;
    const cleanTitle = cleanTrackTitleForQuiz(t.title, t.titleShort);
    const cleanArtist = cleanArtistForQuiz(t.artist);
    const key = `${normalizeDedupKey(cleanTitle)}::${normalizeDedupKey(cleanArtist)}`;
    if (!cleanTitle || !cleanArtist || seenKeys.has(key)) continue;

    seenIds.add(t.id);
    seenKeys.add(key);
    deduped.push({ ...t, cleanTitle, cleanArtist });

    if (deduped.length >= source.targetTopCount) break;
  }

  const total = deduped.length;
  return deduped.map((t, idx) => {
    const ratio = total > 0 ? idx / total : 0;
    const difficulty: QuestionDifficulty =
      ratio < 0.36 ? 'facile' : ratio < 0.72 ? 'moyen' : 'difficile';
    return {
      ...t,
      genreId,
      difficulty,
    };
  });
}

export async function getBlindtestV2GenrePool(genreId: string): Promise<GenreTrackEntry[]> {
  if (!BLINDTEST_V2_SOURCES[genreId]) return [];

  const cached = genrePoolCache.get(genreId);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.tracks;
  }

  const existingFlight = genreInFlight.get(genreId);
  if (existingFlight) {
    return existingFlight;
  }

  const fetchPromise = (async () => {
    try {
      const tracks = await loadGenreTopPoolFromDeezer(genreId);
      if (tracks.length > 0) {
        genrePoolCache.set(genreId, {
          tracks,
          fetchedAt: Date.now(),
          expiresAt: Date.now() + GENRE_POOL_CACHE_TTL_MS,
        });
        return tracks;
      }
      return cached?.tracks ?? [];
    } catch (err) {
      console.warn(`[deezer] failed to load genre ${genreId}:`, err);
      return cached?.tracks ?? [];
    } finally {
      genreInFlight.delete(genreId);
    }
  })();

  genreInFlight.set(genreId, fetchPromise);
  return fetchPromise;
}

export async function warmBlindtestV2Cache(onComplete?: () => void): Promise<void> {
  if (globalDeezer.__deezerWarmupPromise) {
    return globalDeezer.__deezerWarmupPromise;
  }
  const run = (async () => {
    try {
      const batchSize = 4;
      for (let i = 0; i < ALL_BLINDTEST_V2_GENRE_IDS.length; i += batchSize) {
        const batch = ALL_BLINDTEST_V2_GENRE_IDS.slice(i, i + batchSize);
        await Promise.all(batch.map((id) => getBlindtestV2GenrePool(id)));
      }
      const loadedSummary = ALL_BLINDTEST_V2_GENRE_IDS.map(
        (id) => `${id}:${genrePoolCache.get(id)?.tracks.length ?? 0}`,
      ).join(' ');
      console.log(`[deezer] Blindtest V2 cache ready (${loadedSummary})`);
      onComplete?.();
    } catch (err) {
      console.warn('[deezer] Blindtest V2 warmup warning:', err);
    }
  })();
  globalDeezer.__deezerWarmupPromise = run;
  return run;
}

export async function ensureDeezerWarmup(timeoutMs = 4500): Promise<void> {
  if (genrePoolCache.size >= ALL_BLINDTEST_V2_GENRE_IDS.length) return;
  const promise = globalDeezer.__deezerWarmupPromise ?? warmBlindtestV2Cache();
  await Promise.race([
    promise,
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export function isDeezerCatalogQuestionId(questionId: string): boolean {
  return questionId.startsWith('deezer-btv2-') || questionId.startsWith('deezer-order-');
}

export function getAdminDeezerCatalogQuestions(ravusIds: Set<string>): QuizQuestion[] {
  const result: QuizQuestion[] = [];

  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    const cached = genrePoolCache.get(genreId);
    if (!cached || cached.tracks.length === 0) continue;

    const meta = GENRE_META_BY_ID.get(genreId);
    const genreLabel = meta ? meta.label : genreId;
    const genreEmoji = meta ? meta.emoji : '💿';

    if (cached.tracks.length >= 5) {
      const orderId = `deezer-order-${genreId}`;
      const topPreview = cached.tracks
        .slice(0, 3)
        .map((t) => t.cleanTitle)
        .join(' · ');
      result.push({
        id: orderId,
        theme: 'Divertissement',
        category: ORDER_MUSIC_CATEGORY,
        difficulty: 'moyen',
        prompt: `${genreEmoji} ${genreLabel} — Range dans l’ordre (${cached.tracks.length} titres Deezer)`,
        answerMode: 'order',
        mediaType: 'none',
        orderGenreLabel: genreLabel,
        correctAnswerDisplay: `${cached.tracks.length} titres (${topPreview}…)`,
        explanation: `Classement all-time Deezer (${genreLabel}) : ${topPreview}`,
        author: 'API Deezer',
        isRavus: ravusIds.has(orderId) || undefined,
      });
    }

    for (const track of cached.tracks) {
      const id = `deezer-btv2-${genreId}-${track.id}`;
      const coverUrl = track.coverBig || track.coverMedium || track.coverSmall || undefined;
      result.push({
        id,
        theme: 'Divertissement',
        category: 'Blindtest V2 (Bêta)',
        difficulty: track.difficulty,
        prompt: `${genreEmoji} ${genreLabel} — ${track.cleanTitle} — ${track.cleanArtist}`,
        answerMode: 'free',
        mediaType: 'audio',
        mediaUrl: track.previewUrl,
        acceptedAnswers: [track.cleanTitle, track.cleanArtist],
        correctAnswerDisplay: `${track.cleanTitle} · ${track.cleanArtist}`,
        explanation: `${genreEmoji} ${genreLabel} · ${track.title} — ${track.artist}${
          track.album && normalizeDedupKey(track.album) !== normalizeDedupKey(track.cleanTitle)
            ? ` (${track.album})`
            : ''
        }`,
        explanationMediaType: coverUrl ? 'image' : 'none',
        explanationMediaUrl: coverUrl,
        author: 'API Deezer',
        isRavus: ravusIds.has(id) || undefined,
      });
    }
  }

  return result;
}

export function getLoadedDeezerRavusCount(ravusIds: Set<string>): number {
  if (ravusIds.size === 0) return 0;
  let count = 0;
  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    const cached = genrePoolCache.get(genreId);
    if (!cached || cached.tracks.length === 0) continue;
    if (cached.tracks.length >= 5 && ravusIds.has(`deezer-order-${genreId}`)) {
      count += 1;
    }
    for (const t of cached.tracks) {
      if (ravusIds.has(`deezer-btv2-${genreId}-${t.id}`)) {
        count += 1;
      }
    }
  }
  return count;
}

export function getBlindtestV2StatsSummary(
  genreIds: string[],
  difficulties: QuestionDifficulty[] = ALL_DIFFICULTIES,
  excludedRavusIds?: Set<string>,
): {
  genreCounts: Record<string, number>;
  totalSelectedCount: number;
  difficultyCounts: Record<QuestionDifficulty, number>;
} {
  const genreCounts: Record<string, number> = {};
  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    const cached = genrePoolCache.get(genreId);
    if (cached) {
      if (excludedRavusIds && excludedRavusIds.size > 0) {
        let count = 0;
        for (const t of cached.tracks) {
          if (!excludedRavusIds.has(`deezer-btv2-${genreId}-${t.id}`)) {
            count += 1;
          }
        }
        genreCounts[genreId] = count;
      } else {
        genreCounts[genreId] = cached.tracks.length;
      }
    } else {
      genreCounts[genreId] = DEFAULT_ESTIMATED_GENRE_COUNT;
    }
  }

  const diffSet = new Set(difficulties);
  const uniqueSelected = Array.from(
    new Set(genreIds.filter((id) => Boolean(BLINDTEST_V2_SOURCES[id]))),
  );

  const difficultyCounts: Record<QuestionDifficulty, number> = {
    facile: 0,
    moyen: 0,
    difficile: 0,
  };

  let totalSelectedCount = 0;
  for (const genreId of uniqueSelected) {
    const cached = genrePoolCache.get(genreId);
    if (cached && cached.tracks.length > 0) {
      for (const t of cached.tracks) {
        if (excludedRavusIds?.has(`deezer-btv2-${genreId}-${t.id}`)) continue;
        difficultyCounts[t.difficulty] += 1;
        if (diffSet.has(t.difficulty)) {
          totalSelectedCount += 1;
        }
      }
    } else {
      const est = DEFAULT_ESTIMATED_GENRE_COUNT;
      const f = Math.round(est * 0.36);
      const m = Math.round(est * 0.36);
      const d = est - f - m;
      difficultyCounts.facile += f;
      difficultyCounts.moyen += m;
      difficultyCounts.difficile += d;
      if (diffSet.has('facile')) totalSelectedCount += f;
      if (diffSet.has('moyen')) totalSelectedCount += m;
      if (diffSet.has('difficile')) totalSelectedCount += d;
    }
  }

  return {
    genreCounts,
    totalSelectedCount,
    difficultyCounts,
  };
}

function buildAcceptedTitleVariants(track: GenreTrackEntry): string[] {
  const variants = new Set<string>();
  const add = (val: string) => {
    const trimmed = val.trim();
    if (trimmed) variants.add(trimmed);
  };
  add(track.cleanTitle);
  add(track.titleShort);
  add(track.title);
  // If title contains slash/subtitle like "Song A / Song B", accept first half too if long enough
  const slashIdx = track.cleanTitle.indexOf(' / ');
  if (slashIdx > 3) {
    add(track.cleanTitle.slice(0, slashIdx));
  }
  return Array.from(variants);
}

function buildAcceptedArtistVariants(track: GenreTrackEntry): string[] {
  const variants = new Set<string>();
  const add = (val: string) => {
    const trimmed = val.trim();
    if (trimmed) variants.add(trimmed);
  };
  add(track.cleanArtist);
  add(track.artist);
  // Also accept comma-separated collaborations only if clearly multi-artist
  if (track.cleanArtist.includes(' feat')) {
    add(track.cleanArtist.split(/\s+feat/i)[0] || '');
  }
  return Array.from(variants);
}

function pickDistractors(
  correctValue: string,
  sameGenrePool: GenreTrackEntry[],
  allPools: GenreTrackEntry[],
  field: 'title' | 'artist',
): string[] {
  const normalizedCorrect = normalizeDedupKey(correctValue);
  const picked: string[] = [];
  const seenNormalized = new Set<string>([normalizedCorrect]);

  const tryFromPool = (pool: GenreTrackEntry[]) => {
    for (const candidate of shuffleArray(pool)) {
      if (picked.length >= 3) break;
      const value = field === 'title' ? candidate.cleanTitle : candidate.cleanArtist;
      const norm = normalizeDedupKey(value);
      if (!norm || seenNormalized.has(norm)) continue;
      seenNormalized.add(norm);
      picked.push(value);
    }
  };

  tryFromPool(sameGenrePool);
  if (picked.length < 3) {
    tryFromPool(allPools);
  }
  return picked;
}

export interface BuildBlindtestV2Options {
  genreIds: string[];
  count: number;
  answerMode?: BlindtestV2AnswerMode;
  guessTarget?: BlindtestV2GuessTarget;
  difficulties?: QuestionDifficulty[];
  excludedRavusIds?: Set<string>;
}

export async function buildBlindtestV2QuestionsForGame(
  opts: BuildBlindtestV2Options,
): Promise<QuizQuestion[]> {
  const validGenres = Array.from(
    new Set(opts.genreIds.filter((id) => Boolean(BLINDTEST_V2_SOURCES[id]))),
  );
  const diffSet = new Set(opts.difficulties ?? ALL_DIFFICULTIES);
  if (validGenres.length === 0 || opts.count <= 0 || diffSet.size === 0) {
    return [];
  }

  const pools = await Promise.all(
    validGenres.map(async (genreId) => ({
      genreId,
      tracks: await getBlindtestV2GenrePool(genreId),
    })),
  );

  const nonEmptyPools = pools.filter((p) => p.tracks.length > 0);
  if (nonEmptyPools.length === 0) return [];

  const allTracksCombined = nonEmptyPools.flatMap((p) => p.tracks);
  const buckets = new Map<string, GenreTrackEntry[]>();

  for (const { genreId, tracks } of nonEmptyPools) {
    const matchingDiff = tracks.filter(
      (t) =>
        diffSet.has(t.difficulty) &&
        !opts.excludedRavusIds?.has(`deezer-btv2-${genreId}-${t.id}`),
    );
    if (matchingDiff.length > 0) {
      buckets.set(genreId, shuffleArray(matchingDiff));
    }
  }

  if (buckets.size === 0) {
    return [];
  }

  // Round-robin pick across shuffled selected genres without duplicate tracks
  const pickedTracks: Array<{ genreId: string; track: GenreTrackEntry; genrePool: GenreTrackEntry[] }> = [];
  const usedTrackIds = new Set<number>();
  const usedTrackKeys = new Set<string>();
  const poolByGenre = new Map(nonEmptyPools.map((p) => [p.genreId, p.tracks]));

  let roundGenres = shuffleArray(Array.from(buckets.keys()));
  while (pickedTracks.length < opts.count && roundGenres.length > 0) {
    const nextRound: string[] = [];
    for (const genreId of roundGenres) {
      if (pickedTracks.length >= opts.count) break;
      const bucket = buckets.get(genreId);
      if (!bucket) continue;

      let chosen: GenreTrackEntry | undefined;
      while (bucket.length > 0) {
        const cand = bucket.pop()!;
        const key = `${normalizeDedupKey(cand.cleanTitle)}::${normalizeDedupKey(cand.cleanArtist)}`;
        if (usedTrackIds.has(cand.id) || usedTrackKeys.has(key)) continue;
        usedTrackIds.add(cand.id);
        usedTrackKeys.add(key);
        chosen = cand;
        break;
      }

      if (chosen) {
        pickedTracks.push({
          genreId,
          track: chosen,
          genrePool: poolByGenre.get(genreId) ?? allTracksCombined,
        });
      }
      if (bucket.length > 0) {
        nextRound.push(genreId);
      }
    }
    roundGenres = shuffleArray(nextRound);
  }

  const answerModePref = opts.answerMode ?? 'mixed';
  const guessTargetPref = opts.guessTarget ?? 'mixed';

  return pickedTracks.map(({ genreId, track, genrePool }) => {
    const meta = GENRE_META_BY_ID.get(genreId);
    const genreLabel = meta ? meta.label : genreId;
    const genreEmoji = meta ? meta.emoji : '💿';

    const resolvedMode: 'qcm' | 'free' =
      answerModePref === 'qcm'
        ? 'qcm'
        : answerModePref === 'free'
          ? 'free'
          : Math.random() < 0.52
            ? 'qcm'
            : 'free';

    const resolvedTarget: 'title' | 'artist' =
      guessTargetPref === 'title'
        ? 'title'
        : guessTargetPref === 'artist'
          ? 'artist'
          : BLINDTEST_V2_SOURCES[genreId]?.preferTitleGuess
            ? 'title'
            : Math.random() < 0.55
              ? 'title'
              : 'artist';

    const prompt =
      resolvedTarget === 'title'
        ? `${genreEmoji} ${genreLabel} — Quel est le titre de cette musique ?`
        : `${genreEmoji} ${genreLabel} — Qui interprète ce morceau ?`;

    const correctDisplay =
      resolvedTarget === 'title' ? track.cleanTitle : track.cleanArtist;

    const explanation = `${genreEmoji} ${genreLabel} · ${track.title} — ${track.artist}${
      track.album && normalizeDedupKey(track.album) !== normalizeDedupKey(track.cleanTitle)
        ? ` (${track.album})`
        : ''
    }`;

    const coverUrl = track.coverBig || track.coverMedium || track.coverSmall || undefined;
    const id = `btv2-${genreId}-${track.id}-${crypto.randomBytes(2).toString('hex')}`;

    if (resolvedMode === 'qcm') {
      const distractors = pickDistractors(
        correctDisplay,
        genrePool,
        allTracksCombined,
        resolvedTarget,
      );
      if (distractors.length >= 3) {
        const rawOptions = [correctDisplay, ...distractors.slice(0, 3)];
        const shuffled = shuffleArray(rawOptions);
        const correctIndex = shuffled.indexOf(correctDisplay);
        return {
          id,
          theme: 'Divertissement',
          category: 'Blindtest V2 (Bêta)',
          difficulty: track.difficulty,
          prompt,
          answerMode: 'qcm',
          mediaType: 'audio',
          mediaUrl: track.previewUrl,
          options: shuffled,
          correctIndex,
          correctAnswerDisplay: correctDisplay,
          explanation,
          explanationMediaType: coverUrl ? 'image' : 'none',
          explanationMediaUrl: coverUrl,
          author: 'Top Deezer',
        };
      }
    }

    const acceptedAnswers =
      resolvedTarget === 'title'
        ? buildAcceptedTitleVariants(track)
        : buildAcceptedArtistVariants(track);

    return {
      id,
      theme: 'Divertissement',
      category: 'Blindtest V2 (Bêta)',
      difficulty: track.difficulty,
      prompt,
      answerMode: 'free',
      mediaType: 'audio',
      mediaUrl: track.previewUrl,
      acceptedAnswers,
      correctAnswerDisplay: correctDisplay,
      explanation,
      explanationMediaType: coverUrl ? 'image' : 'none',
      explanationMediaUrl: coverUrl,
      author: 'Top Deezer',
    };
  });
}

export function getOrderMusicAvailableStats(
  difficulties: QuestionDifficulty[] = ALL_DIFFICULTIES,
  excludedRavusIds?: Set<string>,
): {
  totalRounds: number;
  matchingRounds: number;
  difficultyCounts: Record<QuestionDifficulty, number>;
} {
  let loadedGenres = 0;
  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    if (excludedRavusIds?.has(`deezer-order-${genreId}`)) continue;
    const cached = genrePoolCache.get(genreId);
    if (!cached) continue;
    const eligibleCount =
      excludedRavusIds && excludedRavusIds.size > 0
        ? cached.tracks.filter((t) => !excludedRavusIds.has(`deezer-btv2-${genreId}-${t.id}`)).length
        : cached.tracks.length;
    if (eligibleCount >= 5) {
      loadedGenres += 1;
    }
  }
  const hasWarmedCache = genrePoolCache.size > 0;
  const genreFactor = hasWarmedCache ? loadedGenres : ALL_BLINDTEST_V2_GENRE_IDS.length;
  const totalRounds = genreFactor * 6; // ~120 distinct rounds across all 20 genres
  const perDiff = Math.floor(totalRounds / 3);
  const difficultyCounts: Record<QuestionDifficulty, number> = {
    facile: perDiff,
    moyen: perDiff,
    difficile: totalRounds - perDiff * 2,
  };
  const diffSet = new Set(difficulties);
  const matchingRounds = ALL_DIFFICULTIES.reduce(
    (sum, d) => sum + (diffSet.has(d) ? difficultyCounts[d] : 0),
    0,
  );
  return { totalRounds, matchingRounds, difficultyCounts };
}

function pickFiveSeparatedTracks(
  sortedPoolDesc: GenreTrackEntry[],
  sessionUsedIds: Set<number>,
): GenreTrackEntry[] | null {
  if (sortedPoolDesc.length < 5) return null;

  const total = sortedPoolDesc.length;
  const selected: GenreTrackEntry[] = [];
  const usedArtists = new Set<string>();
  const usedIds = new Set<number>();

  // Pick 1 track per popularity quintile to ensure meaningful spread from #1 to #5
  for (let tier = 0; tier < 5; tier++) {
    const start = Math.floor((tier * total) / 5);
    const end = Math.max(start + 1, Math.floor(((tier + 1) * total) / 5));
    const slice = shuffleArray(sortedPoolDesc.slice(start, end));
    // Prefer tracks not already played in this game
    slice.sort((a, b) => Number(sessionUsedIds.has(a.id)) - Number(sessionUsedIds.has(b.id)));

    const prevSelected = selected[selected.length - 1];
    let chosen: GenreTrackEntry | undefined = slice.find((cand) => {
      if (usedIds.has(cand.id)) return false;
      const artistKey = normalizeDedupKey(cand.cleanArtist);
      if (usedArtists.has(artistKey)) return false;
      if (prevSelected && prevSelected.rank - cand.rank < 12000) return false;
      return true;
    });

    if (!chosen) {
      chosen = slice.find((cand) => {
        if (usedIds.has(cand.id)) return false;
        const artistKey = normalizeDedupKey(cand.cleanArtist);
        if (usedArtists.has(artistKey)) return false;
        if (prevSelected && prevSelected.rank <= cand.rank) return false;
        return true;
      });
    }

    if (!chosen) {
      chosen = sortedPoolDesc.find((cand) => {
        if (usedIds.has(cand.id)) return false;
        if (prevSelected && prevSelected.rank <= cand.rank) return false;
        return true;
      });
    }

    if (!chosen) return null;
    usedIds.add(chosen.id);
    usedArtists.add(normalizeDedupKey(chosen.cleanArtist));
    selected.push(chosen);
  }

  // Strictly sort descending by Deezer rank and guarantee no rank ties
  const strictlySorted = [...selected].sort((a, b) => b.rank - a.rank);
  for (let i = 1; i < strictlySorted.length; i++) {
    if (strictlySorted[i].rank >= strictlySorted[i - 1].rank) {
      return null;
    }
  }
  return strictlySorted;
}

export async function buildOrderMusicQuestionsForGame(opts: {
  count: number;
  difficulties?: QuestionDifficulty[];
  excludedRavusIds?: Set<string>;
}): Promise<QuizQuestion[]> {
  const activeDiffs =
    opts.difficulties && opts.difficulties.length > 0 ? opts.difficulties : ALL_DIFFICULTIES;
  if (opts.count <= 0 || activeDiffs.length === 0) return [];

  const genrePools = await Promise.all(
    ALL_BLINDTEST_V2_GENRE_IDS.map(async (genreId) => {
      if (opts.excludedRavusIds?.has(`deezer-order-${genreId}`)) {
        return { genreId, tracks: [] as GenreTrackEntry[] };
      }
      const tracks = await getBlindtestV2GenrePool(genreId);
      const filteredTracks =
        opts.excludedRavusIds && opts.excludedRavusIds.size > 0
          ? tracks.filter((t) => !opts.excludedRavusIds?.has(`deezer-btv2-${genreId}-${t.id}`))
          : tracks;
      return { genreId, tracks: filteredTracks };
    }),
  );

  const validPools = genrePools.filter((p) => p.tracks.length >= 5);
  if (validPools.length === 0) return [];

  const questions: QuizQuestion[] = [];
  const sessionUsedTrackIds = new Set<number>();
  let genreQueue = shuffleArray(validPools);
  let cursor = 0;

  while (questions.length < opts.count && cursor < opts.count * 4) {
    if (genreQueue.length === 0) {
      genreQueue = shuffleArray(validPools);
    }
    const bucket = genreQueue.pop()!;
    cursor += 1;

    const sorted5 = pickFiveSeparatedTracks(bucket.tracks, sessionUsedTrackIds);
    if (!sorted5) continue;

    for (const t of sorted5) {
      sessionUsedTrackIds.add(t.id);
    }

    const meta = GENRE_META_BY_ID.get(bucket.genreId);
    const genreLabel = meta ? meta.label : bucket.genreId;
    const correctOrderIds = sorted5.map((t) => String(t.id));

    let shuffled5 = shuffleArray(sorted5);
    for (let attempt = 0; attempt < 6; attempt++) {
      const sameAsAnswer = shuffled5.every((t, idx) => String(t.id) === correctOrderIds[idx]);
      if (!sameAsAnswer) break;
      shuffled5 = shuffleArray(sorted5);
    }

    const orderItems: OrderMusicItem[] = shuffled5.map((t) => ({
      id: String(t.id),
      title: t.cleanTitle,
      artist: t.cleanArtist,
      coverUrl: t.coverMedium || t.coverSmall || t.coverBig || undefined,
      previewUrl: t.previewUrl,
      genreLabel,
      rank: t.rank,
    }));

    const diff = activeDiffs[questions.length % activeDiffs.length] ?? 'moyen';
    const id = `order-${bucket.genreId}-${crypto.randomBytes(3).toString('hex')}`;

    questions.push({
      id,
      theme: 'Divertissement',
      category: ORDER_MUSIC_CATEGORY,
      difficulty: diff,
      prompt: `${genreLabel} — Rangez ces 5 musiques de la plus écoutée à la moins écoutée all-time`,
      answerMode: 'order',
      mediaType: 'none',
      orderItems,
      correctOrderIds,
      orderGenreLabel: genreLabel,
      correctAnswerDisplay: `#1 ${sorted5[0].cleanTitle} → #5 ${sorted5[4].cleanTitle}`,
      explanation: `Classement Deezer (${genreLabel}) : ${sorted5
        .map((t, i) => `#${i + 1} ${t.cleanTitle}`)
        .join(' · ')}`,
      author: 'Top Deezer',
    });
  }

  return questions;
}

export async function searchDeezerTracks(
  query: string,
  limit = 20,
): Promise<DeezerTrackDto[]> {
  const safeLimit = Math.min(40, Math.max(1, Math.trunc(limit)));
  const trimmed = query.trim();
  const endpoint = trimmed
    ? `${DEEZER_API_BASE}/search?q=${encodeURIComponent(trimmed)}&limit=${safeLimit}`
    : `${DEEZER_API_BASE}/chart/0/tracks?limit=${safeLimit}`;

  const list = await fetchJsonTrackList(endpoint);
  const mapped: DeezerTrackDto[] = [];
  for (const item of list) {
    const track = mapRawTrack(item);
    if (track) mapped.push(track);
  }
  return mapped;
}

export async function getDeezerChartTracks(
  genreId = '0',
  limit = 20,
): Promise<DeezerTrackDto[]> {
  const safeLimit = Math.min(40, Math.max(1, Math.trunc(limit)));
  const safeGenre = /^\d+$/.test(genreId) ? genreId : '0';
  const endpoint = `${DEEZER_API_BASE}/chart/${safeGenre}/tracks?limit=${safeLimit}`;

  const list = await fetchJsonTrackList(endpoint);
  const mapped: DeezerTrackDto[] = [];
  for (const item of list) {
    const track = mapRawTrack(item);
    if (track) mapped.push(track);
  }
  return mapped;
}

async function resolveFreshPreviewUrl(trackId: string, forceRefresh = false): Promise<string | null> {
  if (!/^\d+$/.test(trackId)) return null;

  if (!forceRefresh) {
    const cached = previewUrlCache.get(trackId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }
  }

  const response = await fetch(`${DEEZER_API_BASE}/track/${trackId}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;

  const raw = (await response.json()) as RawDeezerTrack;
  const preview = typeof raw.preview === 'string' ? raw.preview.trim() : '';
  if (!preview) return null;

  prunePreviewCache();
  previewUrlCache.set(trackId, {
    url: preview,
    expiresAt: Date.now() + PREVIEW_CACHE_TTL_MS,
  });
  return preview;
}

export async function proxyDeezerPreviewAudio(
  rawTrackParam: string,
  req: Request,
  res: Response,
): Promise<void> {
  const trackId = rawTrackParam.replace(/\.mp3$/i, '').trim();
  if (!/^\d+$/.test(trackId)) {
    res.status(400).send('Identifiant Deezer invalide');
    return;
  }

  try {
    const forceRefresh = req.query.fresh === '1';
    const previewUrl = await resolveFreshPreviewUrl(trackId, forceRefresh);
    if (!previewUrl) {
      res.status(404).send('Extrait Deezer indisponible');
      return;
    }

    res.setHeader('Cache-Control', 'private, max-age=300');
    res.redirect(302, previewUrl);
  } catch (err) {
    console.error('[deezer] preview redirect error:', err);
    if (!res.headersSent) {
      res.status(502).send('Erreur lors du chargement de l’extrait Deezer');
    }
  }
}
