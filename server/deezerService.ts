import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  ALL_BLINDTEST_V2_GENRE_IDS,
  ALL_DIFFICULTIES,
  BLINDTEST_V2_GENRES,
  ORDER_MUSIC_CATEGORY,
  getDefaultOrderMusicRoundsForGenre,
} from '../src/shared/types.ts';
import type {
  BlindtestV2AnswerMode,
  BlindtestV2GuessTarget,
  DeezerTrackDto,
  OrderMusicCriterion,
  OrderMusicItem,
  QuestionDifficulty,
  QuizQuestion,
} from '../src/shared/types.ts';
import {
  enrichTracksMetadata,
  formatYoutubeViewsFr,
  getCachedTrackMetadata,
  getMusicMetadataVersion,
  initMusicMetadataStore,
} from './musicMetadataService.ts';

interface CachedPreviewEntry {
  url: string;
  expiresAt: number;
  fetchedAt: number;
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

interface CachedPlaylistTracks {
  tracks: RawDeezerTrack[];
  expiresAt: number;
}

interface GenrePlaylistSource {
  playlistIds: string[];
  fallbackQuery: string;
  targetTopCount: number;
  maxPerArtist?: number;
  allowInstrumental?: boolean;
  preferTitleGuess?: boolean;
}

const PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const PREVIEW_EXPIRY_SAFETY_MARGIN_MS = 60 * 1000;
const PREVIEW_REFRESH_COOLDOWN_MS = 8 * 1000;
const PREVIEW_CACHE_MAX_SIZE = 2500;
const PREVIEW_CACHE_PRUNE_TARGET = 1800;
const GENRE_POOL_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const DEFAULT_ESTIMATED_GENRE_COUNT = 50;
const MIN_RELIABLE_TRACK_RANK = 120_000;
const DEFAULT_MAX_TRACKS_PER_ARTIST = 4;
const DEEZER_API_BASE = 'https://api.deezer.com';

const BLINDTEST_V2_SOURCES: Record<string, GenrePlaylistSource> = {
  // International
  intl_70s: {
    playlistIds: ['1470022445', '15902830623', '11379645844'],
    fallbackQuery: '70s greatest hits disco funk',
    targetTopCount: 65,
  },
  intl_80s: {
    playlistIds: ['867825522', '16070083103', '1913763402'],
    fallbackQuery: '80s greatest hits',
    targetTopCount: 85,
  },
  intl_90s: {
    playlistIds: ['878989033', '16003895063', '2322259622'],
    fallbackQuery: '90s greatest hits',
    targetTopCount: 85,
  },
  intl_2000s: {
    playlistIds: ['248297032', '1977689462', '16082337223'],
    fallbackQuery: '2000s greatest hits',
    targetTopCount: 85,
  },
  intl_2010s: {
    playlistIds: ['8282573142', '10926593862', '8987657362', '715215865'],
    fallbackQuery: '2010s greatest hits pop',
    targetTopCount: 85,
  },
  intl_classiques: {
    playlistIds: [
      '1470022445',
      '867825522',
      '878989033',
      '248297032',
      '1306931615',
      '8282573142',
      '1913763402',
      '2322259622',
      '1977689462',
      '715215865',
    ],
    fallbackQuery: 'greatest hits classics all time',
    targetTopCount: 105,
    maxPerArtist: 3,
  },
  intl_pop: {
    playlistIds: ['16061010043'],
    fallbackQuery: 'greatest pop hits',
    targetTopCount: 75,
  },
  intl_rap_us: {
    playlistIds: ['1724212365', '4676818664', '12575067583'],
    fallbackQuery: 'rap us classics',
    targetTopCount: 75,
  },
  intl_rock: {
    playlistIds: ['1306931615', '4722338804'],
    fallbackQuery: 'classic rock hits',
    targetTopCount: 75,
  },
  intl_rnb: {
    playlistIds: ['1314725125', '5014738124', '2021626162', '1699545511'],
    fallbackQuery: 'rnb classics 90s 2000s',
    targetTopCount: 65,
  },
  intl_electro: {
    playlistIds: ['3801761042', '687945565', '11093771822'],
    fallbackQuery: 'electro dance hits',
    targetTopCount: 65,
  },

  // Français
  fr_60s: {
    playlistIds: ['944752975', '16048980623'],
    fallbackQuery: 'chanson francaise annees 60',
    targetTopCount: 75,
  },
  fr_70s: {
    playlistIds: ['821019291', '16048980843', '4745105464'],
    fallbackQuery: 'chanson francaise annees 70',
    targetTopCount: 75,
  },
  fr_80s: {
    playlistIds: ['791349661', '13444312463'],
    fallbackQuery: 'tubes francais annees 80',
    targetTopCount: 90,
  },
  fr_90s: {
    playlistIds: ['1051470831', '9626959702', '15920398323', '6002098584'],
    fallbackQuery: 'tubes francais annees 90',
    targetTopCount: 90,
  },
  fr_2000s: {
    playlistIds: ['713806955', '16035730283'],
    fallbackQuery: 'hits francais annees 2000',
    targetTopCount: 90,
  },
  fr_2010s: {
    playlistIds: ['1162725851', '16038222143'],
    fallbackQuery: 'hits francais 2010',
    targetTopCount: 90,
  },
  fr_2020s: {
    playlistIds: ['1139670951', '9563400362', '12450119263'],
    fallbackQuery: 'hits francais 2020',
    targetTopCount: 75,
  },
  fr_classiques: {
    playlistIds: [
      '700895155',
      '1420459465',
      '791349661',
      '1051470831',
      '713806955',
      '1099042391',
      '3279741842',
    ],
    fallbackQuery: 'grands classiques chanson francaise',
    targetTopCount: 120,
    maxPerArtist: 3,
  },
  fr_variete: {
    playlistIds: ['1420459465', '700895155', '788022051', '15937071503', '1099042391'],
    fallbackQuery: 'variete francaise classiques',
    targetTopCount: 105,
  },
  fr_rap: {
    playlistIds: ['1182010551', '4676814864', '5175061384', '2897264566'],
    fallbackQuery: 'classiques rap francais',
    targetTopCount: 90,
  },
  fr_rap_classiques: {
    playlistIds: ['1182010551', '4676814864', '2897264566'],
    fallbackQuery: 'classiques rap francais 90 2000',
    targetTopCount: 75,
  },
  fr_rnb: {
    playlistIds: ['741472455', '11203545044', '10039276362'],
    fallbackQuery: 'rnb francais 2000 classiques',
    targetTopCount: 75,
  },
  fr_pop_rock: {
    playlistIds: ['10264369442', '10936755542', '14564489'],
    fallbackQuery: 'classiques pop rock francais',
    targetTopCount: 75,
  },
};

const GENRE_META_BY_ID = new Map(BLINDTEST_V2_GENRES.map((g) => [g.id, g]));

const NOISE_TRACK_RE =
  /\b(karaoke|karaoké|instrumental|tribute|cover version|lullaby|8-bit|ringtone|sped up|slowed|nightcore|re-recorded|in the style of|made famous by|originally performed)\b/i;

const SOUNDTRACK_NOISE_RE =
  /\b(karaoke|karaoké|tribute|lullaby|ringtone|sped up|slowed|nightcore|in the style of)\b/i;

const globalDeezer = globalThis as typeof globalThis & {
  __deezerPreviewCache?: Map<string, CachedPreviewEntry>;
  __deezerPreviewInFlight?: Map<string, Promise<CachedPreviewEntry | null>>;
  __deezerGenrePoolCache?: Map<string, CachedGenrePool>;
  __deezerGenreInFlight?: Map<string, Promise<GenreTrackEntry[]>>;
  __deezerPlaylistTracksCache?: Map<string, CachedPlaylistTracks>;
  __deezerPlaylistInFlight?: Map<string, Promise<RawDeezerTrack[]>>;
  __deezerWarmupPromise?: Promise<void> | null;
  __deezerOrderCatalogCache?: Map<string, Map<string, QuizQuestion[]>>;
};

const previewUrlCache = (globalDeezer.__deezerPreviewCache ??= new Map<
  string,
  CachedPreviewEntry
>());

const previewInFlight = (globalDeezer.__deezerPreviewInFlight ??= new Map<
  string,
  Promise<CachedPreviewEntry | null>
>());

const genrePoolCache = (globalDeezer.__deezerGenrePoolCache ??= new Map<
  string,
  CachedGenrePool
>());

const genreInFlight = (globalDeezer.__deezerGenreInFlight ??= new Map<
  string,
  Promise<GenreTrackEntry[]>
>());

const playlistTracksCache = (globalDeezer.__deezerPlaylistTracksCache ??= new Map<
  string,
  CachedPlaylistTracks
>());

const playlistInFlight = (globalDeezer.__deezerPlaylistInFlight ??= new Map<
  string,
  Promise<RawDeezerTrack[]>
>());

function computePreviewExpiresAt(previewUrl: string, now = Date.now()): number {
  const fallback = now + PREVIEW_CACHE_TTL_MS;
  const match =
    /(?:[?&~]|%3D)exp(?:=|%3D)(\d{9,12})/i.exec(previewUrl) ??
    /\bexp=(\d{9,12})\b/i.exec(previewUrl);
  if (!match) return fallback;
  const expSec = Number(match[1]);
  if (!Number.isFinite(expSec) || expSec <= 0) return fallback;
  const safeExpMs = expSec * 1000 - PREVIEW_EXPIRY_SAFETY_MARGIN_MS;
  if (safeExpMs <= now) {
    return now + 10_000;
  }
  return Math.min(fallback, safeExpMs);
}

function storeCachedPreviewUrl(trackId: string, previewUrl: string, now = Date.now()): CachedPreviewEntry {
  prunePreviewCache();
  const entry: CachedPreviewEntry = {
    url: previewUrl,
    expiresAt: computePreviewExpiresAt(previewUrl, now),
    fetchedAt: now,
  };
  previewUrlCache.set(trackId, entry);
  return entry;
}

function prunePreviewCache(): void {
  if (previewUrlCache.size <= PREVIEW_CACHE_MAX_SIZE) return;
  const now = Date.now();
  for (const [key, entry] of previewUrlCache.entries()) {
    if (entry.expiresAt <= now) {
      previewUrlCache.delete(key);
    }
  }
  if (previewUrlCache.size > PREVIEW_CACHE_MAX_SIZE) {
    const excess = previewUrlCache.size - PREVIEW_CACHE_PRUNE_TARGET;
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

  storeCachedPreviewUrl(String(id), preview);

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
      /\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|with|remaster(?:ed)?(?:\s*\d{2,4})?|\d{4}\s*remaster(?:ed)?|radio edit|single version|album version|original mix|live|acoustic|explicit|clean|bonus track|version\s+[^)\]]*|soundtrack|from\s+"[^"]+")(?=$|[\s\)\],;:\-–—])[^\)\]]*[\)\]]/gi,
      '',
    )
    .replace(
      /\s*[-–—]\s*(?:remaster(?:ed)?(?:\s*\d{2,4})?|\d{4}\s*remaster(?:ed)?|radio edit|single version|album version|live|from\s+["«].*)(?=$|[\s,;:\-–—\(\[]).*$/i,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.length >= 2 ? stripped : base;
}

function cleanArtistForQuiz(rawArtist: string): string {
  return (
    rawArtist
      .replace(/(?:\s*[\(\[]\s*|\s*[,;&]\s*|\s+)(?:feat\.?|ft\.?|featuring)(?=$|[\s\)\],;:\-–—])\.?\s+.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim() || rawArtist.trim()
  );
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

let deezerThrottleChain: Promise<void> = Promise.resolve();
let lastDeezerRequestAt = 0;
const DEEZER_MIN_REQUEST_INTERVAL_MS = 130;

async function waitForDeezerSlot(): Promise<void> {
  const prev = deezerThrottleChain;
  let release!: () => void;
  deezerThrottleChain = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    const now = Date.now();
    const waitMs = Math.max(0, lastDeezerRequestAt + DEEZER_MIN_REQUEST_INTERVAL_MS - now);
    if (waitMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
    }
    lastDeezerRequestAt = Date.now();
  } finally {
    release();
  }
}

const DEEZER_BLOCKED_COOLDOWN_MS = 5 * 60 * 1000;
let deezerBlockedUntil = 0;
let deezerBlockedLoggedForWindow = 0;

function isDeezerTemporarilyBlocked(): boolean {
  return Date.now() < deezerBlockedUntil;
}

function markDeezerBlocked(): void {
  const now = Date.now();
  deezerBlockedUntil = now + DEEZER_BLOCKED_COOLDOWN_MS;
  if (now - deezerBlockedLoggedForWindow > DEEZER_BLOCKED_COOLDOWN_MS) {
    deezerBlockedLoggedForWindow = now;
    console.info(
      '[deezer] API returned HTTP 403 (access blocked from this host) — pausing Blindtest V2 warmup for 5 min.',
    );
  }
}

async function fetchJsonTrackList(url: string): Promise<RawDeezerTrack[]> {
  if (isDeezerTemporarilyBlocked()) {
    return [];
  }
  const retryDelays = [700, 1400, 2600];
  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    await waitForDeezerSlot();
    if (isDeezerTemporarilyBlocked()) {
      return [];
    }
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 403) {
      markDeezerBlocked();
      return [];
    }
    if (response.status === 429 && attempt < retryDelays.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, retryDelays[attempt]));
      continue;
    }
    if (!response.ok) {
      throw new Error(`Deezer API HTTP ${response.status}`);
    }
    const json = (await response.json()) as {
      data?: RawDeezerTrack[];
      error?: { code?: number; message?: string };
    };
    if (json.error?.code === 4 && attempt < retryDelays.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, retryDelays[attempt]));
      continue;
    }
    if (json.error) {
      throw new Error(json.error.message || 'Erreur API Deezer');
    }
    return Array.isArray(json.data) ? json.data : [];
  }
  return [];
}

async function fetchPlaylistTracksCached(playlistId: string): Promise<RawDeezerTrack[]> {
  const now = Date.now();
  const cached = playlistTracksCache.get(playlistId);
  if (cached && cached.expiresAt > now) {
    return cached.tracks;
  }

  const existingFlight = playlistInFlight.get(playlistId);
  if (existingFlight) {
    return existingFlight;
  }

  const run = (async () => {
    try {
      const tracks = await fetchJsonTrackList(
        `${DEEZER_API_BASE}/playlist/${playlistId}/tracks?limit=200`,
      );
      if (tracks.length > 0) {
        playlistTracksCache.set(playlistId, {
          tracks,
          expiresAt: Date.now() + GENRE_POOL_CACHE_TTL_MS,
        });
      }
      return tracks;
    } finally {
      playlistInFlight.delete(playlistId);
    }
  })();

  playlistInFlight.set(playlistId, run);
  return run;
}

async function loadGenreTopPoolFromDeezer(genreId: string): Promise<GenreTrackEntry[]> {
  const source = BLINDTEST_V2_SOURCES[genreId];
  if (!source || isDeezerTemporarilyBlocked()) return [];

  const collected: Array<DeezerTrackDto & { rank: number }> = [];

  const playlistResults = await Promise.all(
    source.playlistIds.map(async (playlistId) => {
      try {
        return await fetchPlaylistTracksCached(playlistId);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[deezer] playlist ${playlistId} (${genreId}) failed: ${message}`);
        return [] as RawDeezerTrack[];
      }
    }),
  );

  for (const rawList of playlistResults) {
    for (const raw of rawList) {
      const mapped = mapRawTrack(raw);
      if (mapped) collected.push(mapped);
    }
  }

  if (collected.length < 15 && !isDeezerTemporarilyBlocked()) {
    try {
      const rawSearch = await fetchJsonTrackList(
        `${DEEZER_API_BASE}/search?q=${encodeURIComponent(source.fallbackQuery)}&limit=50`,
      );
      for (const raw of rawSearch) {
        const mapped = mapRawTrack(raw);
        if (mapped) collected.push(mapped);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[deezer] fallback search (${genreId}) failed: ${message}`);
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
    .sort((a, b) => b.rank - a.rank || a.id - b.id);

  type CleanedTrack = DeezerTrackDto & { rank: number; cleanTitle: string; cleanArtist: string };
  const uniqueTracks: CleanedTrack[] = [];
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
    uniqueTracks.push({ ...t, cleanTitle, cleanArtist });
  }

  // Drop compilation/re-upload editions with bogus low Deezer ranks when enough reliable tracks exist
  const minReliableNeeded = Math.min(source.targetTopCount, 30);
  const reliableTracks = uniqueTracks.filter((t) => t.rank >= MIN_RELIABLE_TRACK_RANK);
  const rankPool = reliableTracks.length >= minReliableNeeded ? reliableTracks : uniqueTracks;

  // Enforce a soft per-artist cap so one artist cannot dominate a genre pool
  const maxPerArtist = source.maxPerArtist ?? DEFAULT_MAX_TRACKS_PER_ARTIST;
  const deduped: CleanedTrack[] = [];
  const overflow: CleanedTrack[] = [];
  const artistCounts = new Map<string, number>();

  for (const t of rankPool) {
    const artistKey = normalizeDedupKey(t.cleanArtist);
    const count = artistCounts.get(artistKey) ?? 0;
    if (count < maxPerArtist) {
      artistCounts.set(artistKey, count + 1);
      deduped.push(t);
      if (deduped.length >= source.targetTopCount) break;
    } else {
      overflow.push(t);
    }
  }

  if (deduped.length < source.targetTopCount && overflow.length > 0) {
    for (const t of overflow) {
      deduped.push(t);
      if (deduped.length >= source.targetTopCount) break;
    }
    deduped.sort((a, b) => b.rank - a.rank || a.id - b.id);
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

function isGenreCacheFresh(genreId: string, now = Date.now()): boolean {
  const cached = genrePoolCache.get(genreId);
  return Boolean(cached && cached.tracks.length > 0 && cached.expiresAt > now);
}

async function getBlindtestV2GenrePoolFast(
  genreId: string,
  allowNetwork: boolean,
): Promise<GenreTrackEntry[]> {
  if (!BLINDTEST_V2_SOURCES[genreId]) return [];

  const cached = genrePoolCache.get(genreId);
  const now = Date.now();
  if (cached && cached.tracks.length > 0) {
    if (cached.expiresAt <= now && !isDeezerTemporarilyBlocked()) {
      void getBlindtestV2GenrePool(genreId);
    }
    return cached.tracks;
  }

  if (!allowNetwork) {
    if (!isDeezerTemporarilyBlocked() && !globalDeezer.__deezerWarmupPromise) {
      void warmBlindtestV2Cache();
    }
    return [];
  }

  return getBlindtestV2GenrePool(genreId);
}

export async function warmBlindtestV2Cache(onComplete?: () => void): Promise<void> {
  if (globalDeezer.__deezerWarmupPromise) {
    return globalDeezer.__deezerWarmupPromise;
  }
  const run = (async () => {
    try {
      await initMusicMetadataStore();
      const now = Date.now();
      const missingOrExpired = ALL_BLINDTEST_V2_GENRE_IDS.filter(
        (id) => !isGenreCacheFresh(id, now),
      );
      if (missingOrExpired.length === 0) {
        void warmOrderMusicMetadataBackground();
        return;
      }

      const batchSize = 1;
      const failedGenres: string[] = [];
      for (let i = 0; i < missingOrExpired.length; i += batchSize) {
        if (isDeezerTemporarilyBlocked()) break;
        const batch = missingOrExpired.slice(i, i + batchSize);
        const results = await Promise.all(batch.map((id) => getBlindtestV2GenrePool(id)));
        batch.forEach((id, idx) => {
          if (results[idx].length === 0) {
            failedGenres.push(id);
          }
        });
        if (i + batchSize < missingOrExpired.length && !isDeezerTemporarilyBlocked()) {
          await new Promise<void>((resolve) => setTimeout(resolve, 150));
        }
      }

      if (failedGenres.length > 0 && !isDeezerTemporarilyBlocked()) {
        await new Promise<void>((resolve) => setTimeout(resolve, 350));
        for (const id of failedGenres) {
          if (isDeezerTemporarilyBlocked()) break;
          await getBlindtestV2GenrePool(id);
        }
      }

      const loadedSummary = ALL_BLINDTEST_V2_GENRE_IDS.map(
        (id) => `${id}:${genrePoolCache.get(id)?.tracks.length ?? 0}`,
      ).join(' ');
      console.log(`[deezer] Blindtest V2 cache ready (${loadedSummary})`);
      onComplete?.();
      void warmOrderMusicMetadataBackground();
    } catch (err) {
      console.warn('[deezer] Blindtest V2 warmup warning:', err);
    } finally {
      globalDeezer.__deezerWarmupPromise = null;
    }
  })();
  globalDeezer.__deezerWarmupPromise = run;
  return run;
}

let metadataBackgroundWarming = false;
async function warmOrderMusicMetadataBackground(): Promise<void> {
  if (metadataBackgroundWarming) return;
  metadataBackgroundWarming = true;
  try {
    // Pass 1: rapidement 12 titres par genre pour que les 26 genres aient vite >= 8 titres YouTube
    for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
      const cached = genrePoolCache.get(genreId);
      if (!cached || cached.tracks.length === 0) continue;
      const sample = selectSpreadCandidates(cached.tracks, 12);
      await enrichTracksMetadata(sample, {
        needYoutubeViews: true,
        needReleaseYear: true,
        maxNewLookups: 8,
        timeoutMs: 35000,
        allowMusicBrainzFallback: true,
      });
    }
    // Pass 2: élargit à 32 titres par genre pour varier davantage les manches
    for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
      const cached = genrePoolCache.get(genreId);
      if (!cached || cached.tracks.length === 0) continue;
      const sample = selectSpreadCandidates(cached.tracks, 32);
      await enrichTracksMetadata(sample, {
        needYoutubeViews: true,
        needReleaseYear: true,
        maxNewLookups: 12,
        timeoutMs: 50000,
        allowMusicBrainzFallback: true,
      });
    }
  } catch (err) {
    console.warn('[music-meta] background warmup warning:', err);
  } finally {
    metadataBackgroundWarming = false;
  }
}

function selectSpreadCandidates(tracks: GenreTrackEntry[], maxCount: number): GenreTrackEntry[] {
  if (tracks.length <= maxCount) return tracks;
  const step = tracks.length / maxCount;
  const picked: GenreTrackEntry[] = [];
  for (let i = 0; i < maxCount; i += 1) {
    picked.push(tracks[Math.min(tracks.length - 1, Math.floor(i * step))]);
  }
  return picked;
}

export async function ensureDeezerWarmup(timeoutMs = 4500): Promise<void> {
  const now = Date.now();
  const hasMissing = ALL_BLINDTEST_V2_GENRE_IDS.some(
    (id) => !isGenreCacheFresh(id, now),
  );
  if (!hasMissing) return;
  const promise = globalDeezer.__deezerWarmupPromise ?? warmBlindtestV2Cache();
  await Promise.race([
    promise,
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export function getDeezerWarmupStatus(): { loaded: number; total: number; warming: boolean } {
  let loaded = 0;
  for (const id of ALL_BLINDTEST_V2_GENRE_IDS) {
    if (genrePoolCache.has(id)) loaded += 1;
  }
  return {
    loaded,
    total: ALL_BLINDTEST_V2_GENRE_IDS.length,
    warming: Boolean(globalDeezer.__deezerWarmupPromise),
  };
}

export function getDeezerCacheSignature(): string {
  return ALL_BLINDTEST_V2_GENRE_IDS.map((id) => {
    const cached = genrePoolCache.get(id);
    return cached ? `${id}:${cached.fetchedAt}:${cached.tracks.length}` : `${id}:0`;
  }).join('|');
}

const ORDER_MUSIC_ROUND_DIFFICULTIES: QuestionDifficulty[] = [
  'facile',
  'moyen',
  'difficile',
];

function fnv1aSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function createSeededRng(seedStr: string): () => number {
  let state = fnv1aSeed(seedStr) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffleArray<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface ScoredOrderTrack {
  track: GenreTrackEntry;
  metricValue: number;
  metricDisplay: string;
}

function formatDeezerScoreShort(rank: number): string {
  if (!Number.isFinite(rank) || rank <= 0) return '—';
  if (rank >= 1_000_000) return `${(rank / 1_000_000).toFixed(2)}M`;
  if (rank >= 1000) return `${Math.round(rank / 1000)}k`;
  return String(Math.round(rank));
}

function buildStreamsScoredPool(tracks: GenreTrackEntry[]): {
  source: 'youtube' | 'deezer';
  pool: ScoredOrderTrack[];
} {
  const withYoutube: ScoredOrderTrack[] = [];
  for (const t of tracks) {
    const meta = getCachedTrackMetadata(t.cleanArtist, t.cleanTitle);
    const views = meta?.youtubeViews;
    if (typeof views === 'number' && views > 0) {
      withYoutube.push({
        track: t,
        metricValue: views,
        metricDisplay: formatYoutubeViewsFr(views),
      });
    }
  }
  if (withYoutube.length >= 8) {
    withYoutube.sort((a, b) => b.metricValue - a.metricValue || a.track.id - b.track.id);
    return { source: 'youtube', pool: withYoutube };
  }

  const deezerPool = [...tracks]
    .sort((a, b) => b.rank - a.rank || a.id - b.id)
    .map((t) => ({
      track: t,
      metricValue: t.rank,
      metricDisplay: formatDeezerScoreShort(t.rank),
    }));
  return { source: 'deezer', pool: deezerPool };
}

function buildYearScoredPool(tracks: GenreTrackEntry[]): ScoredOrderTrack[] {
  const maxYear = new Date().getFullYear() + 1;
  const list: ScoredOrderTrack[] = [];
  for (const t of tracks) {
    const meta = getCachedTrackMetadata(t.cleanArtist, t.cleanTitle);
    const year = meta?.releaseYear;
    const isVerifiedSource =
      meta?.releaseSource === 'itunes' || meta?.releaseSource === 'musicbrainz';
    if (
      isVerifiedSource &&
      typeof year === 'number' &&
      Number.isInteger(year) &&
      year >= 1945 &&
      year <= maxYear
    ) {
      list.push({
        track: t,
        metricValue: year,
        metricDisplay: String(year),
      });
    }
  }
  list.sort((a, b) => a.metricValue - b.metricValue || b.track.rank - a.track.rank || a.track.id - b.track.id);
  return list;
}

function buildOrderTrackKey(artist: string, title: string): string {
  return `${normalizeDedupKey(cleanArtistForQuiz(artist))}::${normalizeDedupKey(cleanTrackTitleForQuiz(title))}`;
}

function pickFiveStreamsDeterministic(
  sortedPoolDesc: ScoredOrderTrack[],
  source: 'youtube' | 'deezer',
  excludedIds: Set<number>,
  excludedKeys: Set<string>,
  seedStr: string,
): ScoredOrderTrack[] | null {
  const availablePool = sortedPoolDesc.filter(
    (cand) =>
      !excludedIds.has(cand.track.id) &&
      !excludedKeys.has(buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle)),
  );
  if (availablePool.length < 5) return null;

  const rng = createSeededRng(seedStr);
  const total = availablePool.length;
  const selected: ScoredOrderTrack[] = [];
  const usedArtists = new Set<string>();
  const usedIds = new Set<number>();
  const usedKeys = new Set<string>();

  const hasClearGap = (prevVal: number, candVal: number, strict: boolean): boolean => {
    if (candVal >= prevVal) return false;
    if (!strict) return true;
    if (source === 'youtube') {
      return prevVal >= candVal * 1.45 && prevVal - candVal >= 100_000;
    }
    return prevVal - candVal >= 35000;
  };

  for (let tier = 0; tier < 5; tier += 1) {
    const start = Math.floor((tier * total) / 5);
    const end = Math.max(start + 1, Math.floor(((tier + 1) * total) / 5));
    const slice = seededShuffleArray(availablePool.slice(start, end), rng);

    const prevSelected = selected[selected.length - 1];
    let chosen: ScoredOrderTrack | undefined = slice.find((cand) => {
      const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
      if (usedIds.has(cand.track.id) || usedKeys.has(trackKey)) return false;
      const artistKey = normalizeDedupKey(cand.track.cleanArtist);
      if (usedArtists.has(artistKey)) return false;
      if (prevSelected && !hasClearGap(prevSelected.metricValue, cand.metricValue, true)) return false;
      return true;
    });

    if (!chosen) {
      chosen = slice.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey)) return false;
        const artistKey = normalizeDedupKey(cand.track.cleanArtist);
        if (usedArtists.has(artistKey)) return false;
        if (prevSelected && !hasClearGap(prevSelected.metricValue, cand.metricValue, false)) return false;
        return true;
      });
    }

    if (!chosen) {
      chosen = availablePool.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey)) return false;
        if (prevSelected && cand.metricValue >= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) return null;
    usedIds.add(chosen.track.id);
    usedKeys.add(buildOrderTrackKey(chosen.track.cleanArtist, chosen.track.cleanTitle));
    usedArtists.add(normalizeDedupKey(chosen.track.cleanArtist));
    selected.push(chosen);
  }

  const strictlySorted = [...selected].sort((a, b) => b.metricValue - a.metricValue);
  for (let i = 1; i < strictlySorted.length; i += 1) {
    if (strictlySorted[i].metricValue >= strictlySorted[i - 1].metricValue) {
      return null;
    }
  }
  return strictlySorted;
}

function pickFiveYearDeterministic(
  sortedPoolAsc: ScoredOrderTrack[],
  excludedIds: Set<number>,
  excludedKeys: Set<string>,
  seedStr: string,
): ScoredOrderTrack[] | null {
  const availablePool = sortedPoolAsc.filter(
    (cand) =>
      !excludedIds.has(cand.track.id) &&
      !excludedKeys.has(buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle)),
  );
  if (availablePool.length < 5) return null;
  const distinctYears = new Set(availablePool.map((x) => x.metricValue));
  if (distinctYears.size < 5) return null;

  const minYear = availablePool[0].metricValue;
  const maxYear = availablePool[availablePool.length - 1].metricValue;
  const span = maxYear - minYear;
  const preferredGap = span >= 16 ? 3 : span >= 10 ? 2 : 1;

  const rng = createSeededRng(seedStr);
  const total = availablePool.length;
  const selected: ScoredOrderTrack[] = [];
  const usedArtists = new Set<string>();
  const usedIds = new Set<number>();
  const usedKeys = new Set<string>();
  const usedYears = new Set<number>();

  for (let tier = 0; tier < 5; tier += 1) {
    const start = Math.floor((tier * total) / 5);
    const end = Math.max(start + 1, Math.floor(((tier + 1) * total) / 5));
    const slice = seededShuffleArray(availablePool.slice(start, end), rng);

    const prevSelected = selected[selected.length - 1];
    let chosen: ScoredOrderTrack | undefined = slice.find((cand) => {
      const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
      if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
        return false;
      }
      const artistKey = normalizeDedupKey(cand.track.cleanArtist);
      if (usedArtists.has(artistKey)) return false;
      if (prevSelected && cand.metricValue - prevSelected.metricValue < preferredGap) return false;
      return true;
    });

    if (!chosen) {
      chosen = slice.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
          return false;
        }
        const artistKey = normalizeDedupKey(cand.track.cleanArtist);
        if (usedArtists.has(artistKey)) return false;
        if (prevSelected && cand.metricValue <= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) {
      chosen = availablePool.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
          return false;
        }
        const artistKey = normalizeDedupKey(cand.track.cleanArtist);
        if (usedArtists.has(artistKey)) return false;
        if (prevSelected && cand.metricValue <= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) {
      chosen = availablePool.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
          return false;
        }
        if (prevSelected && cand.metricValue <= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) return null;
    usedIds.add(chosen.track.id);
    usedKeys.add(buildOrderTrackKey(chosen.track.cleanArtist, chosen.track.cleanTitle));
    usedYears.add(chosen.metricValue);
    usedArtists.add(normalizeDedupKey(chosen.track.cleanArtist));
    selected.push(chosen);
  }

  const strictlySorted = [...selected].sort((a, b) => a.metricValue - b.metricValue);
  for (let i = 1; i < strictlySorted.length; i += 1) {
    if (strictlySorted[i].metricValue <= strictlySorted[i - 1].metricValue) {
      return null;
    }
  }
  return strictlySorted;
}

function buildGlobalDeterministicOrderCatalog(opts?: {
  genrePools?: Map<string, GenreTrackEntry[]>;
  ravusIds?: Set<string>;
  shortIdById?: Map<string, string>;
  criterion?: OrderMusicCriterion;
}): Map<string, QuizQuestion[]> {
  const criterion: OrderMusicCriterion = opts?.criterion ?? 'mixed';
  const canUseCache = !opts?.genrePools && !opts?.shortIdById;
  let memoKey = '';
  if (canUseCache) {
    const ravusKey =
      opts?.ravusIds && opts.ravusIds.size > 0
        ? Array.from(opts.ravusIds)
            .filter((id) => id.startsWith('deezer-'))
            .sort()
            .join(',')
        : '';
    memoKey = `${getDeezerCacheSignature()}::${getMusicMetadataVersion()}::${criterion}::${ravusKey}`;
    const cacheMap = (globalDeezer.__deezerOrderCatalogCache ??= new Map<
      string,
      Map<string, QuizQuestion[]>
    >());
    const hit = cacheMap.get(memoKey);
    if (hit) {
      return hit;
    }
  }
  const roundsByGenre = new Map<string, QuizQuestion[]>();

  // Règle globale par critère : une musique ne doit jamais revenir deux fois
  // dans les manches "plus ancien -> plus récent" ni deux fois dans les manches "plus populaire",
  // même entre catégories différentes (elle peut toutefois apparaître 1 fois dans chaque critère).
  const globalYearUsedIds = new Set<number>();
  const globalYearUsedKeys = new Set<string>();
  const globalPopularUsedIds = new Set<number>();
  const globalPopularUsedKeys = new Set<string>();
  const seenSignatures = new Set<string>();

  interface PreparedGenreState {
    genreId: string;
    genreLabel: string;
    targetRounds: number;
    genreLegacyRavus: boolean;
    streamsInfo: { source: 'youtube' | 'deezer'; pool: ScoredOrderTrack[] };
    yearPool: ScoredOrderTrack[];
  }

  const genreStates: PreparedGenreState[] = [];
  let maxTargetRounds = 0;

  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    const tracks = opts?.genrePools?.get(genreId) ?? genrePoolCache.get(genreId)?.tracks;
    if (!tracks || tracks.length < 5) continue;

    const targetRounds = getDefaultOrderMusicRoundsForGenre(genreId);
    if (targetRounds > maxTargetRounds) maxTargetRounds = targetRounds;

    const meta = GENRE_META_BY_ID.get(genreId);
    genreStates.push({
      genreId,
      genreLabel: meta ? meta.label : genreId,
      targetRounds,
      genreLegacyRavus: Boolean(opts?.ravusIds?.has(`deezer-order-${genreId}`)),
      streamsInfo: buildStreamsScoredPool(tracks),
      yearPool: criterion !== 'streams' ? buildYearScoredPool(tracks) : [],
    });
    roundsByGenre.set(genreId, []);
  }

  for (let r = 0; r < maxTargetRounds; r += 1) {
    for (const state of genreStates) {
      if (r >= state.targetRounds) continue;

      const wantYear =
        criterion === 'year' || (criterion === 'mixed' && r % 2 === 1);

      let activeMode: 'streams' | 'views' | 'year' = wantYear
        ? 'year'
        : state.streamsInfo.source === 'youtube'
          ? 'views'
          : 'streams';
      let sorted5: ScoredOrderTrack[] | null = null;

      if (wantYear && state.yearPool.length >= 5) {
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const candidate = pickFiveYearDeterministic(
            state.yearPool,
            globalYearUsedIds,
            globalYearUsedKeys,
            `${state.genreId}#year-r${r + 1}#a${attempt}`,
          );
          if (!candidate) continue;
          const sig = `year:${candidate.map((t) => t.track.id).join(',')}`;
          if (!seenSignatures.has(sig)) {
            seenSignatures.add(sig);
            sorted5 = candidate;
            break;
          }
        }
      }

      if (!sorted5 && criterion === 'year') {
        continue;
      }

      if (!sorted5) {
        activeMode = state.streamsInfo.source === 'youtube' ? 'views' : 'streams';
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const candidate = pickFiveStreamsDeterministic(
            state.streamsInfo.pool,
            state.streamsInfo.source,
            globalPopularUsedIds,
            globalPopularUsedKeys,
            `${state.genreId}#order-r${r + 1}#a${attempt}`,
          );
          if (!candidate) continue;
          const sig = `streams:${candidate.map((t) => t.track.id).join(',')}`;
          if (!seenSignatures.has(sig)) {
            seenSignatures.add(sig);
            sorted5 = candidate;
            break;
          }
        }
      }

      if (!sorted5) continue;

      const targetIdSet = activeMode === 'year' ? globalYearUsedIds : globalPopularUsedIds;
      const targetKeySet = activeMode === 'year' ? globalYearUsedKeys : globalPopularUsedKeys;
      for (const entry of sorted5) {
        targetIdSet.add(entry.track.id);
        targetKeySet.add(buildOrderTrackKey(entry.track.cleanArtist, entry.track.cleanTitle));
      }

      const correctOrderIds = sorted5.map((entry) => String(entry.track.id));
      const shuffleRng = createSeededRng(`${state.genreId}#order-shuffle-r${r + 1}`);
      let shuffled5 = seededShuffleArray(sorted5, shuffleRng);
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const sameAsAnswer = shuffled5.every(
          (entry, idx) => String(entry.track.id) === correctOrderIds[idx],
        );
        if (!sameAsAnswer) break;
        shuffled5 = seededShuffleArray(sorted5, shuffleRng);
      }

      const orderItems: OrderMusicItem[] = shuffled5.map((entry) => ({
        id: String(entry.track.id),
        title: entry.track.cleanTitle,
        artist: entry.track.cleanArtist,
        coverUrl:
          entry.track.coverMedium || entry.track.coverSmall || entry.track.coverBig || undefined,
        previewUrl: entry.track.previewUrl,
        genreLabel: state.genreLabel,
        rank: entry.metricValue,
        metricValue: entry.metricValue,
        metricDisplay: entry.metricDisplay,
      }));

      const id = `deezer-order-${state.genreId}-r${r + 1}`;
      const diff =
        ORDER_MUSIC_ROUND_DIFFICULTIES[r % ORDER_MUSIC_ROUND_DIFFICULTIES.length] ?? 'moyen';
      const shortId = opts?.shortIdById?.get(id);

      const isYearRound = activeMode === 'year';
      const isYoutubeRound = activeMode === 'views';
      const prompt = isYearRound
        ? `${state.genreLabel} — Rangez ces 5 musiques de la plus ancienne à la plus récente`
        : isYoutubeRound
          ? `${state.genreLabel} — Rangez ces 5 musiques de la plus vue à la moins vue sur YouTube`
          : `${state.genreLabel} — Rangez ces 5 musiques de la plus écoutée à la moins écoutée all-time`;

      const correctAnswerDisplay =
        isYearRound || isYoutubeRound
          ? `#1 ${sorted5[0].track.cleanTitle} (${sorted5[0].metricDisplay}) → #5 ${sorted5[4].track.cleanTitle} (${sorted5[4].metricDisplay})`
          : `#1 ${sorted5[0].track.cleanTitle} → #5 ${sorted5[4].track.cleanTitle}`;

      const explanation = isYearRound
        ? `Années de sortie (${state.genreLabel}) : ${sorted5
            .map((entry, i) => `#${i + 1} ${entry.track.cleanTitle} (${entry.metricDisplay})`)
            .join(' · ')}`
        : isYoutubeRound
          ? `Vues YouTube (${state.genreLabel}) : ${sorted5
              .map((entry, i) => `#${i + 1} ${entry.track.cleanTitle} (${entry.metricDisplay})`)
              .join(' · ')}`
          : `Classement Deezer (${state.genreLabel}) : ${sorted5
              .map((entry, i) => `#${i + 1} ${entry.track.cleanTitle}`)
              .join(' · ')}`;

      const author = isYearRound
        ? 'Sorties originales'
        : isYoutubeRound
          ? 'Vues YouTube'
          : 'API Deezer';

      roundsByGenre.get(state.genreId)!.push({
        id,
        ...(shortId ? { shortId } : {}),
        theme: 'Divertissement',
        category: ORDER_MUSIC_CATEGORY,
        difficulty: diff,
        prompt,
        answerMode: 'order',
        mediaType: 'none',
        orderItems,
        correctOrderIds,
        orderGenreLabel: state.genreLabel,
        orderCriterion: activeMode,
        correctAnswerDisplay,
        explanation,
        author,
        isRavus: state.genreLegacyRavus || Boolean(opts?.ravusIds?.has(id)) || undefined,
      });
    }
  }

  if (canUseCache && memoKey) {
    const cacheMap = (globalDeezer.__deezerOrderCatalogCache ??= new Map<
      string,
      Map<string, QuizQuestion[]>
    >());
    if (cacheMap.size >= 8) {
      cacheMap.clear();
    }
    cacheMap.set(memoKey, roundsByGenre);
  }

  return roundsByGenre;
}

export function isDeezerCatalogQuestionId(questionId: string): boolean {
  return questionId.startsWith('deezer-btv2-') || questionId.startsWith('deezer-order-');
}

export function getAdminDeezerCatalogQuestions(ravusIds: Set<string>): QuizQuestion[] {
  const result: QuizQuestion[] = [];
  const catalogByGenre = buildGlobalDeterministicOrderCatalog({
    ravusIds,
    criterion: 'mixed',
  });

  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    const cached = genrePoolCache.get(genreId);
    if (!cached || cached.tracks.length === 0) continue;

    const meta = GENRE_META_BY_ID.get(genreId);
    const genreLabel = meta ? meta.label : genreId;
    const genreEmoji = meta ? meta.emoji : '💿';

    const orderRounds = catalogByGenre.get(genreId) ?? [];
    for (const round of orderRounds) {
      result.push(round);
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
  const catalogByGenre = buildGlobalDeterministicOrderCatalog({
    ravusIds,
    criterion: 'mixed',
  });
  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    const cached = genrePoolCache.get(genreId);
    if (!cached || cached.tracks.length === 0) continue;
    const orderRounds = catalogByGenre.get(genreId) ?? [];
    for (const round of orderRounds) {
      if (round.isRavus) count += 1;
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
  // Also accept primary artist before a clean collaboration marker
  const featMatch = /\s+(?:feat\.?|featuring|ft\.?)(?=$|[\s,;\(\[])/i.exec(track.cleanArtist);
  if (featMatch && featMatch.index > 0) {
    add(track.cleanArtist.slice(0, featMatch.index));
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
  shortIdById?: Map<string, string>;
  preferCache?: boolean;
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

  const allowNetwork = !opts.preferCache;
  const pools = await Promise.all(
    validGenres.map(async (genreId) => ({
      genreId,
      tracks: await getBlindtestV2GenrePoolFast(genreId, allowNetwork),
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
    const id = `deezer-btv2-${genreId}-${track.id}`;
    const shortId = opts.shortIdById?.get(id);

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
          ...(shortId ? { shortId } : {}),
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
      ...(shortId ? { shortId } : {}),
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
  genreIds: string[] = ALL_BLINDTEST_V2_GENRE_IDS,
  difficulties: QuestionDifficulty[] = ALL_DIFFICULTIES,
  excludedRavusIds?: Set<string>,
): {
  genreCounts: Record<string, number>;
  totalRounds: number;
  matchingRounds: number;
  difficultyCounts: Record<QuestionDifficulty, number>;
} {
  const diffSet = new Set(difficulties);
  const selectedSet = new Set(
    genreIds.filter((id) => Boolean(BLINDTEST_V2_SOURCES[id])),
  );
  const genreCounts: Record<string, number> = {};
  const difficultyCounts: Record<QuestionDifficulty, number> = {
    facile: 0,
    moyen: 0,
    difficile: 0,
  };

  const catalogByGenre = buildGlobalDeterministicOrderCatalog({
    ravusIds: excludedRavusIds,
    criterion: 'mixed',
  });

  let totalRounds = 0;
  let matchingRounds = 0;

  for (const genreId of ALL_BLINDTEST_V2_GENRE_IDS) {
    if (excludedRavusIds?.has(`deezer-order-${genreId}`)) {
      genreCounts[genreId] = 0;
      continue;
    }
    const isSelected = selectedSet.has(genreId);
    const cached = genrePoolCache.get(genreId);

    if (!cached) {
      const countForGenre = getDefaultOrderMusicRoundsForGenre(genreId);
      let validForGenre = 0;
      for (let r = 0; r < countForGenre; r += 1) {
        if (excludedRavusIds?.has(`deezer-order-${genreId}-r${r + 1}`)) continue;
        validForGenre += 1;
        if (isSelected) {
          totalRounds += 1;
          const d =
            ORDER_MUSIC_ROUND_DIFFICULTIES[r % ORDER_MUSIC_ROUND_DIFFICULTIES.length] ?? 'moyen';
          difficultyCounts[d] += 1;
          if (diffSet.has(d)) {
            matchingRounds += 1;
          }
        }
      }
      genreCounts[genreId] = validForGenre;
      continue;
    }

    if (cached.tracks.length < 5) {
      genreCounts[genreId] = 0;
      continue;
    }

    const rounds = catalogByGenre.get(genreId) ?? [];
    let validForGenre = 0;

    for (const round of rounds) {
      if (round.isRavus) continue;
      if (
        excludedRavusIds &&
        excludedRavusIds.size > 0 &&
        round.orderItems?.some((item) => excludedRavusIds.has(`deezer-btv2-${genreId}-${item.id}`))
      ) {
        continue;
      }
      validForGenre += 1;
      if (isSelected) {
        totalRounds += 1;
        const d = round.difficulty ?? 'moyen';
        difficultyCounts[d] += 1;
        if (diffSet.has(d)) {
          matchingRounds += 1;
        }
      }
    }

    genreCounts[genreId] = validForGenre;
  }

  return { genreCounts, totalRounds, matchingRounds, difficultyCounts };
}

function pickFiveSeparatedStreams(
  sortedPoolDesc: ScoredOrderTrack[],
  source: 'youtube' | 'deezer',
  sessionUsedIds: Set<number>,
  sessionUsedKeys: Set<string>,
): ScoredOrderTrack[] | null {
  const availablePool = sortedPoolDesc.filter(
    (cand) =>
      !sessionUsedIds.has(cand.track.id) &&
      !sessionUsedKeys.has(buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle)),
  );
  if (availablePool.length < 5) return null;

  const total = availablePool.length;
  const selected: ScoredOrderTrack[] = [];
  const usedArtists = new Set<string>();
  const usedIds = new Set<number>();
  const usedKeys = new Set<string>();

  for (let tier = 0; tier < 5; tier++) {
    const start = Math.floor((tier * total) / 5);
    const end = Math.max(start + 1, Math.floor(((tier + 1) * total) / 5));
    const slice = shuffleArray(availablePool.slice(start, end));

    const prevSelected = selected[selected.length - 1];
    let chosen: ScoredOrderTrack | undefined = slice.find((cand) => {
      const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
      if (usedIds.has(cand.track.id) || usedKeys.has(trackKey)) return false;
      const artistKey = normalizeDedupKey(cand.track.cleanArtist);
      if (usedArtists.has(artistKey)) return false;
      if (prevSelected) {
        if (cand.metricValue >= prevSelected.metricValue) return false;
        if (source === 'youtube') {
          if (prevSelected.metricValue < cand.metricValue * 1.4) return false;
        } else if (prevSelected.metricValue - cand.metricValue < 30000) {
          return false;
        }
      }
      return true;
    });

    if (!chosen) {
      chosen = slice.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey)) return false;
        const artistKey = normalizeDedupKey(cand.track.cleanArtist);
        if (usedArtists.has(artistKey)) return false;
        if (prevSelected && cand.metricValue >= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) {
      chosen = availablePool.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey)) return false;
        if (prevSelected && cand.metricValue >= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) return null;
    usedIds.add(chosen.track.id);
    usedKeys.add(buildOrderTrackKey(chosen.track.cleanArtist, chosen.track.cleanTitle));
    usedArtists.add(normalizeDedupKey(chosen.track.cleanArtist));
    selected.push(chosen);
  }

  const strictlySorted = [...selected].sort((a, b) => b.metricValue - a.metricValue);
  for (let i = 1; i < strictlySorted.length; i++) {
    if (strictlySorted[i].metricValue >= strictlySorted[i - 1].metricValue) {
      return null;
    }
  }
  return strictlySorted;
}

function pickFiveSeparatedYears(
  sortedPoolAsc: ScoredOrderTrack[],
  sessionUsedIds: Set<number>,
  sessionUsedKeys: Set<string>,
): ScoredOrderTrack[] | null {
  const availablePool = sortedPoolAsc.filter(
    (cand) =>
      !sessionUsedIds.has(cand.track.id) &&
      !sessionUsedKeys.has(buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle)),
  );
  if (availablePool.length < 5) return null;
  if (new Set(availablePool.map((x) => x.metricValue)).size < 5) return null;

  const total = availablePool.length;
  const selected: ScoredOrderTrack[] = [];
  const usedArtists = new Set<string>();
  const usedIds = new Set<number>();
  const usedKeys = new Set<string>();
  const usedYears = new Set<number>();

  for (let tier = 0; tier < 5; tier++) {
    const start = Math.floor((tier * total) / 5);
    const end = Math.max(start + 1, Math.floor(((tier + 1) * total) / 5));
    const slice = shuffleArray(availablePool.slice(start, end));

    const prevSelected = selected[selected.length - 1];
    let chosen: ScoredOrderTrack | undefined = slice.find((cand) => {
      const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
      if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
        return false;
      }
      const artistKey = normalizeDedupKey(cand.track.cleanArtist);
      if (usedArtists.has(artistKey)) return false;
      if (prevSelected && cand.metricValue - prevSelected.metricValue < 2) return false;
      return true;
    });

    if (!chosen) {
      chosen = slice.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
          return false;
        }
        const artistKey = normalizeDedupKey(cand.track.cleanArtist);
        if (usedArtists.has(artistKey)) return false;
        if (prevSelected && cand.metricValue <= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) {
      chosen = availablePool.find((cand) => {
        const trackKey = buildOrderTrackKey(cand.track.cleanArtist, cand.track.cleanTitle);
        if (usedIds.has(cand.track.id) || usedKeys.has(trackKey) || usedYears.has(cand.metricValue)) {
          return false;
        }
        if (prevSelected && cand.metricValue <= prevSelected.metricValue) return false;
        return true;
      });
    }

    if (!chosen) return null;
    usedIds.add(chosen.track.id);
    usedKeys.add(buildOrderTrackKey(chosen.track.cleanArtist, chosen.track.cleanTitle));
    usedYears.add(chosen.metricValue);
    usedArtists.add(normalizeDedupKey(chosen.track.cleanArtist));
    selected.push(chosen);
  }

  const strictlySorted = [...selected].sort((a, b) => a.metricValue - b.metricValue);
  for (let i = 1; i < strictlySorted.length; i++) {
    if (strictlySorted[i].metricValue <= strictlySorted[i - 1].metricValue) {
      return null;
    }
  }
  return strictlySorted;
}

export async function buildOrderMusicQuestionsForGame(opts: {
  genreIds?: string[];
  count: number;
  criterion?: OrderMusicCriterion;
  difficulties?: QuestionDifficulty[];
  excludedRavusIds?: Set<string>;
  shortIdById?: Map<string, string>;
  preferCache?: boolean;
}): Promise<QuizQuestion[]> {
  if (opts.preferCache) {
    void initMusicMetadataStore();
  } else {
    await Promise.race([
      initMusicMetadataStore(),
      new Promise<void>((resolve) => setTimeout(resolve, 600)),
    ]);
  }
  const criterion: OrderMusicCriterion = opts.criterion ?? 'mixed';
  const validGenres = Array.from(
    new Set(
      (opts.genreIds ?? ALL_BLINDTEST_V2_GENRE_IDS).filter((id) =>
        Boolean(BLINDTEST_V2_SOURCES[id]),
      ),
    ),
  );
  const activeDiffs =
    opts.difficulties && opts.difficulties.length > 0 ? opts.difficulties : ALL_DIFFICULTIES;
  const activeDiffSet = new Set(activeDiffs);
  if (validGenres.length === 0 || opts.count <= 0 || activeDiffs.length === 0) return [];

  const allowNetwork = !opts.preferCache;
  let hasPoolOverride = false;
  const genrePools = await Promise.all(
    validGenres.map(async (genreId) => {
      if (opts.excludedRavusIds?.has(`deezer-order-${genreId}`)) {
        hasPoolOverride = true;
        return { genreId, tracks: [] as GenreTrackEntry[], filteredTracks: [] as GenreTrackEntry[] };
      }
      const tracks = await getBlindtestV2GenrePoolFast(genreId, allowNetwork);
      const filteredTracks =
        opts.excludedRavusIds && opts.excludedRavusIds.size > 0
          ? tracks.filter((t) => !opts.excludedRavusIds?.has(`deezer-btv2-${genreId}-${t.id}`))
          : tracks;
      if (filteredTracks.length !== tracks.length) {
        hasPoolOverride = true;
      }
      return { genreId, tracks, filteredTracks };
    }),
  );

  // Lance l'enrichissement en arrière-plan sans bloquer le lancement de la partie (<10 ms)
  const perGenreSlices = shuffleArray(genrePools)
    .filter((p) => p.filteredTracks.length >= 5)
    .map((p) => selectSpreadCandidates(p.filteredTracks, 12));
  const enrichmentCandidates: GenreTrackEntry[] = [];
  for (let idx = 0; idx < 12; idx += 1) {
    for (const slice of perGenreSlices) {
      if (idx < slice.length) enrichmentCandidates.push(slice[idx]);
    }
  }
  if (enrichmentCandidates.length > 0) {
    void enrichTracksMetadata(enrichmentCandidates, {
      needYoutubeViews: criterion !== 'year',
      needReleaseYear: criterion !== 'streams',
      maxNewLookups: 32,
      timeoutMs: 18000,
      allowMusicBrainzFallback: false,
    });
  }

  // 1. Draw primarily from the globally deduplicated deterministic catalog rounds
  const poolOverrides = hasPoolOverride ? new Map<string, GenreTrackEntry[]>() : undefined;
  if (poolOverrides) {
    for (const { genreId, filteredTracks } of genrePools) {
      poolOverrides.set(genreId, filteredTracks);
    }
  }
  const catalogByGenre = buildGlobalDeterministicOrderCatalog({
    genrePools: poolOverrides,
    ravusIds: opts.excludedRavusIds,
    shortIdById: opts.shortIdById,
    criterion,
  });

  const deterministicByGenre: Array<{ genreId: string; rounds: QuizQuestion[] }> = [];
  for (const { genreId, filteredTracks } of genrePools) {
    if (filteredTracks.length < 5) continue;
    const rounds = (catalogByGenre.get(genreId) ?? []).filter((round) => {
      if (round.isRavus) return false;
      if (!activeDiffSet.has(round.difficulty ?? 'moyen')) return false;
      if (
        opts.excludedRavusIds &&
        opts.excludedRavusIds.size > 0 &&
        round.orderItems?.some((item) => opts.excludedRavusIds?.has(`deezer-btv2-${genreId}-${item.id}`))
      ) {
        return false;
      }
      return true;
    });
    if (rounds.length > 0) {
      deterministicByGenre.push({ genreId, rounds: shuffleArray(rounds) });
    }
  }

  const questions: QuizQuestion[] = [];
  const sessionUsedTrackIds = new Set<number>();
  const sessionUsedTrackKeys = new Set<string>();
  let yearPickedCount = 0;
  let popularPickedCount = 0;

  const roundConflictsWithSession = (round: QuizQuestion): boolean => {
    for (const item of round.orderItems ?? []) {
      const numId = Number(item.id);
      if (Number.isFinite(numId) && sessionUsedTrackIds.has(numId)) return true;
      if (sessionUsedTrackKeys.has(buildOrderTrackKey(item.artist, item.title))) return true;
    }
    return false;
  };

  const markRoundTracksUsed = (round: QuizQuestion): void => {
    for (const item of round.orderItems ?? []) {
      const numId = Number(item.id);
      if (Number.isFinite(numId)) sessionUsedTrackIds.add(numId);
      sessionUsedTrackKeys.add(buildOrderTrackKey(item.artist, item.title));
    }
    if (round.orderCriterion === 'year') {
      yearPickedCount += 1;
    } else {
      popularPickedCount += 1;
    }
  };

  let detQueue = shuffleArray(deterministicByGenre);
  while (questions.length < opts.count && detQueue.length > 0) {
    const nextQueue: Array<{ genreId: string; rounds: QuizQuestion[] }> = [];
    for (const bucket of detQueue) {
      if (questions.length >= opts.count) break;
      // Purge permanently conflicting rounds (sessionUsedTrack* is monotonic)
      bucket.rounds = bucket.rounds.filter((cand) => !roundConflictsWithSession(cand));
      if (bucket.rounds.length === 0) continue;

      let chosenIdx = bucket.rounds.length - 1;
      if (criterion === 'mixed') {
        const preferYear = yearPickedCount <= popularPickedCount;
        const preferredIdx = bucket.rounds.findIndex(
          (cand) => (cand.orderCriterion === 'year') === preferYear,
        );
        if (preferredIdx !== -1) {
          chosenIdx = preferredIdx;
        }
      }

      const [picked] = bucket.rounds.splice(chosenIdx, 1);
      if (picked && !roundConflictsWithSession(picked)) {
        questions.push(picked);
        markRoundTracksUsed(picked);
      }

      bucket.rounds = bucket.rounds.filter((cand) => !roundConflictsWithSession(cand));
      if (bucket.rounds.length > 0) {
        nextQueue.push(bucket);
      }
    }
    detQueue = shuffleArray(nextQueue);
  }

  // 2. Fallback synthesis from strictly unused tracks across selected genres (never repeats a song in the same game)
  const validPools = genrePools
    .filter((p) => p.filteredTracks.length >= 5)
    .map((p) => ({ genreId: p.genreId, tracks: p.filteredTracks }));
  if (questions.length >= opts.count || validPools.length === 0) {
    return questions;
  }

  let activePools = shuffleArray(validPools);
  while (questions.length < opts.count && activePools.length > 0) {
    const nextPools: Array<{ genreId: string; tracks: GenreTrackEntry[] }> = [];
    for (const bucket of activePools) {
      if (questions.length >= opts.count) break;

      const wantYear =
        criterion === 'year' ||
        (criterion === 'mixed' && yearPickedCount <= popularPickedCount);
      let activeMode: 'streams' | 'views' | 'year' = wantYear ? 'year' : 'streams';
      let sorted5: ScoredOrderTrack[] | null = null;
      let streamsSource: 'youtube' | 'deezer' = 'deezer';

      if (wantYear) {
        const yearPool = buildYearScoredPool(bucket.tracks);
        sorted5 = pickFiveSeparatedYears(yearPool, sessionUsedTrackIds, sessionUsedTrackKeys);
      }
      if (!sorted5 && criterion !== 'year') {
        const streamsInfo = buildStreamsScoredPool(bucket.tracks);
        streamsSource = streamsInfo.source;
        activeMode = streamsInfo.source === 'youtube' ? 'views' : 'streams';
        sorted5 = pickFiveSeparatedStreams(
          streamsInfo.pool,
          streamsInfo.source,
          sessionUsedTrackIds,
          sessionUsedTrackKeys,
        );
      }
      if (!sorted5) {
        continue;
      }

      for (const entry of sorted5) {
        sessionUsedTrackIds.add(entry.track.id);
        sessionUsedTrackKeys.add(buildOrderTrackKey(entry.track.cleanArtist, entry.track.cleanTitle));
      }
      if (activeMode === 'year') {
        yearPickedCount += 1;
      } else {
        popularPickedCount += 1;
      }

      const meta = GENRE_META_BY_ID.get(bucket.genreId);
      const genreLabel = meta ? meta.label : bucket.genreId;
      const correctOrderIds = sorted5.map((entry) => String(entry.track.id));

      let shuffled5 = shuffleArray(sorted5);
      for (let attempt = 0; attempt < 6; attempt++) {
        const sameAsAnswer = shuffled5.every(
          (entry, idx) => String(entry.track.id) === correctOrderIds[idx],
        );
        if (!sameAsAnswer) break;
        shuffled5 = shuffleArray(sorted5);
      }

      const orderItems: OrderMusicItem[] = shuffled5.map((entry) => ({
        id: String(entry.track.id),
        title: entry.track.cleanTitle,
        artist: entry.track.cleanArtist,
        coverUrl:
          entry.track.coverMedium || entry.track.coverSmall || entry.track.coverBig || undefined,
        previewUrl: entry.track.previewUrl,
        genreLabel,
        rank: entry.metricValue,
        metricValue: entry.metricValue,
        metricDisplay: entry.metricDisplay,
      }));

      const diff = activeDiffs[questions.length % activeDiffs.length] ?? 'moyen';
      const id = `order-${bucket.genreId}-${crypto.randomBytes(3).toString('hex')}`;
      const isYearRound = activeMode === 'year';
      const isYoutubeRound = activeMode === 'views';

      questions.push({
        id,
        theme: 'Divertissement',
        category: ORDER_MUSIC_CATEGORY,
        difficulty: diff,
        prompt: isYearRound
          ? `${genreLabel} — Rangez ces 5 musiques de la plus ancienne à la plus récente`
          : isYoutubeRound
            ? `${genreLabel} — Rangez ces 5 musiques de la plus vue à la moins vue sur YouTube`
            : `${genreLabel} — Rangez ces 5 musiques de la plus écoutée à la moins écoutée all-time`,
        answerMode: 'order',
        mediaType: 'none',
        orderItems,
        correctOrderIds,
        orderGenreLabel: genreLabel,
        orderCriterion: activeMode,
        correctAnswerDisplay:
          isYearRound || isYoutubeRound
            ? `#1 ${sorted5[0].track.cleanTitle} (${sorted5[0].metricDisplay}) → #5 ${sorted5[4].track.cleanTitle} (${sorted5[4].metricDisplay})`
            : `#1 ${sorted5[0].track.cleanTitle} → #5 ${sorted5[4].track.cleanTitle}`,
        explanation: isYearRound
          ? `Années de sortie (${genreLabel}) : ${sorted5
              .map((entry, i) => `#${i + 1} ${entry.track.cleanTitle} (${entry.metricDisplay})`)
              .join(' · ')}`
          : isYoutubeRound
            ? `Vues YouTube (${genreLabel}) : ${sorted5
                .map((entry, i) => `#${i + 1} ${entry.track.cleanTitle} (${entry.metricDisplay})`)
                .join(' · ')}`
            : `Classement Deezer (${genreLabel}) : ${sorted5
                .map((entry, i) => `#${i + 1} ${entry.track.cleanTitle}`)
                .join(' · ')}`,
        author: isYearRound
          ? 'Sorties originales'
          : streamsSource === 'youtube'
            ? 'Vues YouTube'
            : 'Top Deezer',
      });

      nextPools.push(bucket);
    }
    activePools = shuffleArray(nextPools);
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

async function fetchTrackPreviewFromDeezer(trackId: string): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`${DEEZER_API_BASE}/track/${trackId}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;

    const raw = (await response.json()) as RawDeezerTrack & {
      error?: { code?: number; message?: string };
    };
    if (raw.error?.code === 4 && attempt === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 450));
      continue;
    }
    const preview = typeof raw.preview === 'string' ? raw.preview.trim() : '';
    return preview || null;
  }
  return null;
}

async function resolveFreshPreviewEntry(
  trackId: string,
  forceRefresh = false,
): Promise<CachedPreviewEntry | null> {
  if (!/^\d+$/.test(trackId)) return null;

  const now = Date.now();
  const cached = previewUrlCache.get(trackId);
  if (cached && cached.expiresAt > now) {
    if (!forceRefresh) {
      return cached;
    }
    // Cooldown anti-tempête : si un autre joueur vient déjà de rafraîchir ce titre,
    // on renvoie l'URL fraîche sans rappeler l'API Deezer.
    if (now - cached.fetchedAt < PREVIEW_REFRESH_COOLDOWN_MS) {
      return cached;
    }
  }

  // Déduplication stricte même sur ?fresh=1 : 400 retries simultanés = 1 seul appel Deezer.
  const existingFlight = previewInFlight.get(trackId);
  if (existingFlight) {
    return existingFlight;
  }

  const run = (async (): Promise<CachedPreviewEntry | null> => {
    const preview = await fetchTrackPreviewFromDeezer(trackId);
    if (!preview) {
      // En cas de quota temporaire Deezer, on préfère renvoyer l'entrée cache encore valide si présente.
      const fallback = previewUrlCache.get(trackId);
      if (fallback && fallback.expiresAt > Date.now()) {
        return fallback;
      }
      return null;
    }
    return storeCachedPreviewUrl(trackId, preview);
  })();

  previewInFlight.set(trackId, run);
  try {
    return await run;
  } finally {
    if (previewInFlight.get(trackId) === run) {
      previewInFlight.delete(trackId);
    }
  }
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
    const entry = await resolveFreshPreviewEntry(trackId, forceRefresh);
    if (!entry) {
      res.status(404).send('Extrait Deezer indisponible');
      return;
    }

    const remainingSec = Math.max(
      0,
      Math.min(600, Math.floor((entry.expiresAt - Date.now()) / 1000)),
    );
    if (forceRefresh || remainingSec < 15) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', `public, max-age=${remainingSec}`);
    }
    res.redirect(302, entry.url);
  } catch (err) {
    console.error('[deezer] preview redirect error:', err);
    if (!res.headersSent) {
      res.status(502).send('Erreur lors du chargement de l’extrait Deezer');
    }
  }
}
