import { useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  GitCompareArrows,
  Minus,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  MONTHS,
  MONTHS_FULL,
  WEEKDAYS_FULL,
  buildSmoothSplinePath,
  buildYearPoints,
  computeLinearTrend,
  computeMovingAverage,
  getMonthLengths,
  tierFor,
  type ChartEntryLike,
  type YearPoint,
} from '../humographTheme';
import { MoodFace } from './MoodFace';

type PeriodMode = 'year' | '90d' | '30d' | 'month';

export interface HumographYearChartProps {
  year: number;
  entries: Record<string, ChartEntryLike>;
  previousYearEntries?: Record<string, ChartEntryLike>;
  monthLengths: number[];
  today: Date;
  readOnly?: boolean;
  onPointActivate?: (monthIndex: number, day: number) => void;
  onRateToday?: () => void;
}

const W = 960;
const H = 360;
const PAD_L = 44;
const PAD_R = 24;
const PAD_T = 26;
const PAD_B = 40;
const PLOT_W = W - PAD_L - PAD_R;
const PLOT_H = H - PAD_T - PAD_B;
const Y_TICKS = [0, 2, 4, 6, 8, 10];

function yForScore(score: number): number {
  const clamped = Math.max(0, Math.min(10, score));
  return PAD_T + PLOT_H * (1 - clamped / 10);
}

export function HumographYearChart({
  year,
  entries,
  previousYearEntries,
  monthLengths,
  today,
  readOnly = false,
  onPointActivate,
  onRateToday,
}: HumographYearChartProps) {
  const reducedMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [period, setPeriod] = useState<PeriodMode>('year');
  const [selectedMonth, setSelectedMonth] = useState<number>(() =>
    year === today.getFullYear() ? today.getMonth() : 0,
  );
  const [showMovingAvg, setShowMovingAvg] = useState(true);
  const [maWindow, setMaWindow] = useState<7 | 14>(7);
  const [showTrend, setShowTrend] = useState(true);
  const [showMeanLine, setShowMeanLine] = useState(false);
  const [showPrevYear, setShowPrevYear] = useState(false);
  const [bridgeGaps, setBridgeGaps] = useState(true);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const yearLength = useMemo(
    () => monthLengths.reduce((sum, len) => sum + len, 0),
    [monthLengths],
  );

  const monthStarts = useMemo(() => {
    const starts: number[] = [];
    let acc = 0;
    for (const len of monthLengths) {
      starts.push(acc);
      acc += len;
    }
    return starts;
  }, [monthLengths]);

  const allPoints = useMemo(
    () => buildYearPoints(year, entries, monthLengths),
    [year, entries, monthLengths],
  );

  // Determine the X domain [domainStart, domainEnd] in 1-based dayOfYear
  const { domainStart, domainEnd, visiblePoints } = useMemo(() => {
    if (period === 'month') {
      const start = monthStarts[selectedMonth] + 1;
      const end = monthStarts[selectedMonth] + monthLengths[selectedMonth];
      return {
        domainStart: start,
        domainEnd: end,
        visiblePoints: allPoints.filter((p) => p.monthIndex === selectedMonth),
      };
    }

    if (period === '30d' || period === '90d') {
      const span = period === '30d' ? 30 : 90;
      const todayDoy =
        year === today.getFullYear()
          ? monthStarts[today.getMonth()] + today.getDate()
          : allPoints.length > 0
            ? allPoints[allPoints.length - 1].dayOfYear
            : yearLength;
      const end = Math.min(yearLength, Math.max(span, todayDoy));
      const start = Math.max(1, end - span + 1);
      return {
        domainStart: start,
        domainEnd: end,
        visiblePoints: allPoints.filter((p) => p.dayOfYear >= start && p.dayOfYear <= end),
      };
    }

    return {
      domainStart: 1,
      domainEnd: yearLength,
      visiblePoints: allPoints,
    };
  }, [period, selectedMonth, monthStarts, monthLengths, allPoints, year, today, yearLength]);

  const xForDoy = (doy: number) => {
    const span = Math.max(1, domainEnd - domainStart);
    return PAD_L + ((doy - domainStart) / span) * PLOT_W;
  };

  const plottedPoints = useMemo(
    () =>
      visiblePoints.map((p) => ({
        ...p,
        x: xForDoy(p.dayOfYear),
        y: yForScore(p.score),
        tier: tierFor(p.score),
      })),
    [visiblePoints, domainStart, domainEnd],
  );

  // Split points into consecutive segments (gap <= 1 day) when bridgeGaps is off
  const segments = useMemo(() => {
    if (plottedPoints.length === 0) return [];
    if (bridgeGaps) return [plottedPoints];
    const groups: Array<typeof plottedPoints> = [];
    let current: typeof plottedPoints = [plottedPoints[0]];
    for (let i = 1; i < plottedPoints.length; i++) {
      if (plottedPoints[i].dayOfYear === plottedPoints[i - 1].dayOfYear + 1) {
        current.push(plottedPoints[i]);
      } else {
        groups.push(current);
        current = [plottedPoints[i]];
      }
    }
    groups.push(current);
    return groups;
  }, [plottedPoints, bridgeGaps]);

  const gapBridges = useMemo(() => {
    if (bridgeGaps || segments.length < 2) return [];
    const bridges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let i = 0; i < segments.length - 1; i++) {
      const last = segments[i][segments[i].length - 1];
      const next = segments[i + 1][0];
      bridges.push({ x1: last.x, y1: last.y, x2: next.x, y2: next.y });
    }
    return bridges;
  }, [bridgeGaps, segments]);

  const mainPaths = useMemo(
    () =>
      segments.map((seg) => {
        const line = buildSmoothSplinePath(seg, PAD_T, PAD_T + PLOT_H);
        const first = seg[0];
        const last = seg[seg.length - 1];
        const baseY = PAD_T + PLOT_H;
        const area =
          seg.length >= 2
            ? `${line} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`
            : '';
        return { line, area, count: seg.length };
      }),
    [segments],
  );

  // Moving average spline
  const movingAvgPath = useMemo(() => {
    if (!showMovingAvg || visiblePoints.length < 2) return '';
    const ma = computeMovingAverage(visiblePoints, maWindow);
    const coords = ma.map((pt) => ({
      x: xForDoy(pt.dayOfYear),
      y: yForScore(pt.value),
    }));
    return buildSmoothSplinePath(coords, PAD_T, PAD_T + PLOT_H);
  }, [showMovingAvg, visiblePoints, maWindow, domainStart, domainEnd]);

  // Previous year ghost comparison spline
  const prevYearPoints = useMemo(() => {
    if (!previousYearEntries) return [];
    const prevLengths = getMonthLengths(year - 1);
    return buildYearPoints(year - 1, previousYearEntries, prevLengths);
  }, [previousYearEntries, year]);

  const hasPrevYear = prevYearPoints.length >= 2;

  const prevYearOverlay = useMemo(() => {
    if (!showPrevYear || !hasPrevYear) return { path: '', avg: null as number | null };
    const filtered = prevYearPoints.filter(
      (p) => p.dayOfYear >= domainStart && p.dayOfYear <= domainEnd,
    );
    if (filtered.length < 2) return { path: '', avg: null as number | null };
    const ma = computeMovingAverage(filtered, 11);
    const coords = ma.map((pt) => ({
      x: xForDoy(pt.dayOfYear),
      y: yForScore(pt.value),
    }));
    const avg = filtered.reduce((s, p) => s + p.score, 0) / filtered.length;
    return {
      path: buildSmoothSplinePath(coords, PAD_T, PAD_T + PLOT_H),
      avg,
    };
  }, [showPrevYear, hasPrevYear, prevYearPoints, domainStart, domainEnd]);

  // OLS Linear trend
  const trend = useMemo(() => computeLinearTrend(visiblePoints), [visiblePoints]);

  const trendVisual = useMemo(() => {
    if (!trend) return null;
    const x1 = xForDoy(trend.startX);
    const y1 = yForScore(trend.startY);
    const x2 = xForDoy(trend.endX);
    const y2 = yForScore(trend.endY);
    const monthly = trend.deltaPerMonth;
    const direction = monthly >= 0.15 ? 'up' : monthly <= -0.15 ? 'down' : 'flat';
    const color =
      direction === 'up' ? '#10B981' : direction === 'down' ? '#F43F5E' : '#94A3B8';
    return { x1, y1, x2, y2, direction, color, monthly, deltaTotal: trend.deltaTotal };
  }, [trend, domainStart, domainEnd]);

  // Period stats
  const periodStats = useMemo(() => {
    if (visiblePoints.length === 0) {
      return { avg: null, best: null, worst: null, volatility: null };
    }
    const avg = visiblePoints.reduce((s, p) => s + p.score, 0) / visiblePoints.length;
    const best = visiblePoints.reduce((a, b) => (b.score > a.score ? b : a));
    const worst = visiblePoints.reduce((a, b) => (b.score < a.score ? b : a));
    const variance =
      visiblePoints.length > 1
        ? visiblePoints.reduce((acc, p) => acc + (p.score - avg) ** 2, 0) / visiblePoints.length
        : 0;
    return {
      avg,
      best,
      worst,
      volatility: visiblePoints.length > 1 ? Math.sqrt(variance) : null,
    };
  }, [visiblePoints]);

  // X-axis ticks adapted to period
  const xTicks = useMemo(() => {
    if (period === 'year') {
      return MONTHS.map((label, m) => ({
        x: xForDoy(monthStarts[m] + 1),
        labelX: xForDoy(monthStarts[m] + monthLengths[m] / 2),
        label,
      }));
    }
    if (period === 'month') {
      const len = monthLengths[selectedMonth];
      const marks = [1, 5, 10, 15, 20, 25, len].filter((d, idx, arr) => d <= len && arr.indexOf(d) === idx);
      return marks.map((day) => {
        const x = xForDoy(monthStarts[selectedMonth] + day);
        return { x, labelX: x, label: `${day}` };
      });
    }
    // 30d or 90d: generate ~6 evenly spaced calendar ticks
    const tickCount = 6;
    const step = Math.max(1, Math.round((domainEnd - domainStart) / (tickCount - 1)));
    const result: Array<{ x: number; labelX: number; label: string }> = [];
    for (let doy = domainStart; doy <= domainEnd; doy += step) {
      // convert doy to month/day
      let m = 0;
      while (m < 11 && monthStarts[m + 1] < doy) m++;
      const d = doy - monthStarts[m];
      const x = xForDoy(doy);
      result.push({ x, labelX: x, label: `${d} ${MONTHS[m]}` });
    }
    return result;
  }, [period, monthStarts, monthLengths, selectedMonth, domainStart, domainEnd]);

  // Active scrubbed point (defaults to latest visible point in inspector when not hovering)
  const activePoint = useMemo(() => {
    if (activeKey) {
      const found = plottedPoints.find((p) => p.key === activeKey);
      if (found) return found;
    }
    return null;
  }, [activeKey, plottedPoints]);

  const inspectorPoint = activePoint ?? (plottedPoints.length > 0 ? plottedPoints[plottedPoints.length - 1] : null);

  const inspectorTrendDelta = useMemo(() => {
    if (!inspectorPoint || !trend) return null;
    const expected = trend.slopePerDay * inspectorPoint.dayOfYear + trend.intercept;
    return inspectorPoint.score - expected;
  }, [inspectorPoint, trend]);

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (plottedPoints.length === 0 || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    if (relX < PAD_L - 12 || relX > W - PAD_R + 12) return;

    let nearest = plottedPoints[0];
    let minDist = Math.abs(nearest.x - relX);
    for (let i = 1; i < plottedPoints.length; i++) {
      const dist = Math.abs(plottedPoints[i].x - relX);
      if (dist < minDist) {
        minDist = dist;
        nearest = plottedPoints[i];
      }
    }
    setActiveKey(nearest.key);
  }

  function handlePlotClick() {
    if (activePoint && onPointActivate) {
      onPointActivate(activePoint.monthIndex, activePoint.day);
    }
  }

  const chartAnimKey = `${year}-${period}-${selectedMonth}-${bridgeGaps}`;
  const isDense = plottedPoints.length > 90;

  return (
    <section
      className="rounded-2xl border border-white/[0.08] bg-[#111520] overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.35)]"
      aria-label={`Courbe d'humeur ${year}`}
    >
      {/* Top Toolbar: Period selector + Overlay controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.06]">
        {/* Period segmented control */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#0B0E14] border border-white/[0.07]"
          role="group"
          aria-label="Période affichée"
        >
          {(
            [
              { id: 'year', label: 'Année' },
              { id: '90d', label: '90j' },
              { id: '30d', label: '30j' },
              { id: 'month', label: 'Mois' },
            ] as const
          ).map((item) => {
            const active = period === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPeriod(item.id);
                  setActiveKey(null);
                }}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hg-chart-period-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#1D2434] border border-white/[0.08]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Overlay toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Moving average toggle + window selector */}
          <div className="inline-flex items-center rounded-xl bg-[#0B0E14] border border-white/[0.07] p-0.5">
            <button
              type="button"
              onClick={() => setShowMovingAvg((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                showMovingAvg
                  ? 'bg-[#1D2434] text-[#38BDF8]'
                  : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`}
              aria-pressed={showMovingAvg}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Moy. mobile</span>
            </button>
            {showMovingAvg && (
              <div className="inline-flex items-center pl-1 pr-0.5 gap-0.5 border-l border-white/[0.06] ml-0.5">
                {([7, 14] as const).map((win) => (
                  <button
                    key={win}
                    type="button"
                    onClick={() => setMaWindow(win)}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                      maWindow === win
                        ? 'bg-[#38BDF8]/15 text-[#38BDF8] font-semibold'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {win}j
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowTrend((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              showTrend
                ? 'bg-[#1D2434] border-white/[0.12] text-[#F8FAFC]'
                : 'bg-[#0B0E14] border-white/[0.07] text-[#64748B] hover:text-[#CBD5E1]'
            }`}
            aria-pressed={showTrend}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Tendance</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMeanLine((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              showMeanLine
                ? 'bg-[#1D2434] border-white/[0.12] text-[#F8FAFC]'
                : 'bg-[#0B0E14] border-white/[0.07] text-[#64748B] hover:text-[#CBD5E1]'
            }`}
            aria-pressed={showMeanLine}
          >
            <Minus className="w-3.5 h-3.5" />
            <span>Moyenne</span>
          </button>

          <button
            type="button"
            onClick={() => setBridgeGaps((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              !bridgeGaps
                ? 'bg-[#1D2434] border-white/[0.12] text-[#F8FAFC]'
                : 'bg-[#0B0E14] border-white/[0.07] text-[#64748B] hover:text-[#CBD5E1]'
            }`}
            aria-pressed={!bridgeGaps}
            title="Afficher les jours manquants en pointillés"
          >
            <span>Coupures</span>
          </button>

          {hasPrevYear && (
            <button
              type="button"
              onClick={() => setShowPrevYear((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                showPrevYear
                  ? 'bg-[#1D2434] border-[#94A3B8]/40 text-[#F8FAFC]'
                  : 'bg-[#0B0E14] border-white/[0.07] text-[#64748B] hover:text-[#CBD5E1]'
              }`}
              aria-pressed={showPrevYear}
              title={`Superposer la courbe lissée de ${year - 1}`}
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">vs {year - 1}</span>
            </button>
          )}
        </div>
      </div>

      {/* Month selector strip when Month zoom is active */}
      {period === 'month' && (
        <div className="flex items-center gap-1 px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#0D111A] overflow-x-auto">
          {MONTHS.map((label, idx) => {
            const active = selectedMonth === idx;
            const hasEntries = allPoints.some((p) => p.monthIndex === idx);
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setSelectedMonth(idx);
                  setActiveKey(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#38BDF8] text-[#0B0E14] font-semibold'
                    : hasEntries
                      ? 'text-[#CBD5E1] hover:bg-white/[0.06]'
                      : 'text-[#475569] hover:text-[#94A3B8]'
                }`}
              >
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Live Inspector Header (never causes layout jump) */}
      {visiblePoints.length > 0 && inspectorPoint && (
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5 bg-[#0E121C] border-b border-white/[0.05]">
          <div className="flex items-center gap-3.5 min-w-0">
            <MoodFace score={inspectorPoint.score} size={42} showSparkles={false} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="font-mono tabular-nums text-xl font-bold text-[#F8FAFC]">
                  {inspectorPoint.score.toFixed(1)}
                  <span className="text-xs font-normal text-[#64748B] ml-0.5">/10</span>
                </span>
                <span
                  className="text-sm font-medium"
                  style={{ color: inspectorPoint.tier.color }}
                >
                  {inspectorPoint.tier.name}
                </span>
                <span className="text-xs text-[#64748B]">·</span>
                <span className="text-xs font-medium text-[#CBD5E1]">
                  {WEEKDAYS_FULL[inspectorPoint.weekday]} {inspectorPoint.day}{' '}
                  {MONTHS_FULL[inspectorPoint.monthIndex]}
                </span>
                {!activePoint && (
                  <span className="text-[11px] text-[#64748B]">(dernier jour noté)</span>
                )}
              </div>
              {inspectorPoint.note ? (
                <p className="text-xs text-[#94A3B8] truncate max-w-xl mt-0.5">
                  « {inspectorPoint.note} »
                </p>
              ) : (
                <p className="text-xs text-[#64748B] mt-0.5">
                  {activePoint
                    ? onPointActivate
                      ? 'Clique sur la courbe pour ouvrir cette journée.'
                      : 'Survole la courbe pour explorer chaque journée.'
                    : 'Survole ou glisse sur la courbe pour explorer chaque journée.'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            {showTrend && inspectorTrendDelta !== null && (
              <div className="text-right">
                <div className="text-[11px] text-[#64748B]">Écart à la tendance</div>
                <div
                  className={`font-mono tabular-nums font-semibold ${
                    inspectorTrendDelta >= 0.25
                      ? 'text-[#10B981]'
                      : inspectorTrendDelta <= -0.25
                        ? 'text-[#F43F5E]'
                        : 'text-[#CBD5E1]'
                  }`}
                >
                  {inspectorTrendDelta >= 0 ? '+' : ''}
                  {inspectorTrendDelta.toFixed(1)} pts
                </div>
              </div>
            )}

            {onPointActivate && (
              <button
                type="button"
                onClick={() => onPointActivate(inspectorPoint.monthIndex, inspectorPoint.day)}
                className="px-3 py-1.5 rounded-lg border border-white/[0.1] bg-[#161C2B] hover:bg-[#1D2538] text-xs font-medium text-[#E2E8F0] transition-colors cursor-pointer"
              >
                {readOnly ? 'Détail' : 'Modifier'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Chart Area or Empty State */}
      {visiblePoints.length === 0 ? (
        <div className="px-6 py-16 text-center flex flex-col items-center justify-center gap-4">
          <div className="opacity-80">
            <MoodFace score={7.5} size={64} showSparkles={false} />
          </div>
          <div className="space-y-1 max-w-sm">
            <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
              {period === 'month'
                ? `Aucune note en ${MONTHS_FULL[selectedMonth]} ${year}`
                : `Aucune note sur cette période`}
            </h3>
            <p className="text-sm text-[#94A3B8]">
              {readOnly
                ? 'Aucune journée notée sur cette fenêtre temporelle.'
                : 'Note quelques journées pour voir se dessiner ta courbe et sa tendance.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 pt-1">
            {period !== 'year' && allPoints.length > 0 && (
              <button
                type="button"
                onClick={() => setPeriod('year')}
                className="px-4 py-2 rounded-xl border border-white/[0.1] bg-[#161C2B] hover:bg-[#1E263A] text-sm font-medium text-[#E2E8F0] transition-colors cursor-pointer"
              >
                Voir toute l’année
              </button>
            )}
            {!readOnly && onRateToday && (
              <button
                type="button"
                onClick={onRateToday}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38BDF8] hover:bg-[#56CCF9] text-[#0B0E14] text-sm font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Noter aujourd’hui</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="px-2 sm:px-4 pt-3 pb-2">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto block select-none touch-none cursor-crosshair"
            role="img"
            aria-label={`Courbe d'évolution des notes en ${year}`}
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerMove}
            onPointerLeave={() => setActiveKey(null)}
            onClick={handlePlotClick}
          >
            <defs>
              {/* Mood spectrum vertical gradient mapped strictly to plot coordinates */}
              <linearGradient
                id="hg-spectrum-stroke"
                x1="0"
                y1={PAD_T}
                x2="0"
                y2={PAD_T + PLOT_H}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#3898F6" />
                <stop offset="18%" stopColor="#18A957" />
                <stop offset="35%" stopColor="#27BD6E" />
                <stop offset="52%" stopColor="#E8B639" />
                <stop offset="68%" stopColor="#E58A34" />
                <stop offset="84%" stopColor="#E34E4E" />
                <stop offset="100%" stopColor="#9D62E6" />
              </linearGradient>

              <linearGradient
                id="hg-spectrum-fill"
                x1="0"
                y1={PAD_T}
                x2="0"
                y2={PAD_T + PLOT_H}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#3898F6" stopOpacity="0.22" />
                <stop offset="45%" stopColor="#27BD6E" stopOpacity="0.11" />
                <stop offset="80%" stopColor="#E58A34" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#0B0E14" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines & Y axis labels */}
            {Y_TICKS.map((tick) => {
              const y = yForScore(tick);
              return (
                <g key={tick}>
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={y}
                    y2={y}
                    stroke={tick === 5 || tick === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.045)'}
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_L - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#64748B] text-[11px] font-mono"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Vertical grid separators & X axis labels */}
            {xTicks.map((t, idx) => (
              <g key={`${t.label}-${idx}`}>
                {idx > 0 && (
                  <line
                    x1={t.x}
                    x2={t.x}
                    y1={PAD_T}
                    y2={PAD_T + PLOT_H}
                    stroke="rgba(255,255,255,0.035)"
                    strokeWidth="1"
                  />
                )}
                <text
                  x={t.labelX}
                  y={H - 12}
                  textAnchor="middle"
                  className="fill-[#64748B] text-[11px] font-medium"
                >
                  {t.label}
                </text>
              </g>
            ))}

            {/* Optional horizontal Mean line */}
            {showMeanLine && periodStats.avg !== null && (
              <g>
                <line
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={yForScore(periodStats.avg)}
                  y2={yForScore(periodStats.avg)}
                  stroke="#94A3B8"
                  strokeOpacity="0.45"
                  strokeWidth="1.25"
                  strokeDasharray="4 4"
                />
                <text
                  x={W - PAD_R - 4}
                  y={yForScore(periodStats.avg) - 6}
                  textAnchor="end"
                  className="fill-[#94A3B8] text-[10px] font-mono"
                >
                  moy. {periodStats.avg.toFixed(1)}
                </text>
              </g>
            )}

            {/* Area fill underneath smooth spline */}
            {mainPaths.map((seg, i) =>
              seg.area ? (
                <motion.path
                  key={`area-${chartAnimKey}-${i}`}
                  d={seg.area}
                  fill="url(#hg-spectrum-fill)"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: showMovingAvg ? 0.55 : 0.95 }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
              ) : null,
            )}

            {/* Dashed gap bridges when bridgeGaps is disabled */}
            {gapBridges.map((b, i) => (
              <line
                key={`bridge-${i}`}
                x1={b.x1}
                y1={b.y1}
                x2={b.x2}
                y2={b.y2}
                stroke="rgba(148,163,184,0.28)"
                strokeWidth="1.25"
                strokeDasharray="3 5"
              />
            ))}

            {/* Primary daily smooth spline */}
            {mainPaths.map((seg, i) =>
              seg.count >= 2 ? (
                <motion.path
                  key={`line-${chartAnimKey}-${i}`}
                  d={seg.line}
                  fill="none"
                  stroke="url(#hg-spectrum-stroke)"
                  strokeWidth={showMovingAvg ? 1.85 : 2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: showMovingAvg ? 0.52 : 0.96 }}
                  transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : null,
            )}

            {/* Optional Previous Year Ghost Comparison Curve */}
            {showPrevYear && prevYearOverlay.path && (
              <motion.path
                key={`prev-${year}-${period}-${selectedMonth}`}
                d={prevYearOverlay.path}
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.48"
                strokeWidth="2"
                strokeDasharray="5 5"
                strokeLinecap="round"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4 }}
              />
            )}

            {/* Moving average overlay curve */}
            {showMovingAvg && movingAvgPath && (
              <motion.path
                key={`ma-${chartAnimKey}-${maWindow}`}
                d={movingAvgPath}
                fill="none"
                stroke="#F8FAFC"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.95 }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              />
            )}

            {/* OLS Linear Trendline */}
            {showTrend && trendVisual && (
              <motion.g
                key={`trend-${chartAnimKey}`}
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.15 }}
              >
                <line
                  x1={trendVisual.x1}
                  y1={trendVisual.y1}
                  x2={trendVisual.x2}
                  y2={trendVisual.y2}
                  stroke={trendVisual.color}
                  strokeWidth="2"
                  strokeDasharray="7 6"
                  strokeOpacity="0.88"
                />
                <circle
                  cx={trendVisual.x1}
                  cy={trendVisual.y1}
                  r="3.5"
                  fill={trendVisual.color}
                />
                <circle
                  cx={trendVisual.x2}
                  cy={trendVisual.y2}
                  r="3.5"
                  fill={trendVisual.color}
                />
              </motion.g>
            )}

            {/* Data points (subtle on dense full-year views, crisp on focused views) */}
            {plottedPoints.map((pt) => {
              const isActive = activePoint?.key === pt.key;
              const radius = isActive ? 6.5 : isDense ? 2.6 : 4;
              return (
                <g key={pt.key}>
                  {isActive && (
                    <>
                      <line
                        x1={pt.x}
                        x2={pt.x}
                        y1={PAD_T}
                        y2={PAD_T + PLOT_H}
                        stroke="rgba(248,250,252,0.22)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={12}
                        fill={pt.tier.color}
                        fillOpacity="0.18"
                      />
                    </>
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={radius}
                    fill={pt.tier.color}
                    stroke="#0B0E14"
                    strokeWidth={isActive ? 2.5 : 1.2}
                    opacity={isActive ? 1 : showMovingAvg && isDense ? 0.65 : 0.95}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Compact Analytical Footer Strip */}
      {visiblePoints.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] border-t border-white/[0.06] bg-[#0D111A]">
          <div className="px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Moyenne période</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="font-mono tabular-nums text-base font-bold text-[#F8FAFC]">
                {periodStats.avg?.toFixed(2)}
              </span>
              {showPrevYear && prevYearOverlay.avg !== null && periodStats.avg !== null ? (
                <span
                  className={`font-mono tabular-nums text-xs font-semibold ${
                    periodStats.avg - prevYearOverlay.avg >= 0
                      ? 'text-[#27BD6E]'
                      : 'text-[#E34E4E]'
                  }`}
                >
                  ({periodStats.avg - prevYearOverlay.avg >= 0 ? '+' : ''}
                  {(periodStats.avg - prevYearOverlay.avg).toFixed(2)} vs {year - 1})
                </span>
              ) : (
                <span className="text-xs text-[#64748B]">({visiblePoints.length} j)</span>
              )}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Tendance globale</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              {trendVisual ? (
                <>
                  {trendVisual.direction === 'up' && (
                    <ArrowUpRight className="w-4 h-4 text-[#10B981] shrink-0" />
                  )}
                  {trendVisual.direction === 'down' && (
                    <ArrowDownRight className="w-4 h-4 text-[#F43F5E] shrink-0" />
                  )}
                  {trendVisual.direction === 'flat' && (
                    <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  )}
                  <span
                    className="font-mono tabular-nums text-sm font-semibold"
                    style={{ color: trendVisual.color }}
                  >
                    {trendVisual.monthly >= 0 ? '+' : ''}
                    {trendVisual.monthly.toFixed(2)}
                    <span className="text-[11px] font-sans font-normal text-[#94A3B8] ml-1">
                      pts/mois
                    </span>
                  </span>
                </>
              ) : (
                <span className="text-xs text-[#64748B]">Pas assez de points</span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={!periodStats.best || !onPointActivate}
            onClick={() =>
              periodStats.best &&
              onPointActivate?.(periodStats.best.monthIndex, periodStats.best.day)
            }
            className="px-4 py-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer disabled:cursor-default"
          >
            <div className="text-[11px] uppercase tracking-wider text-[#64748B] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#38BDF8]" />
              <span>Pic de la période</span>
            </div>
            {periodStats.best && (
              <div className="mt-0.5 flex items-baseline gap-2">
                <span
                  className="font-mono tabular-nums text-base font-bold"
                  style={{ color: tierFor(periodStats.best.score).color }}
                >
                  {periodStats.best.score.toFixed(1)}
                </span>
                <span className="text-xs text-[#94A3B8]">
                  {periodStats.best.day} {MONTHS[periodStats.best.monthIndex]}
                </span>
              </div>
            )}
          </button>

          <div className="px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Amplitude (σ)</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="font-mono tabular-nums text-base font-bold text-[#F8FAFC]">
                {periodStats.volatility !== null ? `±${periodStats.volatility.toFixed(2)}` : '—'}
              </span>
              <span className="text-xs text-[#64748B]">
                {periodStats.volatility === null
                  ? ''
                  : periodStats.volatility < 1.1
                    ? 'très stable'
                    : periodStats.volatility < 2.0
                      ? 'équilibré'
                      : 'contrasté'}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export type { YearPoint };
