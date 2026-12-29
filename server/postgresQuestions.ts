import { Pool } from 'pg';
import { buildFutAcceptedAnswers, getFutPlayerById } from '../src/shared/futCardQuestions.ts';
import { normalizeMediaUrl } from '../src/shared/mediaUrl.ts';
import { deriveShortIdFromSeed, normalizeShortId } from '../src/shared/shortId.ts';
import {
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
  isGeographyCountryShapeQuestion,
} from '../src/shared/types.ts';
import type {
  AnswerMode,
  MediaType,
  OrderItemKind,
  OrderMusicItem,
  QuestionDifficulty,
  QuizQuestion,
} from '../src/shared/types.ts';

export interface PostgresLoadStatus {
  configured: boolean;
  connected: boolean;
  tableName: string | null;
  loadedCount: number;
  error: string | null;
}

const SLUG_CATEGORY_MAP: Record<string, { category: string; theme: string }> = {
  general: { category: 'Culture générale', theme: 'Culture' },
  culturegenerale: { category: 'Culture générale', theme: 'Culture' },
  science: { category: 'Sciences', theme: 'Culture' },
  sciences: { category: 'Sciences', theme: 'Culture' },
  history: { category: 'Histoire', theme: 'Culture' },
  histoire: { category: 'Histoire', theme: 'Culture' },
  replacelhistoire: { category: HISTORY_ORDER_CATEGORY, theme: 'Culture' },
  geography: { category: 'Géographie', theme: 'Culture' },
  geographie: { category: 'Géographie', theme: 'Culture' },
  cartedumonde: { category: MAP_COUNTRY_CATEGORY, theme: 'Culture' },
  cartedefrance: { category: MAP_FRANCE_CATEGORY, theme: 'Culture' },
  villesdefrance: { category: MAP_FRANCE_CATEGORY, theme: 'Culture' },
  devinelepaysforme: { category: COUNTRY_SHAPE_CATEGORY, theme: 'Culture' },
  devinelepays: { category: COUNTRY_SHAPE_CATEGORY, theme: 'Culture' },
  formedupays: { category: COUNTRY_SHAPE_CATEGORY, theme: 'Culture' },
  mathematiques: { category: MATH_CATEGORY, theme: 'Culture' },
  maths: { category: MATH_CATEGORY, theme: 'Culture' },
  cinema: { category: 'Cinéma', theme: 'Cinéma & Séries' },
  series: { category: 'Séries', theme: 'Cinéma & Séries' },
  jeuxvideos: { category: 'Jeux-Vidéos', theme: 'Divertissement' },
  musique: { category: 'Musique', theme: 'Divertissement' },
  blindtest: { category: 'Blindtest', theme: 'Divertissement' },
  blindtestv2: { category: 'Blindtest V2 (Bêta)', theme: 'Divertissement' },
  blindtestv2beta: { category: 'Blindtest V2 (Bêta)', theme: 'Divertissement' },
  blindtest2: { category: 'Blindtest V2 (Bêta)', theme: 'Divertissement' },
  sport: { category: 'Sport', theme: 'Sport' },
  football: { category: 'Football', theme: 'Sport' },
  footballclubs: { category: FOOTBALL_CLUBS_CATEGORY, theme: 'Sport' },
  quisuisjefoot: { category: FOOTBALL_CLUBS_CATEGORY, theme: 'Sport' },
  cartefut: { category: FUT_CARD_CATEGORY, theme: 'Sport' },
  cartefutfc27: { category: FUT_CARD_CATEGORY, theme: 'Sport' },
  fut27: { category: FUT_CARD_CATEGORY, theme: 'Sport' },
  devinelescore: { category: GUESS_SCORE_CATEGORY, theme: 'Sport' },
  guessscore: { category: GUESS_SCORE_CATEGORY, theme: 'Sport' },
  scoreexact: { category: GUESS_SCORE_CATEGORY, theme: 'Sport' },
  cuisine: { category: 'Cuisine', theme: 'Thématiques' },
  animaux: { category: 'Animaux', theme: 'Thématiques' },
  drapeaux: { category: 'Drapeaux', theme: 'Thématiques' },
  devinelalangue: { category: GUESS_LANGUAGE_CATEGORY, theme: 'Thématiques' },
  guesslanguage: { category: GUESS_LANGUAGE_CATEGORY, theme: 'Thématiques' },
  langues: { category: GUESS_LANGUAGE_CATEGORY, theme: 'Thématiques' },
  rangedanslordre: { category: ORDER_GENERAL_CATEGORY, theme: 'Thématiques' },
  rangedanslordremusique: { category: ORDER_MUSIC_CATEGORY, theme: 'Divertissement' },
  ravus: { category: 'RAVUS', theme: 'Internet' },
  meme: { category: 'Meme', theme: 'Internet' },
  twitchyoutube: { category: 'Twitch / Youtube', theme: 'Internet' },
  enigmes: { category: 'Énigmes', theme: 'Autres' },
};

const EXCLUDED_CATEGORY_KEYS = new Set([
  'lejusteprix',
  'justeprix',
  'testdebug',
  'codedelaroute',
]);

function normKey(val: string): string {
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

for (const group of THEME_GROUPS) {
  for (const cat of group.categories) {
    SLUG_CATEGORY_MAP[normKey(cat)] = { category: cat, theme: group.label };
  }
}

function resolveCategoryAndTheme(
  rawCat: unknown,
  categoryLabelsById: Map<string, string>,
): { category: string; theme: string } {
  const rawStr = typeof rawCat === 'string' && rawCat.trim() ? rawCat.trim() : 'general';
  const direct = SLUG_CATEGORY_MAP[normKey(rawStr)];
  if (direct) return direct;

  const metaLabel = categoryLabelsById.get(rawStr);
  if (metaLabel) {
    const byLabel = SLUG_CATEGORY_MAP[normKey(metaLabel)];
    if (byLabel) return byLabel;
    return { category: metaLabel, theme: 'Autres' };
  }

  return { category: rawStr, theme: 'Autres' };
}

function inferMediaTypeFromUrl(url: string): MediaType {
  if (/\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(url)) return 'audio';
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) || /youtube\.com|youtu\.be/i.test(url)) return 'video';
  return 'image';
}

function inferMediaFromItem(rawType: string, rawUrl: unknown): { mediaType: MediaType; mediaUrl?: string } {
  const url = typeof rawUrl === 'string' ? normalizeMediaUrl(rawUrl) : undefined;
  if (!url) return { mediaType: 'none' };

  const typeLower = rawType.toLowerCase();
  if (typeLower.startsWith('image')) return { mediaType: 'image', mediaUrl: url };
  if (typeLower.startsWith('audio')) return { mediaType: 'audio', mediaUrl: url };
  if (typeLower.startsWith('video')) return { mediaType: 'video', mediaUrl: url };

  return { mediaType: inferMediaTypeFromUrl(url), mediaUrl: url };
}

function inferExplanationMediaFromItem(raw: Record<string, unknown>): {
  explanationMediaType: MediaType;
  explanationMediaUrl?: string;
} {
  let url: string | undefined;
  let explicitType = '';

  const nestedExplObj =
    raw['explanation'] && typeof raw['explanation'] === 'object' && !Array.isArray(raw['explanation'])
      ? (raw['explanation'] as Record<string, unknown>)
      : undefined;

  const mediaObjCandidate =
    raw['explanationMedia'] ??
    raw['answerMedia'] ??
    raw['revealMedia'] ??
    raw['explanation_media'] ??
    raw['answer_media'] ??
    raw['reveal_media'];

  const directUrlCandidate =
    raw['explanationMediaUrl'] ??
    raw['answerMediaUrl'] ??
    raw['revealMediaUrl'] ??
    raw['mediaExplanationUrl'] ??
    raw['explanation_media_url'] ??
    raw['answer_media_url'] ??
    raw['reveal_media_url'] ??
    nestedExplObj?.['mediaUrl'] ??
    nestedExplObj?.['url'];

  if (typeof directUrlCandidate === 'string' && directUrlCandidate.trim()) {
    url = directUrlCandidate.trim();
  } else if (typeof mediaObjCandidate === 'string' && mediaObjCandidate.trim()) {
    url = mediaObjCandidate.trim();
  } else if (
    mediaObjCandidate &&
    typeof mediaObjCandidate === 'object' &&
    !Array.isArray(mediaObjCandidate)
  ) {
    const m = mediaObjCandidate as Record<string, unknown>;
    const objUrl = m['url'] ?? m['mediaUrl'] ?? m['src'];
    if (typeof objUrl === 'string' && objUrl.trim()) {
      url = objUrl.trim();
    }
    const objType = m['type'] ?? m['mediaType'];
    if (typeof objType === 'string') {
      explicitType = objType.trim().toLowerCase();
    }
  } else if (typeof raw['explanationImageUrl'] === 'string' && raw['explanationImageUrl'].trim()) {
    url = raw['explanationImageUrl'].trim();
    explicitType = 'image';
  } else if (typeof raw['explanationAudioUrl'] === 'string' && raw['explanationAudioUrl'].trim()) {
    url = raw['explanationAudioUrl'].trim();
    explicitType = 'audio';
  } else if (typeof raw['explanationVideoUrl'] === 'string' && raw['explanationVideoUrl'].trim()) {
    url = raw['explanationVideoUrl'].trim();
    explicitType = 'video';
  }

  url = normalizeMediaUrl(url);
  if (!url) {
    return { explanationMediaType: 'none' };
  }

  const rawTypeCandidate =
    raw['explanationMediaType'] ??
    raw['answerMediaType'] ??
    raw['revealMediaType'] ??
    raw['mediaExplanationType'] ??
    raw['explanation_media_type'] ??
    raw['answer_media_type'] ??
    raw['reveal_media_type'] ??
    nestedExplObj?.['mediaType'] ??
    nestedExplObj?.['type'] ??
    explicitType;

  const typeLower = typeof rawTypeCandidate === 'string' ? rawTypeCandidate.trim().toLowerCase() : '';
  if (typeLower === 'image' || typeLower.startsWith('image')) {
    return { explanationMediaType: 'image', explanationMediaUrl: url };
  }
  if (typeLower === 'audio' || typeLower.startsWith('audio')) {
    return { explanationMediaType: 'audio', explanationMediaUrl: url };
  }
  if (typeLower === 'video' || typeLower.startsWith('video')) {
    return { explanationMediaType: 'video', explanationMediaUrl: url };
  }

  return {
    explanationMediaType: inferMediaTypeFromUrl(url),
    explanationMediaUrl: url,
  };
}

function mapQuizContentItem(
  raw: Record<string, unknown>,
  fallbackId: string,
  categoryLabelsById: Map<string, string>,
): QuizQuestion | null {
  const promptRaw = raw['text'] ?? raw['prompt'] ?? raw['question'];
  const prompt = typeof promptRaw === 'string' ? promptRaw.trim() : '';
  if (!prompt) return null;

  const id =
    typeof raw['id'] === 'string' && raw['id'].trim()
      ? raw['id'].trim()
      : fallbackId;
  const shortId = normalizeShortId(raw['shortId']) ?? deriveShortIdFromSeed(id);
  const rawType = typeof raw['type'] === 'string' ? raw['type'].trim() : 'qcm';
  const resolved = resolveCategoryAndTheme(raw['category'], categoryLabelsById);
  const category =
    resolved.category === 'Football' && isFootballClubsQuestion(prompt)
      ? FOOTBALL_CLUBS_CATEGORY
      : resolved.category;
  const theme = category === FOOTBALL_CLUBS_CATEGORY ? 'Sport' : resolved.theme;
  if (
    rawType.toLowerCase().includes('prix_juste') ||
    EXCLUDED_CATEGORY_KEYS.has(normKey(category)) ||
    (typeof raw['category'] === 'string' && EXCLUDED_CATEGORY_KEYS.has(normKey(raw['category'])))
  ) {
    return null;
  }

  const { mediaType, mediaUrl } = inferMediaFromItem(rawType, raw['mediaUrl']);
  const { explanationMediaType, explanationMediaUrl } = inferExplanationMediaFromItem(raw);

  // Exclude legacy Geography "guess the country by its shape" questions now that
  // we have the dedicated "Devine le pays (forme)" category.
  if (
    category === 'Géographie' &&
    isGeographyCountryShapeQuestion(prompt, mediaType === 'image' && Boolean(mediaUrl))
  ) {
    return null;
  }

  const rawDiff = raw['difficulty'] ?? raw['level'] ?? raw['niveau'] ?? raw['difficulte'];
  const normDiffKey = typeof rawDiff === 'string' ? normKey(rawDiff) : '';
  const difficulty: QuestionDifficulty =
    normDiffKey === 'facile' || normDiffKey === 'easy' || normDiffKey === '1' || rawDiff === 1
      ? 'facile'
      : normDiffKey === 'difficile' || normDiffKey === 'hard' || normDiffKey === '3' || rawDiff === 3
        ? 'difficile'
        : 'moyen';

  const explanation =
    typeof raw['explanation'] === 'string' && raw['explanation'].trim()
      ? raw['explanation'].trim()
      : raw['explanation'] &&
          typeof raw['explanation'] === 'object' &&
          typeof (raw['explanation'] as Record<string, unknown>)['text'] === 'string' &&
          String((raw['explanation'] as Record<string, unknown>)['text']).trim()
        ? String((raw['explanation'] as Record<string, unknown>)['text']).trim()
        : undefined;

  const rawChoices = Array.isArray(raw['choices'])
    ? raw['choices']
        .map((c) => (typeof c === 'string' ? c.trim() : String(c ?? '').trim()))
        .filter(Boolean)
    : [];

  const rawOrderItems = Array.isArray(raw['orderItems']) ? raw['orderItems'] : [];
  const rawMapCountryId =
    typeof raw['mapTargetCountryId'] === 'string' && raw['mapTargetCountryId'].trim()
      ? raw['mapTargetCountryId'].trim()
      : '';
  const rawMapCityId =
    typeof raw['mapTargetCityId'] === 'string' && raw['mapTargetCityId'].trim()
      ? raw['mapTargetCityId'].trim()
      : '';
  const rawMapLat = typeof raw['mapTargetLat'] === 'number' ? raw['mapTargetLat'] : Number.NaN;
  const rawMapLng = typeof raw['mapTargetLng'] === 'number' ? raw['mapTargetLng'] : Number.NaN;
  const hasFranceCoords = Number.isFinite(rawMapLat) && Number.isFinite(rawMapLng);
  const isMapType =
    rawType.toLowerCase().includes('map') ||
    rawMapCountryId.length > 0 ||
    hasFranceCoords ||
    rawMapCityId.length > 0;
  const isOrderType = !isMapType && (rawType.toLowerCase().includes('order') || rawOrderItems.length >= 3);

  const isQcmType =
    !isMapType &&
    !isOrderType &&
    (rawType.includes('qcm') ||
      rawType.includes('vrai_faux') ||
      (rawChoices.length >= 2 && !rawType.includes('free')));

  const answerMode: AnswerMode = isMapType
    ? 'map'
    : isOrderType
      ? 'order'
      : isQcmType && rawChoices.length >= 2
        ? 'qcm'
        : 'free';

  const isRavus =
    raw['isRavus'] === true ||
    raw['ravusMode'] === true ||
    raw['ravus'] === true;

  const extractAuthorStr = (val: unknown): string | undefined => {
    if (typeof val === 'string') {
      const t = val.trim();
      return t ? t.slice(0, 60) : undefined;
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      const nested =
        obj['name'] ?? obj['pseudo'] ?? obj['displayName'] ?? obj['username'] ?? obj['login'];
      if (typeof nested === 'string' && nested.trim()) {
        return nested.trim().slice(0, 60);
      }
    }
    return undefined;
  };

  const author =
    extractAuthorStr(raw['author']) ??
    extractAuthorStr(raw['auteur']) ??
    extractAuthorStr(raw['submittedBy']) ??
    extractAuthorStr(raw['submitted_by']) ??
    extractAuthorStr(raw['createdBy']) ??
    extractAuthorStr(raw['created_by']) ??
    extractAuthorStr(raw['creator']) ??
    extractAuthorStr(raw['authorName']) ??
    extractAuthorStr(raw['author_name']) ??
    extractAuthorStr(raw['pseudo']) ??
    extractAuthorStr(raw['username']);

  if (answerMode === 'map') {
    if (hasFranceCoords || category === MAP_FRANCE_CATEGORY) {
      if (!hasFranceCoords) return null;
      const cityName =
        typeof raw['mapTargetCityName'] === 'string' && raw['mapTargetCityName'].trim()
          ? raw['mapTargetCityName'].trim()
          : typeof raw['correctAnswerDisplay'] === 'string' && raw['correctAnswerDisplay'].trim()
            ? raw['correctAnswerDisplay'].trim()
            : prompt;
      const rawTol =
        typeof raw['mapToleranceKm'] === 'number' && Number.isFinite(raw['mapToleranceKm']) && raw['mapToleranceKm'] > 0
          ? Math.round(raw['mapToleranceKm'])
          : undefined;
      return {
        id,
        shortId,
        theme,
        category,
        difficulty,
        prompt,
        answerMode: 'map',
        mediaType,
        mediaUrl,
        mapKind: 'france',
        mapTargetCityId: rawMapCityId || undefined,
        mapTargetCityName: cityName,
        mapTargetLat: rawMapLat,
        mapTargetLng: rawMapLng,
        mapToleranceKm: rawTol,
        correctAnswerDisplay:
          typeof raw['correctAnswerDisplay'] === 'string' && raw['correctAnswerDisplay'].trim()
            ? raw['correctAnswerDisplay'].trim()
            : cityName,
        explanation,
        explanationMediaType,
        explanationMediaUrl,
        author,
        isRavus: isRavus || undefined,
      };
    }
    if (!rawMapCountryId) return null;
    const countryName =
      typeof raw['mapTargetCountryName'] === 'string' && raw['mapTargetCountryName'].trim()
        ? raw['mapTargetCountryName'].trim()
        : typeof raw['correctAnswerDisplay'] === 'string' && raw['correctAnswerDisplay'].trim()
          ? raw['correctAnswerDisplay'].trim()
          : prompt;
    return {
      id,
      shortId,
      theme,
      category,
      difficulty,
      prompt,
      answerMode: 'map',
      mediaType,
      mediaUrl,
      mapKind: 'world',
      mapTargetCountryId: rawMapCountryId,
      mapTargetCountryName: countryName,
      correctAnswerDisplay:
        typeof raw['correctAnswerDisplay'] === 'string' && raw['correctAnswerDisplay'].trim()
          ? raw['correctAnswerDisplay'].trim()
          : countryName,
      explanation,
      explanationMediaType,
      explanationMediaUrl,
      author,
      isRavus: isRavus || undefined,
    };
  }

  if (answerMode === 'order') {
    const parsedItems: OrderMusicItem[] = [];
    for (let idx = 0; idx < rawOrderItems.length; idx++) {
      const entry = rawOrderItems[idx];
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const title = typeof obj['title'] === 'string' ? obj['title'].trim() : '';
      if (!title) continue;
      const itemId =
        typeof obj['id'] === 'string' && obj['id'].trim()
          ? obj['id'].trim()
          : `item-${idx + 1}`;
      const subtitle =
        typeof obj['subtitle'] === 'string' && obj['subtitle'].trim()
          ? obj['subtitle'].trim()
          : typeof obj['artist'] === 'string' && obj['artist'].trim()
            ? obj['artist'].trim()
            : '';
      const countryCode =
        typeof obj['countryCode'] === 'string' && obj['countryCode'].trim()
          ? obj['countryCode'].trim().toUpperCase().slice(0, 4)
          : undefined;
      const flagColors = Array.isArray(obj['flagColors'])
        ? obj['flagColors']
            .filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.trim()))
            .slice(0, 4)
        : undefined;
      const metricValue =
        typeof obj['metricValue'] === 'number' && Number.isFinite(obj['metricValue'])
          ? obj['metricValue']
          : undefined;
      const metricDisplay =
        typeof obj['metricDisplay'] === 'string' && obj['metricDisplay'].trim()
          ? obj['metricDisplay'].trim()
          : undefined;
      const itemKindRaw = obj['itemKind'];
      const itemKind: OrderItemKind | undefined =
        itemKindRaw === 'country' ||
        itemKindRaw === 'music' ||
        itemKindRaw === 'generic' ||
        itemKindRaw === 'math' ||
        itemKindRaw === 'history'
          ? itemKindRaw
          : countryCode
            ? 'country'
            : undefined;
      parsedItems.push({
        id: itemId,
        title,
        artist: subtitle,
        ...(subtitle ? { subtitle } : {}),
        ...(typeof obj['coverUrl'] === 'string' && obj['coverUrl'].trim()
          ? { coverUrl: obj['coverUrl'].trim() }
          : {}),
        ...(typeof obj['previewUrl'] === 'string' && obj['previewUrl'].trim()
          ? { previewUrl: obj['previewUrl'].trim() }
          : {}),
        ...(typeof obj['genreLabel'] === 'string' && obj['genreLabel'].trim()
          ? { genreLabel: obj['genreLabel'].trim() }
          : {}),
        ...(typeof obj['rank'] === 'number' && Number.isFinite(obj['rank'])
          ? { rank: obj['rank'] }
          : {}),
        ...(itemKind ? { itemKind } : {}),
        ...(countryCode ? { countryCode } : {}),
        ...(flagColors && flagColors.length > 0 ? { flagColors } : {}),
        ...(metricValue !== undefined ? { metricValue } : {}),
        ...(metricDisplay ? { metricDisplay } : {}),
      });
    }

    if (parsedItems.length < 3) return null;

    const itemIdSet = new Set(parsedItems.map((i) => i.id));
    const rawCorrectOrder = Array.isArray(raw['correctOrderIds'])
      ? raw['correctOrderIds'].filter(
          (id): id is string => typeof id === 'string' && itemIdSet.has(id.trim()),
        )
      : [];
    const correctOrderIds =
      rawCorrectOrder.length === parsedItems.length && new Set(rawCorrectOrder).size === parsedItems.length
        ? rawCorrectOrder
        : parsedItems.map((i) => i.id);

    const itemById = new Map(parsedItems.map((i) => [i.id, i]));
    const displayTitles = correctOrderIds
      .map((cid) => itemById.get(cid)?.title)
      .filter((t): t is string => Boolean(t));

    const orderGenreLabel =
      typeof raw['orderGenreLabel'] === 'string' && raw['orderGenreLabel'].trim()
        ? raw['orderGenreLabel'].trim()
        : undefined;

    return {
      id,
      shortId,
      theme,
      category,
      difficulty,
      prompt,
      answerMode: 'order',
      mediaType,
      mediaUrl,
      orderItems: parsedItems,
      correctOrderIds,
      orderGenreLabel,
      correctAnswerDisplay:
        typeof raw['correctAnswerDisplay'] === 'string' && raw['correctAnswerDisplay'].trim()
          ? raw['correctAnswerDisplay'].trim()
          : displayTitles.join(' › '),
      explanation,
      explanationMediaType,
      explanationMediaUrl,
      author,
      isRavus: isRavus || undefined,
    };
  }

  if (answerMode === 'qcm') {
    const rawIdx = typeof raw['correctIndex'] === 'number' ? raw['correctIndex'] : 0;
    const correctIndex = Math.max(0, Math.min(rawChoices.length - 1, Math.trunc(rawIdx)));
    return {
      id,
      shortId,
      theme,
      category,
      difficulty,
      prompt,
      answerMode: 'qcm',
      mediaType,
      mediaUrl,
      options: rawChoices,
      correctIndex,
      correctAnswerDisplay: rawChoices[correctIndex] ?? '',
      explanation,
      explanationMediaType,
      explanationMediaUrl,
      author,
      isRavus: isRavus || undefined,
    };
  }

  const accepted = Array.isArray(raw['acceptedAnswers'])
    ? raw['acceptedAnswers']
        .map((a) => (typeof a === 'string' ? a.trim() : String(a ?? '').trim()))
        .filter(Boolean)
    : [];

  const fallbackDisplay =
    typeof raw['correctAnswerDisplay'] === 'string' && raw['correctAnswerDisplay'].trim()
      ? raw['correctAnswerDisplay'].trim()
      : accepted[0] ?? '';

  if (fallbackDisplay && !accepted.includes(fallbackDisplay)) {
    accepted.unshift(fallbackDisplay);
  }
  if (accepted.length === 0) return null;

  const disableTypoTolerance =
    raw['disableTypoTolerance'] === true ||
    raw['strict'] === true ||
    raw['strictMatch'] === true ||
    raw['exactOnly'] === true ||
    raw['exactMatch'] === true ||
    raw['noTypos'] === true ||
    raw['noTypo'] === true ||
    raw['typoTolerance'] === false ||
    raw['allowTypos'] === false ||
    raw['tolerance'] === 'strict';

  const shapeCountryId =
    typeof raw['shapeCountryId'] === 'string' && raw['shapeCountryId'].trim()
      ? raw['shapeCountryId'].trim()
      : undefined;

  const rawFutPlayerId = raw['futPlayerId'];
  const futPlayerId =
    typeof rawFutPlayerId === 'number' && Number.isInteger(rawFutPlayerId) && rawFutPlayerId > 0
      ? rawFutPlayerId
      : undefined;

  const futPlayer = category === FUT_CARD_CATEGORY && futPlayerId ? getFutPlayerById(futPlayerId) : undefined;
  if (category === FUT_CARD_CATEGORY && futPlayerId && !futPlayer) {
    return null;
  }
  const mergedAccepted = futPlayer ? buildFutAcceptedAnswers(futPlayer, accepted) : accepted;
  const resolvedDisplay = futPlayer ? futPlayer.name : (fallbackDisplay || accepted[0]);

  const guessScoreId =
    typeof raw['guessScoreId'] === 'string' && raw['guessScoreId'].trim()
      ? raw['guessScoreId'].trim()
      : undefined;

  return {
    id,
    shortId,
    theme,
    category,
    difficulty,
    prompt,
    answerMode: 'free',
    mediaType,
    mediaUrl,
    acceptedAnswers: mergedAccepted,
    correctAnswerDisplay: resolvedDisplay,
    shapeCountryId,
    futPlayerId,
    guessScoreId,
    disableTypoTolerance: disableTypoTolerance || undefined,
    explanation,
    explanationMediaType,
    explanationMediaUrl,
    author,
    isRavus: isRavus || undefined,
  };
}

export async function loadQuestionsFromPostgres(): Promise<{
  questions: QuizQuestion[];
  status: PostgresLoadStatus;
}> {
  const connectionString =
    process.env['DATABASE_URL']?.trim() ||
    process.env['SOURCE_DATABASE_URL']?.trim();

  if (!connectionString) {
    return {
      questions: [],
      status: {
        configured: false,
        connected: false,
        tableName: null,
        loadedCount: 0,
        error: null,
      },
    };
  }

  const useSsl =
    !/localhost|127\.0\.0\.1/i.test(connectionString) &&
    !/sslmode=disable/i.test(connectionString);

  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 10000,
  });
  pool.on('error', (err) => {
    console.warn('[postgres-questions] idle pool error:', err.message);
  });

  try {
    const categoryLabelsById = new Map<string, string>();
    const questions: QuizQuestion[] = [];
    const seenPrompts = new Set<string>();

    // 1. Primary source: public.quiz_content
    const qcRes = await pool.query<{ content: Record<string, unknown> }>(
      `SELECT content FROM public.quiz_content ORDER BY id ASC LIMIT 1`,
    );
    const content = qcRes.rows[0]?.content;
    if (content && typeof content === 'object') {
      if (Array.isArray(content['categories'])) {
        for (const catObj of content['categories']) {
          if (catObj && typeof catObj === 'object') {
            const c = catObj as Record<string, unknown>;
            if (typeof c['id'] === 'string' && typeof c['label'] === 'string') {
              categoryLabelsById.set(c['id'], c['label']);
            }
          }
        }
      }

      const rawQuestions = Array.isArray(content['questions']) ? content['questions'] : [];
      for (let i = 0; i < rawQuestions.length; i++) {
        const item = rawQuestions[i];
        if (!item || typeof item !== 'object') continue;
        const mapped = mapQuizContentItem(
          item as Record<string, unknown>,
          `pg-qc-${i + 1}`,
          categoryLabelsById,
        );
        if (!mapped) continue;
        seenPrompts.add(mapped.prompt.toLowerCase());
        questions.push(mapped);
      }
    }

    // 2. Also include any approved community submissions not already present in quiz_content
    try {
      const subRes = await pool.query<Record<string, unknown>>(
        `SELECT *
         FROM public.question_submissions
         WHERE status = 'approved'
         ORDER BY id ASC`,
      );
      for (const row of subRes.rows) {
        const rawPayload = row['payload'];
        if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) continue;
        const payloadRecord = rawPayload as Record<string, unknown>;
        const rowCategory =
          typeof row['category_label'] === 'string' ? row['category_label'] : undefined;
        const rowAuthor =
          row['author'] ??
          row['auteur'] ??
          row['submitted_by'] ??
          row['submittedBy'] ??
          row['created_by'] ??
          row['createdBy'] ??
          row['creator'] ??
          row['author_name'] ??
          row['authorName'] ??
          row['pseudo'] ??
          row['username'];
        const payloadObj: Record<string, unknown> = {
          ...payloadRecord,
          category: payloadRecord['category'] ?? rowCategory ?? 'general',
          author:
            payloadRecord['author'] ??
            payloadRecord['auteur'] ??
            payloadRecord['submittedBy'] ??
            payloadRecord['submitted_by'] ??
            payloadRecord['createdBy'] ??
            payloadRecord['created_by'] ??
            payloadRecord['pseudo'] ??
            rowAuthor,
        };
        const rowId = typeof row['id'] === 'number' || typeof row['id'] === 'string' ? row['id'] : 'x';
        const mapped = mapQuizContentItem(
          payloadObj,
          `pg-sub-${rowId}`,
          categoryLabelsById,
        );
        if (!mapped) continue;
        const key = mapped.prompt.toLowerCase();
        if (seenPrompts.has(key)) continue;
        seenPrompts.add(key);
        questions.push(mapped);
      }
    } catch {
      // ignore if question_submissions doesn't exist
    }

    return {
      questions,
      status: {
        configured: true,
        connected: true,
        tableName: 'public.quiz_content',
        loadedCount: questions.length,
        error: questions.length === 0 ? 'Aucune question valide trouvée.' : null,
      },
    };
  } catch (err) {
    return {
      questions: [],
      status: {
        configured: true,
        connected: false,
        tableName: null,
        loadedCount: 0,
        error: err instanceof Error ? err.message : 'Erreur de connexion PostgreSQL',
      },
    };
  } finally {
    await pool.end().catch(() => undefined);
  }
}
