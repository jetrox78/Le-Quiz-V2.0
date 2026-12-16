import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  Lock,
  MessageSquareText,
  Pause,
  Play,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import {
  MONTHS,
  MONTHS_FULL,
  TIERS,
  buildYearPoints,
  dayKey,
  isoDay,
  tierFor,
  type ChartEntryLike,
} from '../humographTheme';
import { MoodFace } from './MoodFace';

export interface HumographYearGridProps {
  year: number;
  entries: Record<string, ChartEntryLike>;
  monthLengths: number[];
  today: Date;
  todayIso: string;
  firstEntryDate: string | null;
  readOnly?: boolean;
  justSavedKey?: string | null;
  onSelectDay: (monthIndex: number, day: number) => void;
}

interface HoveredCell {
  monthIndex: number;
  day: number;
  entry: ChartEntryLike | null;
  isLocked: boolean;
  isFuture: boolean;
}

export function HumographYearGrid({
  year,
  entries,
  monthLengths,
  today,
  todayIso,
  firstEntryDate,
  readOnly = false,
  justSavedKey = null,
  onSelectDay,
}: HumographYearGridProps) {
  const reducedMotion = useReducedMotion();
  const [activeTierId, setActiveTierId] = useState<string | null>(null);
  const [hovered, setHovered] = useState<HoveredCell | null>(null);

  // Timelapse Replay state ("Rejouer l'année")
  const [replayActive, setReplayActive] = useState(false);
  const [replayPaused, setReplayPaused] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(2);

  const orderedPoints = useMemo(
    () => buildYearPoints(year, entries, monthLengths),
    [year, entries, monthLengths],
  );

  // Stop replay cleanly on year switch
  useEffect(() => {
    setReplayActive(false);
    setReplayPaused(false);
    setReplayIndex(0);
  }, [year]);

  // Replay timer loop
  useEffect(() => {
    if (!replayActive || replayPaused || orderedPoints.length === 0) return;
    if (replayIndex >= orderedPoints.length) {
      setReplayPaused(true);
      return;
    }
    const baseMs = orderedPoints.length > 180 ? 55 : orderedPoints.length > 80 ? 85 : 130;
    const intervalMs = Math.max(22, Math.round(baseMs / (replaySpeed / 2)));
    const id = window.setTimeout(() => {
      setReplayIndex((idx) => Math.min(orderedPoints.length, idx + 1));
    }, intervalMs);
    return () => window.clearTimeout(id);
  }, [replayActive, replayPaused, replayIndex, orderedPoints.length, replaySpeed]);

  const replayVisibleSet = useMemo(() => {
    if (!replayActive) return null;
    const set = new Set<string>();
    for (let i = 0; i < replayIndex && i < orderedPoints.length; i++) {
      set.add(orderedPoints[i].key);
    }
    return set;
  }, [replayActive, replayIndex, orderedPoints]);

  const replayLatestPoint =
    replayActive && replayIndex > 0 ? orderedPoints[replayIndex - 1] ?? null : null;

  const replayRunningAvg = useMemo(() => {
    if (!replayActive || replayIndex === 0) return null;
    let sum = 0;
    const limit = Math.min(replayIndex, orderedPoints.length);
    for (let i = 0; i < limit; i++) sum += orderedPoints[i].score;
    return sum / limit;
  }, [replayActive, replayIndex, orderedPoints]);

  function startReplay() {
    if (orderedPoints.length < 2) return;
    setActiveTierId(null);
    setReplayActive(true);
    setReplayPaused(false);
    setReplayIndex(1);
  }

  function stopReplay() {
    setReplayActive(false);
    setReplayPaused(false);
    setReplayIndex(0);
  }

  const tierCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of TIERS) map.set(t.id, 0);
    for (const entry of Object.values(entries)) {
      const t = tierFor(entry.score);
      map.set(t.id, (map.get(t.id) ?? 0) + 1);
    }
    return map;
  }, [entries]);

  const monthAverages = useMemo(() => {
    return Array.from({ length: 12 }, (_, m) => {
      let sum = 0;
      let count = 0;
      for (let d = 1; d <= monthLengths[m]; d++) {
        const key = dayKey(m, d);
        if (replayVisibleSet && !replayVisibleSet.has(key)) continue;
        const entry = entries[key];
        if (entry) {
          sum += entry.score;
          count += 1;
        }
      }
      return count > 0 ? sum / count : null;
    });
  }, [entries, monthLengths, replayVisibleSet]);

  const isCurrentYear = year === today.getFullYear();

  return (
    <section
      className="rounded-2xl border border-white/[0.08] bg-[#0E1119] overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.4)]"
      aria-label={`Grille annuelle ${year}`}
    >
      {/* Top Toolbar: Classic Mood Legend Filter + Replay Year Button */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3.5 border-b border-white/[0.06] bg-[#111520]">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrer par humeur"
        >
          {TIERS.map((tier) => {
            const count = tierCounts.get(tier.id) ?? 0;
            const isSelected = activeTierId === tier.id;
            const isDimmed = activeTierId !== null && !isSelected;
            return (
              <button
                key={tier.id}
                type="button"
                disabled={replayActive}
                onClick={() => setActiveTierId((prev) => (prev === tier.id ? null : tier.id))}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                  isSelected
                    ? 'bg-[#1A2133] border-white/[0.22] text-[#F8FAFC]'
                    : 'bg-transparent border-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.05]'
                } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                aria-pressed={isSelected}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: tier.color }}
                />
                <span className="font-medium">{tier.shortName}</span>
                <span className="font-mono tabular-nums text-[11px] text-[#64748B]">{count}</span>
              </button>
            );
          })}
          {activeTierId && (
            <button
              type="button"
              onClick={() => setActiveTierId(null)}
              className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-[#F8FAFC] px-2 py-1 rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Fun Feature: Timelapse Replay Button */}
        {orderedPoints.length >= 2 && (
          <div className="flex items-center gap-1.5">
            {!replayActive ? (
              <button
                type="button"
                onClick={startReplay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182032] hover:bg-[#212C44] border border-white/[0.09] text-xs font-medium text-[#E2E8F0] transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#3898F6] fill-[#3898F6]" />
                <span>Rejouer l’année</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1 rounded-xl bg-[#0B0E14] border border-white/[0.1] p-1">
                <button
                  type="button"
                  onClick={() => {
                    if (replayIndex >= orderedPoints.length) {
                      setReplayIndex(1);
                      setReplayPaused(false);
                    } else {
                      setReplayPaused((p) => !p);
                    }
                  }}
                  className="px-2 py-1 rounded-lg text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.08] inline-flex items-center gap-1 cursor-pointer"
                >
                  {replayIndex >= orderedPoints.length ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 text-[#3898F6]" />
                      <span>Relancer</span>
                    </>
                  ) : replayPaused ? (
                    <>
                      <Play className="w-3.5 h-3.5 text-[#3898F6]" />
                      <span>Reprendre</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5 text-[#E8B639]" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
                <div className="h-4 w-px bg-white/[0.08]" />
                {([1, 2, 4] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setReplaySpeed(sp)}
                    className={`px-1.5 py-1 rounded-md font-mono text-[11px] transition-colors cursor-pointer ${
                      replaySpeed === sp
                        ? 'bg-[#3898F6]/20 text-[#3898F6] font-bold'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={stopReplay}
                  aria-label="Arrêter le replay"
                  className="p-1 rounded-lg text-[#94A3B8] hover:text-[#FDA4AF] hover:bg-[#E34E4E]/15 cursor-pointer ml-0.5"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Replay Ribbon OR Pinned Hover Inspector Ribbon */}
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-12 bg-[#0B0E15] border-b border-white/[0.05] text-xs">
        {replayActive && replayLatestPoint ? (
          <div className="flex items-center justify-between gap-4 w-full min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <MoodFace score={replayLatestPoint.score} size={28} showSparkles={false} />
              <span className="font-semibold text-[#F8FAFC] shrink-0">
                {replayLatestPoint.day} {MONTHS_FULL[replayLatestPoint.monthIndex]} {year}
              </span>
              <span
                className="font-mono tabular-nums font-bold shrink-0"
                style={{ color: tierFor(replayLatestPoint.score).color }}
              >
                {replayLatestPoint.score.toFixed(1)}
              </span>
              {replayLatestPoint.note && !readOnly && (
                <span className="text-[#94A3B8] truncate hidden md:inline">
                  — « {replayLatestPoint.note} »
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {replayRunningAvg !== null && (
                <span className="text-[#94A3B8] hidden sm:inline">
                  Moy.{' '}
                  <strong className="font-mono tabular-nums text-[#F8FAFC]">
                    {replayRunningAvg.toFixed(2)}
                  </strong>
                </span>
              )}
              <div className="w-24 sm:w-32 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3898F6] transition-all duration-100"
                  style={{
                    width: `${Math.round((replayIndex / Math.max(1, orderedPoints.length)) * 100)}%`,
                  }}
                />
              </div>
              <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
                {replayIndex}/{orderedPoints.length}
              </span>
            </div>
          </div>
        ) : hovered ? (
          <div className="flex items-center gap-3 min-w-0">
            {hovered.entry ? (
              <MoodFace score={hovered.entry.score} size={28} showSparkles={false} />
            ) : (
              <span className="w-7 h-7 rounded-full border border-dashed border-white/[0.15] inline-flex items-center justify-center text-[#64748B]">
                {hovered.isLocked ? <Lock className="w-3.5 h-3.5" /> : '·'}
              </span>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold text-[#F8FAFC] shrink-0">
                {hovered.day} {MONTHS_FULL[hovered.monthIndex]} {year}
              </span>
              {hovered.entry ? (
                <>
                  <span className="text-[#475569]">·</span>
                  <span
                    className="font-mono tabular-nums font-bold shrink-0"
                    style={{ color: tierFor(hovered.entry.score).color }}
                  >
                    {hovered.entry.score.toFixed(1)}/10
                  </span>
                  <span className="text-[#94A3B8] shrink-0 hidden sm:inline">
                    {tierFor(hovered.entry.score).name}
                  </span>
                  {hovered.entry.note && (
                    <span className="text-[#94A3B8] truncate hidden md:inline">
                      — « {hovered.entry.note} »
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[#64748B]">
                  {hovered.isFuture
                    ? 'Jour à venir'
                    : hovered.isLocked
                      ? 'Antérieur à la première note'
                      : readOnly
                        ? 'Journée non notée'
                        : 'Cliquer pour noter cette journée'}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full gap-4">
            <span className="text-[#64748B]">
              {readOnly
                ? 'Clique sur une case colorée pour voir le détail de la journée.'
                : 'Survole les cases ou clique pour noter une journée.'}
            </span>
            <div className="hidden sm:flex items-center gap-3.5 text-[11px] text-[#64748B] shrink-0">
              {!readOnly && (
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquareText className="w-3 h-3 text-[#94A3B8]" />
                  <span>Point = note écrite</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[4px] border-[1.5px] border-[#3898F6]" />
                <span>Aujourd’hui</span>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Classic 12 x 31 Chunky Tile Matrix */}
      <div className="overflow-x-auto px-3 sm:px-5 py-4">
        <div key={year} className="min-w-[680px]">
          {/* Month Headers */}
          <div className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] gap-1.5 mb-2">
            <div />
            {MONTHS.map((m, idx) => {
              const isCurrentMonth = isCurrentYear && today.getMonth() === idx;
              const isHoveredCol = hovered?.monthIndex === idx;
              return (
                <div
                  key={m}
                  className={`text-center text-xs font-semibold py-1 rounded-md transition-colors ${
                    isHoveredCol
                      ? 'text-[#F8FAFC] bg-white/[0.07]'
                      : isCurrentMonth
                        ? 'text-[#3898F6]'
                        : 'text-[#CBD5E1]'
                  }`}
                >
                  {m}
                </div>
              );
            })}
          </div>

          {/* 31 Day Rows */}
          <div className="space-y-1.5">
            {Array.from({ length: 31 }, (_, rowIdx) => {
              const day = rowIdx + 1;
              const isHoveredRow = hovered?.day === day;
              return (
                <div
                  key={day}
                  className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] gap-1.5 items-center"
                >
                  <div
                    className={`text-right pr-2 font-mono tabular-nums text-[11px] select-none transition-colors ${
                      isHoveredRow ? 'text-[#F8FAFC] font-bold' : 'text-[#64748B]'
                    }`}
                  >
                    {day}
                  </div>
                  {Array.from({ length: 12 }, (_, m) => {
                    const valid = day <= monthLengths[m];
                    if (!valid) {
                      return <div key={m} className="h-[34px]" aria-hidden="true" />;
                    }

                    const key = dayKey(m, day);
                    const iso = isoDay(year, m, day);
                    const rawEntry = entries[key] ?? null;

                    // During timelapse replay, hide rated entries not yet reached
                    const entry =
                      replayVisibleSet && rawEntry && !replayVisibleSet.has(key)
                        ? null
                        : rawEntry;

                    const isToday = iso === todayIso;
                    const isFuture = iso > todayIso;
                    const isBeforeStart =
                      firstEntryDate !== null && iso < firstEntryDate && !rawEntry;
                    const isLocked = isFuture || isBeforeStart;
                    const tier = entry ? tierFor(entry.score) : null;

                    const dimmedByFilter =
                      !replayActive &&
                      activeTierId !== null &&
                      (!tier || tier.id !== activeTierId);
                    const highlightedByFilter =
                      !replayActive && activeTierId !== null && tier?.id === activeTierId;

                    const isJustPopped =
                      justSavedKey === key ||
                      (replayActive && replayLatestPoint?.key === key);

                    const canClick = !replayActive && (readOnly ? Boolean(entry) : !isLocked);

                    // Smooth diagonal wave delay (capped nicely so it feels snappy)
                    const waveDelayMs = Math.min(340, m * 18 + rowIdx * 6);

                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={!canClick}
                        onClick={() => canClick && onSelectDay(m, day)}
                        onMouseEnter={() =>
                          !replayActive &&
                          setHovered({ monthIndex: m, day, entry, isLocked, isFuture })
                        }
                        onFocus={() =>
                          !replayActive &&
                          setHovered({ monthIndex: m, day, entry, isLocked, isFuture })
                        }
                        onMouseLeave={() => !replayActive && setHovered(null)}
                        aria-label={`${day} ${MONTHS_FULL[m]} ${year}${
                          entry ? `, note ${entry.score.toFixed(1)} sur 10` : ', non noté'
                        }`}
                        className={[
                          'hg-tile h-[34px] rounded-[7px] font-mono tabular-nums text-[13px] font-bold flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3898F6]',
                          !reducedMotion && !replayActive ? 'hg-tile-wave' : '',
                          tier ? 'hg-tile-rated text-white' : isBeforeStart ? 'hg-tile-locked' : 'hg-tile-empty',
                          canClick ? 'hg-tile-interactive cursor-pointer' : 'cursor-default',
                          isJustPopped ? 'hg-tile-pop' : '',
                          dimmedByFilter ? 'opacity-20 scale-[0.94]' : '',
                          highlightedByFilter ? 'scale-[1.03] z-[3]' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{
                          ['--hg-delay' as string]: `${waveDelayMs}ms`,
                          ...(tier
                            ? {
                                backgroundColor: tier.color,
                                border: isToday ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.08)',
                              }
                            : isToday
                              ? {
                                  backgroundColor: '#121826',
                                  border: '1.5px solid #3898F6',
                                }
                              : undefined),
                        }}
                      >
                        {entry && <span>{entry.score.toFixed(1)}</span>}
                        {entry?.note && !readOnly && (
                          <span
                            className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white/85 shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Monthly Averages Footer Row */}
          <div className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] gap-1.5 mt-4 pt-3.5 border-t border-white/[0.06] items-end">
            <div className="text-right pr-2 text-[10px] font-medium text-[#64748B]">Moy</div>
            {monthAverages.map((avg, m) => {
              const tier = avg !== null ? tierFor(avg) : null;
              return (
                <div key={m} className="flex flex-col items-center gap-1.5">
                  <span
                    className="font-mono tabular-nums text-xs font-bold"
                    style={{ color: tier ? tier.color : '#475569' }}
                  >
                    {avg !== null ? avg.toFixed(1) : '—'}
                  </span>
                  <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    {avg !== null && tier && (
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(8, (avg / 10) * 100)}%`,
                          backgroundColor: tier.color,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
