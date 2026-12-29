import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

export interface TrackMusicMetadata {
  key: string;
  artist: string;
  title: string;
  youtubeViews?: number;
  youtubeFetchedAt?: number;
  releaseYear?: number;
  releaseSource?: 'itunes' | 'deezer' | 'musicbrainz';
  yearFetchedAt?: number;
}

export interface TrackLookupInput {
  id: number;
  cleanArtist: string;
  cleanTitle: string;
}

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'music-metadata-cache.json');
const SUCCESS_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 6000;

const COMPILATION_OR_LIVE_RE =
  /\b(best of|greatest hits|essential|collection|anthology|compilation|platinum|singulier|int[eé]grale|live|tourn[eé]e|en public|concert|unplugged|anniversary|\d+\s*ans|deluxe edition|super deluxe|remaster(?:ed|is[eé]e?)?|now that'?s what i call|top \d+|hits \d{2,4}|karaoke|tribute)\b/i;

const NOISE_VERSION_RE =
  /\b(karaoke|karaok[eé]|tribute|cover version|lullaby|8-bit|ringtone|sped up|slowed|nightcore|instrumental|acoustic|live|remix(?:es|ed)?|re-?recorded|demo)\b/i;

const YOUTUBE_NOISE_RE =
  /\b(karaoke|karaok[eé]|cover|reaction|r[eé]action|tutorial|tutoriel|piano|guitar|guitare|remix|sped up|slowed|nightcore|8d audio|parody|parodie|making of|interview|full album|1 hour|10 hours|live at|live in|en concert|concert|archive ina|lyrics|paroles|traduction|teaser|trailer|shorts)\b/i;

const YOUTUBE_AGE_GATE_WORD_RE =
  /\b(sex|sexe|sexy|bitch|fuck|shit|porn|drugs?|cocaine|weed|kill|murder|suicide)\b/gi;

const globalMeta = globalThis as typeof globalThis & {
  __musicMetaCache?: Map<string, TrackMusicMetadata>;
  __musicMetaDiskLoaded?: boolean;
  __musicMetaDirty?: boolean;
  __musicMetaSaveTimer?: NodeJS.Timeout | null;
  __musicMetaInFlightYoutube?: Map<string, Promise<void>>;
  __musicMetaInFlightYear?: Map<string, Promise<void>>;
  __musicMetaPgPool?: Pool | null;
  __musicMetaPgReady?: boolean;
  __musicMetaPgInitPromise?: Promise<void> | null;
  __musicMetaVersion?: number;
  __itunesBackoffUntil?: number;
  __musicBrainzBackoffUntil?: number;
};

const metadataCache = (globalMeta.__musicMetaCache ??= new Map<string, TrackMusicMetadata>());
const inFlightYoutube = (globalMeta.__musicMetaInFlightYoutube ??= new Map<string, Promise<void>>());
const inFlightYear = (globalMeta.__musicMetaInFlightYear ??= new Map<string, Promise<void>>());

export function getMusicMetadataVersion(): number {
  return globalMeta.__musicMetaVersion ?? 0;
}

function bumpMusicMetadataVersion(): void {
  globalMeta.__musicMetaVersion = (globalMeta.__musicMetaVersion ?? 0) + 1;
}

function normalizeMetaText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildMusicMetaKey(artist: string, title: string): string {
  return `${normalizeMetaText(artist)}::${normalizeMetaText(title)}`;
}

function loadDiskCacheOnce(): void {
  if (globalMeta.__musicMetaDiskLoaded) return;
  globalMeta.__musicMetaDiskLoaded = true;
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as TrackMusicMetadata;
      if (typeof entry.key === 'string' && entry.key) {
        metadataCache.set(entry.key, entry);
      }
    }
    bumpMusicMetadataVersion();
  } catch (err) {
    console.warn('[music-meta] failed to read disk cache:', err);
  }
}

function scheduleDiskCacheSave(): void {
  globalMeta.__musicMetaDirty = true;
  if (globalMeta.__musicMetaSaveTimer) return;
  globalMeta.__musicMetaSaveTimer = setTimeout(() => {
    globalMeta.__musicMetaSaveTimer = null;
    if (!globalMeta.__musicMetaDirty) return;
    globalMeta.__musicMetaDirty = false;
    try {
      if (metadataCache.size > MAX_CACHE_ENTRIES) {
        const excess = metadataCache.size - Math.floor(MAX_CACHE_ENTRIES * 0.85);
        let removed = 0;
        for (const k of metadataCache.keys()) {
          metadataCache.delete(k);
          removed += 1;
          if (removed >= excess) break;
        }
      }
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      const list = Array.from(metadataCache.values());
      fs.promises
        .writeFile(CACHE_FILE, JSON.stringify(list), 'utf-8')
        .catch((err) => console.warn('[music-meta] failed to write disk cache:', err));
    } catch (err) {
      console.warn('[music-meta] disk cache save error:', err);
    }
  }, 4000);
}

function getPgPool(): Pool | null {
  if (globalMeta.__musicMetaPgPool !== undefined) {
    return globalMeta.__musicMetaPgPool;
  }
  const connectionString =
    process.env['DATABASE_URL']?.trim() || process.env['SOURCE_DATABASE_URL']?.trim();
  if (!connectionString) {
    globalMeta.__musicMetaPgPool = null;
    return null;
  }
  const useSsl =
    !/localhost|127\.0\.0\.1/i.test(connectionString) &&
    !/sslmode=disable/i.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 8000,
    max: 3,
  });
  pool.on('error', (err) => {
    console.warn('[music-meta-pg] idle pool error:', err.message);
  });
  globalMeta.__musicMetaPgPool = pool;
  return pool;
}

export async function initMusicMetadataStore(): Promise<void> {
  loadDiskCacheOnce();
  const pool = getPgPool();
  if (!pool || globalMeta.__musicMetaPgReady) return;
  if (globalMeta.__musicMetaPgInitPromise) {
    return globalMeta.__musicMetaPgInitPromise;
  }
  const initPromise = (async () => {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS public.lequiz_music_metadata (
          track_key TEXT PRIMARY KEY,
          artist TEXT NOT NULL,
          title TEXT NOT NULL,
          youtube_views BIGINT,
          youtube_fetched_at BIGINT,
          release_year INTEGER,
          release_source TEXT,
          year_fetched_at BIGINT
        )
      `);
      await pool.query(`
        ALTER TABLE public.lequiz_music_metadata
        ADD COLUMN IF NOT EXISTS youtube_views BIGINT,
        ADD COLUMN IF NOT EXISTS youtube_fetched_at BIGINT
      `);
      const res = await pool.query<{
        track_key: string;
        artist: string;
        title: string;
        youtube_views: string | number | null;
        youtube_fetched_at: string | number | null;
        release_year: number | null;
        release_source: string | null;
        year_fetched_at: string | number | null;
      }>(`SELECT * FROM public.lequiz_music_metadata LIMIT 6000`);
      for (const row of res.rows) {
        const existing = metadataCache.get(row.track_key);
        const rowSource = row.release_source as TrackMusicMetadata['releaseSource'] | null;
        const keepExistingYear =
          Boolean(
            existing?.releaseYear &&
              (existing.releaseSource === 'itunes' || existing.releaseSource === 'musicbrainz') &&
              rowSource === 'deezer',
          );
        const merged: TrackMusicMetadata = {
          key: row.track_key,
          artist: row.artist,
          title: row.title,
          youtubeViews:
            row.youtube_views !== null ? Number(row.youtube_views) : existing?.youtubeViews,
          youtubeFetchedAt:
            row.youtube_fetched_at !== null
              ? Number(row.youtube_fetched_at)
              : existing?.youtubeFetchedAt,
          releaseYear: keepExistingYear
            ? existing?.releaseYear
            : (row.release_year ?? existing?.releaseYear),
          releaseSource: keepExistingYear
            ? existing?.releaseSource
            : (rowSource ?? existing?.releaseSource),
          yearFetchedAt: keepExistingYear
            ? existing?.yearFetchedAt
            : row.year_fetched_at !== null
              ? Number(row.year_fetched_at)
              : existing?.yearFetchedAt,
        };
        metadataCache.set(row.track_key, merged);
      }
      bumpMusicMetadataVersion();
      globalMeta.__musicMetaPgReady = true;
    } catch (err) {
      console.warn('[music-meta-pg] init skipped:', err instanceof Error ? err.message : err);
    } finally {
      globalMeta.__musicMetaPgInitPromise = null;
    }
  })();
  globalMeta.__musicMetaPgInitPromise = initPromise;
  return initPromise;
}

function persistEntryToPg(entry: TrackMusicMetadata): void {
  const pool = getPgPool();
  if (!pool || !globalMeta.__musicMetaPgReady) return;
  void pool
    .query(
      `
      INSERT INTO public.lequiz_music_metadata (
        track_key, artist, title,
        youtube_views, youtube_fetched_at,
        release_year, release_source, year_fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (track_key) DO UPDATE SET
        youtube_views = COALESCE(EXCLUDED.youtube_views, public.lequiz_music_metadata.youtube_views),
        youtube_fetched_at = COALESCE(EXCLUDED.youtube_fetched_at, public.lequiz_music_metadata.youtube_fetched_at),
        release_year = CASE
          WHEN EXCLUDED.release_source IN ('itunes', 'musicbrainz') THEN EXCLUDED.release_year
          WHEN public.lequiz_music_metadata.release_source IN ('itunes', 'musicbrainz') THEN public.lequiz_music_metadata.release_year
          ELSE COALESCE(EXCLUDED.release_year, public.lequiz_music_metadata.release_year)
        END,
        release_source = CASE
          WHEN EXCLUDED.release_source IN ('itunes', 'musicbrainz') THEN EXCLUDED.release_source
          WHEN public.lequiz_music_metadata.release_source IN ('itunes', 'musicbrainz') THEN public.lequiz_music_metadata.release_source
          ELSE COALESCE(EXCLUDED.release_source, public.lequiz_music_metadata.release_source)
        END,
        year_fetched_at = CASE
          WHEN EXCLUDED.release_source IN ('itunes', 'musicbrainz') THEN EXCLUDED.year_fetched_at
          WHEN public.lequiz_music_metadata.release_source IN ('itunes', 'musicbrainz') THEN public.lequiz_music_metadata.year_fetched_at
          ELSE COALESCE(EXCLUDED.year_fetched_at, public.lequiz_music_metadata.year_fetched_at)
        END
      `,
      [
        entry.key,
        entry.artist,
        entry.title,
        entry.youtubeViews ?? null,
        entry.youtubeFetchedAt ?? null,
        entry.releaseYear ?? null,
        entry.releaseSource ?? null,
        entry.yearFetchedAt ?? null,
      ],
    )
    .catch(() => {
      // ignore background persistence failure
    });
}

function createRateLimitedPool(maxConcurrent: number, minIntervalMs: number) {
  let active = 0;
  let lastStartAt = 0;
  let timer: NodeJS.Timeout | null = null;
  const waiters: Array<() => void> = [];

  const scheduleNext = () => {
    while (active < maxConcurrent && waiters.length > 0) {
      const elapsed = Date.now() - lastStartAt;
      if (elapsed < minIntervalMs) {
        if (!timer) {
          timer = setTimeout(() => {
            timer = null;
            scheduleNext();
          }, minIntervalMs - elapsed);
        }
        return;
      }
      const next = waiters.shift();
      if (!next) return;
      active += 1;
      lastStartAt = Date.now();
      next();
    }
  };

  return function schedule<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      waiters.push(() => {
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            active = Math.max(0, active - 1);
            scheduleNext();
          });
      });
      scheduleNext();
    });
  };
}

const scheduleYoutube = createRateLimitedPool(1, 240); // serial 1 at a time, 0% YouTube throttling
const scheduleItunes = createRateLimitedPool(1, 3200); // ~18 req/min to stay under iTunes Search rate limit
const scheduleMusicBrainz = createRateLimitedPool(1, 1300); // strict <1 req/s

function isFreshYoutube(entry: TrackMusicMetadata | undefined, now = Date.now()): boolean {
  if (!entry || !entry.youtubeFetchedAt) return false;
  const ttl = entry.youtubeViews && entry.youtubeViews > 0 ? SUCCESS_TTL_MS : NEGATIVE_TTL_MS;
  return now - entry.youtubeFetchedAt < ttl;
}

function isReliableReleaseSource(source: TrackMusicMetadata['releaseSource']): boolean {
  return source === 'itunes' || source === 'musicbrainz';
}

function isFreshYear(entry: TrackMusicMetadata | undefined, now = Date.now()): boolean {
  if (!entry || !entry.yearFetchedAt) return false;
  // Treat legacy Deezer release dates (often reissues/compilations) as stale so they get re-verified.
  if (entry.releaseSource === 'deezer') return false;
  const ttl =
    entry.releaseYear && entry.releaseYear > 1900 && isReliableReleaseSource(entry.releaseSource)
      ? SUCCESS_TTL_MS
      : NEGATIVE_TTL_MS;
  return now - entry.yearFetchedAt < ttl;
}

export function getCachedTrackMetadata(artist: string, title: string): TrackMusicMetadata | undefined {
  loadDiskCacheOnce();
  return metadataCache.get(buildMusicMetaKey(artist, title));
}

function upsertMetadata(
  key: string,
  artist: string,
  title: string,
  patch: Partial<TrackMusicMetadata>,
): TrackMusicMetadata {
  const prev = metadataCache.get(key) ?? { key, artist, title };
  const next: TrackMusicMetadata = {
    ...prev,
    ...patch,
    key,
    artist: prev.artist || artist,
    title: prev.title || title,
  };
  metadataCache.set(key, next);
  bumpMusicMetadataVersion();
  scheduleDiskCacheSave();
  persistEntryToPg(next);
  return next;
}

function parseYoutubeDurationSec(txt: string): number {
  if (!txt) return 0;
  const parts = txt.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

interface YoutubeVideoCandidate {
  views: number;
  isOfficialChannel: boolean;
}

async function queryYoutubeCandidates(
  query: string,
  artist: string,
  title: string,
): Promise<{ candidates: YoutubeVideoCandidate[]; ageGated: boolean; transientError: boolean }> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  try {
    const res = await scheduleYoutube(async () => {
      const r = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: 'SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (r.status === 429) {
        await new Promise<void>((resolve) => setTimeout(resolve, 2000));
      }
      return r;
    });
    if (!res.ok) return { candidates: [], ageGated: false, transientError: true };
    const html = await res.text();
    const match =
      html.match(/var ytInitialData = (\{.*?\});<\/script>/) ??
      html.match(/window\["ytInitialData"\]\s*=\s*(\{.*?\});/);
    if (!match) return { candidates: [], ageGated: false, transientError: true };

    const data = JSON.parse(match[1]) as {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{
                  backgroundPromoRenderer?: unknown;
                  videoRenderer?: {
                    title?: { runs?: Array<{ text?: string }> };
                    ownerText?: { runs?: Array<{ text?: string }> };
                    viewCountText?: { simpleText?: string };
                    lengthText?: { simpleText?: string };
                  };
                }>;
              };
            }>;
          };
        };
      };
    };
  };

  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
      ?.contents ?? [];

  const normArtist = normalizeMetaText(artist);
  const normTitle = normalizeMetaText(title);
  const artistTokens = normArtist.split(' ').filter((w) => w.length >= 3);
  const titleTokens = normTitle.split(' ').filter((w) => w.length >= 3);
  const targetHasNoise = YOUTUBE_NOISE_RE.test(title);

  const candidates: YoutubeVideoCandidate[] = [];
  let ageGated = false;

  for (const sec of sections) {
    for (const item of sec.itemSectionRenderer?.contents ?? []) {
      if (item.backgroundPromoRenderer) {
        ageGated = true;
      }
      const vr = item.videoRenderer;
      if (!vr) continue;
      const vTitle = (vr.title?.runs ?? []).map((r) => r.text ?? '').join('');
      const channelName = vr.ownerText?.runs?.[0]?.text ?? '';
      const viewsDigits = (vr.viewCountText?.simpleText ?? '').replace(/[^\d]/g, '');
      const views = Number(viewsDigits);
      if (!Number.isFinite(views) || views < 1000) continue;

      const durSec = parseYoutubeDurationSec(vr.lengthText?.simpleText ?? '');
      if (durSec > 0 && (durSec < 45 || durSec > 720)) continue;
      if (!targetHasNoise && YOUTUBE_NOISE_RE.test(vTitle)) continue;

      const vtNorm = normalizeMetaText(vTitle);
      const chNorm = normalizeMetaText(channelName);

      const hasTitle =
        (normTitle.length >= 2 && vtNorm.includes(normTitle)) ||
        (titleTokens.length >= 2 && titleTokens.every((tok) => vtNorm.includes(tok)));

      const hasArtist =
        (normArtist.length >= 2 && (vtNorm.includes(normArtist) || chNorm.includes(normArtist))) ||
        (artistTokens.length >= 1 &&
          artistTokens.every((tok) => vtNorm.includes(tok) || chNorm.includes(tok)));

      if (!hasTitle || !hasArtist) continue;

      const isOfficialChannel =
        chNorm.includes(normArtist) ||
        chNorm.includes('vevo') ||
        chNorm.includes('topic') ||
        chNorm.includes('records') ||
        chNorm.includes('music');

      candidates.push({ views, isOfficialChannel });
    }
  }

    return { candidates, ageGated, transientError: false };
  } catch {
    return { candidates: [], ageGated: false, transientError: true };
  }
}

async function fetchYoutubeOfficialViews(
  artist: string,
  title: string,
): Promise<{ views: number | null; transientError: boolean }> {
  const primaryQuery = `${artist} ${title}`.trim();
  try {
    let { candidates, ageGated, transientError } = await queryYoutubeCandidates(
      primaryQuery,
      artist,
      title,
    );

    if (candidates.length === 0 && !transientError) {
      const strippedTitle = title
        .replace(YOUTUBE_AGE_GATE_WORD_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (strippedTitle && strippedTitle !== title.trim()) {
        const retry = await queryYoutubeCandidates(
          `${artist} ${strippedTitle}`.trim(),
          artist,
          title,
        );
        candidates = retry.candidates;
        transientError = retry.transientError;
      } else if (!ageGated) {
        const retry = await queryYoutubeCandidates(`${primaryQuery} official`, artist, title);
        candidates = retry.candidates;
        transientError = retry.transientError;
      }
    }

    if (candidates.length === 0) {
      return { views: null, transientError };
    }
    const official = candidates.filter((c) => c.isOfficialChannel);
    const pool = official.length > 0 ? official : candidates;
    pool.sort((a, b) => b.views - a.views);
    return { views: pool[0].views, transientError: false };
  } catch {
    return { views: null, transientError: true };
  }
}

interface ItunesSearchResult {
  artistName?: string;
  trackName?: string;
  collectionName?: string;
  releaseDate?: string;
}

function cleanTitleForCompare(value: string): string {
  return normalizeMetaText(
    value
      .replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '')
      .replace(
        /\s*[-–—]\s*(?:remaster(?:ed)?|radio edit|single|album|live|version)(?=$|[\s,;:\-–—\(\[]).*$/i,
        '',
      ),
  );
}

function isReasonableYear(year: number): boolean {
  const maxYear = new Date().getFullYear() + 1;
  return Number.isInteger(year) && year >= 1945 && year <= maxYear;
}

function isArtistSimilar(candidateArtist: string, targetArtist: string): boolean {
  const a = normalizeMetaText(candidateArtist);
  const b = normalizeMetaText(targetArtist);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const aTokens = a.split(' ').filter((t) => t.length >= 3);
  const bTokens = b.split(' ').filter((t) => t.length >= 3);
  if (aTokens.length === 0 || bTokens.length === 0) return false;
  const overlap = aTokens.filter((t) => bTokens.includes(t));
  return overlap.length >= Math.min(aTokens.length, bTokens.length);
}

function isTitleSimilar(candidateTitle: string, targetTitle: string): boolean {
  const candFull = normalizeMetaText(candidateTitle);
  const targFull = normalizeMetaText(targetTitle);
  const candClean = cleanTitleForCompare(candidateTitle);
  const targClean = cleanTitleForCompare(targetTitle);
  if (!candClean || !targClean) return false;
  if (candClean === targClean || candFull === targFull) return true;
  if (targClean.length >= 4 && candClean.startsWith(targClean)) return true;
  if (candClean.length >= 4 && targClean.startsWith(candClean)) return true;
  return false;
}

interface YearLookupResult {
  year: number | null;
  transientError: boolean;
}

async function fetchItunesOriginalYear(artist: string, title: string): Promise<YearLookupResult> {
  if ((globalMeta.__itunesBackoffUntil ?? 0) > Date.now()) {
    return { year: null, transientError: true };
  }
  const term = `${artist} ${title}`.trim();
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=FR&entity=song&limit=15`;
  try {
    const res = await scheduleItunes(() =>
      fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      }),
    );
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      globalMeta.__itunesBackoffUntil = Date.now() + 90_000;
      console.warn(`[music-meta] iTunes HTTP ${res.status} — backing off 90s`);
      return { year: null, transientError: true };
    }
    if (!res.ok) return { year: null, transientError: true };
    const json = (await res.json()) as { results?: ItunesSearchResult[] };
    const list = Array.isArray(json.results) ? json.results : [];
    const targetHasNoise = NOISE_VERSION_RE.test(title);

    const studioYears: number[] = [];
    const compilationFallbackYears: number[] = [];

    for (const item of list) {
      const aName = item.artistName ?? '';
      const tName = item.trackName ?? '';
      const colName = item.collectionName ?? '';
      const rawDate = typeof item.releaseDate === 'string' ? item.releaseDate : '';
      const year = Number(rawDate.slice(0, 4));
      if (!isReasonableYear(year)) continue;
      if (!isArtistSimilar(aName, artist)) continue;
      if (!isTitleSimilar(tName, title)) continue;
      if (!targetHasNoise && (NOISE_VERSION_RE.test(tName) || NOISE_VERSION_RE.test(aName))) {
        continue;
      }

      const isCompilationOrLive =
        COMPILATION_OR_LIVE_RE.test(colName) ||
        COMPILATION_OR_LIVE_RE.test(tName) ||
        (!targetHasNoise && NOISE_VERSION_RE.test(colName));
      const isJanFirstPlaceholder = rawDate.slice(5, 10) === '01-01';

      if (!isCompilationOrLive) {
        studioYears.push(year);
      } else if (!isJanFirstPlaceholder) {
        compilationFallbackYears.push(year);
      }
    }

    if (studioYears.length > 0) {
      return { year: Math.min(...studioYears), transientError: false };
    }
    if (compilationFallbackYears.length > 0) {
      return { year: Math.min(...compilationFallbackYears), transientError: false };
    }
    return { year: null, transientError: false };
  } catch {
    return { year: null, transientError: true };
  }
}

async function fetchMusicBrainzFirstYear(artist: string, title: string): Promise<YearLookupResult> {
  if ((globalMeta.__musicBrainzBackoffUntil ?? 0) > Date.now()) {
    return { year: null, transientError: true };
  }
  const safeArtist = artist.replace(/["\\]/g, ' ').trim();
  const safeTitle = title.replace(/["\\]/g, ' ').trim();
  if (!safeArtist || !safeTitle) return { year: null, transientError: false };
  const query = `recording:"${safeTitle}" AND artist:"${safeArtist}"`;
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(query)}&fmt=json&limit=20`;
  try {
    const res = await scheduleMusicBrainz(() =>
      fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'LeQuiz/2.0 (https://le-quiz.fr)',
        },
        signal: AbortSignal.timeout(7000),
      }),
    );
    if (res.status === 503 || res.status === 429 || res.status >= 500) {
      globalMeta.__musicBrainzBackoffUntil = Date.now() + 60_000;
      return { year: null, transientError: true };
    }
    if (!res.ok) return { year: null, transientError: true };
    const json = (await res.json()) as {
      recordings?: Array<{
        title?: string;
        score?: number;
        'first-release-date'?: string;
        'artist-credit'?: Array<{ name?: string }>;
      }>;
    };
    const targetHasNoise = NOISE_VERSION_RE.test(title);
    const years: number[] = [];
    for (const rec of json.recordings ?? []) {
      if ((rec.score ?? 0) < 80) continue;
      if (rec.title && !isTitleSimilar(rec.title, title)) continue;
      if (rec.title && !targetHasNoise && NOISE_VERSION_RE.test(rec.title)) continue;
      const creditNames = (rec['artist-credit'] ?? []).map((c) => c.name ?? '').join(' ');
      if (creditNames && !isArtistSimilar(creditNames, artist)) continue;
      const year = Number(String(rec['first-release-date'] ?? '').slice(0, 4));
      if (isReasonableYear(year)) years.push(year);
    }
    return { year: years.length > 0 ? Math.min(...years) : null, transientError: false };
  } catch {
    return { year: null, transientError: true };
  }
}

export async function ensureTrackYoutubeViews(track: TrackLookupInput): Promise<TrackMusicMetadata> {
  loadDiskCacheOnce();
  const key = buildMusicMetaKey(track.cleanArtist, track.cleanTitle);
  const existing = metadataCache.get(key);
  if (isFreshYoutube(existing)) {
    return existing!;
  }

  let promise = inFlightYoutube.get(key);
  if (!promise) {
    promise = (async () => {
      try {
        const { views, transientError } = await fetchYoutubeOfficialViews(
          track.cleanArtist,
          track.cleanTitle,
        );
        if (views !== null || !transientError) {
          upsertMetadata(key, track.cleanArtist, track.cleanTitle, {
            youtubeViews: views ?? undefined,
            youtubeFetchedAt: Date.now(),
          });
        }
      } finally {
        inFlightYoutube.delete(key);
      }
    })();
    inFlightYoutube.set(key, promise);
  }
  await promise;
  return metadataCache.get(key) ?? { key, artist: track.cleanArtist, title: track.cleanTitle };
}

export async function ensureTrackReleaseYear(
  track: TrackLookupInput,
  allowMusicBrainzFallback = false,
): Promise<TrackMusicMetadata> {
  loadDiskCacheOnce();
  const key = buildMusicMetaKey(track.cleanArtist, track.cleanTitle);
  const existing = metadataCache.get(key);
  if (isFreshYear(existing)) {
    return existing!;
  }

  let promise = inFlightYear.get(key);
  if (!promise) {
    promise = (async () => {
      try {
        const itunesRes = await fetchItunesOriginalYear(track.cleanArtist, track.cleanTitle);
        let year: number | null = itunesRes.year;
        let source: TrackMusicMetadata['releaseSource'] = year ? 'itunes' : undefined;
        let hadTransientError = itunesRes.transientError;

        if (!year && allowMusicBrainzFallback) {
          const mbRes = await fetchMusicBrainzFirstYear(track.cleanArtist, track.cleanTitle);
          if (mbRes.year) {
            year = mbRes.year;
            source = 'musicbrainz';
            hadTransientError = false;
          } else {
            hadTransientError = hadTransientError || mbRes.transientError;
          }
        }

        if (year && source) {
          upsertMetadata(key, track.cleanArtist, track.cleanTitle, {
            releaseYear: year,
            releaseSource: source,
            yearFetchedAt: Date.now(),
          });
        } else if (!hadTransientError) {
          const prev = metadataCache.get(key);
          if (!prev || !isReliableReleaseSource(prev.releaseSource)) {
            upsertMetadata(key, track.cleanArtist, track.cleanTitle, {
              releaseYear: undefined,
              releaseSource: undefined,
              yearFetchedAt: Date.now(),
            });
          }
        }
      } finally {
        inFlightYear.delete(key);
      }
    })();
    inFlightYear.set(key, promise);
  }
  await promise;
  return metadataCache.get(key) ?? { key, artist: track.cleanArtist, title: track.cleanTitle };
}

export async function enrichTracksMetadata(
  tracks: TrackLookupInput[],
  opts: {
    needYoutubeViews: boolean;
    needReleaseYear: boolean;
    maxNewLookups?: number;
    timeoutMs?: number;
    allowMusicBrainzFallback?: boolean;
  },
): Promise<void> {
  loadDiskCacheOnce();
  const now = Date.now();
  const maxNew = opts.maxNewLookups ?? 30;
  const timeoutMs = opts.timeoutMs ?? 4500;
  const deadline = now + timeoutMs;

  const missingYoutube = opts.needYoutubeViews
    ? tracks.filter(
        (t) => !isFreshYoutube(metadataCache.get(buildMusicMetaKey(t.cleanArtist, t.cleanTitle)), now),
      )
    : [];
  const missingYear = opts.needReleaseYear
    ? tracks.filter(
        (t) => !isFreshYear(metadataCache.get(buildMusicMetaKey(t.cleanArtist, t.cleanTitle)), now),
      )
    : [];

  if (missingYoutube.length === 0 && missingYear.length === 0) return;

  const tasks: Array<Promise<unknown>> = [];
  for (const t of missingYoutube.slice(0, maxNew)) {
    tasks.push(ensureTrackYoutubeViews(t));
  }
  for (const t of missingYear.slice(0, maxNew)) {
    tasks.push(ensureTrackReleaseYear(t, Boolean(opts.allowMusicBrainzFallback)));
  }

  const remainingMs = Math.max(200, deadline - Date.now());
  await Promise.race([
    Promise.allSettled(tasks),
    new Promise<void>((resolve) => setTimeout(resolve, remainingMs)),
  ]);
}

export function formatYoutubeViewsFr(views: number): string {
  if (!Number.isFinite(views) || views <= 0) return '—';
  if (views >= 1_000_000_000) {
    const val = (views / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
    return `${val} Md vues`;
  }
  if (views >= 1_000_000) {
    const val = (views / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${val} M vues`;
  }
  if (views >= 1000) {
    return `${Math.round(views / 1000)} k vues`;
  }
  return `${Math.round(views)} vues`;
}
