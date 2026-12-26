import { FUT_CARD_BY_ID, FUT_CARD_PLAYERS } from './futCardData.ts';
import type { FutCardPlayer } from './futCardData.ts';
import {
  FUT_CARD_CATEGORY,
  FUT_CLUB_PENALTY,
  FUT_HINT_PENALTY_PER_REVEAL,
  FUT_MIN_CORRECT_BASE_POINTS,
  FUT_REVEAL_KEYS,
  isFutCardQuestion,
} from './types.ts';
import type {
  FutCardClues,
  FutCardReveal,
  FutRevealKey,
  QuestionDifficulty,
  QuizQuestion,
} from './types.ts';

export { isFutCardQuestion };

const FUT_REVEAL_KEY_SET = new Set<string>(FUT_REVEAL_KEYS);

const SURNAME_PARTICLES = new Set([
  'van',
  'de',
  'da',
  'dos',
  'del',
  'di',
  'du',
  'la',
  'le',
  'von',
  'ter',
  'el',
  'al',
]);

const SKIPPED_SURNAME_SUFFIXES = new Set([
  'jr',
  'sr',
  'ii',
  'iii',
  'iv',
  'junior',
  'min',
  'in',
  'jae',
]);

function normalizeAliasKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–—−]/g, ' ')
    .replace(/['’‘`´.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds the accepted answers for a FUT card player, always including their display surname
 * (and compound surname like "van de Ven" or "De Bruyne") so typing what is printed on the card
 * (e.g. "Thuram" for Marcus Thuram, "Martínez" for Lautaro Martínez) is always validated.
 */
export function buildFutAcceptedAnswers(
  player: FutCardPlayer,
  extraAliases?: readonly string[],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = normalizeAliasKey(trimmed);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  pushUnique(player.name);
  for (const alias of player.aliases) {
    pushUnique(alias);
  }
  if (extraAliases) {
    for (const alias of extraAliases) {
      pushUnique(alias);
    }
  }

  const parts = player.name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const lastKey = normalizeAliasKey(last);

    if (lastKey && !SKIPPED_SURNAME_SUFFIXES.has(lastKey) && !SURNAME_PARTICLES.has(lastKey)) {
      let startIdx = parts.length - 1;
      while (startIdx > 0 && SURNAME_PARTICLES.has(normalizeAliasKey(parts[startIdx - 1]))) {
        startIdx -= 1;
      }
      if (startIdx < parts.length - 1) {
        // Compound surname (e.g. "van de Ven", "De Bruyne", "Di María", "Le Fée")
        pushUnique(parts.slice(startIdx).join(' '));
      }
      // Single surname word when unambiguous in length (avoids 3-letter particles like "Ven"/"Gea"/"Fée")
      if (lastKey.length >= 4 || startIdx === parts.length - 1) {
        pushUnique(last);
      }
    }
  }

  return result;
}

export function isValidFutRevealKey(value: unknown): value is FutRevealKey {
  return typeof value === 'string' && FUT_REVEAL_KEY_SET.has(value);
}

export function getFutCardDifficulty(ovr: number): QuestionDifficulty {
  if (ovr >= 87) return 'facile';
  if (ovr >= 83) return 'moyen';
  return 'difficile';
}

export function getFutHintPenalty(key: FutRevealKey): number {
  return key === 'club' ? FUT_CLUB_PENALTY : FUT_HINT_PENALTY_PER_REVEAL;
}

export function computeFutTotalPenalty(keys: readonly FutRevealKey[]): number {
  let total = 0;
  const seen = new Set<FutRevealKey>();
  for (const key of keys) {
    if (seen.has(key)) continue;
    seen.add(key);
    total += getFutHintPenalty(key);
  }
  return total;
}

export function getFutHintValue(player: FutCardPlayer, key: FutRevealKey): string | number {
  switch (key) {
    case 'pos':
      return player.pos;
    case 'league':
      return player.league;
    case 'club':
      return player.club;
    case 's0':
      return player.stats[0];
    case 's1':
      return player.stats[1];
    case 's2':
      return player.stats[2];
    case 's3':
      return player.stats[3];
    case 's4':
      return player.stats[4];
    case 's5':
      return player.stats[5];
  }
}

export function computeFutBasePointsAfterPenalty(
  basePoints: number,
  totalPenalty: number,
): number {
  return Math.max(FUT_MIN_CORRECT_BASE_POINTS, basePoints - Math.max(0, totalPenalty));
}

export function buildFutCardClues(
  player: FutCardPlayer,
  basePoints: number,
  maxSpeedBonus: number,
): FutCardClues {
  return {
    ovr: player.ovr,
    isGk: player.isGk,
    isWomen: player.isWomen,
    nation: player.nation,
    nationFlagUrl: player.nationFlagUrl,
    basePoints,
    maxSpeedBonus,
  };
}

export function buildFutCardReveal(player: FutCardPlayer): FutCardReveal {
  return {
    ovr: player.ovr,
    pos: player.pos,
    isGk: player.isGk,
    isWomen: player.isWomen,
    stats: player.stats,
    nation: player.nation,
    nationFlagUrl: player.nationFlagUrl,
    league: player.league,
    name: player.name,
    club: player.club,
    clubLogoUrl: player.clubLogoUrl,
    avatarUrl: player.avatarUrl,
  };
}

export function getFutCardCluesById(
  futPlayerId: number | undefined,
  basePoints: number,
  maxSpeedBonus: number,
): FutCardClues | undefined {
  if (!futPlayerId) return undefined;
  const player = FUT_CARD_BY_ID.get(futPlayerId);
  return player ? buildFutCardClues(player, basePoints, maxSpeedBonus) : undefined;
}

export function getFutCardRevealById(futPlayerId: number | undefined): FutCardReveal | undefined {
  if (!futPlayerId) return undefined;
  const player = FUT_CARD_BY_ID.get(futPlayerId);
  return player ? buildFutCardReveal(player) : undefined;
}

export function getFutPlayerById(futPlayerId: number | undefined): FutCardPlayer | undefined {
  if (!futPlayerId) return undefined;
  return FUT_CARD_BY_ID.get(futPlayerId);
}

export const FUT_CARD_QUESTIONS: QuizQuestion[] = FUT_CARD_PLAYERS.map((player) => {
  const difficulty = getFutCardDifficulty(player.ovr);
  return {
    id: `fut27-${player.id}`,
    theme: 'Sport',
    category: FUT_CARD_CATEGORY,
    difficulty,
    prompt: 'Quel joueur se cache derrière cette carte FUT (FC 27) ?',
    answerMode: 'free',
    mediaType: 'none',
    acceptedAnswers: buildFutAcceptedAnswers(player),
    correctAnswerDisplay: player.name,
    futPlayerId: player.id,
    explanation: `${player.name} (${player.ovr} · ${player.pos}) — ${player.club} · ${player.league} · ${player.nation}.`,
  };
});
