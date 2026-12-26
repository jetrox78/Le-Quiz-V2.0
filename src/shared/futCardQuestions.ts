import { FUT_CARD_BY_ID, FUT_CARD_PLAYERS } from './futCardData.ts';
import type { FutCardPlayer } from './futCardData.ts';
import {
  FUT_CARD_CATEGORY,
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

export function isValidFutRevealKey(value: unknown): value is FutRevealKey {
  return typeof value === 'string' && FUT_REVEAL_KEY_SET.has(value);
}

export function getFutCardDifficulty(ovr: number): QuestionDifficulty {
  if (ovr >= 87) return 'facile';
  if (ovr >= 83) return 'moyen';
  return 'difficile';
}

export function getFutHintValue(player: FutCardPlayer, key: FutRevealKey): string | number {
  switch (key) {
    case 'pos':
      return player.pos;
    case 'league':
      return player.league;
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
  revealedCount: number,
): number {
  return Math.max(
    FUT_MIN_CORRECT_BASE_POINTS,
    basePoints - revealedCount * FUT_HINT_PENALTY_PER_REVEAL,
  );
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
  const categoryLabel = player.isWomen ? 'Football féminin' : 'Football masculin';
  return {
    id: `fut27-${player.id}`,
    theme: 'Sport',
    category: FUT_CARD_CATEGORY,
    difficulty,
    prompt: 'Quel joueur se cache derrière cette carte FUT (FC 27) ?',
    answerMode: 'free',
    mediaType: 'none',
    acceptedAnswers: player.aliases,
    correctAnswerDisplay: player.name,
    futPlayerId: player.id,
    explanation: `${player.name} (${player.ovr} · ${player.pos}) — ${player.club} · ${player.league} · ${player.nation} (${categoryLabel}).`,
  };
});
