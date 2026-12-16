import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  Flame,
  Flower2,
  Leaf,
  Plus,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  MONTHS,
  MONTHS_FULL,
  WEEKDAYS_FULL,
  buildYearPoints,
  computeYearAnalytics,
  extractNoteWordInsights,
  tierFor,
  type ChartEntryLike,
} from '../humographTheme';
import { MoodFace } from './MoodFace';

type MemoryFilter = 'all' | 'high' | 'low';

export interface HumographStatsViewProps {
  year: number;
  entries: Record<string, ChartEntryLike>;
  monthLengths: number[];
  today: Date;
  showMemories?: boolean;
  onOpenDay?: (monthIndex: number, day: number) => void;
  onRateToday?: () => void;
}

const SEASON_ICONS = {
  winter: Snowflake,
  spring: Flower2,
  summer: Sun,
  autumn: Leaf,
} as const;

export function HumographStatsView({
  year,
  entries,
  monthLengths,
  today,
  showMemories = true,
  onOpenDay,
  onRateToday,
}: HumographStatsViewProps) {
  const reducedMotion = useReducedMotion();
  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryFilter, setMemoryFilter] = useState<MemoryFilter>('all');
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);

  const allPoints = useMemo(
    () => buildYearPoints(year, entries, monthLengths),
    [year, entries, monthLengths],
  );

  const analytics = useMemo(
    () => computeYearAnalytics(year, entries, monthLengths, today),
    [year, entries, monthLengths, today],
  );

  const wordInsights = useMemo(
    () => (showMemories ? extractNoteWordInsights(allPoints) : { highWords: [], lowWords: [] }),
    [showMemories, allPoints],
  );

  const memories = useMemo(() => {
    if (!showMemories) return [];
    const pts = [...allPoints].filter((p) => p.note.trim().length > 0).reverse();
    const q = memoryQuery.trim().toLowerCase();
    return pts.filter((p) => {
      if (memoryFilter === 'high' && p.score < 8) return false;
      if (memoryFilter === 'low' && p.score > 4) return false;
      if (q && !p.note.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [showMemories, allPoints, memoryQuery, memoryFilter]);

  const totalNotesCount = useMemo(
    () => Object.values(entries).filter((e) => (e.note ?? '').trim().length > 0).length,
    [entries],
  );

  const weekdayInsight = useMemo(() => {
    const rated = analytics.weekdayAverages.filter(
      (w): w is typeof w & { average: number } => w.average !== null && w.count > 0,
    );
    if (rated.length < 2) return null;
    const best = rated.reduce((a, b) => (b.average > a.average ? b : a));
    const worst = rated.reduce((a, b) => (b.average < a.average ? b : a));
    if (best.weekday === worst.weekday) return null;
    return { best, worst };
  }, [analytics.weekdayAverages]);

  if (analytics.count === 0) {
    return (
      <section className="rounded-2xl border border-white/[0.08] bg-[#111520] px-6 py-16 text-center flex flex-col items-center gap-4">
        <MoodFace score={7.5} size={68} showSparkles={false} />
        <div className="space-y-1 max-w-sm">
          <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
            Pas encore de statistiques en {year}
          </h3>
          <p className="text-sm text-[#94A3B8]">
            Dès les premières journées notées, découvre ton profil d’année, tes saisons, tes records et tes tendances.
          </p>
        </div>
        {onRateToday && (
          <button
            type="button"
            onClick={onRateToday}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3898F6] hover:bg-[#52A8FA] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Noter aujourd’hui</span>
          </button>
        )}
      </section>
    );
  }

  const avgScore = analytics.average ?? 7;
  const avgTier = tierFor(avgScore);
  const trendMonthly = analytics.trend?.deltaPerMonth ?? null;
  const trendDir =
    trendMonthly === null
      ? 'flat'
      : trendMonthly >= 0.15
        ? 'up'
        : trendMonthly <= -0.15
          ? 'down'
          : 'flat';
  const trendColor =
    trendDir === 'up' ? '#27BD6E' : trendDir === 'down' ? '#E34E4E' : '#94A3B8';

  const maxTierCount = Math.max(1, ...analytics.tierCounts.map((t) => t.count));
  const maxBinCount = Math.max(1, ...analytics.halfPointHistogram.map((b) => b.count));
  const weekendDelta =
    analytics.weekdayAvg !== null && analytics.weekendAvg !== null
      ? analytics.weekendAvg - analytics.weekdayAvg
      : null;

  return (
    <div className="space-y-6">
      {/* Year Mood Archetype Spotlight */}
      {analytics.archetype && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_14px_40px_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-4">
            <MoodFace score={avgScore} size={58} />
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#64748B] font-medium">
                Profil {year}
              </div>
              <h2
                className="font-display text-xl font-bold mt-0.5"
                style={{ color: analytics.archetype.accent }}
              >
                {analytics.archetype.title}
              </h2>
              <p className="text-sm text-[#CBD5E1] mt-0.5 max-w-2xl">
                {analytics.archetype.subtitle}
              </p>
            </div>
          </div>

          {analytics.modeScore && (
            <div className="sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-white/[0.06] shrink-0">
              <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Note fétiche</div>
              <div className="mt-0.5 flex sm:justify-end items-baseline gap-2">
                <span
                  className="font-mono tabular-nums text-2xl font-bold"
                  style={{ color: tierFor(analytics.modeScore.score).color }}
                >
                  {analytics.modeScore.score.toFixed(1)}
                </span>
                <span className="text-xs text-[#94A3B8]">
                  ({analytics.modeScore.count}×)
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4-Metric Core KPI Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111520] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] overflow-hidden">
        <div className="p-5 flex flex-col justify-center">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">
            Moyenne & médiane
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className="font-mono tabular-nums text-2xl font-bold"
              style={{ color: avgTier.color }}
            >
              {avgScore.toFixed(2)}
            </span>
            <span className="font-mono text-xs text-[#64748B]">/ 10</span>
          </div>
          <div className="text-xs text-[#94A3B8] mt-1">
            Médiane{' '}
            <span className="font-mono tabular-nums text-[#E2E8F0] font-semibold">
              {analytics.median?.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#64748B]">
            <CalendarDays className="w-3.5 h-3.5 text-[#3898F6]" />
            <span>Régularité</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
              {analytics.count}
            </span>
            <span className="text-xs text-[#94A3B8]">
              jour{analytics.count > 1 ? 's' : ''} noté{analytics.count > 1 ? 's' : ''}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#3898F6]"
                style={{ width: `${Math.min(100, analytics.completionPct)}%` }}
              />
            </div>
            <span className="font-mono tabular-nums text-[11px] text-[#94A3B8]">
              {Math.round(analytics.completionPct)}%
            </span>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#64748B]">
            <Flame className="w-3.5 h-3.5 text-[#E58A34]" />
            <span>Séries</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
              {analytics.currentStreak}
            </span>
            <span className="text-xs text-[#94A3B8]">
              jour{analytics.currentStreak > 1 ? 's' : ''} de suite
            </span>
          </div>
          <div className="text-xs text-[#94A3B8] mt-1">
            Record :{' '}
            <span className="font-mono tabular-nums text-[#E2E8F0] font-semibold">
              {analytics.longestStreak}j
            </span>
            {analytics.longestPositiveStreak > 0 && (
              <>
                {' '}· ≥ 7 :{' '}
                <span className="font-mono tabular-nums text-[#27BD6E] font-semibold">
                  {analytics.longestPositiveStreak}j
                </span>
              </>
            )}
          </div>
        </div>

        <div className="p-5 flex flex-col justify-center">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">
            Tendance annuelle
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            {trendMonthly !== null ? (
              <>
                {trendDir === 'up' && <ArrowUpRight className="w-5 h-5 text-[#27BD6E]" />}
                {trendDir === 'down' && <ArrowDownRight className="w-5 h-5 text-[#E34E4E]" />}
                {trendDir === 'flat' && <ArrowRight className="w-5 h-5 text-[#94A3B8]" />}
                <span
                  className="font-mono tabular-nums text-2xl font-bold"
                  style={{ color: trendColor }}
                >
                  {trendMonthly >= 0 ? '+' : ''}
                  {trendMonthly.toFixed(2)}
                </span>
                <span className="text-xs text-[#94A3B8]">pts/mois</span>
              </>
            ) : (
              <span className="font-mono text-lg text-[#64748B]">—</span>
            )}
          </div>
          <div className="text-xs text-[#94A3B8] mt-1">
            Amplitude :{' '}
            <span className="font-mono tabular-nums text-[#E2E8F0]">
              {analytics.volatility !== null ? `±${analytics.volatility.toFixed(2)}` : '—'}
            </span>
          </div>
        </div>
      </section>

      {/* NEW: Records & Highlights Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111520] overflow-hidden">
        <div className="px-5 sm:px-6 py-3.5 border-b border-white/[0.06] flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#E8B639]" />
          <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
            Records & pépites de {year}
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
          {/* Best Day */}
          <button
            type="button"
            disabled={!analytics.best || !onOpenDay}
            onClick={() =>
              analytics.best && onOpenDay?.(analytics.best.monthIndex, analytics.best.day)
            }
            className="p-4 sm:p-5 text-left hover:bg-white/[0.025] transition-colors cursor-pointer disabled:cursor-default"
          >
            <div className="text-[11px] uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#3898F6]" />
              <span>Meilleur jour</span>
            </div>
            {analytics.best ? (
              <>
                <div
                  className="mt-1 font-mono tabular-nums text-xl font-bold"
                  style={{ color: tierFor(analytics.best.score).color }}
                >
                  {analytics.best.score.toFixed(1)}/10
                </div>
                <div className="text-xs text-[#94A3B8] mt-0.5">
                  {analytics.best.day} {MONTHS_FULL[analytics.best.monthIndex]}
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs text-[#64748B]">—</div>
            )}
          </button>

          {/* Best 7-day Week */}
          <button
            type="button"
            disabled={!analytics.bestWeek || !onOpenDay}
            onClick={() =>
              analytics.bestWeek &&
              onOpenDay?.(analytics.bestWeek.start.monthIndex, analytics.bestWeek.start.day)
            }
            className="p-4 sm:p-5 text-left hover:bg-white/[0.025] transition-colors cursor-pointer disabled:cursor-default"
          >
            <div className="text-[11px] uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#27BD6E]" />
              <span>Plus belle semaine</span>
            </div>
            {analytics.bestWeek ? (
              <>
                <div
                  className="mt-1 font-mono tabular-nums text-xl font-bold"
                  style={{ color: tierFor(analytics.bestWeek.average).color }}
                >
                  {analytics.bestWeek.average.toFixed(2)}
                </div>
                <div className="text-xs text-[#94A3B8] mt-0.5">
                  {analytics.bestWeek.start.day} {MONTHS[analytics.bestWeek.start.monthIndex]} →{' '}
                  {analytics.bestWeek.end.day} {MONTHS[analytics.bestWeek.end.monthIndex]}
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs text-[#64748B]">Min. 4 jours sur 7j</div>
            )}
          </button>

          {/* Biggest Rebound */}
          <button
            type="button"
            disabled={!analytics.biggestRebound || !onOpenDay}
            onClick={() =>
              analytics.biggestRebound &&
              onOpenDay?.(analytics.biggestRebound.to.monthIndex, analytics.biggestRebound.to.day)
            }
            className="p-4 sm:p-5 text-left hover:bg-white/[0.025] transition-colors cursor-pointer disabled:cursor-default"
          >
            <div className="text-[11px] uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#E8B639]" />
              <span>Plus belle remontée</span>
            </div>
            {analytics.biggestRebound ? (
              <>
                <div className="mt-1 font-mono tabular-nums text-xl font-bold text-[#27BD6E]">
                  +{analytics.biggestRebound.delta.toFixed(1)} pts
                </div>
                <div className="text-xs text-[#94A3B8] mt-0.5 font-mono tabular-nums">
                  {analytics.biggestRebound.from.score.toFixed(1)} →{' '}
                  {analytics.biggestRebound.to.score.toFixed(1)}{' '}
                  <span className="font-sans">
                    ({analytics.biggestRebound.to.day}{' '}
                    {MONTHS[analytics.biggestRebound.to.monthIndex]})
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs text-[#64748B]">Pas encore de bond</div>
            )}
          </button>

          {/* Best Month */}
          <div className="p-4 sm:p-5">
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">
              Meilleur mois
            </div>
            {analytics.bestMonth ? (
              <>
                <div
                  className="mt-1 font-mono tabular-nums text-xl font-bold"
                  style={{ color: tierFor(analytics.bestMonth.average).color }}
                >
                  {analytics.bestMonth.average.toFixed(2)}
                </div>
                <div className="text-xs text-[#94A3B8] mt-0.5 capitalize">
                  {analytics.bestMonth.label} {year}
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs text-[#64748B]">—</div>
            )}
          </div>
        </div>
      </section>

      {/* NEW: Weekday vs Weekend Duel + Seasons Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Semaine vs Week-end */}
        <section className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Semaine vs Week-end
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Compare ton moral du lundi–vendredi au samedi–dimanche
            </p>
          </div>

          <div className="space-y-4 my-5">
            {[
              { label: 'Semaine (Lun–Ven)', value: analytics.weekdayAvg },
              { label: 'Week-end (Sam–Dim)', value: analytics.weekendAvg },
            ].map((row) => {
              const t = row.value !== null ? tierFor(row.value) : null;
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium text-[#E2E8F0]">{row.label}</span>
                    <span
                      className="font-mono tabular-nums font-bold text-sm"
                      style={{ color: t ? t.color : '#64748B' }}
                    >
                      {row.value !== null ? row.value.toFixed(2) : '—'}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                    {row.value !== null && t && (
                      <motion.div
                        initial={reducedMotion ? false : { scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.05, row.value / 10) }}
                        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                        style={{
                          transformOrigin: 'left center',
                          backgroundColor: t.color,
                        }}
                        className="h-full w-full rounded-full"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-[#94A3B8] pt-3 border-t border-white/[0.06]">
            {weekendDelta === null ? (
              'Note des jours de semaine et de week-end pour comparer.'
            ) : Math.abs(weekendDelta) < 0.2 ? (
              'Équilibre quasi parfait entre semaine et week-end.'
            ) : weekendDelta > 0 ? (
              <>
                Tes week-ends gagnent{' '}
                <strong className="font-mono text-[#27BD6E]">+{weekendDelta.toFixed(2)} pts</strong>{' '}
                par rapport à la semaine.
              </>
            ) : (
              <>
                Ta semaine dépasse tes week-ends de{' '}
                <strong className="font-mono text-[#3898F6]">
                  +{Math.abs(weekendDelta).toFixed(2)} pts
                </strong>
                .
              </>
            )}
          </p>
        </section>

        {/* Seasons Breakdown */}
        <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Au fil des saisons
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Comment ton humeur évolue selon la période de l’année
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            {analytics.seasons.map((s) => {
              const Icon = SEASON_ICONS[s.id];
              const tier = s.average !== null ? tierFor(s.average) : null;
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-white/[0.06] bg-[#0D111A] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#CBD5E1]">{s.label}</span>
                    <Icon
                      className="w-4 h-4"
                      style={{ color: tier ? tier.color : '#475569' }}
                    />
                  </div>
                  <div>
                    <div
                      className="font-mono tabular-nums text-xl font-bold"
                      style={{ color: tier ? tier.color : '#475569' }}
                    >
                      {s.average !== null ? s.average.toFixed(1) : '—'}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B] mt-0.5">
                      {s.count} jour{s.count > 1 ? 's' : ''}
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.05] overflow-hidden">
                    {s.average !== null && tier && (
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, (s.average / 10) * 100)}%`,
                          backgroundColor: tier.color,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* NEW: Precise Half-Point Score Histogram (0.0 to 10.0) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Spectre précis des notes (0.0 → 10.0)
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Fréquence exacte de chaque demi-point attribué en {year}
            </p>
          </div>
          <div className="font-mono tabular-nums text-xs text-[#94A3B8]">
            {hoveredBin !== null ? (
              <>
                Note{' '}
                <strong
                  style={{
                    color: tierFor(analytics.halfPointHistogram[hoveredBin].score).color,
                  }}
                >
                  {analytics.halfPointHistogram[hoveredBin].score.toFixed(1)}
                </strong>{' '}
                · {analytics.halfPointHistogram[hoveredBin].count} jour
                {analytics.halfPointHistogram[hoveredBin].count > 1 ? 's' : ''}
              </>
            ) : (
              'Survole une barre pour le détail'
            )}
          </div>
        </div>

        <div className="grid grid-cols-21 gap-1 sm:gap-1.5 items-end h-32 pt-2">
          {analytics.halfPointHistogram.map((bin, idx) => {
            const tier = tierFor(bin.score);
            const heightPct = bin.count > 0 ? Math.max(10, (bin.count / maxBinCount) * 100) : 4;
            const isMode = analytics.modeScore?.score === bin.score;
            const isHovered = hoveredBin === idx;
            return (
              <div
                key={bin.score}
                onMouseEnter={() => setHoveredBin(idx)}
                onMouseLeave={() => setHoveredBin(null)}
                className="flex flex-col items-center justify-end h-full gap-1.5 cursor-default"
              >
                <div className="w-full flex-1 flex items-end justify-center">
                  <motion.div
                    initial={reducedMotion ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.42, delay: idx * 0.015, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      height: `${heightPct}%`,
                      transformOrigin: 'bottom center',
                      backgroundColor: bin.count > 0 ? tier.color : 'rgba(255,255,255,0.05)',
                    }}
                    className={`w-full rounded-t-sm transition-opacity ${
                      isMode || isHovered ? 'opacity-100 ring-1 ring-white/50' : 'opacity-85'
                    }`}
                  />
                </div>
                <span
                  className={`font-mono text-[9px] tabular-nums ${
                    Number.isInteger(bin.score) ? 'text-[#94A3B8]' : 'text-transparent sm:text-[#475569]'
                  }`}
                >
                  {Number.isInteger(bin.score) ? bin.score : '·'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mood Distribution + Weekday Rhythm */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Répartition par palier
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Distribution de tes {analytics.count} journées notées
            </p>
          </div>

          <div className="space-y-3">
            {analytics.tierCounts.map(({ tier, count, pct }, idx) => (
              <div key={tier.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tier.color }}
                    />
                    <span className="font-medium text-[#E2E8F0]">{tier.name}</span>
                  </div>
                  <div className="font-mono tabular-nums text-[#94A3B8]">
                    <span className="text-[#F8FAFC] font-semibold">{count}</span>
                    <span className="ml-2 text-[11px] text-[#64748B] w-10 inline-block text-right">
                      {Math.round(pct)}%
                    </span>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-white/[0.05] overflow-hidden">
                  <motion.div
                    initial={reducedMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: count > 0 ? Math.max(0.03, count / maxTierCount) : 0 }}
                    transition={{
                      duration: 0.5,
                      delay: idx * 0.04,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{
                      transformOrigin: 'left center',
                      backgroundColor: tier.color,
                    }}
                    className="h-full w-full rounded-full"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Rythme de la semaine
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">Moyenne par jour de la semaine</p>
          </div>

          <div className="grid grid-cols-7 gap-2.5 items-end h-44 mt-6 mb-4">
            {analytics.weekdayAverages.map((w, idx) => {
              const tier = w.average !== null ? tierFor(w.average) : null;
              const isBest = weekdayInsight?.best.weekday === w.weekday;
              const heightPct = w.average !== null ? Math.max(10, (w.average / 10) * 100) : 6;
              return (
                <div key={w.label} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      w.average !== null ? 'text-[#E2E8F0]' : 'text-[#475569]'
                    }`}
                  >
                    {w.average !== null ? w.average.toFixed(1) : '—'}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <motion.div
                      initial={reducedMotion ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{
                        duration: 0.48,
                        delay: idx * 0.045,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        height: `${heightPct}%`,
                        transformOrigin: 'bottom center',
                        backgroundColor: tier ? tier.color : 'rgba(255,255,255,0.06)',
                      }}
                      className={`w-full max-w-[34px] rounded-t-lg ${
                        isBest ? 'ring-1 ring-white/50' : ''
                      }`}
                    />
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isBest ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {w.label}
                  </span>
                </div>
              );
            })}
          </div>

          {weekdayInsight ? (
            <p className="text-xs text-[#94A3B8] pt-3 border-t border-white/[0.06]">
              Tes meilleurs jours tombent souvent le{' '}
              <span className="text-[#F8FAFC] font-medium">
                {weekdayInsight.best.fullLabel.toLowerCase()}
              </span>{' '}
              (
              <span className="font-mono tabular-nums">{weekdayInsight.best.average.toFixed(1)}</span>
              ), et le{' '}
              <span className="text-[#F8FAFC] font-medium">
                {weekdayInsight.worst.fullLabel.toLowerCase()}
              </span>{' '}
              est plus exigeant (
              <span className="font-mono tabular-nums">{weekdayInsight.worst.average.toFixed(1)}</span>
              ).
            </p>
          ) : (
            <p className="text-xs text-[#64748B] pt-3 border-t border-white/[0.06]">
              Continue à noter plusieurs jours de la semaine pour révéler ton rythme.
            </p>
          )}
        </section>
      </div>

      {/* Monthly Evolution */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Évolution mensuelle
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">Moyenne de chaque mois sur {year}</p>
          </div>
          {analytics.bestMonth && (
            <div className="text-xs text-[#94A3B8]">
              Meilleur mois :{' '}
              <span className="text-[#F8FAFC] font-semibold capitalize">
                {analytics.bestMonth.label}
              </span>{' '}
              <span
                className="font-mono tabular-nums font-bold ml-1"
                style={{ color: tierFor(analytics.bestMonth.average).color }}
              >
                {analytics.bestMonth.average.toFixed(2)}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-2.5 items-end h-36">
          {analytics.monthAverages.map((m, idx) => {
            const tier = m.average !== null ? tierFor(m.average) : null;
            const heightPct = m.average !== null ? Math.max(10, (m.average / 10) * 100) : 6;
            const isBestMonth = analytics.bestMonth?.monthIndex === m.monthIndex;
            return (
              <div key={m.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span
                  className={`font-mono tabular-nums text-[10px] font-semibold ${
                    m.average !== null ? 'text-[#CBD5E1]' : 'text-[#475569]'
                  }`}
                >
                  {m.average !== null ? m.average.toFixed(1) : '—'}
                </span>
                <div className="w-full flex-1 flex items-end justify-center">
                  <motion.div
                    initial={reducedMotion ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{
                      duration: 0.45,
                      delay: idx * 0.03,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{
                      height: `${heightPct}%`,
                      transformOrigin: 'bottom center',
                      backgroundColor: tier ? tier.color : 'rgba(255,255,255,0.05)',
                    }}
                    className={`w-full max-w-[28px] rounded-t-md ${
                      isBestMonth ? 'ring-1 ring-white/50' : ''
                    }`}
                  />
                </div>
                <span className="text-[11px] font-medium text-[#94A3B8]">{m.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* NEW: Private Note Keyword Insights */}
      {showMemories && (wordInsights.highWords.length > 0 || wordInsights.lowWords.length > 0) && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#111520] p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Thèmes récurrents de tes notes
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Clique sur un mot pour filtrer tes souvenirs ci-dessous (calculé localement, 100 % privé)
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <div className="text-xs font-semibold text-[#27BD6E] mb-2.5">
                Associés à tes belles journées
              </div>
              {wordInsights.highWords.length === 0 ? (
                <p className="text-xs text-[#64748B]">Pas encore assez de notes répétées.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {wordInsights.highWords.map((w) => (
                    <button
                      key={w.word}
                      type="button"
                      onClick={() => setMemoryQuery(w.word)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#27BD6E]/12 hover:bg-[#27BD6E]/20 border border-[#27BD6E]/25 text-xs text-[#E2E8F0] transition-colors cursor-pointer"
                    >
                      <span className="font-medium capitalize">{w.word}</span>
                      <span className="font-mono tabular-nums text-[11px] text-[#27BD6E]">
                        {w.avgScore.toFixed(1)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-[#E34E4E] mb-2.5">
                Associés aux journées plus dures
              </div>
              {wordInsights.lowWords.length === 0 ? (
                <p className="text-xs text-[#64748B]">Pas encore assez de notes répétées.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {wordInsights.lowWords.map((w) => (
                    <button
                      key={w.word}
                      type="button"
                      onClick={() => setMemoryQuery(w.word)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E34E4E]/12 hover:bg-[#E34E4E]/20 border border-[#E34E4E]/25 text-xs text-[#E2E8F0] transition-colors cursor-pointer"
                    >
                      <span className="font-medium capitalize">{w.word}</span>
                      <span className="font-mono tabular-nums text-[11px] text-[#E34E4E]">
                        {w.avgScore.toFixed(1)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Written Memories Journal */}
      {showMemories && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#111520] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/[0.06]">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-[#3898F6]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Souvenirs écrits
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  {totalNotesCount} note{totalNotesCount > 1 ? 's' : ''} rédigée
                  {totalNotesCount > 1 ? 's' : ''} en {year}
                </p>
              </div>
            </div>

            {totalNotesCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={memoryQuery}
                    onChange={(e) => setMemoryQuery(e.target.value)}
                    placeholder="Rechercher un souvenir..."
                    className="w-48 sm:w-56 pl-8 pr-3 py-1.5 rounded-xl bg-[#0B0E14] border border-white/[0.08] text-xs text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#3898F6]"
                  />
                </div>

                <div className="inline-flex items-center p-0.5 rounded-xl bg-[#0B0E14] border border-white/[0.07]">
                  {(
                    [
                      { id: 'all', label: 'Toutes' },
                      { id: 'high', label: '≥ 8' },
                      { id: 'low', label: '≤ 4' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMemoryFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        memoryFilter === tab.id
                          ? 'bg-[#1D2434] text-[#F8FAFC]'
                          : 'text-[#64748B] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {memories.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#64748B]">
              {totalNotesCount === 0
                ? 'Ajoute une note en évaluant tes journées pour constituer ton carnet de souvenirs.'
                : 'Aucun souvenir ne correspond à ce filtre.'}
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.05] max-h-[420px] overflow-y-auto">
              {memories.map((pt) => {
                const t = tierFor(pt.score);
                return (
                  <li key={pt.key}>
                    <button
                      type="button"
                      onClick={() => onOpenDay?.(pt.monthIndex, pt.day)}
                      className="w-full text-left px-5 sm:px-6 py-3.5 hover:bg-white/[0.025] transition-colors flex items-start gap-4 cursor-pointer"
                    >
                      <div
                        className="w-12 h-10 rounded-lg font-mono tabular-nums text-sm font-bold text-white flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                        style={{ backgroundColor: t.color }}
                      >
                        {pt.score.toFixed(1)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 text-xs">
                          <span className="font-semibold text-[#F8FAFC]">
                            {WEEKDAYS_FULL[pt.weekday]} {pt.day} {MONTHS_FULL[pt.monthIndex]}
                          </span>
                          <span className="text-[#475569]">·</span>
                          <span style={{ color: t.color }}>{t.shortName}</span>
                        </div>
                        <p className="text-sm text-[#CBD5E1] mt-1 whitespace-pre-wrap break-words">
                          {pt.note}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
