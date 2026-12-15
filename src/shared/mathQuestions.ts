import { MATH_CATEGORY } from './types.ts';
import type { OrderMusicItem, QuestionDifficulty, QuizQuestion } from './types.ts';

interface MathItemSeed {
  expression: string;
  value: number;
  display?: string;
}

interface MathQuestionSeed {
  id: string;
  difficulty: QuestionDifficulty;
  subLabel: string;
  prompt?: string;
  items: [MathItemSeed, MathItemSeed, MathItemSeed, MathItemSeed];
  explanation: string;
}

function formatNumberFr(val: number): string {
  if (Number.isInteger(val)) {
    return val < 0 ? `−${Math.abs(val)}` : String(val);
  }
  const str = String(val).replace('.', ',');
  return val < 0 ? `−${str.slice(1)}` : str;
}

function buildMathOrderItems(
  items: [MathItemSeed, MathItemSeed, MathItemSeed, MathItemSeed],
): OrderMusicItem[] {
  const indexed = items.map((entry, idx) => ({
    ...entry,
    origIdx: idx + 1,
  }));
  const sorted = [...indexed].sort((a, b) => a.value - b.value);

  for (let i = 1; i < sorted.length; i++) {
    if (Math.abs(sorted[i].value - sorted[i - 1].value) < 1e-9) {
      throw new Error(
        `Duplicate math result value (${sorted[i].value}) in seed: ${sorted[i - 1].expression} and ${sorted[i].expression}`,
      );
    }
  }

  return sorted.map((entry, idx) => ({
    id: `math-item-${entry.origIdx}`,
    title: entry.expression,
    artist: '',
    rank: idx + 1,
    itemKind: 'math',
    metricValue: entry.value,
    metricDisplay: entry.display ?? `= ${formatNumberFr(entry.value)}`,
  }));
}

const MATH_SEEDS: MathQuestionSeed[] = [
  // ===================== FACILE (12) =====================
  {
    id: 'math-facile-add-1',
    difficulty: 'facile',
    subLabel: 'Additions simples',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '14 + 9', value: 23 },
      { expression: '18 + 15', value: 33 },
      { expression: '7 + 19', value: 26 },
      { expression: '25 + 17', value: 42 },
    ],
    explanation: '14 + 9 = 23 < 7 + 19 = 26 < 18 + 15 = 33 < 25 + 17 = 42.',
  },
  {
    id: 'math-facile-sub-1',
    difficulty: 'facile',
    subLabel: 'Soustractions simples',
    prompt: 'Range ces soustractions du plus petit au plus grand résultat',
    items: [
      { expression: '40 − 13', value: 27 },
      { expression: '32 − 18', value: 14 },
      { expression: '51 − 19', value: 32 },
      { expression: '29 − 8', value: 21 },
    ],
    explanation: '32 − 18 = 14 < 29 − 8 = 21 < 40 − 13 = 27 < 51 − 19 = 32.',
  },
  {
    id: 'math-facile-mul-1',
    difficulty: 'facile',
    subLabel: 'Tables de multiplication',
    prompt: 'Classe ces multiplications du plus petit résultat au plus grand',
    items: [
      { expression: '6 × 7', value: 42 },
      { expression: '8 × 4', value: 32 },
      { expression: '9 × 6', value: 54 },
      { expression: '7 × 4', value: 28 },
    ],
    explanation: '7 × 4 = 28 < 8 × 4 = 32 < 6 × 7 = 42 < 9 × 6 = 54.',
  },
  {
    id: 'math-facile-div-1',
    difficulty: 'facile',
    subLabel: 'Divisions simples',
    prompt: 'Trie ces divisions du résultat le plus petit au plus grand',
    items: [
      { expression: '36 ÷ 6', value: 6 },
      { expression: '45 ÷ 5', value: 9 },
      { expression: '56 ÷ 7', value: 8 },
      { expression: '48 ÷ 4', value: 12 },
    ],
    explanation: '36 ÷ 6 = 6 < 56 ÷ 7 = 8 < 45 ÷ 5 = 9 < 48 ÷ 4 = 12.',
  },
  {
    id: 'math-facile-mix-1',
    difficulty: 'facile',
    subLabel: 'Quatre opérations',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '5 × 4', value: 20 },
      { expression: '12 + 13', value: 25 },
      { expression: '30 − 14', value: 16 },
      { expression: '44 ÷ 2', value: 22 },
    ],
    explanation: '30 − 14 = 16 < 5 × 4 = 20 < 44 ÷ 2 = 22 < 12 + 13 = 25.',
  },
  {
    id: 'math-facile-prio-1',
    difficulty: 'facile',
    subLabel: 'Priorités simples',
    prompt: 'Range ces opérations du plus petit au plus grand résultat',
    items: [
      { expression: '2 + 3 × 4', value: 14 },
      { expression: '10 − 2 × 3', value: 4 },
      { expression: '5 × 2 + 8', value: 18 },
      { expression: '20 ÷ 2 − 1', value: 9 },
    ],
    explanation: 'La multiplication et la division passent avant : 4 < 9 < 14 < 18.',
  },
  {
    id: 'math-facile-100',
    difficulty: 'facile',
    subLabel: 'Autour de 100',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '150 − 65', value: 85 },
      { expression: '3 × 25', value: 75 },
      { expression: '180 ÷ 2', value: 90 },
      { expression: '45 + 55', value: 100 },
    ],
    explanation: '3 × 25 = 75 < 150 − 65 = 85 < 180 ÷ 2 = 90 < 45 + 55 = 100.',
  },
  {
    id: 'math-facile-mult-5-11',
    difficulty: 'facile',
    subLabel: 'Calcul mental rapide',
    prompt: 'Trie ces multiplications du résultat le plus petit au plus grand',
    items: [
      { expression: '7 × 5', value: 35 },
      { expression: '4 × 11', value: 44 },
      { expression: '9 × 3', value: 27 },
      { expression: '6 × 8', value: 48 },
    ],
    explanation: '9 × 3 = 27 < 7 × 5 = 35 < 4 × 11 = 44 < 6 × 8 = 48.',
  },
  {
    id: 'math-facile-big-99',
    difficulty: 'facile',
    subLabel: 'Grands classiques',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '9 × 9', value: 81 },
      { expression: '100 − 24', value: 76 },
      { expression: '38 + 34', value: 72 },
      { expression: '160 ÷ 2', value: 80 },
    ],
    explanation: '38 + 34 = 72 < 100 − 24 = 76 < 160 ÷ 2 = 80 < 9 × 9 = 81.',
  },
  {
    id: 'math-facile-parenth-1',
    difficulty: 'facile',
    subLabel: 'Parenthèses simples',
    prompt: 'Range ces calculs du plus petit au plus grand résultat',
    items: [
      { expression: '(4 + 5) × 2', value: 18 },
      { expression: '(15 − 7) × 3', value: 24 },
      { expression: '(6 + 2) × 4', value: 32 },
      { expression: '(10 + 3) × 1', value: 13 },
    ],
    explanation: '13 < 18 < 24 < 32 : on calcule d’abord l’intérieur des parenthèses.',
  },
  {
    id: 'math-facile-pct-1',
    difficulty: 'facile',
    subLabel: 'Pourcentages faciles',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '50 % de 40', value: 20 },
      { expression: '10 % de 150', value: 15 },
      { expression: '25 % de 100', value: 25 },
      { expression: '50 % de 36', value: 18 },
    ],
    explanation: '10 % de 150 = 15 < 50 % de 36 = 18 < 50 % de 40 = 20 < 25 % de 100 = 25.',
  },
  {
    id: 'math-facile-doubles',
    difficulty: 'facile',
    subLabel: 'Doubles et moitiés',
    prompt: 'Trie ces calculs du résultat le plus petit au plus grand',
    items: [
      { expression: '2 × 14', value: 28 },
      { expression: '50 ÷ 2', value: 25 },
      { expression: '3 × 7', value: 21 },
      { expression: '80 ÷ 4', value: 20 },
    ],
    explanation: '80 ÷ 4 = 20 < 3 × 7 = 21 < 50 ÷ 2 = 25 < 2 × 14 = 28.',
  },

  // ===================== MOYEN (12) =====================
  {
    id: 'math-moyen-squares-1',
    difficulty: 'moyen',
    subLabel: 'Carrés et opérations',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '4² + 3', value: 19 },
      { expression: '5² − 8', value: 17 },
      { expression: '3² × 3', value: 27 },
      { expression: '6² ÷ 2', value: 18 },
    ],
    explanation: '5² − 8 = 17 < 6² ÷ 2 = 18 < 4² + 3 = 19 < 3² × 3 = 27.',
  },
  {
    id: 'math-moyen-roots-1',
    difficulty: 'moyen',
    subLabel: 'Racines carrées',
    prompt: 'Range ces expressions du plus petit au plus grand résultat',
    items: [
      { expression: '√81 + 4', value: 13 },
      { expression: '√144 − 5', value: 7 },
      { expression: '√49 × 2', value: 14 },
      { expression: '√100 + 6', value: 16 },
    ],
    explanation: '√144 − 5 = 7 < √81 + 4 = 13 < √49 × 2 = 14 < √100 + 6 = 16.',
  },
  {
    id: 'math-moyen-prio-2',
    difficulty: 'moyen',
    subLabel: 'Priorités et parenthèses',
    prompt: 'Trie ces calculs du résultat le plus petit au plus grand',
    items: [
      { expression: '3 + 4 × 5', value: 23 },
      { expression: '(3 + 4) × 5', value: 35 },
      { expression: '30 − 3 × 6', value: 12 },
      { expression: '(30 − 12) ÷ 2', value: 9 },
    ],
    explanation: '(30 − 12) ÷ 2 = 9 < 30 − 3 × 6 = 12 < 3 + 4 × 5 = 23 < (3 + 4) × 5 = 35.',
  },
  {
    id: 'math-moyen-negatifs-1',
    difficulty: 'moyen',
    subLabel: 'Nombres relatifs',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '−4 × 3', value: -12 },
      { expression: '−15 + 9', value: -6 },
      { expression: '6 − 14', value: -8 },
      { expression: '−2 × (−5)', value: 10 },
    ],
    explanation: 'Attention aux signes : −12 < −8 < −6 < 10.',
  },
  {
    id: 'math-moyen-decimaux-1',
    difficulty: 'moyen',
    subLabel: 'Calculs décimaux',
    prompt: 'Range ces calculs décimaux du plus petit au plus grand résultat',
    items: [
      { expression: '3,5 × 4', value: 14 },
      { expression: '25 ÷ 2', value: 12.5 },
      { expression: '4,2 × 3', value: 12.6 },
      { expression: '18 − 4,8', value: 13.2 },
    ],
    explanation: '25 ÷ 2 = 12,5 < 4,2 × 3 = 12,6 < 18 − 4,8 = 13,2 < 3,5 × 4 = 14.',
  },
  {
    id: 'math-moyen-fractions-1',
    difficulty: 'moyen',
    subLabel: 'Fractions de quantités',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '3/4 de 24', value: 18 },
      { expression: '2/3 de 30', value: 20 },
      { expression: '1/5 de 85', value: 17 },
      { expression: '3/5 de 25', value: 15 },
    ],
    explanation: '3/5 de 25 = 15 < 1/5 de 85 = 17 < 3/4 de 24 = 18 < 2/3 de 30 = 20.',
  },
  {
    id: 'math-moyen-pct-2',
    difficulty: 'moyen',
    subLabel: 'Pourcentages variés',
    prompt: 'Trie ces pourcentages du résultat le plus petit au plus grand',
    items: [
      { expression: '20 % de 80', value: 16 },
      { expression: '15 % de 100', value: 15 },
      { expression: '25 % de 72', value: 18 },
      { expression: '40 % de 55', value: 22 },
    ],
    explanation: '15 % de 100 = 15 < 20 % de 80 = 16 < 25 % de 72 = 18 < 40 % de 55 = 22.',
  },
  {
    id: 'math-moyen-powers-1',
    difficulty: 'moyen',
    subLabel: 'Puissances',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '2⁴', value: 16 },
      { expression: '3³', value: 27 },
      { expression: '2⁵ − 10', value: 22 },
      { expression: '5² + 4', value: 29 },
    ],
    explanation: '2⁴ = 16 < 2⁵ − 10 = 22 < 3³ = 27 < 5² + 4 = 29.',
  },
  {
    id: 'math-moyen-traps-1',
    difficulty: 'moyen',
    subLabel: 'Calculs pièges',
    prompt: 'Range ces expressions du plus petit au plus grand résultat',
    items: [
      { expression: '8 + 8 ÷ 2', value: 12 },
      { expression: '(8 + 8) ÷ 2', value: 8 },
      { expression: '6 × 3 − 4', value: 14 },
      { expression: '100 ÷ (5 × 2)', value: 10 },
    ],
    explanation: '(8 + 8) ÷ 2 = 8 < 100 ÷ (5 × 2) = 10 < 8 + 8 ÷ 2 = 12 < 6 × 3 − 4 = 14.',
  },
  {
    id: 'math-moyen-roots-powers',
    difficulty: 'moyen',
    subLabel: 'Puissances et racines',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '2³ + √16', value: 12 },
      { expression: '3² + √25', value: 14 },
      { expression: '4² − √9', value: 13 },
      { expression: '5² − √100', value: 15 },
    ],
    explanation: '2³ + √16 = 12 < 4² − √9 = 13 < 3² + √25 = 14 < 5² − √100 = 15.',
  },
  {
    id: 'math-moyen-3terms-1',
    difficulty: 'moyen',
    subLabel: 'Multiplications et retraits',
    prompt: 'Trie ces opérations du résultat le plus petit au plus grand',
    items: [
      { expression: '7 × 8 − 12', value: 44 },
      { expression: '9 × 6 − 7', value: 47 },
      { expression: '5 × 12 − 11', value: 49 },
      { expression: '8 × 7 − 15', value: 41 },
    ],
    explanation: '8 × 7 − 15 = 41 < 7 × 8 − 12 = 44 < 9 × 6 − 7 = 47 < 5 × 12 − 11 = 49.',
  },
  {
    id: 'math-moyen-remises',
    difficulty: 'moyen',
    subLabel: 'Variations en %',
    prompt: 'Classe ces calculs du plus petit résultat au plus grand',
    items: [
      { expression: '120 − 25 % de 120', value: 90 },
      { expression: '50 + 50 % de 50', value: 75 },
      { expression: '80 + 10 % de 80', value: 88 },
      { expression: '200 ÷ 2 − 15', value: 85 },
    ],
    explanation: '50 + 25 = 75 < 100 − 15 = 85 < 80 + 8 = 88 < 120 − 30 = 90.',
  },
];

export const MATH_QUESTIONS: QuizQuestion[] = MATH_SEEDS.map((seed) => {
  const orderedItems = buildMathOrderItems(seed.items);
  const correctOrderIds = orderedItems.map((i) => i.id);
  return {
    id: seed.id,
    theme: 'Culture',
    category: MATH_CATEGORY,
    difficulty: seed.difficulty,
    prompt: seed.prompt ?? 'Classe ces calculs du plus petit résultat au plus grand',
    answerMode: 'order',
    mediaType: 'none',
    orderItems: orderedItems,
    correctOrderIds,
    orderGenreLabel: seed.subLabel,
    correctAnswerDisplay: orderedItems
      .map((i) => `${i.title} (${i.metricDisplay?.replace(/^=\s*/, '') ?? ''})`)
      .join(' < '),
    explanation: seed.explanation,
  };
});
