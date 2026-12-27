import crypto from 'node:crypto';
import { Pool } from 'pg';
import { ORDER_COUNTRY_QUESTIONS } from '../src/shared/orderCountries.ts';
import { GUESS_LANGUAGE_QUESTIONS } from '../src/shared/guessLanguageQuestions.ts';
import { MATH_QUESTIONS } from '../src/shared/mathQuestions.ts';
import { MAP_QUESTIONS } from '../src/shared/mapQuestions.ts';
import { FRANCE_MAP_QUESTIONS } from '../src/shared/franceCities.ts';
import { COUNTRY_SHAPE_QUESTIONS } from '../src/shared/countryShapeQuestions.ts';
import { FUT_CARD_QUESTIONS } from '../src/shared/futCardQuestions.ts';
import { HISTORY_ORDER_QUESTIONS } from '../src/shared/historyOrderQuestions.ts';
import {
  allocateUniqueShortId,
  deriveShortIdFromSeed,
  normalizeShortId,
} from '../src/shared/shortId.ts';
import {
  ALL_DIFFICULTIES,
  COUNTRY_SHAPE_CATEGORY,
  FOOTBALL_CLUBS_CATEGORY,
  FUT_CARD_CATEGORY,
  GUESS_LANGUAGE_CATEGORY,
  GUESS_SCORE_CATEGORY,
  HISTORY_ORDER_CATEGORY,
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
  MATH_CATEGORY,
  ORDER_GENERAL_CATEGORY,
  ORDER_MUSIC_CATEGORY,
  THEME_GROUPS,
  isFootballClubsQuestion,
} from '../src/shared/types.ts';
import type {
  AnswerMode,
  GameHistoryRecord,
  IpBanRecord,
  MediaType,
  OrderItemKind,
  OrderMusicItem,
  QuestionDifficulty,
  QuizQuestion,
  QuizReportRecord,
  ReportClientMeta,
  ReportStatus,
  ReportType,
  StreamerWinnerEntry,
} from '../src/shared/types.ts';

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ADMIN_SESSIONS = 200;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

const CATEGORY_TO_SLUG: Record<string, string> = {
  'Culture générale': 'general',
  Sciences: 'science',
  Histoire: 'history',
  [HISTORY_ORDER_CATEGORY]: 'replacelhistoire',
  Géographie: 'geography',
  [MAP_COUNTRY_CATEGORY]: 'cartedumonde',
  [MAP_FRANCE_CATEGORY]: 'cartedefrance',
  [COUNTRY_SHAPE_CATEGORY]: 'devinelepaysforme',
  [MATH_CATEGORY]: 'mathematiques',
  Cinéma: 'cinema',
  Séries: 'series',
  'Jeux-Vidéos': 'jeuxvideos',
  Musique: 'musique',
  Blindtest: 'blindtest',
  'Blindtest V2 (Bêta)': 'blindtestv2beta',
  [ORDER_MUSIC_CATEGORY]: 'rangedanslordremusique',
  Sport: 'sport',
  Football: 'football',
  [FOOTBALL_CLUBS_CATEGORY]: 'quisuisjefoot',
  [FUT_CARD_CATEGORY]: 'cartefutfc27',
  [GUESS_SCORE_CATEGORY]: 'devinelescore',
  Cuisine: 'cuisine',
  Animaux: 'animaux',
  Drapeaux: 'drapeaux',
  [GUESS_LANGUAGE_CATEGORY]: 'devinelalangue',
  [ORDER_GENERAL_CATEGORY]: 'rangedanslordre',
  RAVUS: 'ravus',
  Meme: 'meme',
  'Twitch / Youtube': 'twitchyoutube',
  Énigmes: 'enigmes',
};

const KNOWN_CATEGORY_SET = new Set(THEME_GROUPS.flatMap((g) => g.categories));
const VALID_DIFFICULTY_SET = new Set<QuestionDifficulty>(ALL_DIFFICULTIES);

interface AdminSessionEntry {
  expiresAt: number;
}

interface LoginAttemptEntry {
  failures: number;
  resetAt: number;
}

const globalAdminStore = globalThis as typeof globalThis & {
  __adminSessions?: Map<string, AdminSessionEntry>;
  __adminLoginAttempts?: Map<string, LoginAttemptEntry>;
  __adminFallbackPasswordHash?: string | null;
  __adminFallbackHistory?: GameHistoryRecord[];
  __adminFallbackReports?: QuizReportRecord[];
  __adminFallbackIpBans?: IpBanRecord[];
  __adminFallbackDeezerRavusIds?: Set<string>;
};

const adminSessions = (globalAdminStore.__adminSessions ??= new Map());
const loginAttempts = (globalAdminStore.__adminLoginAttempts ??= new Map());
const fallbackHistory = (globalAdminStore.__adminFallbackHistory ??= []);
const fallbackReports = (globalAdminStore.__adminFallbackReports ??= []);
const fallbackIpBans = (globalAdminStore.__adminFallbackIpBans ??= []);
const deezerRavusIdSet = (globalAdminStore.__adminFallbackDeezerRavusIds ??= new Set<string>());
const DEEZER_RAVUS_CONFIG_KEY = 'deezer_ravus_ids';

let sharedPool: Pool | null | undefined;
let schemaInitialized = false;

function getPool(): Pool | null {
  if (sharedPool !== undefined) return sharedPool;
  const connectionString =
    process.env['DATABASE_URL']?.trim() ||
    process.env['SOURCE_DATABASE_URL']?.trim();
  if (!connectionString) {
    sharedPool = null;
    return null;
  }
  const useSsl =
    !/localhost|127\.0\.0\.1/i.test(connectionString) &&
    !/sslmode=disable/i.test(connectionString);
  sharedPool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 10000,
  });
  sharedPool.on('error', (err) => {
    console.warn('[admin-pg] idle pool error:', err.message);
  });
  return sharedPool;
}

export async function initAdminSchema(): Promise<void> {
  if (schemaInitialized) return;
  const pool = getPool();
  if (!pool) {
    schemaInitialized = true;
    return;
  }
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.quiz_admin_history (
        id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        mode TEXT NOT NULL,
        streamer_channel TEXT,
        is_test_game BOOLEAN NOT NULL DEFAULT FALSE,
        question_count INTEGER NOT NULL,
        played_questions_count INTEGER NOT NULL,
        categories JSONB NOT NULL DEFAULT '[]'::jsonb,
        difficulties JSONB NOT NULL DEFAULT '[]'::jsonb,
        started_at BIGINT NOT NULL,
        ended_at BIGINT NOT NULL,
        players JSONB NOT NULL DEFAULT '[]'::jsonb,
        total_participants INTEGER NOT NULL DEFAULT 0,
        auto_ravus_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        auto_ravus_reverted_at BIGINT
      )
    `);
    await pool.query(`
      ALTER TABLE public.quiz_admin_history
      ADD COLUMN IF NOT EXISTS auto_ravus_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb
    `);
    await pool.query(`
      ALTER TABLE public.quiz_admin_history
      ADD COLUMN IF NOT EXISTS auto_ravus_reverted_at BIGINT
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_quiz_admin_history_ended_at
      ON public.quiz_admin_history (ended_at DESC)
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.quiz_admin_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.quiz_reports (
        id TEXT PRIMARY KEY,
        ref_code TEXT NOT NULL,
        type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
        message TEXT NOT NULL DEFAULT '',
        suggested_category TEXT,
        suggested_difficulty TEXT,
        question_id TEXT,
        question_short_id TEXT,
        question_prompt TEXT,
        question_category TEXT,
        question_difficulty TEXT,
        question_answer_mode TEXT,
        question_expected_answer TEXT,
        user_answer TEXT,
        user_answer_correct BOOLEAN,
        room_code TEXT,
        page_path TEXT,
        reporter_nickname TEXT,
        viewport TEXT,
        client_meta JSONB,
        admin_note TEXT,
        created_at BIGINT NOT NULL,
        updated_at BIGINT NOT NULL,
        resolved_at BIGINT
      )
    `);
    await pool.query(`
      ALTER TABLE public.quiz_reports
      ADD COLUMN IF NOT EXISTS user_answer TEXT,
      ADD COLUMN IF NOT EXISTS user_answer_correct BOOLEAN,
      ADD COLUMN IF NOT EXISTS client_meta JSONB
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_quiz_reports_status_created
      ON public.quiz_reports (status, created_at DESC)
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_quiz_reports_question_id
      ON public.quiz_reports (question_id)
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.quiz_ip_bans (
        id TEXT PRIMARY KEY,
        ip TEXT NOT NULL UNIQUE,
        nickname TEXT,
        reason TEXT,
        room_code TEXT,
        created_at BIGINT NOT NULL,
        expires_at BIGINT
      )
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_quiz_ip_bans_ip
      ON public.quiz_ip_bans (ip)
    `);
    schemaInitialized = true;
  } catch (err) {
    console.error('[admin] Failed to initialize admin tables:', err);
  }
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function hashPasswordScrypt(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) reject(err);
      else resolve(`${salt}:${derived.toString('hex')}`);
    });
  });
}

function verifyPasswordScrypt(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) {
      resolve(false);
      return;
    }
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) {
        resolve(false);
        return;
      }
      const expectedBuf = Buffer.from(keyHex, 'hex');
      resolve(
        expectedBuf.length === derived.length &&
          crypto.timingSafeEqual(expectedBuf, derived),
      );
    });
  });
}

async function getStoredClaimedHash(): Promise<string | null> {
  const pool = getPool();
  if (pool) {
    await initAdminSchema();
    const res = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      ['admin_password_hash'],
    );
    if (res.rows[0]?.value) {
      return res.rows[0].value;
    }
  }
  return globalAdminStore.__adminFallbackPasswordHash ?? null;
}

export async function getAdminAuthStatus(): Promise<{
  secretConfigured: boolean;
  needsSetup: boolean;
}> {
  const envPass = process.env['ADMIN_PASSWORD']?.trim();
  if (envPass) {
    return { secretConfigured: true, needsSetup: false };
  }
  const claimedHash = await getStoredClaimedHash();
  return {
    secretConfigured: false,
    needsSetup: !claimedHash,
  };
}

export async function claimInitialAdminPassword(password: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const envPass = process.env['ADMIN_PASSWORD']?.trim();
  if (envPass) {
    return {
      ok: false,
      error: 'Le secret ADMIN_PASSWORD est déjà configuré côté serveur.',
    };
  }
  if (password.length < 8) {
    return {
      ok: false,
      error: 'Le mot de passe doit contenir au moins 8 caractères.',
    };
  }

  const hash = await hashPasswordScrypt(password);
  const pool = getPool();
  if (pool) {
    await initAdminSchema();
    const res = await pool.query(
      `INSERT INTO public.quiz_admin_config (key, value, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO NOTHING`,
      ['admin_password_hash', hash, Date.now()],
    );
    if (res.rowCount === 0) {
      return {
        ok: false,
        error: 'Un mot de passe administrateur a déjà été défini.',
      };
    }
    return { ok: true };
  }

  if (globalAdminStore.__adminFallbackPasswordHash) {
    return {
      ok: false,
      error: 'Un mot de passe administrateur a déjà été défini.',
    };
  }
  globalAdminStore.__adminFallbackPasswordHash = hash;
  return { ok: true };
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  if (!password) return false;
  const envPass = process.env['ADMIN_PASSWORD']?.trim();
  if (envPass) {
    const a = sha256Buffer(password);
    const b = sha256Buffer(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const claimedHash = await getStoredClaimedHash();
  if (!claimedHash) return false;
  return verifyPasswordScrypt(password, claimedHash);
}

export function checkLoginRateLimit(ipKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.failures >= MAX_LOGIN_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(ipKey: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ipKey, { failures: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.failures += 1;
  }
}

export function clearLoginFailures(ipKey: string): void {
  loginAttempts.delete(ipKey);
}

export function createAdminSessionToken(): string {
  const now = Date.now();
  for (const [token, entry] of adminSessions.entries()) {
    if (entry.expiresAt <= now) adminSessions.delete(token);
  }
  while (adminSessions.size >= MAX_ADMIN_SESSIONS) {
    const oldest = adminSessions.keys().next().value;
    if (!oldest) break;
    adminSessions.delete(oldest);
  }
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, { expiresAt: now + ADMIN_SESSION_TTL_MS });
  return token;
}

export function isValidAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const entry = adminSessions.get(token);
  if (!entry) return false;
  if (entry.expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeAdminToken(token: string | undefined): void {
  if (token) adminSessions.delete(token);
}

export interface AdminQuestionInput {
  prompt: string;
  category: string;
  difficulty: QuestionDifficulty;
  answerMode: AnswerMode;
  mediaType?: MediaType;
  mediaUrl?: string;
  options?: string[];
  correctIndex?: number;
  acceptedAnswers?: string[];
  correctAnswerDisplay?: string;
  orderItems?: OrderMusicItem[];
  correctOrderIds?: string[];
  orderGenreLabel?: string;
  mapKind?: 'world' | 'france';
  mapTargetCountryId?: string;
  mapTargetCountryName?: string;
  mapTargetCityId?: string;
  mapTargetCityName?: string;
  mapTargetLat?: number;
  mapTargetLng?: number;
  mapToleranceKm?: number;
  shapeCountryId?: string;
  futPlayerId?: number;
  disableTypoTolerance?: boolean;
  explanation?: string;
  explanationMediaType?: MediaType;
  explanationMediaUrl?: string;
  author?: string;
  isRavus?: boolean;
}

export function sanitizeMediaUrl(rawUrl: unknown): { ok: true; value?: string } | { ok: false; error: string } {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: true, value: undefined };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return { ok: false, error: 'URL média invalide.' };
    }
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Seules les URLs http(s) ou locales sont autorisées.' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, error: 'URL média invalide.' };
  }
}

export function validateAdminQuestionInput(
  raw: unknown,
): { ok: true; data: AdminQuestionInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Données de question invalides.' };
  }
  const obj = raw as Record<string, unknown>;
  const prompt = typeof obj['prompt'] === 'string' ? obj['prompt'].trim() : '';
  if (prompt.length < 3 || prompt.length > 500) {
    return { ok: false, error: 'L’intitulé doit contenir entre 3 et 500 caractères.' };
  }

  const category = typeof obj['category'] === 'string' ? obj['category'].trim() : '';
  if (!category || category.length > 60) {
    return { ok: false, error: 'Catégorie invalide.' };
  }

  const rawDiff = obj['difficulty'];
  const difficulty: QuestionDifficulty =
    typeof rawDiff === 'string' && VALID_DIFFICULTY_SET.has(rawDiff as QuestionDifficulty)
      ? (rawDiff as QuestionDifficulty)
      : 'moyen';

  const answerMode: AnswerMode =
    obj['answerMode'] === 'qcm'
      ? 'qcm'
      : obj['answerMode'] === 'order'
        ? 'order'
        : obj['answerMode'] === 'map'
          ? 'map'
          : 'free';
  const mediaTypeRaw = obj['mediaType'];
  const mediaType: MediaType =
    mediaTypeRaw === 'image' || mediaTypeRaw === 'audio' || mediaTypeRaw === 'video'
      ? mediaTypeRaw
      : 'none';

  const mediaCheck = sanitizeMediaUrl(obj['mediaUrl']);
  if (!mediaCheck.ok) return mediaCheck;
  if (mediaType !== 'none' && !mediaCheck.value) {
    return { ok: false, error: 'Veuillez renseigner une URL pour le média sélectionné.' };
  }

  const explanation =
    typeof obj['explanation'] === 'string' && obj['explanation'].trim()
      ? obj['explanation'].trim().slice(0, 600)
      : undefined;

  const explMediaTypeRaw = obj['explanationMediaType'];
  const explanationMediaType: MediaType =
    explMediaTypeRaw === 'image' || explMediaTypeRaw === 'audio' || explMediaTypeRaw === 'video'
      ? explMediaTypeRaw
      : 'none';

  const explMediaCheck = sanitizeMediaUrl(obj['explanationMediaUrl']);
  if (!explMediaCheck.ok) return explMediaCheck;
  if (explanationMediaType !== 'none' && !explMediaCheck.value) {
    return { ok: false, error: 'Veuillez renseigner une URL pour le média explicatif.' };
  }

  const author =
    typeof obj['author'] === 'string' && obj['author'].trim()
      ? obj['author'].trim().slice(0, 60)
      : undefined;

  const isRavus = obj['isRavus'] === true;

  if (answerMode === 'qcm') {
    const options = Array.isArray(obj['options'])
      ? obj['options']
          .map((o) => (typeof o === 'string' ? o.trim() : ''))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    if (options.length < 2) {
      return { ok: false, error: 'Un QCM doit contenir au moins 2 choix.' };
    }
    const rawIdx = typeof obj['correctIndex'] === 'number' ? Math.trunc(obj['correctIndex']) : 0;
    const correctIndex = Math.max(0, Math.min(options.length - 1, rawIdx));
    return {
      ok: true,
      data: {
        prompt,
        category,
        difficulty,
        answerMode: 'qcm',
        mediaType,
        mediaUrl: mediaType === 'none' ? undefined : mediaCheck.value,
        options,
        correctIndex,
        correctAnswerDisplay: options[correctIndex],
        explanation,
        explanationMediaType,
        explanationMediaUrl: explanationMediaType === 'none' ? undefined : explMediaCheck.value,
        author,
        isRavus,
      },
    };
  }

  if (answerMode === 'map') {
    const isFrance =
      obj['mapKind'] === 'france' ||
      category === MAP_FRANCE_CATEGORY ||
      (typeof obj['mapTargetLat'] === 'number' && typeof obj['mapTargetLng'] === 'number');
    if (isFrance) {
      const mapTargetLat = typeof obj['mapTargetLat'] === 'number' ? obj['mapTargetLat'] : Number.NaN;
      const mapTargetLng = typeof obj['mapTargetLng'] === 'number' ? obj['mapTargetLng'] : Number.NaN;
      if (
        !Number.isFinite(mapTargetLat) ||
        !Number.isFinite(mapTargetLng) ||
        mapTargetLat < 40 ||
        mapTargetLat > 52 ||
        mapTargetLng < -6 ||
        mapTargetLng > 11
      ) {
        return { ok: false, error: 'Coordonnées de la ville française invalides.' };
      }
      const mapTargetCityId =
        typeof obj['mapTargetCityId'] === 'string' && obj['mapTargetCityId'].trim()
          ? obj['mapTargetCityId'].trim().slice(0, 64)
          : undefined;
      const mapTargetCityName =
        typeof obj['mapTargetCityName'] === 'string' && obj['mapTargetCityName'].trim()
          ? obj['mapTargetCityName'].trim().slice(0, 80)
          : undefined;
      const mapToleranceKm =
        typeof obj['mapToleranceKm'] === 'number' &&
        Number.isFinite(obj['mapToleranceKm']) &&
        obj['mapToleranceKm'] >= 5 &&
        obj['mapToleranceKm'] <= 250
          ? Math.round(obj['mapToleranceKm'])
          : undefined;
      const correctAnswerDisplay =
        typeof obj['correctAnswerDisplay'] === 'string' && obj['correctAnswerDisplay'].trim()
          ? obj['correctAnswerDisplay'].trim().slice(0, 80)
          : mapTargetCityName || prompt;
      return {
        ok: true,
        data: {
          prompt,
          category,
          difficulty,
          answerMode: 'map',
          mediaType: 'none',
          mapKind: 'france',
          mapTargetCityId,
          mapTargetCityName,
          mapTargetLat: Math.round(mapTargetLat * 10000) / 10000,
          mapTargetLng: Math.round(mapTargetLng * 10000) / 10000,
          mapToleranceKm,
          correctAnswerDisplay,
          explanation,
          explanationMediaType,
          explanationMediaUrl: explanationMediaType === 'none' ? undefined : explMediaCheck.value,
          author,
          isRavus,
        },
      };
    }

    const mapTargetCountryId =
      typeof obj['mapTargetCountryId'] === 'string' ? obj['mapTargetCountryId'].trim().slice(0, 16) : '';
    if (!mapTargetCountryId) {
      return { ok: false, error: 'Identifiant du pays cible manquant.' };
    }
    const mapTargetCountryName =
      typeof obj['mapTargetCountryName'] === 'string' && obj['mapTargetCountryName'].trim()
        ? obj['mapTargetCountryName'].trim().slice(0, 80)
        : undefined;
    const correctAnswerDisplay =
      typeof obj['correctAnswerDisplay'] === 'string' && obj['correctAnswerDisplay'].trim()
        ? obj['correctAnswerDisplay'].trim().slice(0, 80)
        : mapTargetCountryName || prompt;
    return {
      ok: true,
      data: {
        prompt,
        category,
        difficulty,
        answerMode: 'map',
        mediaType: 'none',
        mapKind: 'world',
        mapTargetCountryId,
        mapTargetCountryName,
        correctAnswerDisplay,
        explanation,
        explanationMediaType,
        explanationMediaUrl: explanationMediaType === 'none' ? undefined : explMediaCheck.value,
        author,
        isRavus,
      },
    };
  }

  if (answerMode === 'order') {
    const rawItems = Array.isArray(obj['orderItems']) ? obj['orderItems'] : [];
    const orderItems: OrderMusicItem[] = [];
    const usedIds = new Set<string>();

    for (let idx = 0; idx < rawItems.length && orderItems.length < 6; idx++) {
      const entry = rawItems[idx];
      if (!entry || typeof entry !== 'object') continue;
      const itemObj = entry as Record<string, unknown>;
      const title = typeof itemObj['title'] === 'string' ? itemObj['title'].trim().slice(0, 80) : '';
      if (!title) continue;

      let itemId =
        typeof itemObj['id'] === 'string' && itemObj['id'].trim()
          ? itemObj['id'].trim().slice(0, 48)
          : `item-${orderItems.length + 1}`;
      if (usedIds.has(itemId)) {
        itemId = `${itemId}-${orderItems.length + 1}`;
      }
      usedIds.add(itemId);

      const subtitle =
        typeof itemObj['subtitle'] === 'string' && itemObj['subtitle'].trim()
          ? itemObj['subtitle'].trim().slice(0, 80)
          : typeof itemObj['artist'] === 'string' && itemObj['artist'].trim()
            ? itemObj['artist'].trim().slice(0, 80)
            : '';

      const countryCodeRaw =
        typeof itemObj['countryCode'] === 'string' ? itemObj['countryCode'].trim().toUpperCase() : '';
      const countryCode = /^[A-Z]{2,3}$/.test(countryCodeRaw) ? countryCodeRaw : undefined;

      const flagColors = Array.isArray(itemObj['flagColors'])
        ? itemObj['flagColors']
            .map((c) => (typeof c === 'string' ? c.trim() : ''))
            .filter((c) => /^#[0-9a-fA-F]{3,8}$/.test(c))
            .slice(0, 4)
        : undefined;

      const metricValue =
        typeof itemObj['metricValue'] === 'number' && Number.isFinite(itemObj['metricValue'])
          ? itemObj['metricValue']
          : undefined;
      const metricDisplay =
        typeof itemObj['metricDisplay'] === 'string' && itemObj['metricDisplay'].trim()
          ? itemObj['metricDisplay'].trim().slice(0, 40)
          : undefined;

      const kindRaw = itemObj['itemKind'];
      const itemKind: OrderItemKind =
        kindRaw === 'country' ||
        kindRaw === 'music' ||
        kindRaw === 'generic' ||
        kindRaw === 'math' ||
        kindRaw === 'history'
          ? kindRaw
          : countryCode
            ? 'country'
            : 'generic';

      orderItems.push({
        id: itemId,
        title,
        artist: subtitle,
        ...(subtitle ? { subtitle } : {}),
        itemKind,
        ...(countryCode ? { countryCode } : {}),
        ...(flagColors && flagColors.length > 0 ? { flagColors } : {}),
        ...(metricValue !== undefined ? { metricValue } : {}),
        ...(metricDisplay ? { metricDisplay } : {}),
      });
    }

    if (orderItems.length < 3) {
      return { ok: false, error: 'Une question de classement doit contenir entre 3 et 6 éléments.' };
    }

    const validIdSet = new Set(orderItems.map((i) => i.id));
    const rawOrderIds = Array.isArray(obj['correctOrderIds'])
      ? obj['correctOrderIds'].filter((id): id is string => typeof id === 'string' && validIdSet.has(id))
      : [];
    const correctOrderIds =
      rawOrderIds.length === orderItems.length && new Set(rawOrderIds).size === orderItems.length
        ? rawOrderIds
        : orderItems.map((i) => i.id);

    const itemById = new Map(orderItems.map((i) => [i.id, i]));
    const correctAnswerDisplay = correctOrderIds
      .map((cid) => itemById.get(cid)?.title)
      .filter((t): t is string => Boolean(t))
      .join(' › ');

    const orderGenreLabel =
      typeof obj['orderGenreLabel'] === 'string' && obj['orderGenreLabel'].trim()
        ? obj['orderGenreLabel'].trim().slice(0, 50)
        : undefined;

    return {
      ok: true,
      data: {
        prompt,
        category,
        difficulty,
        answerMode: 'order',
        mediaType,
        mediaUrl: mediaType === 'none' ? undefined : mediaCheck.value,
        orderItems,
        correctOrderIds,
        orderGenreLabel,
        correctAnswerDisplay,
        explanation,
        explanationMediaType,
        explanationMediaUrl: explanationMediaType === 'none' ? undefined : explMediaCheck.value,
        author,
        isRavus,
      },
    };
  }

  const acceptedRaw = Array.isArray(obj['acceptedAnswers'])
    ? obj['acceptedAnswers']
        .map((a) => (typeof a === 'string' ? a.trim() : ''))
        .filter(Boolean)
    : [];
  const displayRaw =
    typeof obj['correctAnswerDisplay'] === 'string' ? obj['correctAnswerDisplay'].trim() : '';

  const acceptedAnswers = [...acceptedRaw];
  if (displayRaw && !acceptedAnswers.includes(displayRaw)) {
    acceptedAnswers.unshift(displayRaw);
  }
  if (acceptedAnswers.length === 0) {
    return { ok: false, error: 'Veuillez fournir au moins une réponse acceptée.' };
  }

  const disableTypoTolerance = obj['disableTypoTolerance'] === true;

  const shapeCountryId =
    typeof obj['shapeCountryId'] === 'string' && obj['shapeCountryId'].trim()
      ? obj['shapeCountryId'].trim().slice(0, 16)
      : undefined;

  const futPlayerId =
    typeof obj['futPlayerId'] === 'number' &&
    Number.isInteger(obj['futPlayerId']) &&
    obj['futPlayerId'] > 0
      ? obj['futPlayerId']
      : undefined;

  return {
    ok: true,
    data: {
      prompt,
      category,
      difficulty,
      answerMode: 'free',
      mediaType,
      mediaUrl: mediaType === 'none' ? undefined : mediaCheck.value,
      acceptedAnswers,
      correctAnswerDisplay: displayRaw || acceptedAnswers[0],
      shapeCountryId,
      futPlayerId,
      disableTypoTolerance,
      explanation,
      explanationMediaType,
      explanationMediaUrl: explanationMediaType === 'none' ? undefined : explMediaCheck.value,
      author,
      isRavus,
    },
  };
}

function resolveCategorySlugForStorage(categoryLabel: string, existingRawCategory?: unknown): string {
  const mappedSlug = CATEGORY_TO_SLUG[categoryLabel];
  if (mappedSlug) {
    if (typeof existingRawCategory === 'string' && existingRawCategory.trim()) {
      return existingRawCategory.trim().toLowerCase() === mappedSlug ||
        existingRawCategory.trim() === categoryLabel
        ? existingRawCategory.trim()
        : mappedSlug;
    }
    return mappedSlug;
  }
  return categoryLabel;
}

function buildRawQuizContentItem(
  id: string,
  data: AdminQuestionInput,
  existingRaw?: Record<string, unknown>,
  shortId?: string,
): Record<string, unknown> {
  const mediaPrefix = data.mediaType && data.mediaType !== 'none' ? `${data.mediaType}_` : '';
  const modeSlug =
    data.answerMode === 'qcm'
      ? 'qcm'
      : data.answerMode === 'order'
        ? 'order'
        : data.answerMode === 'map'
          ? 'map'
          : 'free';
  const type = `${mediaPrefix}${modeSlug}`;
  const storedCategory = resolveCategorySlugForStorage(data.category, existingRaw?.['category']);
  const resolvedShortId =
    normalizeShortId(shortId) ??
    normalizeShortId(existingRaw?.['shortId']) ??
    deriveShortIdFromSeed(id);

  const next: Record<string, unknown> = {
    ...(existingRaw ?? {}),
    id,
    shortId: resolvedShortId,
    text: data.prompt,
    type,
    category: storedCategory,
    difficulty: data.difficulty,
  };

  if (data.author) {
    next['author'] = data.author;
  } else {
    delete next['author'];
    delete next['auteur'];
    delete next['submittedBy'];
    delete next['submitted_by'];
    delete next['createdBy'];
    delete next['created_by'];
    delete next['creator'];
    delete next['authorName'];
    delete next['author_name'];
  }

  if (data.isRavus) {
    next['isRavus'] = true;
  } else if (data.isRavus === false) {
    delete next['isRavus'];
    delete next['ravusMode'];
    delete next['ravus'];
  }

  if (data.mediaType && data.mediaType !== 'none' && data.mediaUrl) {
    next['mediaUrl'] = data.mediaUrl;
  } else {
    delete next['mediaUrl'];
  }

  if (data.explanation) {
    next['explanation'] = data.explanation;
  } else {
    delete next['explanation'];
  }

  if (data.explanationMediaType && data.explanationMediaType !== 'none' && data.explanationMediaUrl) {
    next['explanationMediaType'] = data.explanationMediaType;
    next['explanationMediaUrl'] = data.explanationMediaUrl;
  } else {
    delete next['explanationMediaType'];
    delete next['explanationMediaUrl'];
    delete next['answerMediaType'];
    delete next['answerMediaUrl'];
    delete next['revealMediaType'];
    delete next['revealMediaUrl'];
    delete next['explanationMedia'];
    delete next['answerMedia'];
    delete next['revealMedia'];
  }

  if (data.answerMode === 'qcm') {
    next['choices'] = data.options ?? [];
    next['correctIndex'] = data.correctIndex ?? 0;
    next['correctAnswerDisplay'] = data.correctAnswerDisplay ?? data.options?.[0] ?? '';
    delete next['acceptedAnswers'];
    delete next['disableTypoTolerance'];
    delete next['orderItems'];
    delete next['correctOrderIds'];
    delete next['orderGenreLabel'];
  } else if (data.answerMode === 'order') {
    next['orderItems'] = data.orderItems ?? [];
    next['correctOrderIds'] = data.correctOrderIds ?? [];
    if (data.orderGenreLabel) {
      next['orderGenreLabel'] = data.orderGenreLabel;
    } else {
      delete next['orderGenreLabel'];
    }
    next['correctAnswerDisplay'] = data.correctAnswerDisplay ?? '';
    delete next['choices'];
    delete next['correctIndex'];
    delete next['acceptedAnswers'];
    delete next['disableTypoTolerance'];
  } else if (data.answerMode === 'map') {
    if (data.mapKind === 'france' || data.category === MAP_FRANCE_CATEGORY) {
      next['mapKind'] = 'france';
      if (data.mapTargetCityId) next['mapTargetCityId'] = data.mapTargetCityId;
      else delete next['mapTargetCityId'];
      if (data.mapTargetCityName) next['mapTargetCityName'] = data.mapTargetCityName;
      else delete next['mapTargetCityName'];
      if (typeof data.mapTargetLat === 'number') next['mapTargetLat'] = data.mapTargetLat;
      if (typeof data.mapTargetLng === 'number') next['mapTargetLng'] = data.mapTargetLng;
      if (typeof data.mapToleranceKm === 'number') next['mapToleranceKm'] = data.mapToleranceKm;
      else delete next['mapToleranceKm'];
      next['correctAnswerDisplay'] = data.correctAnswerDisplay ?? data.mapTargetCityName ?? '';
      delete next['mapTargetCountryId'];
      delete next['mapTargetCountryName'];
    } else {
      next['mapKind'] = 'world';
      next['mapTargetCountryId'] = data.mapTargetCountryId ?? '';
      if (data.mapTargetCountryName) {
        next['mapTargetCountryName'] = data.mapTargetCountryName;
      } else {
        delete next['mapTargetCountryName'];
      }
      next['correctAnswerDisplay'] = data.correctAnswerDisplay ?? data.mapTargetCountryName ?? '';
      delete next['mapTargetCityId'];
      delete next['mapTargetCityName'];
      delete next['mapTargetLat'];
      delete next['mapTargetLng'];
      delete next['mapToleranceKm'];
    }
    delete next['choices'];
    delete next['correctIndex'];
    delete next['acceptedAnswers'];
    delete next['disableTypoTolerance'];
    delete next['orderItems'];
    delete next['correctOrderIds'];
    delete next['orderGenreLabel'];
  } else {
    next['acceptedAnswers'] = data.acceptedAnswers ?? [];
    next['correctAnswerDisplay'] = data.correctAnswerDisplay ?? data.acceptedAnswers?.[0] ?? '';
    if (data.shapeCountryId) {
      next['shapeCountryId'] = data.shapeCountryId;
    } else {
      delete next['shapeCountryId'];
    }
    if (typeof data.futPlayerId === 'number' && data.futPlayerId > 0) {
      next['futPlayerId'] = data.futPlayerId;
    } else {
      delete next['futPlayerId'];
    }
    if (data.disableTypoTolerance) {
      next['disableTypoTolerance'] = true;
    } else {
      delete next['disableTypoTolerance'];
    }
    delete next['choices'];
    delete next['correctIndex'];
    delete next['orderItems'];
    delete next['correctOrderIds'];
    delete next['orderGenreLabel'];
    delete next['mapKind'];
    delete next['mapTargetCountryId'];
    delete next['mapTargetCountryName'];
    delete next['mapTargetCityId'];
    delete next['mapTargetCityName'];
    delete next['mapTargetLat'];
    delete next['mapTargetLng'];
    delete next['mapToleranceKm'];
  }

  return next;
}

function resolveThemeFromCategory(category: string): string {
  for (const g of THEME_GROUPS) {
    if (g.categories.includes(category)) return g.label;
  }
  return 'Autres';
}

export function buildQuizQuestionFromInput(
  id: string,
  data: AdminQuestionInput,
  shortId?: string,
): QuizQuestion {
  return {
    id,
    shortId: normalizeShortId(shortId) ?? deriveShortIdFromSeed(id),
    theme: KNOWN_CATEGORY_SET.has(data.category)
      ? resolveThemeFromCategory(data.category)
      : 'Autres',
    category: data.category,
    difficulty: data.difficulty,
    prompt: data.prompt,
    answerMode: data.answerMode,
    mediaType: data.mediaType ?? 'none',
    mediaUrl: data.mediaUrl,
    options: data.answerMode === 'qcm' ? data.options : undefined,
    correctIndex: data.answerMode === 'qcm' ? data.correctIndex : undefined,
    acceptedAnswers: data.answerMode === 'free' ? data.acceptedAnswers : undefined,
    orderItems: data.answerMode === 'order' ? data.orderItems : undefined,
    correctOrderIds: data.answerMode === 'order' ? data.correctOrderIds : undefined,
    orderGenreLabel: data.answerMode === 'order' ? data.orderGenreLabel : undefined,
    mapKind: data.answerMode === 'map' ? data.mapKind : undefined,
    mapTargetCountryId: data.answerMode === 'map' ? data.mapTargetCountryId : undefined,
    mapTargetCountryName: data.answerMode === 'map' ? data.mapTargetCountryName : undefined,
    mapTargetCityId: data.answerMode === 'map' ? data.mapTargetCityId : undefined,
    mapTargetCityName: data.answerMode === 'map' ? data.mapTargetCityName : undefined,
    mapTargetLat: data.answerMode === 'map' ? data.mapTargetLat : undefined,
    mapTargetLng: data.answerMode === 'map' ? data.mapTargetLng : undefined,
    mapToleranceKm: data.answerMode === 'map' ? data.mapToleranceKm : undefined,
    shapeCountryId: data.answerMode === 'free' ? data.shapeCountryId : undefined,
    futPlayerId: data.answerMode === 'free' ? data.futPlayerId : undefined,
    correctAnswerDisplay: data.correctAnswerDisplay,
    disableTypoTolerance: data.disableTypoTolerance || undefined,
    explanation: data.explanation,
    explanationMediaType: data.explanationMediaType ?? 'none',
    explanationMediaUrl: data.explanationMediaUrl,
    author: data.author,
    isRavus: data.isRavus || undefined,
  };
}

function parseJsonObjectColumn(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function sqlCastExprForType(colType: string | undefined): string {
  const normalized = (colType || '').toLowerCase();
  if (normalized === 'json') return '$1::json';
  if (normalized === 'jsonb') return '$1::jsonb';
  return '$1';
}

export async function seedDefaultOrderCountryQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_order_countries_v2';
  const CITY_MIGRATION_KEY = 'migrated_order_city_proper_v1';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ key: string; value: string }>(
      `SELECT key, value FROM public.quiz_admin_config WHERE key = ANY($1::text[])`,
      [[SEED_KEY, CITY_MIGRATION_KEY]],
    );
    const flags = new Map(flagRes.rows.map((r) => [r.key, r.value]));
    const alreadySeeded = flags.get(SEED_KEY) === '1';
    const cityMigrated = flags.get(CITY_MIGRATION_KEY) === '1';
    if (alreadySeeded && cityMigrated) {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIndexById = new Map<string, number>();
      const seenShortIds = new Set<string>();
      for (let i = 0; i < existingArr.length; i++) {
        const entry = existingArr[i];
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIndexById.set(rec['id'].trim(), i);
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      let updatedCount = 0;

      for (const q of ORDER_COUNTRY_QUESTIONS) {
        const existingIdx = existingIndexById.get(q.id);
        if (existingIdx !== undefined) {
          if (!cityMigrated && q.id.startsWith('order-city-')) {
            const existingRaw = existingArr[existingIdx] as Record<string, unknown>;
            const existingShortId = normalizeShortId(existingRaw['shortId']);
            existingArr[existingIdx] = buildRawQuizContentItem(
              q.id,
              {
                prompt: q.prompt,
                category: q.category,
                difficulty: q.difficulty ?? 'moyen',
                answerMode: 'order',
                mediaType: 'none',
                orderItems: q.orderItems,
                correctOrderIds: q.correctOrderIds,
                orderGenreLabel: q.orderGenreLabel,
                correctAnswerDisplay: q.correctAnswerDisplay,
                explanation: q.explanation,
              },
              existingRaw,
              existingShortId,
            );
            updatedCount++;
          }
          continue;
        }

        if (alreadySeeded && !q.id.startsWith('order-city-')) {
          continue;
        }

        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(
          buildRawQuizContentItem(
            q.id,
            {
              prompt: q.prompt,
              category: q.category,
              difficulty: q.difficulty ?? 'moyen',
              answerMode: 'order',
              mediaType: 'none',
              orderItems: q.orderItems,
              correctOrderIds: q.correctOrderIds,
              orderGenreLabel: q.orderGenreLabel,
              correctAnswerDisplay: q.correctAnswerDisplay,
              explanation: q.explanation,
            },
            undefined,
            shortId,
          ),
        );
      }

      if (toInsert.length > 0 || updatedCount > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      const now = Date.now();
      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, '1', $3), ($2, '1', $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, CITY_MIGRATION_KEY, now],
      );
      await client.query('COMMIT');
      return toInsert.length > 0 || updatedCount > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default order country questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] Seed check failed:', err);
    return false;
  }
}

export async function seedDefaultGuessLanguageQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_guess_language_v6';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIndexById = new Map<string, number>();
      const seenShortIds = new Set<string>();
      for (let i = 0; i < existingArr.length; i++) {
        const entry = existingArr[i];
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIndexById.set(rec['id'].trim(), i);
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      let updatedExistingCount = 0;
      for (const q of GUESS_LANGUAGE_QUESTIONS) {
        const existingIdx = existingIndexById.get(q.id);
        const inputPayload = {
          prompt: q.prompt,
          category: q.category,
          difficulty: q.difficulty ?? 'moyen',
          answerMode: q.answerMode,
          options: q.options,
          correctIndex: q.correctIndex,
          acceptedAnswers: q.acceptedAnswers,
          correctAnswerDisplay: q.correctAnswerDisplay,
          disableTypoTolerance: q.disableTypoTolerance,
          mediaType: q.mediaType ?? 'audio',
          mediaUrl: q.mediaUrl,
          explanation: q.explanation,
        };
        if (existingIdx !== undefined) {
          const existingRaw = existingArr[existingIdx] as Record<string, unknown>;
          const preservedShortId = normalizeShortId(existingRaw['shortId']);
          const preservedRavus = existingRaw['isRavus'] === true ? true : undefined;
          existingArr[existingIdx] = buildRawQuizContentItem(
            q.id,
            { ...inputPayload, ...(preservedRavus ? { isRavus: true } : {}) },
            existingRaw,
            preservedShortId ?? undefined,
          );
          updatedExistingCount++;
          continue;
        }
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(buildRawQuizContentItem(q.id, inputPayload, undefined, shortId));
      }

      if (toInsert.length > 0 || updatedExistingCount > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0 || updatedExistingCount > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default guess language questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] Guess language seed check failed:', err);
    return false;
  }
}

export async function seedDefaultMathQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_math_v3';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIds = new Set<string>();
      const seenShortIds = new Set<string>();
      for (const entry of existingArr) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIds.add(rec['id'].trim());
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      for (const q of MATH_QUESTIONS) {
        if (existingIds.has(q.id)) continue;
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(
          buildRawQuizContentItem(
            q.id,
            {
              prompt: q.prompt,
              category: q.category,
              difficulty: q.difficulty ?? 'moyen',
              answerMode: 'order',
              mediaType: 'none',
              orderItems: q.orderItems,
              correctOrderIds: q.correctOrderIds,
              orderGenreLabel: q.orderGenreLabel,
              correctAnswerDisplay: q.correctAnswerDisplay,
              explanation: q.explanation,
            },
            undefined,
            shortId,
          ),
        );
      }

      if (toInsert.length > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default math questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] Math seed check failed:', err);
    return false;
  }
}

export async function seedDefaultHistoryOrderQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_history_order_v3';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIndexById = new Map<string, number>();
      const seenShortIds = new Set<string>();
      for (let i = 0; i < existingArr.length; i++) {
        const entry = existingArr[i];
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIndexById.set(rec['id'].trim(), i);
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      let updatedExistingCount = 0;
      for (const q of HISTORY_ORDER_QUESTIONS) {
        const inputPayload = {
          prompt: q.prompt,
          category: q.category,
          difficulty: q.difficulty ?? 'moyen',
          answerMode: 'order' as const,
          mediaType: 'none' as const,
          orderItems: q.orderItems,
          correctOrderIds: q.correctOrderIds,
          orderGenreLabel: q.orderGenreLabel,
          correctAnswerDisplay: q.correctAnswerDisplay,
          explanation: q.explanation,
        };
        const existingIdx = existingIndexById.get(q.id);
        if (existingIdx !== undefined) {
          const existingRaw = existingArr[existingIdx] as Record<string, unknown>;
          const preservedShortId = normalizeShortId(existingRaw['shortId']);
          const existingPayload =
            existingRaw['payload'] && typeof existingRaw['payload'] === 'object'
              ? (existingRaw['payload'] as Record<string, unknown>)
              : undefined;
          const preservedRavus =
            existingRaw['isRavus'] === true || existingPayload?.['isRavus'] === true
              ? true
              : undefined;
          existingArr[existingIdx] = buildRawQuizContentItem(
            q.id,
            { ...inputPayload, ...(preservedRavus ? { isRavus: true } : {}) },
            existingRaw,
            preservedShortId ?? undefined,
          );
          updatedExistingCount++;
          continue;
        }
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(buildRawQuizContentItem(q.id, inputPayload, undefined, shortId));
      }

      if (toInsert.length > 0 || updatedExistingCount > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0 || updatedExistingCount > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default history order questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] History order seed check failed:', err);
    return false;
  }
}

export async function seedDefaultMapQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_map_v1';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIds = new Set<string>();
      const seenShortIds = new Set<string>();
      for (const entry of existingArr) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIds.add(rec['id'].trim());
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      for (const q of MAP_QUESTIONS) {
        if (existingIds.has(q.id)) continue;
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(
          buildRawQuizContentItem(
            q.id,
            {
              prompt: q.prompt,
              category: q.category,
              difficulty: q.difficulty ?? 'moyen',
              answerMode: 'map',
              mediaType: 'none',
              mapTargetCountryId: q.mapTargetCountryId,
              mapTargetCountryName: q.mapTargetCountryName,
              correctAnswerDisplay: q.correctAnswerDisplay,
              explanation: q.explanation,
            },
            undefined,
            shortId,
          ),
        );
      }

      if (toInsert.length > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default map questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] Map seed check failed:', err);
    return false;
  }
}

export async function seedDefaultFranceMapQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_france_map_v2';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIds = new Set<string>();
      const seenShortIds = new Set<string>();
      for (const entry of existingArr) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIds.add(rec['id'].trim());
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      for (const q of FRANCE_MAP_QUESTIONS) {
        if (existingIds.has(q.id)) continue;
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(
          buildRawQuizContentItem(
            q.id,
            {
              prompt: q.prompt,
              category: q.category,
              difficulty: q.difficulty ?? 'moyen',
              answerMode: 'map',
              mediaType: 'none',
              mapKind: 'france',
              mapTargetCityId: q.mapTargetCityId,
              mapTargetCityName: q.mapTargetCityName,
              mapTargetLat: q.mapTargetLat,
              mapTargetLng: q.mapTargetLng,
              mapToleranceKm: q.mapToleranceKm,
              correctAnswerDisplay: q.correctAnswerDisplay,
              explanation: q.explanation,
            },
            undefined,
            shortId,
          ),
        );
      }

      if (toInsert.length > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default France map questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] France map seed check failed:', err);
    return false;
  }
}

export async function seedDefaultFutCardQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_fut_card_fc27_v1';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIds = new Set<string>();
      const seenShortIds = new Set<string>();
      for (const entry of existingArr) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIds.add(rec['id'].trim());
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      for (const q of FUT_CARD_QUESTIONS) {
        if (existingIds.has(q.id)) continue;
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(
          buildRawQuizContentItem(
            q.id,
            {
              prompt: q.prompt,
              category: q.category,
              difficulty: q.difficulty ?? 'moyen',
              answerMode: 'free',
              mediaType: 'none',
              acceptedAnswers: q.acceptedAnswers,
              correctAnswerDisplay: q.correctAnswerDisplay,
              futPlayerId: q.futPlayerId,
              explanation: q.explanation,
            },
            undefined,
            shortId,
          ),
        );
      }

      if (toInsert.length > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default FUT card questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] FUT card seed check failed:', err);
    return false;
  }
}

export async function seedDefaultCountryShapeQuestionsIfNeeded(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const SEED_KEY = 'seeded_country_shape_v1';
  try {
    await initAdminSchema();
    const flagRes = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [SEED_KEY],
    );
    if (flagRes.rows[0]?.value === '1') {
      return false;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (!row || !parsedContent) {
        await client.query('ROLLBACK');
        return false;
      }
      const existingArr = Array.isArray(parsedContent['questions'])
        ? [...parsedContent['questions']]
        : [];
      const existingIds = new Set<string>();
      const seenShortIds = new Set<string>();
      for (const entry of existingArr) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          if (typeof rec['id'] === 'string') {
            existingIds.add(rec['id'].trim());
          }
          const sid = normalizeShortId(rec['shortId']);
          if (sid) seenShortIds.add(sid);
        }
      }

      const toInsert: Record<string, unknown>[] = [];
      for (const q of COUNTRY_SHAPE_QUESTIONS) {
        if (existingIds.has(q.id)) continue;
        const shortId = allocateUniqueShortId(q.id, seenShortIds);
        toInsert.push(
          buildRawQuizContentItem(
            q.id,
            {
              prompt: q.prompt,
              category: q.category,
              difficulty: q.difficulty ?? 'moyen',
              answerMode: 'free',
              mediaType: 'none',
              acceptedAnswers: q.acceptedAnswers,
              correctAnswerDisplay: q.correctAnswerDisplay,
              shapeCountryId: q.shapeCountryId,
              explanation: q.explanation,
            },
            undefined,
            shortId,
          ),
        );
      }

      if (toInsert.length > 0) {
        const nextContent = {
          ...parsedContent,
          questions: [...toInsert, ...existingArr],
        };
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextContent), row.id],
        );
      }

      await client.query(
        `INSERT INTO public.quiz_admin_config (key, value, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [SEED_KEY, '1', Date.now()],
      );
      await client.query('COMMIT');
      return toInsert.length > 0;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Failed to seed default country shape questions:', err);
      return false;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[admin] Country shape seed check failed:', err);
    return false;
  }
}

export async function ensurePostgresQuestionIds(): Promise<number> {
  const pool = getPool();
  if (!pool) return 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: number; content: unknown; col_type: string }>(
      `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    );
    const row = res.rows[0];
    const parsedContent = parseJsonObjectColumn(row?.content);
    if (!row || !parsedContent || !Array.isArray(parsedContent['questions'])) {
      await client.query('ROLLBACK');
      return 0;
    }

    const questionsArr = [...parsedContent['questions']];
    const seenIds = new Set<string>();
    const seenShortIds = new Set<string>();
    const validShortAtIndex = new Set<number>();
    let updatedCount = 0;

    // Pass 1: ensure permanent unique id and collect existing valid unique shortIds
    for (let i = 0; i < questionsArr.length; i++) {
      const item = questionsArr[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const rawId = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
      let resolvedId = rawId;
      if (!resolvedId || seenIds.has(resolvedId)) {
        let candidate = `pg-qc-${i + 1}`;
        while (seenIds.has(candidate)) {
          candidate = `pg-qc-${i + 1}-${crypto.randomBytes(2).toString('hex')}`;
        }
        resolvedId = candidate;
        questionsArr[i] = { ...obj, id: resolvedId };
        updatedCount += 1;
      }
      seenIds.add(resolvedId);

      const existingShort = normalizeShortId(obj['shortId']);
      if (existingShort && !seenShortIds.has(existingShort)) {
        seenShortIds.add(existingShort);
        validShortAtIndex.add(i);
        if (obj['shortId'] !== existingShort) {
          questionsArr[i] = { ...(questionsArr[i] as Record<string, unknown>), shortId: existingShort };
          updatedCount += 1;
        }
      }
    }

    // Pass 2: assign compact unique shortIds to any item missing or colliding
    for (let i = 0; i < questionsArr.length; i++) {
      const item = questionsArr[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      if (validShortAtIndex.has(i)) continue;
      const obj = item as Record<string, unknown>;
      const itemId = String(obj['id']);
      const shortId = allocateUniqueShortId(itemId, seenShortIds);
      questionsArr[i] = { ...obj, shortId };
      updatedCount += 1;
    }

    if (updatedCount > 0) {
      const nextContent = { ...parsedContent, questions: questionsArr };
      const valueExpr = sqlCastExprForType(row.col_type);
      await client.query(
        `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
        [JSON.stringify(nextContent), row.id],
      );
    }

    await client.query('COMMIT');
    return updatedCount;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[admin] Failed to backfill question IDs:', err);
    return 0;
  } finally {
    client.release();
  }
}

export async function migrateFootballClubsQuestionsInPostgres(): Promise<number> {
  const pool = getPool();
  if (!pool) return 0;

  const normalizeCatKey = (val: string): string =>
    val
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: number; content: unknown; col_type: string }>(
      `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    );
    const row = res.rows[0];
    const parsedContent = parseJsonObjectColumn(row?.content);
    if (!row || !parsedContent || !Array.isArray(parsedContent['questions'])) {
      await client.query('ROLLBACK');
      return 0;
    }

    const categoryLabelsById = new Map<string, string>();
    const rawCategories = Array.isArray(parsedContent['categories'])
      ? [...parsedContent['categories']]
      : null;
    if (rawCategories) {
      for (const catObj of rawCategories) {
        if (catObj && typeof catObj === 'object' && !Array.isArray(catObj)) {
          const c = catObj as Record<string, unknown>;
          if (typeof c['id'] === 'string' && typeof c['label'] === 'string') {
            categoryLabelsById.set(c['id'], c['label']);
          }
        }
      }
    }

    const TARGET_SLUG = 'quisuisjefoot';
    const questionsArr = [...parsedContent['questions']];
    let movedCount = 0;

    for (let i = 0; i < questionsArr.length; i++) {
      const item = questionsArr[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;

      const rawCat = typeof obj['category'] === 'string' ? obj['category'].trim() : '';
      if (!rawCat) continue;
      const labelFromId = categoryLabelsById.get(rawCat);
      const isFootball =
        normalizeCatKey(rawCat) === 'football' ||
        (typeof labelFromId === 'string' && normalizeCatKey(labelFromId) === 'football');
      if (!isFootball) continue;

      const promptRaw = obj['text'] ?? obj['prompt'] ?? obj['question'];
      const prompt = typeof promptRaw === 'string' ? promptRaw.trim() : '';
      if (!prompt || !isFootballClubsQuestion(prompt)) continue;

      questionsArr[i] = { ...obj, category: TARGET_SLUG };
      movedCount += 1;
    }

    let categoriesChanged = false;
    let nextCategories = rawCategories;
    if (movedCount > 0 && nextCategories) {
      const hasTargetCat = nextCategories.some((catObj) => {
        if (!catObj || typeof catObj !== 'object' || Array.isArray(catObj)) return false;
        const c = catObj as Record<string, unknown>;
        return (
          (typeof c['id'] === 'string' && normalizeCatKey(c['id']) === TARGET_SLUG) ||
          (typeof c['label'] === 'string' &&
            normalizeCatKey(c['label']) === normalizeCatKey(FOOTBALL_CLUBS_CATEGORY))
        );
      });
      if (!hasTargetCat) {
        nextCategories = [
          ...nextCategories,
          { id: TARGET_SLUG, label: FOOTBALL_CLUBS_CATEGORY },
        ];
        categoriesChanged = true;
      }
    }

    if (movedCount > 0 || categoriesChanged) {
      const nextContent: Record<string, unknown> = {
        ...parsedContent,
        questions: questionsArr,
        ...(nextCategories ? { categories: nextCategories } : {}),
      };
      const valueExpr = sqlCastExprForType(row.col_type);
      await client.query(
        `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
        [JSON.stringify(nextContent), row.id],
      );
    }

    await client.query('COMMIT');
    return movedCount;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[admin] Failed to migrate Football club career questions:', err);
    return 0;
  } finally {
    client.release();
  }
}

export async function adminCreateQuestionInPostgres(
  data: AdminQuestionInput,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: 'Base PostgreSQL non configurée.' };
  }
  const newId = `adm-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: number; content: unknown; col_type: string }>(
      `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    );
    const row = res.rows[0];
    const parsedContent = parseJsonObjectColumn(row?.content);
    if (!row || !parsedContent) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Table public.quiz_content introuvable ou vide.' };
    }
    const questionsArr = Array.isArray(parsedContent['questions'])
      ? [...parsedContent['questions']]
      : [];
    const seenShortIds = new Set<string>();
    for (const entry of questionsArr) {
      if (entry && typeof entry === 'object') {
        const sid = normalizeShortId((entry as Record<string, unknown>)['shortId']);
        if (sid) seenShortIds.add(sid);
      }
    }
    const shortId = allocateUniqueShortId(newId, seenShortIds);
    const rawItem = buildRawQuizContentItem(newId, data, undefined, shortId);
    questionsArr.unshift(rawItem);
    const nextContent = { ...parsedContent, questions: questionsArr };
    const valueExpr = sqlCastExprForType(row.col_type);
    await client.query(
      `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
      [JSON.stringify(nextContent), row.id],
    );
    await client.query('COMMIT');
    return { ok: true, id: newId };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[admin] Create question error:', err);
    return { ok: false, error: 'Erreur lors de la création dans PostgreSQL.' };
  } finally {
    client.release();
  }
}

export async function adminUpdateQuestionInPostgres(
  questionId: string,
  data: AdminQuestionInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: 'Base PostgreSQL non configurée.' };
  }

  if (questionId.startsWith('pg-sub-')) {
    const subId = Number(questionId.slice(7));
    if (!Number.isInteger(subId) || subId <= 0) {
      return { ok: false, error: 'Identifiant de soumission invalide.' };
    }
    const typeRes = await pool.query<{ col_type: string }>(
      `SELECT pg_typeof(payload)::text AS col_type FROM public.question_submissions WHERE id = $1`,
      [subId],
    );
    if (!typeRes.rows[0]) {
      return { ok: false, error: 'Question introuvable dans question_submissions.' };
    }
    const rawPayload = buildRawQuizContentItem(questionId, data);
    const valueExpr = sqlCastExprForType(typeRes.rows[0].col_type);
    const upd = await pool.query(
      `UPDATE public.question_submissions
       SET payload = ${valueExpr}, category_label = $2
       WHERE id = $3`,
      [JSON.stringify(rawPayload), data.category, subId],
    );
    if ((upd.rowCount ?? 0) === 0) {
      return { ok: false, error: 'Question introuvable dans question_submissions.' };
    }
    return { ok: true };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: number; content: unknown; col_type: string }>(
      `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    );
    const row = res.rows[0];
    const parsedContent = parseJsonObjectColumn(row?.content);
    if (!row || !parsedContent || !Array.isArray(parsedContent['questions'])) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Contenu quiz_content introuvable.' };
    }
    const questionsArr = [...parsedContent['questions']];
    const targetIdx = questionsArr.findIndex((item, idx) => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Record<string, unknown>;
      const itemId =
        typeof obj['id'] === 'string' && obj['id'].trim()
          ? obj['id'].trim()
          : `pg-qc-${idx + 1}`;
      return itemId === questionId;
    });

    if (targetIdx === -1) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Question introuvable dans quiz_content.' };
    }

    const existing = questionsArr[targetIdx] as Record<string, unknown>;
    questionsArr[targetIdx] = buildRawQuizContentItem(questionId, data, existing);
    const nextContent = { ...parsedContent, questions: questionsArr };
    const valueExpr = sqlCastExprForType(row.col_type);
    await client.query(
      `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
      [JSON.stringify(nextContent), row.id],
    );
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[admin] Update question error:', err);
    return { ok: false, error: 'Erreur lors de la mise à jour dans PostgreSQL.' };
  } finally {
    client.release();
  }
}

export async function adminToggleQuestionRavusInPostgres(
  questionId: string,
  isRavus: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: 'Base PostgreSQL non configurée.' };
  }

  if (questionId.startsWith('pg-sub-')) {
    const subId = Number(questionId.slice(7));
    if (!Number.isInteger(subId) || subId <= 0) {
      return { ok: false, error: 'Identifiant de soumission invalide.' };
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ payload: unknown; col_type: string }>(
        `SELECT payload, pg_typeof(payload)::text AS col_type FROM public.question_submissions WHERE id = $1 FOR UPDATE`,
        [subId],
      );
      const row = res.rows[0];
      const parsedPayload = parseJsonObjectColumn(row?.payload);
      if (!row || !parsedPayload) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'Question introuvable dans question_submissions.' };
      }
      const nextPayload = { ...parsedPayload };
      if (isRavus) {
        nextPayload['isRavus'] = true;
      } else {
        delete nextPayload['isRavus'];
        delete nextPayload['ravusMode'];
        delete nextPayload['ravus'];
      }
      const valueExpr = sqlCastExprForType(row.col_type);
      await client.query(
        `UPDATE public.question_submissions SET payload = ${valueExpr} WHERE id = $2`,
        [JSON.stringify(nextPayload), subId],
      );
      await client.query('COMMIT');
      return { ok: true };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Toggle ravus submission error:', err);
      return { ok: false, error: 'Erreur lors de la mise à jour dans PostgreSQL.' };
    } finally {
      client.release();
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: number; content: unknown; col_type: string }>(
      `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    );
    const row = res.rows[0];
    const parsedContent = parseJsonObjectColumn(row?.content);
    if (!row || !parsedContent || !Array.isArray(parsedContent['questions'])) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Contenu quiz_content introuvable.' };
    }
    const questionsArr = [...parsedContent['questions']];
    const targetIdx = questionsArr.findIndex((item, idx) => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Record<string, unknown>;
      const itemId =
        typeof obj['id'] === 'string' && obj['id'].trim()
          ? obj['id'].trim()
          : `pg-qc-${idx + 1}`;
      return itemId === questionId;
    });

    if (targetIdx === -1) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Question introuvable dans quiz_content.' };
    }

    const existing = questionsArr[targetIdx] as Record<string, unknown>;
    const nextItem: Record<string, unknown> = { ...existing };
    if (isRavus) {
      nextItem['isRavus'] = true;
    } else {
      delete nextItem['isRavus'];
      delete nextItem['ravusMode'];
      delete nextItem['ravus'];
    }
    questionsArr[targetIdx] = nextItem;
    const nextContent = { ...parsedContent, questions: questionsArr };
    const valueExpr = sqlCastExprForType(row.col_type);
    await client.query(
      `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
      [JSON.stringify(nextContent), row.id],
    );
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[admin] Toggle ravus error:', err);
    return { ok: false, error: 'Erreur lors de la mise à jour dans PostgreSQL.' };
  } finally {
    client.release();
  }
}

export async function initDeezerRavusIds(): Promise<Set<string>> {
  const pool = getPool();
  if (!pool) return deezerRavusIdSet;
  try {
    await initAdminSchema();
    const res = await pool.query<{ value: string }>(
      `SELECT value FROM public.quiz_admin_config WHERE key = $1 LIMIT 1`,
      [DEEZER_RAVUS_CONFIG_KEY],
    );
    const raw = res.rows[0]?.value;
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        deezerRavusIdSet.clear();
        for (const entry of parsed) {
          if (typeof entry === 'string' && entry.trim()) {
            deezerRavusIdSet.add(entry.trim());
          }
        }
      }
    }
  } catch (err) {
    console.error('[admin] Failed to load deezer_ravus_ids:', err);
  }
  return deezerRavusIdSet;
}

export function getDeezerRavusIdSet(): Set<string> {
  return deezerRavusIdSet;
}

async function persistDeezerRavusIds(): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  try {
    await initAdminSchema();
    const serialized = JSON.stringify(Array.from(deezerRavusIdSet));
    await pool.query(
      `INSERT INTO public.quiz_admin_config (key, value, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [DEEZER_RAVUS_CONFIG_KEY, serialized, Date.now()],
    );
  } catch (err) {
    console.error('[admin] Failed to persist deezer_ravus_ids:', err);
  }
}

export async function setDeezerRavusFlag(questionId: string, isRavus: boolean): Promise<void> {
  if (isRavus) {
    deezerRavusIdSet.add(questionId);
  } else {
    deezerRavusIdSet.delete(questionId);
  }
  await persistDeezerRavusIds();
}

export async function bulkSetDeezerRavusFlags(
  questionIds: string[],
  isRavus: boolean,
): Promise<number> {
  let changed = 0;
  for (const id of questionIds) {
    if (isRavus) {
      if (!deezerRavusIdSet.has(id)) {
        deezerRavusIdSet.add(id);
        changed += 1;
      }
    } else if (deezerRavusIdSet.delete(id)) {
      changed += 1;
    }
  }
  if (changed > 0) {
    await persistDeezerRavusIds();
  }
  return changed;
}

export async function adminBulkToggleQuestionsRavusInPostgres(
  questionIds: string[],
  isRavus: boolean,
): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: 'Base PostgreSQL non configurée.' };
  }
  if (questionIds.length === 0) {
    return { ok: true, updated: 0 };
  }

  const targetSet = new Set(questionIds);
  let updatedCount = 0;

  // 1. Update matching question_submissions
  const subIds: number[] = [];
  for (const id of questionIds) {
    if (id.startsWith('pg-sub-')) {
      const parsed = Number(id.slice(7));
      if (Number.isInteger(parsed) && parsed > 0) subIds.push(parsed);
    }
  }

  if (subIds.length > 0) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; payload: unknown; col_type: string }>(
        `SELECT id, payload, pg_typeof(payload)::text AS col_type
         FROM public.question_submissions
         WHERE id = ANY($1::int[])
         FOR UPDATE`,
        [subIds],
      );
      for (const row of res.rows) {
        const parsedPayload = parseJsonObjectColumn(row.payload);
        if (!parsedPayload) continue;
        const nextPayload = { ...parsedPayload };
        if (isRavus) {
          nextPayload['isRavus'] = true;
        } else {
          delete nextPayload['isRavus'];
          delete nextPayload['ravusMode'];
          delete nextPayload['ravus'];
        }
        const valueExpr = sqlCastExprForType(row.col_type);
        await client.query(
          `UPDATE public.question_submissions SET payload = ${valueExpr} WHERE id = $2`,
          [JSON.stringify(nextPayload), row.id],
        );
        updatedCount += 1;
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Bulk toggle ravus submissions error:', err);
      return { ok: false, error: 'Erreur lors de la mise à jour groupée dans PostgreSQL.' };
    } finally {
      client.release();
    }
  }

  // 2. Update matching quiz_content items
  const hasContentIds = questionIds.some((id) => !id.startsWith('pg-sub-'));
  if (hasContentIds) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ id: number; content: unknown; col_type: string }>(
        `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      );
      const row = res.rows[0];
      const parsedContent = parseJsonObjectColumn(row?.content);
      if (row && parsedContent && Array.isArray(parsedContent['questions'])) {
        const questionsArr = [...parsedContent['questions']];
        let modified = false;
        for (let idx = 0; idx < questionsArr.length; idx++) {
          const item = questionsArr[idx];
          if (!item || typeof item !== 'object') continue;
          const obj = item as Record<string, unknown>;
          const itemId =
            typeof obj['id'] === 'string' && obj['id'].trim()
              ? obj['id'].trim()
              : `pg-qc-${idx + 1}`;
          if (!targetSet.has(itemId)) continue;
          const nextItem: Record<string, unknown> = { ...obj };
          if (isRavus) {
            nextItem['isRavus'] = true;
          } else {
            delete nextItem['isRavus'];
            delete nextItem['ravusMode'];
            delete nextItem['ravus'];
          }
          questionsArr[idx] = nextItem;
          updatedCount += 1;
          modified = true;
        }
        if (modified) {
          const nextContent = { ...parsedContent, questions: questionsArr };
          const valueExpr = sqlCastExprForType(row.col_type);
          await client.query(
            `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
            [JSON.stringify(nextContent), row.id],
          );
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[admin] Bulk toggle ravus quiz_content error:', err);
      return { ok: false, error: 'Erreur lors de la mise à jour groupée dans PostgreSQL.' };
    } finally {
      client.release();
    }
  }

  return { ok: true, updated: updatedCount };
}

export async function adminDeleteQuestionInPostgres(
  questionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: 'Base PostgreSQL non configurée.' };
  }

  if (questionId.startsWith('pg-sub-')) {
    const subId = Number(questionId.slice(7));
    if (!Number.isInteger(subId) || subId <= 0) {
      return { ok: false, error: 'Identifiant invalide.' };
    }
    const del = await pool.query(
      `DELETE FROM public.question_submissions WHERE id = $1`,
      [subId],
    );
    if ((del.rowCount ?? 0) === 0) {
      return { ok: false, error: 'Question introuvable.' };
    }
    return { ok: true };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: number; content: unknown; col_type: string }>(
      `SELECT id, content, pg_typeof(content)::text AS col_type FROM public.quiz_content ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    );
    const row = res.rows[0];
    const parsedContent = parseJsonObjectColumn(row?.content);
    if (!row || !parsedContent || !Array.isArray(parsedContent['questions'])) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Contenu quiz_content introuvable.' };
    }
    const questionsArr = parsedContent['questions'] as unknown[];
    const nextArr = questionsArr.filter((item, idx) => {
      if (!item || typeof item !== 'object') return true;
      const obj = item as Record<string, unknown>;
      const itemId =
        typeof obj['id'] === 'string' && obj['id'].trim()
          ? obj['id'].trim()
          : `pg-qc-${idx + 1}`;
      return itemId !== questionId;
    });

    if (nextArr.length === questionsArr.length) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Question introuvable dans quiz_content.' };
    }

    const nextContent = { ...parsedContent, questions: nextArr };
    const valueExpr = sqlCastExprForType(row.col_type);
    await client.query(
      `UPDATE public.quiz_content SET content = ${valueExpr} WHERE id = $2`,
      [JSON.stringify(nextContent), row.id],
    );
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[admin] Delete question error:', err);
    return { ok: false, error: 'Erreur lors de la suppression dans PostgreSQL.' };
  } finally {
    client.release();
  }
}

interface RawHistoryRow {
  id: string;
  room_code: string;
  mode: string;
  streamer_channel: string | null;
  is_test_game: boolean;
  question_count: number;
  played_questions_count: number;
  categories: unknown;
  difficulties: unknown;
  started_at: string;
  ended_at: string;
  players: unknown;
  total_participants: number;
  auto_ravus_question_ids: unknown;
  auto_ravus_reverted_at: string | null;
}

function mapRawHistoryRow(r: RawHistoryRow): GameHistoryRecord {
  const autoRavusIds = Array.isArray(r.auto_ravus_question_ids)
    ? r.auto_ravus_question_ids.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      )
    : [];
  const revertedAt =
    r.auto_ravus_reverted_at !== null && r.auto_ravus_reverted_at !== undefined
      ? Number(r.auto_ravus_reverted_at)
      : undefined;
  return {
    id: r.id,
    roomCode: r.room_code,
    mode: r.mode === 'streamer' ? 'streamer' : 'normal',
    streamerChannel: r.streamer_channel ?? undefined,
    isTestGame: r.is_test_game,
    questionCount: Number(r.question_count),
    playedQuestionsCount: Number(r.played_questions_count),
    categories: Array.isArray(r.categories) ? (r.categories as string[]) : [],
    difficulties: Array.isArray(r.difficulties)
      ? (r.difficulties as QuestionDifficulty[])
      : [...ALL_DIFFICULTIES],
    startedAt: Number(r.started_at),
    endedAt: Number(r.ended_at),
    players: Array.isArray(r.players) ? (r.players as GameHistoryRecord['players']) : [],
    totalParticipants: Number(r.total_participants),
    ...(autoRavusIds.length > 0 ? { autoRavusQuestionIds: autoRavusIds } : {}),
    ...(revertedAt !== undefined && Number.isFinite(revertedAt)
      ? { autoRavusRevertedAt: revertedAt }
      : {}),
  };
}

function cloneHistoryRecord(record: GameHistoryRecord): GameHistoryRecord {
  const autoRavusIds = Array.isArray(record.autoRavusQuestionIds)
    ? Array.from(
        new Set(
          record.autoRavusQuestionIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      )
    : [];
  return {
    ...record,
    categories: [...record.categories],
    difficulties: [...record.difficulties],
    players: [...record.players],
    ...(autoRavusIds.length > 0 ? { autoRavusQuestionIds: autoRavusIds } : { autoRavusQuestionIds: undefined }),
  };
}

export async function saveGameHistoryRecord(record: GameHistoryRecord): Promise<void> {
  const stored = cloneHistoryRecord(record);
  fallbackHistory.unshift(stored);
  if (fallbackHistory.length > 300) {
    fallbackHistory.length = 300;
  }

  const pool = getPool();
  if (!pool) return;

  try {
    await initAdminSchema();
    await pool.query(
      `INSERT INTO public.quiz_admin_history (
        id, room_code, mode, streamer_channel, is_test_game,
        question_count, played_questions_count, categories, difficulties,
        started_at, ended_at, players, total_participants,
        auto_ravus_question_ids, auto_ravus_reverted_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12::jsonb, $13, $14::jsonb, $15)
      ON CONFLICT (id) DO NOTHING`,
      [
        stored.id,
        stored.roomCode,
        stored.mode,
        stored.streamerChannel ?? null,
        Boolean(stored.isTestGame),
        stored.questionCount,
        stored.playedQuestionsCount,
        JSON.stringify(stored.categories),
        JSON.stringify(stored.difficulties),
        stored.startedAt,
        stored.endedAt,
        JSON.stringify(stored.players),
        stored.totalParticipants,
        JSON.stringify(stored.autoRavusQuestionIds ?? []),
        stored.autoRavusRevertedAt ?? null,
      ],
    );
  } catch (err) {
    console.error('[admin] Failed to save game history:', err);
  }
}

export async function listGameHistoryRecords(limit = 150): Promise<GameHistoryRecord[]> {
  const safeLimit = Math.max(1, Math.min(300, Math.trunc(limit)));
  const pool = getPool();
  if (!pool) {
    return fallbackHistory.slice(0, safeLimit).map(cloneHistoryRecord);
  }

  try {
    await initAdminSchema();
    const res = await pool.query<RawHistoryRow>(
      `SELECT id, room_code, mode, streamer_channel, is_test_game,
              question_count, played_questions_count, categories, difficulties,
              started_at, ended_at, players, total_participants,
              auto_ravus_question_ids, auto_ravus_reverted_at
       FROM public.quiz_admin_history
       ORDER BY ended_at DESC
       LIMIT $1`,
      [safeLimit],
    );

    return res.rows.map(mapRawHistoryRow);
  } catch (err) {
    console.error('[admin] Failed to load game history:', err);
    return fallbackHistory.slice(0, safeLimit).map(cloneHistoryRecord);
  }
}

export async function getGameHistoryRecordById(id: string): Promise<GameHistoryRecord | null> {
  const pool = getPool();
  if (!pool) {
    const found = fallbackHistory.find((h) => h.id === id);
    return found ? cloneHistoryRecord(found) : null;
  }

  await initAdminSchema();
  const res = await pool.query<RawHistoryRow>(
    `SELECT id, room_code, mode, streamer_channel, is_test_game,
            question_count, played_questions_count, categories, difficulties,
            started_at, ended_at, players, total_participants,
            auto_ravus_question_ids, auto_ravus_reverted_at
     FROM public.quiz_admin_history
     WHERE id = $1
     LIMIT 1`,
    [id],
  );
  return res.rows[0] ? mapRawHistoryRow(res.rows[0]) : null;
}

export async function markGameHistoryAutoRavusReverted(
  id: string,
  revertedAt: number,
): Promise<boolean> {
  const pool = getPool();
  if (!pool) {
    const fallbackEntry = fallbackHistory.find((h) => h.id === id);
    if (!fallbackEntry || fallbackEntry.autoRavusRevertedAt) {
      return false;
    }
    fallbackEntry.autoRavusRevertedAt = revertedAt;
    return true;
  }

  await initAdminSchema();
  const res = await pool.query(
    `UPDATE public.quiz_admin_history
     SET auto_ravus_reverted_at = $2
     WHERE id = $1 AND auto_ravus_reverted_at IS NULL`,
    [id, revertedAt],
  );
  const updated = (res.rowCount ?? 0) > 0;
  if (updated) {
    const fallbackEntry = fallbackHistory.find((h) => h.id === id);
    if (fallbackEntry && !fallbackEntry.autoRavusRevertedAt) {
      fallbackEntry.autoRavusRevertedAt = revertedAt;
    }
  }
  return updated;
}

export async function deleteGameHistoryRecord(id: string): Promise<boolean> {
  const idx = fallbackHistory.findIndex((h) => h.id === id);
  if (idx !== -1) fallbackHistory.splice(idx, 1);

  const pool = getPool();
  if (!pool) return idx !== -1;

  try {
    await initAdminSchema();
    const res = await pool.query(
      `DELETE FROM public.quiz_admin_history WHERE id = $1`,
      [id],
    );
    return (res.rowCount ?? 0) > 0 || idx !== -1;
  } catch (err) {
    console.error('[admin] Failed to delete game history entry:', err);
    return false;
  }
}

function toStreamerWinnerEntry(
  id: string,
  players: GameHistoryRecord['players'],
  totalParticipants: number,
  playedQuestionsCount: number,
  endedAt: number,
): StreamerWinnerEntry | null {
  if (!Array.isArray(players) || players.length === 0) return null;
  const sorted = [...players].sort((a, b) => a.rank - b.rank || b.score - a.score);
  const winner = sorted[0];
  if (!winner || winner.score <= 0) return null;
  const runnerUp = sorted[1] && sorted[1].score > 0 ? sorted[1] : undefined;
  return {
    id,
    winnerNickname: winner.nickname,
    winnerTwitchLogin: winner.twitchLogin,
    winnerAvatarUrl: winner.avatarUrl,
    winnerScore: winner.score,
    runnerUpNickname: runnerUp?.nickname,
    runnerUpScore: runnerUp?.score,
    totalParticipants,
    playedQuestionsCount,
    endedAt,
  };
}

export async function listChannelWinnerHistory(
  channelLogin: string,
  limit = 12,
): Promise<StreamerWinnerEntry[]> {
  const cleanChannel = channelLogin.trim().toLowerCase();
  if (!cleanChannel) return [];
  const safeLimit = Math.max(1, Math.min(30, Math.trunc(limit)));

  const pool = getPool();
  if (!pool) {
    const results: StreamerWinnerEntry[] = [];
    for (const r of fallbackHistory) {
      if (
        r.mode === 'streamer' &&
        (r.streamerChannel || '').toLowerCase() === cleanChannel &&
        r.playedQuestionsCount > 0
      ) {
        const entry = toStreamerWinnerEntry(
          r.id,
          r.players,
          r.totalParticipants,
          r.playedQuestionsCount,
          r.endedAt,
        );
        if (entry) {
          results.push(entry);
          if (results.length >= safeLimit) break;
        }
      }
    }
    return results;
  }

  try {
    await initAdminSchema();
    const res = await pool.query<{
      id: string;
      players: unknown;
      total_participants: number;
      played_questions_count: number;
      ended_at: string;
    }>(
      `SELECT id, players, total_participants, played_questions_count, ended_at
       FROM public.quiz_admin_history
       WHERE mode = 'streamer'
         AND LOWER(streamer_channel) = $1
         AND played_questions_count > 0
       ORDER BY ended_at DESC
       LIMIT $2`,
      [cleanChannel, safeLimit * 2],
    );

    const results: StreamerWinnerEntry[] = [];
    for (const r of res.rows) {
      const players = Array.isArray(r.players)
        ? (r.players as GameHistoryRecord['players'])
        : [];
      const entry = toStreamerWinnerEntry(
        r.id,
        players,
        Number(r.total_participants),
        Number(r.played_questions_count),
        Number(r.ended_at),
      );
      if (entry) {
        results.push(entry);
        if (results.length >= safeLimit) break;
      }
    }
    return results;
  } catch (err) {
    console.error('[admin] Failed to load channel winner history:', err);
    return [];
  }
}

interface ReportDbRow {
  id: string;
  ref_code: string;
  type: string;
  status: string;
  reasons: unknown;
  message: string;
  suggested_category: string | null;
  suggested_difficulty: string | null;
  question_id: string | null;
  question_short_id: string | null;
  question_prompt: string | null;
  question_category: string | null;
  question_difficulty: string | null;
  question_answer_mode: string | null;
  question_expected_answer: string | null;
  user_answer: string | null;
  user_answer_correct: boolean | null;
  room_code: string | null;
  page_path: string | null;
  reporter_nickname: string | null;
  viewport: string | null;
  client_meta: unknown;
  admin_note: string | null;
  created_at: string | number;
  updated_at: string | number;
  resolved_at: string | number | null;
}

function mapReportRow(r: ReportDbRow): QuizReportRecord {
  const validStatus: ReportStatus =
    r.status === 'in_progress' || r.status === 'resolved' || r.status === 'dismissed'
      ? r.status
      : 'open';
  const validType: ReportType = r.type === 'bug' ? 'bug' : 'question';
  const reasons = Array.isArray(r.reasons)
    ? r.reasons.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const validDiff = (v: string | null): QuestionDifficulty | undefined =>
    v === 'facile' || v === 'moyen' || v === 'difficile' ? v : undefined;
  const validMode = (v: string | null): AnswerMode | undefined =>
    v === 'qcm' || v === 'free' || v === 'order' || v === 'map' ? v : undefined;

  return {
    id: r.id,
    refCode: r.ref_code,
    type: validType,
    status: validStatus,
    reasons,
    message: r.message ?? '',
    suggestedCategory: r.suggested_category ?? undefined,
    suggestedDifficulty: validDiff(r.suggested_difficulty),
    questionId: r.question_id ?? undefined,
    questionShortId: r.question_short_id ?? undefined,
    questionPrompt: r.question_prompt ?? undefined,
    questionCategory: r.question_category ?? undefined,
    questionDifficulty: validDiff(r.question_difficulty),
    questionAnswerMode: validMode(r.question_answer_mode),
    questionExpectedAnswer: r.question_expected_answer ?? undefined,
    userAnswer: r.user_answer ?? undefined,
    userAnswerCorrect:
      typeof r.user_answer_correct === 'boolean' ? r.user_answer_correct : undefined,
    roomCode: r.room_code ?? undefined,
    pagePath: r.page_path ?? undefined,
    reporterNickname: r.reporter_nickname ?? undefined,
    viewport: r.viewport ?? undefined,
    clientMeta:
      r.client_meta && typeof r.client_meta === 'object' && !Array.isArray(r.client_meta)
        ? (r.client_meta as ReportClientMeta)
        : undefined,
    adminNote: r.admin_note ?? undefined,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    resolvedAt: r.resolved_at !== null && r.resolved_at !== undefined ? Number(r.resolved_at) : undefined,
  };
}

export interface CreateReportInput {
  type: ReportType;
  reasons: string[];
  message: string;
  suggestedCategory?: string;
  suggestedDifficulty?: QuestionDifficulty;
  questionId?: string;
  questionShortId?: string;
  questionPrompt?: string;
  questionCategory?: string;
  questionDifficulty?: QuestionDifficulty;
  questionAnswerMode?: AnswerMode;
  questionExpectedAnswer?: string;
  userAnswer?: string;
  userAnswerCorrect?: boolean | null;
  roomCode?: string;
  pagePath?: string;
  reporterNickname?: string;
  viewport?: string;
  clientMeta?: ReportClientMeta;
}

export async function createReportRecord(input: CreateReportInput): Promise<QuizReportRecord> {
  const now = Date.now();
  const id = `rpt-${now}-${crypto.randomBytes(4).toString('hex')}`;
  const refCode = `SIG-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const record: QuizReportRecord = {
    id,
    refCode,
    type: input.type,
    status: 'open',
    reasons: input.reasons,
    message: input.message,
    suggestedCategory: input.suggestedCategory,
    suggestedDifficulty: input.suggestedDifficulty,
    questionId: input.questionId,
    questionShortId: input.questionShortId,
    questionPrompt: input.questionPrompt,
    questionCategory: input.questionCategory,
    questionDifficulty: input.questionDifficulty,
    questionAnswerMode: input.questionAnswerMode,
    questionExpectedAnswer: input.questionExpectedAnswer,
    userAnswer: input.userAnswer,
    userAnswerCorrect:
      typeof input.userAnswerCorrect === 'boolean' ? input.userAnswerCorrect : null,
    roomCode: input.roomCode,
    pagePath: input.pagePath,
    reporterNickname: input.reporterNickname,
    viewport: input.viewport,
    clientMeta: input.clientMeta,
    createdAt: now,
    updatedAt: now,
  };

  const pool = getPool();
  if (!pool) {
    fallbackReports.unshift(record);
    if (fallbackReports.length > 600) {
      fallbackReports.length = 600;
    }
    return record;
  }

  await initAdminSchema();
  try {
    await pool.query(
      `INSERT INTO public.quiz_reports (
         id, ref_code, type, status, reasons, message,
         suggested_category, suggested_difficulty,
         question_id, question_short_id, question_prompt, question_category,
         question_difficulty, question_answer_mode, question_expected_answer,
         user_answer, user_answer_correct,
         room_code, page_path, reporter_nickname, viewport, client_meta,
         created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5::jsonb, $6,
         $7, $8,
         $9, $10, $11, $12,
         $13, $14, $15,
         $16, $17,
         $18, $19, $20, $21, $22::jsonb,
         $23, $24
       )`,
      [
        record.id,
        record.refCode,
        record.type,
        record.status,
        JSON.stringify(record.reasons),
        record.message,
        record.suggestedCategory ?? null,
        record.suggestedDifficulty ?? null,
        record.questionId ?? null,
        record.questionShortId ?? null,
        record.questionPrompt ?? null,
        record.questionCategory ?? null,
        record.questionDifficulty ?? null,
        record.questionAnswerMode ?? null,
        record.questionExpectedAnswer ?? null,
        record.userAnswer ?? null,
        typeof record.userAnswerCorrect === 'boolean' ? record.userAnswerCorrect : null,
        record.roomCode ?? null,
        record.pagePath ?? null,
        record.reporterNickname ?? null,
        record.viewport ?? null,
        record.clientMeta ? JSON.stringify(record.clientMeta) : null,
        record.createdAt,
        record.updatedAt,
      ],
    );
    return record;
  } catch (err) {
    console.error('[admin] Failed to persist report in Postgres, falling back to memory:', err);
    fallbackReports.unshift(record);
    if (fallbackReports.length > 600) {
      fallbackReports.length = 600;
    }
    return record;
  }
}

export async function listReportRecords(limit = 500): Promise<QuizReportRecord[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.trunc(limit)));
  const pool = getPool();
  if (!pool) {
    return fallbackReports.slice(0, safeLimit);
  }
  await initAdminSchema();
  try {
    const res = await pool.query<ReportDbRow>(
      `SELECT * FROM public.quiz_reports ORDER BY created_at DESC LIMIT $1`,
      [safeLimit],
    );
    return res.rows.map(mapReportRow);
  } catch (err) {
    console.error('[admin] Failed to list reports:', err);
    return fallbackReports.slice(0, safeLimit);
  }
}

export async function getOpenReportsSummary(): Promise<{
  totalOpen: number;
  questionOpen: number;
  bugOpen: number;
}> {
  const pool = getPool();
  if (!pool) {
    let questionOpen = 0;
    let bugOpen = 0;
    for (const r of fallbackReports) {
      if (r.status === 'open' || r.status === 'in_progress') {
        if (r.type === 'bug') bugOpen += 1;
        else questionOpen += 1;
      }
    }
    return { totalOpen: questionOpen + bugOpen, questionOpen, bugOpen };
  }
  await initAdminSchema();
  try {
    const res = await pool.query<{ type: string; cnt: string }>(
      `SELECT type, COUNT(*)::text AS cnt
       FROM public.quiz_reports
       WHERE status IN ('open', 'in_progress')
       GROUP BY type`,
    );
    let questionOpen = 0;
    let bugOpen = 0;
    for (const row of res.rows) {
      if (row.type === 'bug') bugOpen += Number(row.cnt) || 0;
      else questionOpen += Number(row.cnt) || 0;
    }
    return { totalOpen: questionOpen + bugOpen, questionOpen, bugOpen };
  } catch {
    return { totalOpen: 0, questionOpen: 0, bugOpen: 0 };
  }
}

export async function updateReportRecord(
  id: string,
  patch: { status?: ReportStatus; adminNote?: string | null },
): Promise<QuizReportRecord | null> {
  const now = Date.now();
  const isResolvedStatus = patch.status === 'resolved' || patch.status === 'dismissed';
  const pool = getPool();
  if (!pool) {
    const idx = fallbackReports.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    const prev = fallbackReports[idx];
    const nextStatus = patch.status ?? prev.status;
    const next: QuizReportRecord = {
      ...prev,
      status: nextStatus,
      adminNote:
        patch.adminNote === undefined
          ? prev.adminNote
          : patch.adminNote === null || patch.adminNote === ''
            ? undefined
            : patch.adminNote,
      updatedAt: now,
      resolvedAt:
        patch.status === undefined
          ? prev.resolvedAt
          : nextStatus === 'resolved' || nextStatus === 'dismissed'
            ? now
            : undefined,
    };
    fallbackReports[idx] = next;
    return next;
  }

  await initAdminSchema();
  try {
    const setParts: string[] = ['updated_at = $2'];
    const params: unknown[] = [id, now];
    if (patch.status !== undefined) {
      params.push(patch.status);
      setParts.push(`status = $${params.length}`);
      if (isResolvedStatus) {
        params.push(now);
        setParts.push(`resolved_at = $${params.length}`);
      } else {
        setParts.push('resolved_at = NULL');
      }
    }
    if (patch.adminNote !== undefined) {
      params.push(patch.adminNote && patch.adminNote.trim() ? patch.adminNote.trim() : null);
      setParts.push(`admin_note = $${params.length}`);
    }
    const res = await pool.query<ReportDbRow>(
      `UPDATE public.quiz_reports
       SET ${setParts.join(', ')}
       WHERE id = $1
       RETURNING *`,
      params,
    );
    if (res.rows.length === 0) return null;
    return mapReportRow(res.rows[0]);
  } catch (err) {
    console.error('[admin] Failed to update report:', err);
    return null;
  }
}

export async function bulkUpdateReportStatus(opts: {
  questionId?: string;
  ids?: string[];
  status: ReportStatus;
  adminNote?: string;
}): Promise<number> {
  const now = Date.now();
  const isResolvedStatus = opts.status === 'resolved' || opts.status === 'dismissed';
  const cleanNote = opts.adminNote?.trim() || undefined;
  const pool = getPool();

  if (!pool) {
    let count = 0;
    const idSet = opts.ids ? new Set(opts.ids) : null;
    for (let i = 0; i < fallbackReports.length; i++) {
      const r = fallbackReports[i];
      const matches =
        (opts.questionId && r.type === 'question' && r.questionId === opts.questionId) ||
        (idSet && idSet.has(r.id));
      if (!matches) continue;
      fallbackReports[i] = {
        ...r,
        status: opts.status,
        adminNote: cleanNote !== undefined ? cleanNote : r.adminNote,
        updatedAt: now,
        resolvedAt: isResolvedStatus ? now : undefined,
      };
      count += 1;
    }
    return count;
  }

  await initAdminSchema();
  try {
    const params: unknown[] = [opts.status, now];
    const resolvedClause = isResolvedStatus
      ? (() => {
          params.push(now);
          return `resolved_at = $${params.length}`;
        })()
      : 'resolved_at = NULL';
    const noteClause =
      cleanNote !== undefined
        ? (() => {
            params.push(cleanNote);
            return `, admin_note = $${params.length}`;
          })()
        : '';

    if (opts.questionId) {
      params.push(opts.questionId);
      const res = await pool.query(
        `UPDATE public.quiz_reports
         SET status = $1, updated_at = $2, ${resolvedClause}${noteClause}
         WHERE type = 'question' AND question_id = $${params.length}`,
        params,
      );
      return res.rowCount ?? 0;
    }

    if (opts.ids && opts.ids.length > 0) {
      params.push(opts.ids);
      const res = await pool.query(
        `UPDATE public.quiz_reports
         SET status = $1, updated_at = $2, ${resolvedClause}${noteClause}
         WHERE id = ANY($${params.length}::text[])`,
        params,
      );
      return res.rowCount ?? 0;
    }

    return 0;
  } catch (err) {
    console.error('[admin] Failed to bulk update reports:', err);
    return 0;
  }
}

export async function deleteReportRecord(id: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) {
    const idx = fallbackReports.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    fallbackReports.splice(idx, 1);
    return true;
  }
  await initAdminSchema();
  try {
    const res = await pool.query(`DELETE FROM public.quiz_reports WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  } catch (err) {
    console.error('[admin] Failed to delete report:', err);
    return false;
  }
}

/* ============================================================================
 * IP Bans (Site-wide moderation)
 * ============================================================================ */

interface IpBanDbRow {
  id: string;
  ip: string;
  nickname: string | null;
  reason: string | null;
  room_code: string | null;
  created_at: string | number;
  expires_at: string | number | null;
}

function mapIpBanRow(row: IpBanDbRow): IpBanRecord {
  return {
    id: row.id,
    ip: row.ip,
    ...(row.nickname ? { nickname: row.nickname } : {}),
    ...(row.reason ? { reason: row.reason } : {}),
    ...(row.room_code ? { roomCode: row.room_code } : {}),
    createdAt: Number(row.created_at) || Date.now(),
    expiresAt: row.expires_at !== null && row.expires_at !== undefined ? Number(row.expires_at) : null,
  };
}

export async function listIpBans(): Promise<IpBanRecord[]> {
  const now = Date.now();
  const pool = getPool();
  if (!pool) {
    for (let i = fallbackIpBans.length - 1; i >= 0; i--) {
      const b = fallbackIpBans[i];
      if (b.expiresAt && b.expiresAt <= now) {
        fallbackIpBans.splice(i, 1);
      }
    }
    return [...fallbackIpBans].sort((a, b) => b.createdAt - a.createdAt);
  }
  await initAdminSchema();
  try {
    await pool.query(
      `DELETE FROM public.quiz_ip_bans WHERE expires_at IS NOT NULL AND expires_at <= $1`,
      [now],
    );
    const res = await pool.query<IpBanDbRow>(
      `SELECT * FROM public.quiz_ip_bans ORDER BY created_at DESC LIMIT 500`,
    );
    return res.rows.map(mapIpBanRow);
  } catch (err) {
    console.error('[admin] Failed to list IP bans:', err);
    return [];
  }
}

export async function upsertIpBan(input: {
  ip: string;
  nickname?: string;
  reason?: string;
  roomCode?: string;
  expiresAt?: number | null;
}): Promise<IpBanRecord> {
  const now = Date.now();
  const id = `ban_${crypto.randomBytes(6).toString('hex')}`;
  const cleanIp = input.ip.trim();
  const cleanNick = input.nickname?.trim().slice(0, 40) || undefined;
  const cleanReason = input.reason?.trim().slice(0, 200) || undefined;
  const cleanRoomCode = input.roomCode?.trim().toUpperCase().slice(0, 12) || undefined;
  const expiresAt =
    typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt) && input.expiresAt > now
      ? Math.round(input.expiresAt)
      : null;

  const pool = getPool();
  if (!pool) {
    const existingIdx = fallbackIpBans.findIndex((b) => b.ip === cleanIp);
    const record: IpBanRecord = {
      id: existingIdx >= 0 ? fallbackIpBans[existingIdx].id : id,
      ip: cleanIp,
      ...(cleanNick ? { nickname: cleanNick } : {}),
      ...(cleanReason ? { reason: cleanReason } : {}),
      ...(cleanRoomCode ? { roomCode: cleanRoomCode } : {}),
      createdAt: now,
      expiresAt,
    };
    if (existingIdx >= 0) {
      fallbackIpBans[existingIdx] = record;
    } else {
      fallbackIpBans.unshift(record);
    }
    return record;
  }

  await initAdminSchema();
  const res = await pool.query<IpBanDbRow>(
    `INSERT INTO public.quiz_ip_bans (id, ip, nickname, reason, room_code, created_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (ip) DO UPDATE SET
       nickname = EXCLUDED.nickname,
       reason = EXCLUDED.reason,
       room_code = EXCLUDED.room_code,
       created_at = EXCLUDED.created_at,
       expires_at = EXCLUDED.expires_at
     RETURNING *`,
    [id, cleanIp, cleanNick ?? null, cleanReason ?? null, cleanRoomCode ?? null, now, expiresAt],
  );
  return mapIpBanRow(res.rows[0]);
}

export async function deleteIpBan(id: string): Promise<IpBanRecord | null> {
  const pool = getPool();
  if (!pool) {
    const idx = fallbackIpBans.findIndex((b) => b.id === id);
    if (idx < 0) return null;
    const [removed] = fallbackIpBans.splice(idx, 1);
    return removed;
  }
  await initAdminSchema();
  try {
    const res = await pool.query<IpBanDbRow>(
      `DELETE FROM public.quiz_ip_bans WHERE id = $1 RETURNING *`,
      [id],
    );
    if (res.rows.length === 0) return null;
    return mapIpBanRow(res.rows[0]);
  } catch (err) {
    console.error('[admin] Failed to delete IP ban:', err);
    return null;
  }
}


