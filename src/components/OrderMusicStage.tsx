import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Disc3,
  EyeOff,
  GripVertical,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { motion, Reorder, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BLINDTEST_V2_GENRES } from '../shared/types.ts';
import type { OrderMusicItem, OrderRevealResult, RoomPhase } from '../shared/types.ts';

interface OrderMusicStageProps {
  questionId: string;
  genreLabel?: string;
  items: Omit<OrderMusicItem, 'rank'>[];
  phase: RoomPhase;
  hasAnswered: boolean;
  streamerMode?: boolean;
  hideChoiceLive?: boolean;
  revealOrderResults?: OrderRevealResult[];
  mySubmittedOrderIds?: string[];
  onUpdateDraft: (questionId: string, orderedIds: string[]) => void;
  onSubmitOrder: (orderedIds: string[]) => void;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function formatRankScore(rank: number): string {
  if (!Number.isFinite(rank) || rank <= 0) return '—';
  if (rank >= 1_000_000) return `${(rank / 1_000_000).toFixed(2)}M`;
  if (rank >= 1000) return `${Math.round(rank / 1000)}k`;
  return String(Math.round(rank));
}

function getSlotBadgeClass(slotIndex: number): string {
  if (slotIndex === 0) {
    return 'border-[#F0D68D]/65 bg-gradient-to-b from-[#F2D992] to-[#C1983D] text-[#171208] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]';
  }
  if (slotIndex === 1) {
    return 'border-slate-200/50 bg-gradient-to-b from-slate-200 to-slate-400 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]';
  }
  if (slotIndex === 2) {
    return 'border-[#D99B66]/55 bg-gradient-to-b from-[#DF9F67] to-[#9B6232] text-[#160D06] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]';
  }
  return 'border-white/15 bg-gradient-to-b from-[#2A3142] to-[#171C27] text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]';
}

const EQ_BARS = [
  { delay: 0, peaks: [0.35, 1, 0.45, 0.85, 0.35] },
  { delay: 0.12, peaks: [0.8, 0.4, 0.95, 0.5, 0.8] },
  { delay: 0.24, peaks: [0.45, 0.9, 0.35, 1, 0.45] },
  { delay: 0.08, peaks: [0.95, 0.5, 0.85, 0.4, 0.95] },
  { delay: 0.18, peaks: [0.5, 0.85, 0.4, 0.9, 0.5] },
];

function TrackMiniPlayer({
  trackId,
  title,
  coverUrl,
  isPlaying,
  progressRatio,
  elapsedSec,
  reducedMotion,
  onToggle,
}: {
  trackId: string;
  title: string;
  coverUrl?: string;
  isPlaying: boolean;
  progressRatio: number;
  elapsedSec: number;
  reducedMotion: boolean;
  onToggle: () => void;
}) {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progressRatio));
  const strokeOffset = circumference * (1 - clamped);

  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-label={isPlaying ? `Mettre en pause ${title}` : `Écouter un extrait de ${title}`}
      title={isPlaying ? 'Mettre en pause' : 'Écouter un extrait (30s)'}
      className={`group/player relative flex shrink-0 items-center gap-2 rounded-xl border px-2 py-1.5 transition-all cursor-pointer ${
        isPlaying
          ? 'border-[#E6C56F]/55 bg-[#1D222F] shadow-[0_0_16px_-4px_rgba(230,197,111,0.38)]'
          : 'border-white/12 bg-[#0A0D15]/90 hover:border-[#D6BE86]/45 hover:bg-[#141926]'
      }`}
    >
      {/* Circular mini vinyl cover + SVG progress halo */}
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
        <svg
          className="pointer-events-none absolute inset-0 h-11 w-11 -rotate-90"
          viewBox="0 0 44 44"
          aria-hidden="true"
        >
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="2.2"
          />
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke={isPlaying ? '#ECCB76' : 'rgba(255,255,255,0.18)'}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={isPlaying ? strokeOffset : circumference}
            className="transition-[stroke-dashoffset] duration-150"
          />
        </svg>

        <div
          className={`relative h-8 w-8 overflow-hidden rounded-full border border-white/20 bg-[#121622] ${
            isPlaying && !reducedMotion ? 'lequiz-vinyl-spin' : ''
          }`}
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#2B3345] to-[#121621]" />
          )}
          {/* Center vinyl spindle */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/45 bg-[#090C13]"
          />
        </div>

        {/* Play/Pause badge overlay */}
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border shadow-sm transition-transform group-hover/player:scale-110 ${
            isPlaying
              ? 'border-[#0B0E16] bg-[#ECCB76] text-[#171208]'
              : 'border-white/25 bg-[#1B2231] text-white'
          }`}
        >
          {isPlaying ? (
            <Pause className="h-2.5 w-2.5 fill-current" />
          ) : (
            <Play className="ml-0.5 h-2.5 w-2.5 fill-current" />
          )}
        </span>
      </div>

      {/* Equalizer bars + mini time */}
      <div className="hidden min-w-[44px] flex-col items-start justify-center sm:flex">
        <div className="flex h-4 items-end gap-[2.5px]" aria-hidden="true">
          {EQ_BARS.map((bar, idx) =>
            isPlaying && !reducedMotion ? (
              <motion.span
                key={`${trackId}-eq-${idx}`}
                animate={{ scaleY: bar.peaks }}
                transition={{
                  duration: 0.72,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  delay: bar.delay,
                  ease: 'easeInOut',
                }}
                style={{ transformOrigin: 'bottom' }}
                className="h-3.5 w-[3px] rounded-full bg-[#ECCB76]"
              />
            ) : (
              <span
                key={`${trackId}-eq-idle-${idx}`}
                className={`w-[3px] rounded-full transition-colors ${
                  isPlaying
                    ? 'h-3 bg-[#ECCB76]'
                    : idx === 1 || idx === 3
                      ? 'h-2 bg-slate-500/75 group-hover/player:bg-slate-300'
                      : 'h-1.5 bg-slate-600/70 group-hover/player:bg-slate-400'
                }`}
              />
            ),
          )}
        </div>
        <span
          className={`mt-0.5 font-mono text-[10px] font-semibold tabular-nums ${
            isPlaying ? 'text-[#ECCB76]' : 'text-slate-400 group-hover/player:text-slate-200'
          }`}
        >
          {isPlaying ? formatSec(elapsedSec) : 'Écouter'}
        </span>
      </div>
    </button>
  );
}

function parseHostOrderText(
  raw: string,
  items: Omit<OrderMusicItem, 'rank'>[],
): string[] | null {
  const count = items.length;
  if (count < 2) return null;
  const cleaned = raw.trim().replace(/^[!#\s]+/, '').replace(/[!?.\s]+$/, '');
  if (!cleaned) return null;
  const allowed = new RegExp(`^[1-${count}\\s,;:\\-_/|>→.#]+$`);
  if (!allowed.test(cleaned)) return null;
  const digits = cleaned.match(/\d/g);
  if (!digits || digits.length !== count) return null;
  const seen = new Set<number>();
  const orderedIds: string[] = [];
  for (const d of digits) {
    const n = Number(d);
    if (!Number.isInteger(n) || n < 1 || n > count || seen.has(n)) return null;
    seen.add(n);
    orderedIds.push(items[n - 1].id);
  }
  return orderedIds;
}

export function OrderMusicStage({
  questionId,
  genreLabel,
  items,
  phase,
  hasAnswered,
  streamerMode = false,
  hideChoiceLive = false,
  revealOrderResults,
  mySubmittedOrderIds,
  onUpdateDraft,
  onSubmitOrder,
}: OrderMusicStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [orderedIds, setOrderedIds] = useState<string[]>(() => items.map((item) => item.id));
  const [hasInteracted, setHasInteracted] = useState(false);
  const [streamerInput, setStreamerInput] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progressRatio, setProgressRatio] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const originalNumberById = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [items]);

  const genreEmoji = useMemo(() => {
    if (!genreLabel) return undefined;
    return BLINDTEST_V2_GENRES.find((g) => g.label === genreLabel)?.emoji;
  }, [genreLabel]);

  // Reset state cleanly when a new question starts
  useEffect(() => {
    setOrderedIds(items.map((item) => item.id));
    setHasInteracted(false);
    setStreamerInput('');
    setPlayingId(null);
    setProgressRatio(0);
    setElapsedSec(0);
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
  }, [questionId]);

  // Pause audio cleanly at phase transition (player can still replay tracks in REVEAL)
  useEffect(() => {
    if (phase === 'REVEAL' && audioRef.current && playingId) {
      audioRef.current.pause();
      setPlayingId(null);
    }
  }, [phase]);

  // Audio element lifecycle & cleanup
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audioRef.current = audio;

    const onTimeUpdate = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
      setElapsedSec(audio.currentTime || 0);
      setProgressRatio(Math.min(1, (audio.currentTime || 0) / dur));
    };

    const onEnded = () => {
      setPlayingId(null);
      setProgressRatio(0);
      setElapsedSec(0);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, []);

  const togglePlayTrack = (trackId: string, previewUrl: string) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingId === trackId) {
      audio.pause();
      setPlayingId(null);
      return;
    }

    audio.pause();
    audio.src = previewUrl;
    audio.currentTime = 0;
    setPlayingId(trackId);
    setProgressRatio(0);
    setElapsedSec(0);

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setPlayingId(null);
      });
    }
  };

  const queueDraftSync = (nextIds: string[], immediate = false) => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (immediate) {
      onUpdateDraft(questionId, nextIds);
      return;
    }
    draftTimerRef.current = setTimeout(() => {
      onUpdateDraft(questionId, nextIds);
    }, 180);
  };

  const handleReorder = (nextIds: string[]) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    setOrderedIds(nextIds);
    const shouldSyncImmediately = !hasInteracted;
    setHasInteracted(true);
    queueDraftSync(nextIds, shouldSyncImmediately);
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    const target = index + direction;
    if (target < 0 || target >= orderedIds.length) return;
    const next = [...orderedIds];
    [next[index], next[target]] = [next[target], next[index]];
    setOrderedIds(next);
    setHasInteracted(true);
    queueDraftSync(next, true);
  };

  const handleValidate = () => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    onSubmitOrder(orderedIds);
  };

  const parsedStreamerOrderIds = useMemo(
    () => parseHostOrderText(streamerInput, items),
    [streamerInput, items],
  );

  const handleStreamerInputChange = (val: string) => {
    setStreamerInput(val);
    const parsed = parseHostOrderText(val, items);
    if (parsed) {
      setOrderedIds(parsed);
      setHasInteracted(true);
      queueDraftSync(parsed, true);
    }
  };

  const handleToggleStreamerChip = (trackNum: number) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    const existingDigits: string[] = streamerInput.match(/\d/g) ?? [];
    const strNum = String(trackNum);
    const nextDigits = existingDigits.includes(strNum)
      ? existingDigits.filter((d) => d !== strNum)
      : [...existingDigits, strNum].slice(0, items.length);
    handleStreamerInputChange(nextDigits.join(' '));
  };

  const handleSubmitStreamerOrder = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (phase !== 'QUESTION' || hasAnswered || !parsedStreamerOrderIds) return;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    onSubmitOrder(parsedStreamerOrderIds);
  };

  const categoryPlaque = genreLabel ? (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
        streamerMode
          ? 'border-[#9146FF]/35 bg-[#151125]'
          : 'border-[#D6BE86]/35 bg-[#151A25]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
        <Disc3
          className={`h-4 w-4 shrink-0 ${
            streamerMode ? 'text-[#C49BFF]' : 'text-[#EAD08C]'
          }`}
        />
        <span className="text-slate-400">Catégorie musicale :</span>
        <strong className="inline-flex items-center gap-1.5 truncate font-display font-bold text-white">
          {genreEmoji && <span aria-hidden="true">{genreEmoji}</span>}
          <span>{genreLabel}</span>
        </strong>
      </div>
      <span className="font-mono text-[11px] font-semibold text-slate-400">
        Top All-Time Deezer · 1 min
      </span>
    </div>
  ) : null;

  // REVEAL VIEW: Official #1 -> #5 Deezer All-Time Ranking with popularity bars & personal diff
  if (phase === 'REVEAL' && revealOrderResults && revealOrderResults.length > 0) {
    const maxRank = Math.max(...revealOrderResults.map((r) => r.rank || 1), 1);
    const comparedOrder = mySubmittedOrderIds ?? (hasInteracted ? orderedIds : undefined);

    return (
      <div className="mt-5 space-y-3">
        {categoryPlaque}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider text-[#EAD08C]">
            <Trophy className="h-3.5 w-3.5" />
            Classement officiel All-Time {genreLabel ? `· ${genreLabel}` : ''}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            2 pts par musique bien placée
          </span>
        </div>

        <div className="space-y-2">
          {revealOrderResults.map((entry, idx) => {
            const mySlotIdx = comparedOrder ? comparedOrder.indexOf(entry.id) : -1;
            const isExactMatch = mySlotIdx === idx;
            const popRatio = Math.max(0.14, Math.min(1, entry.rank / maxRank));
            const isPlaying = playingId === entry.id;
            const originalNum = originalNumberById.get(entry.id);

            return (
              <motion.div
                key={entry.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: prefersReducedMotion ? 0 : idx * 0.05 }}
                className={`relative overflow-hidden rounded-xl border p-2.5 sm:p-3 ${
                  isExactMatch
                    ? 'border-emerald-400/50 bg-[#0F1E1A]/90'
                    : 'border-white/12 bg-[#0D111A]/90'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${getSlotBadgeClass(
                        idx,
                      )}`}
                    >
                      #{entry.correctPosition}
                    </span>

                    {streamerMode && originalNum && (
                      <span
                        title={`Numéro affiché pendant la manche : ${originalNum}`}
                        className="flex h-7 shrink-0 items-center justify-center rounded-md border border-[#9146FF]/40 bg-[#9146FF]/15 px-1.5 font-mono text-[11px] font-bold text-[#D4B8FF]"
                      >
                        N°{originalNum}
                      </span>
                    )}

                    <TrackMiniPlayer
                      trackId={entry.id}
                      title={entry.title}
                      coverUrl={entry.coverUrl}
                      isPlaying={isPlaying}
                      progressRatio={isPlaying ? progressRatio : 0}
                      elapsedSec={isPlaying ? elapsedSec : 0}
                      reducedMotion={prefersReducedMotion}
                      onToggle={() => togglePlayTrack(entry.id, entry.previewUrl)}
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-white">{entry.title}</p>
                      <p className="truncate text-xs text-slate-400">{entry.artist}</p>

                      {/* Animated Deezer Popularity Bar */}
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/55">
                          <motion.div
                            initial={prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }}
                            animate={{ scaleX: popRatio }}
                            transition={{
                              duration: 0.55,
                              delay: prefersReducedMotion ? 0 : 0.1 + idx * 0.06,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            style={{ transformOrigin: 'left' }}
                            className={`h-full w-full rounded-full ${
                              idx === 0
                                ? 'bg-gradient-to-r from-[#B89038] to-[#F0D68D]'
                                : isExactMatch
                                  ? 'bg-emerald-400'
                                  : 'bg-slate-400/75'
                            }`}
                          />
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-300">
                          {formatRankScore(entry.rank)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Personal placement feedback */}
                  {comparedOrder && mySlotIdx >= 0 && (
                    <div className="flex shrink-0 items-center">
                      {isExactMatch ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/18 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
                          <Check className="h-3 w-3 stroke-[3]" />
                          Bien placé (+2 pts)
                        </span>
                      ) : (
                        <span className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-slate-300">
                          Votre choix : #{mySlotIdx + 1}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  // STREAMER MODE ACTIVE QUESTION VIEW: Fixed 1 -> 5 numbered tracks so Twitch viewers always see 1..5
  if (streamerMode) {
    const selectedDigits: string[] = streamerInput.match(/\d/g) ?? [];

    return (
      <div className="mt-5 space-y-3">
        {categoryPlaque}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#D4B8FF]">
            Classez les numéros de la plus écoutée à la moins écoutée all-time
          </span>
          <span className="font-mono text-[11px] text-[#ADADB8]">
            Chat : <strong className="text-white">31524</strong> ·{' '}
            <strong className="text-white">3 1 5 2 4</strong> ·{' '}
            <strong className="text-white">3, 1, 5, 2, 4</strong>
          </span>
        </div>

        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const trackNumber = idx + 1;
            const isPlaying = playingId === item.id;

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors sm:px-3.5 ${
                  isPlaying
                    ? 'border-[#A970FF]/70 bg-[#1B1630]'
                    : 'border-[#9146FF]/28 bg-[#100E1B]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-base font-black tabular-nums ${
                      isPlaying
                        ? 'border-[#C49BFF] bg-[#9146FF] text-white shadow-[0_0_14px_rgba(145,70,255,0.45)]'
                        : 'border-[#9146FF]/45 bg-[#1B1530] text-[#D8C7FF]'
                    }`}
                  >
                    {trackNumber}
                  </span>

                  <TrackMiniPlayer
                    trackId={item.id}
                    title={item.title}
                    coverUrl={item.coverUrl}
                    isPlaying={isPlaying}
                    progressRatio={isPlaying ? progressRatio : 0}
                    elapsedSec={isPlaying ? elapsedSec : 0}
                    reducedMotion={prefersReducedMotion}
                    onToggle={() => togglePlayTrack(item.id, item.previewUrl)}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white sm:text-[15px]">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-[#ADADB8]">{item.artist}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Streamer Host Optional Answer Bar */}
        {phase === 'QUESTION' && !hasAnswered && (
          <form
            onSubmit={handleSubmitStreamerOrder}
            className="rounded-xl border border-[#9146FF]/25 bg-[#0D0B16]/90 p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#EFEFF1]">
                Votre réponse {hideChoiceLive ? '(masquée à l’écran)' : '(optionnelle)'}
              </span>
              {!hideChoiceLive && (
                <div className="flex items-center gap-1.5">
                  {items.map((it, idx) => {
                    const num = idx + 1;
                    const chosenIdx = selectedDigits.indexOf(String(num));
                    const picked = chosenIdx !== -1;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => handleToggleStreamerChip(num)}
                        className={`flex h-7 min-w-[28px] items-center justify-center gap-1 rounded-lg border px-2 font-mono text-xs font-bold transition-colors cursor-pointer ${
                          picked
                            ? 'border-[#C49BFF] bg-[#9146FF] text-white'
                            : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-[#9146FF]/60 hover:text-white'
                        }`}
                      >
                        <span>{num}</span>
                        {picked && (
                          <span className="text-[9px] opacity-80">#{chosenIdx + 1}</span>
                        )}
                      </button>
                    );
                  })}
                  {streamerInput && (
                    <button
                      type="button"
                      onClick={() => handleStreamerInputChange('')}
                      title="Effacer"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type={hideChoiceLive ? 'password' : 'text'}
                maxLength={24}
                value={streamerInput}
                onChange={(e) => handleStreamerInputChange(e.target.value)}
                placeholder="Ex : 31524 ou 3 1 5 2 4 ou 3, 1, 5, 2, 4"
                className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#9146FF]/30 bg-[#141023] px-3.5 py-2 font-mono text-sm text-white placeholder:font-sans placeholder:text-xs placeholder:text-slate-500 focus:border-[#A970FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!parsedStreamerOrderIds}
                className="arcade-btn-twitch inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Valider</span>
              </button>
            </div>
          </form>
        )}

        {phase === 'QUESTION' && hasAnswered && (
          hideChoiceLive ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#9146FF]/30 bg-[#100E1B] px-4 py-3 text-xs sm:text-sm text-[#D4D2E4]">
              <EyeOff className="h-4 w-4 shrink-0 text-[#A970FF]" />
              <span>
                Classement verrouillé et masqué pour le chat · Le chat continue de répondre
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[#9146FF]/35 bg-[#1B1630] px-4 py-3 text-xs font-bold text-[#D8C7FF]">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Classement verrouillé · Le chat continue de répondre</span>
            </div>
          )
        )}
      </div>
    );
  }

  // NORMAL MODE ACTIVE QUESTION VIEW: Drag-and-drop & Mini Players
  const canDrag = phase === 'QUESTION' && !hasAnswered;

  return (
    <div className="mt-5 space-y-3">
      {categoryPlaque}

      {/* Top guidance strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider text-[#EAD08C]">
          <ArrowUp className="h-3.5 w-3.5" />
          1. Plus écoutée all-time
        </span>
        <span className="text-slate-400">
          Glissez les titres · <strong className="text-slate-200">2 pts</strong> / musique bien placée
        </span>
      </div>

      {/* Draggable Brushed-Metal Track Rack */}
      <Reorder.Group
        axis="y"
        values={orderedIds}
        onReorder={handleReorder}
        className="space-y-2.5"
      >
        {orderedIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const isPlaying = playingId === id;

          return (
            <Reorder.Item
              key={id}
              value={id}
              dragListener={canDrag}
              whileDrag={
                prefersReducedMotion
                  ? undefined
                  : {
                      scale: 1.02,
                      zIndex: 30,
                      boxShadow: '0 20px 38px -12px rgba(0, 0, 0, 0.85)',
                    }
              }
              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
              className={`group relative flex items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2.5 select-none transition-colors sm:gap-3 sm:px-3.5 ${
                hasAnswered
                  ? 'border-[#D6BE86]/35 bg-[#151A25]/90'
                  : isPlaying
                    ? 'metallic-pad-active border-[#E6C56F]/50'
                    : 'metallic-pad-active'
              } ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                {/* Drag Grip + Dynamic Slot Badge (#1 - #5) */}
                <div className="flex shrink-0 items-center gap-1.5">
                  {canDrag && (
                    <GripVertical
                      aria-hidden="true"
                      className="h-4 w-4 text-slate-500 transition-colors group-hover:text-slate-300"
                    />
                  )}
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${getSlotBadgeClass(
                      idx,
                    )}`}
                  >
                    #{idx + 1}
                  </motion.span>
                </div>

                {/* Animated Mini Audio Player */}
                <TrackMiniPlayer
                  trackId={item.id}
                  title={item.title}
                  coverUrl={item.coverUrl}
                  isPlaying={isPlaying}
                  progressRatio={isPlaying ? progressRatio : 0}
                  elapsedSec={isPlaying ? elapsedSec : 0}
                  reducedMotion={prefersReducedMotion}
                  onToggle={() => togglePlayTrack(item.id, item.previewUrl)}
                />

                {/* Track Title & Artist */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white sm:text-[15px]">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {item.artist}
                  </p>
                </div>
              </div>

              {/* Accessible Quick Reorder Arrows */}
              {canDrag && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="flex shrink-0 flex-col gap-1 sm:flex-row"
                >
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveItem(idx, -1);
                    }}
                    aria-label={`Monter ${item.title}`}
                    title="Monter"
                    className="metallic-steel-btn-secondary flex h-7 w-7 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedIds.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveItem(idx, 1);
                    }}
                    aria-label={`Descendre ${item.title}`}
                    title="Descendre"
                    className="metallic-steel-btn-secondary flex h-7 w-7 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>

      {/* Bottom anchor & Submit CTA */}
      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-slate-400">
          <ArrowDown className="h-3.5 w-3.5" />
          {orderedIds.length}. Moins écoutée all-time
        </span>

        {phase === 'QUESTION' && !hasAnswered ? (
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            onClick={handleValidate}
            className="metallic-steel-btn-primary inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold cursor-pointer sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Valider mon classement</span>
          </motion.button>
        ) : phase === 'QUESTION' && hasAnswered ? (
          <span className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D6BE86]/35 bg-[#191E2A] px-4 py-2.5 text-xs font-bold text-[#EAD08C]">
            <Lock className="h-3.5 w-3.5" />
            <span>Classement verrouillé · En attente des joueurs</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
