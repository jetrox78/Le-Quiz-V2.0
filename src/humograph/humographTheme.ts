export interface MoodTier {
  id: string;
  min: number;
  name: string;
  shortName: string;
  color: string;
  softBg: string;
}

export const TIERS: MoodTier[] = [
  { id: 'perfect', min: 9.5, name: 'Journée parfaite', shortName: 'Parfaite', color: '#3898F6', softBg: 'rgba(56, 152, 246, 0.16)' },
  { id: 'excellent', min: 8.5, name: 'Excellente', shortName: 'Excellente', color: '#18A957', softBg: 'rgba(24, 169, 87, 0.16)' },
  { id: 'very_good', min: 7.0, name: 'Très bonne', shortName: 'Très bonne', color: '#27BD6E', softBg: 'rgba(39, 189, 110, 0.16)' },
  { id: 'good', min: 5.5, name: 'Correcte', shortName: 'Correcte', color: '#E8B639', softBg: 'rgba(232, 182, 57, 0.16)' },
  { id: 'average', min: 4.0, name: 'Moyenne', shortName: 'Moyenne', color: '#E58A34', softBg: 'rgba(229, 138, 52, 0.16)' },
  { id: 'hard', min: 2.0, name: 'Difficile', shortName: 'Difficile', color: '#E34E4E', softBg: 'rgba(227, 78, 78, 0.16)' },
  { id: 'terrible', min: 0.0, name: 'Terrible', shortName: 'Terrible', color: '#9D62E6', softBg: 'rgba(157, 98, 230, 0.16)' },
];

export const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

export const MONTHS_FULL = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
export const WEEKDAYS_FULL = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export function tierFor(score: number): MoodTier {
  return TIERS.find((t) => score >= t.min) ?? TIERS[TIERS.length - 1];
}

export function dayKey(monthIndex: number, day: number): string {
  return `${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isoDay(year: number, monthIndex: number, day: number): string {
  return `${year}-${dayKey(monthIndex, day)}`;
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getMonthLengths(year: number): number[] {
  return Array.from({ length: 12 }, (_, m) => daysInMonth(year, m));
}

export function formatShortDate(key: string): string {
  const [mm, dd] = key.split('-');
  return `${Number(dd)} ${MONTHS[Number(mm) - 1] ?? ''}`;
}

export function formatRelativeDate(isoDate: string, today: Date): string {
  const date = new Date(`${isoDate}T00:00:00`);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.round((startOfToday.getTime() - date.getTime()) / 86_400_000);

  if (diffDays <= 0) return "aujourd'hui";
  if (diffDays === 1) return 'hier';
  if (diffDays < 7) return `il y a ${diffDays} jours`;

  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === today.getFullYear() ? label : `${label} ${date.getFullYear()}`;
}

export function formatHistoryTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export interface ChartEntryLike {
  score: number;
  note?: string;
}

export interface YearPoint {
  key: string;
  monthIndex: number;
  day: number;
  dayOfYear: number;
  weekday: number; // 0 = Lun ... 6 = Dim
  score: number;
  note: string;
}

export function buildYearPoints(
  year: number,
  entries: Record<string, ChartEntryLike>,
  monthLengths: number[],
): YearPoint[] {
  const monthStarts: number[] = [];
  let cumulative = 0;
  for (const len of monthLengths) {
    monthStarts.push(cumulative);
    cumulative += len;
  }

  const points: YearPoint[] = [];
  for (const [key, entry] of Object.entries(entries)) {
    const [mm, dd] = key.split('-').map(Number);
    const monthIndex = mm - 1;
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) continue;
    if (!Number.isInteger(dd) || dd < 1 || dd > monthLengths[monthIndex]) continue;
    const jsDay = new Date(year, monthIndex, dd).getDay(); // 0=Sun..6=Sat
    const weekday = (jsDay + 6) % 7; // 0=Mon..6=Sun

    points.push({
      key,
      monthIndex,
      day: dd,
      dayOfYear: monthStarts[monthIndex] + dd,
      weekday,
      score: entry.score,
      note: entry.note ?? '',
    });
  }

  return points.sort((a, b) => a.dayOfYear - b.dayOfYear);
}

/**
 * Rolling calendar-window moving average (e.g. 7-day or 14-day window centered/trailing).
 * Uses a centered window when possible for a cleaner trend shape without lag.
 */
export function computeMovingAverage(
  points: YearPoint[],
  windowDays: number,
): Array<{ dayOfYear: number; value: number; key: string }> {
  if (points.length === 0) return [];
  const half = Math.floor(windowDays / 2);
  return points.map((p) => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < points.length; i++) {
      const other = points[i];
      if (Math.abs(other.dayOfYear - p.dayOfYear) <= half) {
        sum += other.score;
        count += 1;
      }
    }
    return {
      dayOfYear: p.dayOfYear,
      value: count > 0 ? sum / count : p.score,
      key: p.key,
    };
  });
}

export interface LinearTrendResult {
  slopePerDay: number;
  intercept: number;
  startX: number;
  endX: number;
  startY: number;
  endY: number;
  deltaTotal: number;
  deltaPerMonth: number;
}

/**
 * Ordinary Least Squares linear regression across visible points.
 */
export function computeLinearTrend(points: YearPoint[]): LinearTrendResult | null {
  if (points.length < 2) return null;
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    sumX += p.dayOfYear;
    sumY += p.score;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (const p of points) {
    const dx = p.dayOfYear - meanX;
    num += dx * (p.score - meanY);
    den += dx * dx;
  }
  if (den === 0) return null;

  const slopePerDay = num / den;
  const intercept = meanY - slopePerDay * meanX;
  const startX = points[0].dayOfYear;
  const endX = points[points.length - 1].dayOfYear;
  const clampScore = (v: number) => Math.max(0, Math.min(10, v));
  const startY = clampScore(slopePerDay * startX + intercept);
  const endY = clampScore(slopePerDay * endX + intercept);

  return {
    slopePerDay,
    intercept,
    startX,
    endX,
    startY,
    endY,
    deltaTotal: endY - startY,
    deltaPerMonth: slopePerDay * 30,
  };
}

/**
 * Builds a smooth monotone cubic spline SVG path (Fritsch-Carlson) so the curve
 * never overshoots above 10 or below 0 while staying fluid and natural.
 */
export function buildSmoothSplinePath(
  coords: Array<{ x: number; y: number }>,
  minY?: number,
  maxY?: number,
): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  if (coords.length === 2) {
    return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)} L ${coords[1].x.toFixed(2)} ${coords[1].y.toFixed(2)}`;
  }

  const n = coords.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.001, coords[i + 1].x - coords[i].x);
    const dyi = coords[i + 1].y - coords[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dyi / dxi);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  // Fritsch-Carlson monotonicity clamp
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const scale = 3 / h;
        tangents[i] = scale * a * slopes[i];
        tangents[i + 1] = scale * b * slopes[i];
      }
    }
  }

  const clampY = (y: number) => {
    let out = y;
    if (minY !== undefined) out = Math.max(minY, out);
    if (maxY !== undefined) out = Math.min(maxY, out);
    return out;
  };

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const step = dx[i] / 3;
    const c1x = p0.x + step;
    const c1y = clampY(p0.y + tangents[i] * step);
    const c2x = p1.x - step;
    const c2y = clampY(p1.y - tangents[i + 1] * step);
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  return d;
}

export interface SeasonStat {
  id: 'winter' | 'spring' | 'summer' | 'autumn';
  label: string;
  average: number | null;
  count: number;
}

export interface BestWeekRecord {
  start: YearPoint;
  end: YearPoint;
  average: number;
  count: number;
}

export interface ReboundRecord {
  from: YearPoint;
  to: YearPoint;
  delta: number;
}

export interface HalfPointBin {
  score: number;
  count: number;
}

export interface MoodArchetype {
  title: string;
  subtitle: string;
  accent: string;
}

export interface YearAnalytics {
  average: number | null;
  median: number | null;
  count: number;
  yearLength: number;
  completionPct: number;
  best: YearPoint | null;
  worst: YearPoint | null;
  currentStreak: number;
  longestStreak: number;
  longestPositiveStreak: number; // consecutive days >= 7.0
  tierCounts: Array<{ tier: MoodTier; count: number; pct: number }>;
  weekdayAverages: Array<{ weekday: number; label: string; fullLabel: string; average: number | null; count: number }>;
  monthAverages: Array<{ monthIndex: number; label: string; fullLabel: string; average: number | null; count: number }>;
  bestMonth: { monthIndex: number; label: string; average: number } | null;
  trend: LinearTrendResult | null;
  volatility: number | null; // standard deviation
  weekdayAvg: number | null; // Mon-Fri
  weekendAvg: number | null; // Sat-Sun
  seasons: SeasonStat[];
  bestWeek: BestWeekRecord | null;
  biggestRebound: ReboundRecord | null;
  biggestDrop: ReboundRecord | null;
  halfPointHistogram: HalfPointBin[];
  modeScore: { score: number; count: number } | null;
  archetype: MoodArchetype | null;
}

const FR_STOP_WORDS = new Set([
  'les', 'des', 'une', 'pour', 'dans', 'avec', 'mais', 'pas', 'plus', 'tout', 'tous', 'toute',
  'toutes', 'cette', 'sont', 'etre', 'avoir', 'fait', 'faire', 'bien', 'tres', 'trop', 'peu',
  'comme', 'aussi', 'alors', 'donc', 'quand', 'meme', 'encore', 'apres', 'avant', 'chez', 'vers',
  'sans', 'sous', 'entre', 'autre', 'autres', 'etait', 'suis', 'nous', 'vous', 'elle', 'elles',
  'ils', 'lui', 'leur', 'leurs', 'mon', 'ton', 'son', 'mes', 'tes', 'ses', 'nos', 'vos', 'notre',
  'votre', 'qui', 'que', 'quoi', 'dont', 'par', 'sur', 'aux', 'est', 'ete', 'jour', 'journee',
  'aujourdhui', 'hier', 'demain', 'rien', 'juste', 'vraiment', 'beaucoup', 'petit', 'petite',
  'grand', 'grande', 'bon', 'bonne', 'mal', 'moins', 'fois', 'temps', 'puis', 'depuis', 'parce',
  'pendant', 'toujours', 'jamais', 'deja', 'cela', 'ceci', 'cest', 'cetait', 'jai', 'ont', 'avait',
]);

export interface WordInsight {
  word: string;
  count: number;
  avgScore: number;
}

export function extractNoteWordInsights(
  points: YearPoint[],
): { highWords: WordInsight[]; lowWords: WordInsight[] } {
  const stats = new Map<string, { count: number; sum: number }>();

  for (const pt of points) {
    if (!pt.note.trim()) continue;
    const normalized = pt.note
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s'-]/g, ' ');
    const seenInDay = new Set<string>();
    for (const raw of normalized.split(/[\s'-]+/)) {
      const word = raw.trim();
      if (word.length < 3 || /^\d+$/.test(word) || FR_STOP_WORDS.has(word)) continue;
      if (seenInDay.has(word)) continue;
      seenInDay.add(word);
      const curr = stats.get(word) ?? { count: 0, sum: 0 };
      curr.count += 1;
      curr.sum += pt.score;
      stats.set(word, curr);
    }
  }

  const all: WordInsight[] = [];
  for (const [word, { count, sum }] of stats.entries()) {
    if (count >= 2) {
      all.push({ word, count, avgScore: sum / count });
    }
  }

  const highWords = all
    .filter((w) => w.avgScore >= 6.8)
    .sort((a, b) => b.avgScore * Math.log2(b.count + 1) - a.avgScore * Math.log2(a.count + 1))
    .slice(0, 6);

  const lowWords = all
    .filter((w) => w.avgScore <= 4.8)
    .sort((a, b) => (10 - b.avgScore) * Math.log2(b.count + 1) - (10 - a.avgScore) * Math.log2(a.count + 1))
    .slice(0, 6);

  return { highWords, lowWords };
}

function computeArchetype(
  average: number,
  volatility: number | null,
  trend: LinearTrendResult | null,
  weekendDelta: number | null,
): MoodArchetype {
  const slopeMonth = trend?.deltaPerMonth ?? 0;
  if (slopeMonth >= 0.45) {
    return {
      title: 'Cap ascendant',
      subtitle: `Ta courbe grimpe nettement (+${slopeMonth.toFixed(2)} pts/mois). Une vraie dynamique positive.`,
      accent: '#18A957',
    };
  }
  if (average >= 7.8 && (volatility === null || volatility < 1.35)) {
    return {
      title: 'Rayonnement constant',
      subtitle: `Moyenne élevée (${average.toFixed(1)}) et belle stabilité au fil des semaines.`,
      accent: '#3898F6',
    };
  }
  if (volatility !== null && volatility >= 2.15) {
    return {
      title: 'Montagnes russes',
      subtitle: `Des journées très contrastées (amplitude ±${volatility.toFixed(1)} pts) : de grands pics et de vrais creux.`,
      accent: '#E58A34',
    };
  }
  if (weekendDelta !== null && weekendDelta >= 0.85) {
    return {
      title: 'Énergie du week-end',
      subtitle: `Tes week-ends dépassent ta semaine de +${weekendDelta.toFixed(1)} pts en moyenne.`,
      accent: '#E8B639',
    };
  }
  if (volatility !== null && volatility <= 1.05) {
    return {
      title: 'Force tranquille',
      subtitle: `Un cap émotionnel remarquablement posé (écart-type de seulement ±${volatility.toFixed(2)}).`,
      accent: '#27BD6E',
    };
  }
  if (slopeMonth <= -0.45) {
    return {
      title: 'Période exigeante',
      subtitle: `La tendance récente s’essouffle (${slopeMonth.toFixed(2)} pts/mois) — un bon signal pour souffler.`,
      accent: '#E34E4E',
    };
  }
  return {
    title: 'Équilibre vivant',
    subtitle: `Un rythme naturel autour de ${average.toFixed(1)}/10 avec des nuances saines au quotidien.`,
    accent: '#3898F6',
  };
}

export function computeYearAnalytics(
  year: number,
  entries: Record<string, ChartEntryLike>,
  monthLengths: number[],
  today: Date,
): YearAnalytics {
  const points = buildYearPoints(year, entries, monthLengths);
  const yearLength = monthLengths.reduce((acc, n) => acc + n, 0);

  const tierMap = new Map<string, number>();
  for (const t of TIERS) tierMap.set(t.id, 0);

  const weekdayBuckets = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));
  const monthBuckets = Array.from({ length: 12 }, () => ({ sum: 0, count: 0 }));
  const seasonBuckets: Record<SeasonStat['id'], { sum: number; count: number }> = {
    winter: { sum: 0, count: 0 },
    spring: { sum: 0, count: 0 },
    summer: { sum: 0, count: 0 },
    autumn: { sum: 0, count: 0 },
  };
  const halfPointMap = new Map<number, number>();
  for (let i = 0; i <= 20; i++) halfPointMap.set(i * 0.5, 0);

  let wdSum = 0;
  let wdCount = 0;
  let weSum = 0;
  let weCount = 0;

  for (const p of points) {
    const tier = tierFor(p.score);
    tierMap.set(tier.id, (tierMap.get(tier.id) ?? 0) + 1);
    weekdayBuckets[p.weekday].sum += p.score;
    weekdayBuckets[p.weekday].count += 1;
    monthBuckets[p.monthIndex].sum += p.score;
    monthBuckets[p.monthIndex].count += 1;

    if (p.weekday <= 4) {
      wdSum += p.score;
      wdCount += 1;
    } else {
      weSum += p.score;
      weCount += 1;
    }

    const sKey: SeasonStat['id'] =
      p.monthIndex === 11 || p.monthIndex <= 1
        ? 'winter'
        : p.monthIndex <= 4
          ? 'spring'
          : p.monthIndex <= 7
            ? 'summer'
            : 'autumn';
    seasonBuckets[sKey].sum += p.score;
    seasonBuckets[sKey].count += 1;

    const snapped = Math.max(0, Math.min(10, Math.round(p.score * 2) / 2));
    halfPointMap.set(snapped, (halfPointMap.get(snapped) ?? 0) + 1);
  }

  const count = points.length;
  const average = count > 0 ? points.reduce((s, p) => s + p.score, 0) / count : null;

  let median: number | null = null;
  if (count > 0) {
    const sortedScores = [...points].map((p) => p.score).sort((a, b) => a - b);
    const mid = Math.floor(count / 2);
    median = count % 2 === 1 ? sortedScores[mid] : (sortedScores[mid - 1] + sortedScores[mid]) / 2;
  }

  let volatility: number | null = null;
  if (count > 1 && average !== null) {
    const variance = points.reduce((acc, p) => acc + (p.score - average) ** 2, 0) / count;
    volatility = Math.sqrt(variance);
  }

  const best = count > 0 ? points.reduce((a, b) => (b.score > a.score ? b : a)) : null;
  const worst = count > 0 ? points.reduce((a, b) => (b.score < a.score ? b : a)) : null;

  // Streaks & consecutive rebounds/drops
  let longestStreak = 0;
  let running = 0;
  let longestPositiveStreak = 0;
  let runningPositive = 0;
  let biggestRebound: ReboundRecord | null = null;
  let biggestDrop: ReboundRecord | null = null;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const isConsecutive = i > 0 && p.dayOfYear === points[i - 1].dayOfYear + 1;
    running = isConsecutive ? running + 1 : 1;
    if (running > longestStreak) longestStreak = running;

    if (p.score >= 7.0) {
      runningPositive = isConsecutive && points[i - 1].score >= 7.0 ? runningPositive + 1 : 1;
      if (runningPositive > longestPositiveStreak) longestPositiveStreak = runningPositive;
    } else {
      runningPositive = 0;
    }

    if (isConsecutive) {
      const prev = points[i - 1];
      const delta = p.score - prev.score;
      if (delta > 0 && (!biggestRebound || delta > biggestRebound.delta)) {
        biggestRebound = { from: prev, to: p, delta };
      }
      if (delta < 0 && (!biggestDrop || delta < biggestDrop.delta)) {
        biggestDrop = { from: prev, to: p, delta };
      }
    }
  }

  // Best 7-day rolling window (at least 4 rated days inside a 7-calendar-day span)
  let bestWeek: BestWeekRecord | null = null;
  for (let i = 0; i < points.length; i++) {
    const startDoy = points[i].dayOfYear;
    let sum = 0;
    let c = 0;
    let lastIdx = i;
    for (let j = i; j < points.length && points[j].dayOfYear <= startDoy + 6; j++) {
      sum += points[j].score;
      c += 1;
      lastIdx = j;
    }
    if (c >= 4) {
      const avg = sum / c;
      if (!bestWeek || avg > bestWeek.average) {
        bestWeek = { start: points[i], end: points[lastIdx], average: avg, count: c };
      }
    }
  }

  let currentStreak = 0;
  if (count > 0) {
    const daySet = new Set(points.map((p) => p.dayOfYear));
    let anchorDayOfYear: number;
    if (year === today.getFullYear()) {
      const mStarts = monthLengths.slice(0, today.getMonth()).reduce((s, l) => s + l, 0);
      const todayDoy = mStarts + today.getDate();
      anchorDayOfYear = daySet.has(todayDoy) ? todayDoy : daySet.has(todayDoy - 1) ? todayDoy - 1 : -1;
    } else {
      anchorDayOfYear = points[points.length - 1].dayOfYear;
    }
    let cursor = anchorDayOfYear;
    while (cursor > 0 && daySet.has(cursor)) {
      currentStreak += 1;
      cursor -= 1;
    }
  }

  const tierCounts = TIERS.map((tier) => {
    const c = tierMap.get(tier.id) ?? 0;
    return {
      tier,
      count: c,
      pct: count > 0 ? (c / count) * 100 : 0,
    };
  });

  const weekdayAverages = weekdayBuckets.map((b, idx) => ({
    weekday: idx,
    label: WEEKDAYS_SHORT[idx],
    fullLabel: WEEKDAYS_FULL[idx],
    average: b.count > 0 ? b.sum / b.count : null,
    count: b.count,
  }));

  const monthAverages = monthBuckets.map((b, idx) => ({
    monthIndex: idx,
    label: MONTHS[idx],
    fullLabel: MONTHS_FULL[idx],
    average: b.count > 0 ? b.sum / b.count : null,
    count: b.count,
  }));

  const seasons: SeasonStat[] = (
    [
      { id: 'winter', label: 'Hiver' },
      { id: 'spring', label: 'Printemps' },
      { id: 'summer', label: 'Été' },
      { id: 'autumn', label: 'Automne' },
    ] as const
  ).map((s) => {
    const b = seasonBuckets[s.id];
    return {
      id: s.id,
      label: s.label,
      average: b.count > 0 ? b.sum / b.count : null,
      count: b.count,
    };
  });

  const halfPointHistogram: HalfPointBin[] = Array.from({ length: 21 }, (_, i) => {
    const sc = i * 0.5;
    return { score: sc, count: halfPointMap.get(sc) ?? 0 };
  });

  const topBin = halfPointHistogram.reduce(
    (a, b) => (b.count > a.count ? b : a),
    { score: 0, count: 0 },
  );
  const modeScore = topBin.count > 0 ? topBin : null;

  const ratedMonths = monthAverages.filter((m): m is typeof m & { average: number } => m.average !== null);
  const bestMonth =
    ratedMonths.length > 0
      ? ratedMonths.reduce((a, b) => (b.average > a.average ? b : a))
      : null;

  const elapsedDays =
    year === today.getFullYear()
      ? Math.max(1, monthLengths.slice(0, today.getMonth()).reduce((s, l) => s + l, 0) + today.getDate())
      : yearLength;

  const weekdayAvg = wdCount > 0 ? wdSum / wdCount : null;
  const weekendAvg = weCount > 0 ? weSum / weCount : null;
  const trend = computeLinearTrend(points);
  const archetype =
    average !== null
      ? computeArchetype(
          average,
          volatility,
          trend,
          weekdayAvg !== null && weekendAvg !== null ? weekendAvg - weekdayAvg : null,
        )
      : null;

  return {
    average,
    median,
    count,
    yearLength,
    completionPct: Math.min(100, (count / elapsedDays) * 100),
    best,
    worst,
    currentStreak,
    longestStreak,
    longestPositiveStreak,
    tierCounts,
    weekdayAverages,
    monthAverages,
    bestMonth: bestMonth ? { monthIndex: bestMonth.monthIndex, label: bestMonth.fullLabel, average: bestMonth.average } : null,
    trend,
    volatility,
    weekdayAvg,
    weekendAvg,
    seasons,
    bestWeek,
    biggestRebound,
    biggestDrop,
    halfPointHistogram,
    modeScore,
    archetype,
  };
}
