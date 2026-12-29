import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Disc3,
  GripVertical,
  Lock,
  MessageSquare,
  Pause,
  Play,
  Trophy,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { BLINDTEST_V2_GENRES } from '../shared/types.ts';
import type { OrderMusicItem, OrderRevealResult, RoomPhase } from '../shared/types.ts';
import { getPersistentMediaAudio } from '../utils/mediaAudioUnlock.ts';
import { useProgressiveOrderReveal } from '../utils/useProgressiveOrderReveal.ts';
import { useSmoothSortable } from '../utils/useSmoothSortable.ts';

interface OrderMusicStageProps {
  questionId: string;
  genreLabel?: string;
  orderCriterion?: 'streams' | 'views' | 'year' | 'rating';
  items: Omit<OrderMusicItem, 'rank' | 'metricValue' | 'metricDisplay'>[];
  phase: RoomPhase;
  hasAnswered: boolean;
  streamerMode?: boolean;
  hideChoiceLive?: boolean;
  revealOrderResults?: OrderRevealResult[];
  mySubmittedOrderIds?: string[];
  onLocalDraftChange?: (questionId: string, orderedIds: string[]) => void;
  onUpdateDraft: (questionId: string, orderedIds: string[]) => void;
  onSubmitOrder: (orderedIds: string[]) => void;
}

const VOLUME_STORAGE_KEY = 'lequiz-audio-volume';
const MUTED_STORAGE_KEY = 'lequiz-audio-muted';

function getInitialVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed;
    }
  } catch {
    // ignore storage failures
  }
  return 0.85;
}

function getInitialMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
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

function buildExampleSequence(count: number): { compact: string; spaced: string } {
  const sample =
    count === 5
      ? [3, 1, 5, 2, 4]
      : count === 4
        ? [3, 1, 4, 2]
        : count === 3
          ? [2, 3, 1]
          : Array.from({ length: count }, (_, i) => count - i);
  return {
    compact: sample.join(''),
    spaced: sample.join(' '),
  };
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
  compact = false,
  onToggle,
}: {
  trackId: string;
  title: string;
  coverUrl?: string;
  isPlaying: boolean;
  progressRatio: number;
  elapsedSec: number;
  reducedMotion: boolean;
  compact?: boolean;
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
      className={`group/player relative flex shrink-0 items-center gap-2 rounded-xl border transition-all cursor-pointer ${
        compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
      } ${
        isPlaying
          ? 'border-[#E6C56F]/65 bg-[#1D222F] shadow-[0_4px_12px_rgba(0,0,0,0.65)]'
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
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              className="pointer-events-none h-full w-full select-none object-cover [-webkit-user-drag:none]"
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
      {!compact && (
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
      )}
    </button>
  );
}

function OrderMusicRow({
  id,
  idx,
  total,
  item,
  isPlaying,
  progressRatio,
  elapsedSec,
  fixedNumber,
  canDrag,
  hasAnswered,
  isDragging,
  streamerMode,
  prefersReducedMotion,
  setItemRef,
  handleProps,
  rowProps,
  onTogglePlay,
  onMove,
}: {
  id: string;
  idx: number;
  total: number;
  item: Omit<OrderMusicItem, 'rank'>;
  isPlaying: boolean;
  progressRatio: number;
  elapsedSec: number;
  fixedNumber?: number;
  canDrag: boolean;
  hasAnswered: boolean;
  isDragging: boolean;
  streamerMode: boolean;
  prefersReducedMotion: boolean;
  setItemRef: (id: string, el: HTMLElement | null) => void;
  handleProps: Record<string, unknown>;
  rowProps: Record<string, unknown>;
  onTogglePlay: () => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  return (
    <div
      ref={(el) => setItemRef(id, el)}
      data-dragging={isDragging ? 'true' : undefined}
      {...(canDrag ? rowProps : {})}
      className={`group relative flex items-center justify-between gap-2 rounded-xl border px-2 py-2.5 select-none sm:gap-3 sm:px-3.5 ${
        isDragging
          ? streamerMode
            ? 'border-[#A970FF]/75 bg-[#1E1736] shadow-[0_14px_28px_rgba(0,0,0,0.6)] transition-none'
            : 'border-[#E6C56F]/65 bg-[#1B2233] shadow-[0_14px_28px_rgba(0,0,0,0.6)] transition-none'
          : streamerMode
            ? hasAnswered
              ? 'border-[#9146FF]/35 bg-[#151126]/90 transition-colors'
              : isPlaying
                ? 'border-[#A970FF]/70 bg-[#1B1630] transition-colors'
                : 'border-[#9146FF]/30 bg-[#100E1B] hover:border-[#A970FF]/55 transition-colors'
            : hasAnswered
              ? 'border-[#D6BE86]/35 bg-[#151A25]/90 transition-colors'
              : isPlaying
                ? 'metallic-pad-active border-[#E6C56F]/50 transition-colors'
                : 'metallic-pad-active transition-colors'
      } ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
        {/* Expanded Drag Grip + Dynamic Ranking Slot Badge (#1 - #5) */}
        <div
          {...(canDrag ? handleProps : {})}
          className={`flex shrink-0 items-center gap-1 ${
            canDrag
              ? 'min-h-[48px] -my-2.5 -ml-2 py-2.5 pl-2 pr-1.5 touch-none select-none cursor-grab active:cursor-grabbing sm:gap-1.5 sm:-ml-2.5 sm:pl-2.5 sm:pr-2'
              : 'sm:gap-1.5'
          }`}
        >
          {canDrag && (
            <GripVertical
              aria-hidden="true"
              className={`h-4 w-4 transition-colors ${
                isDragging ? 'text-white' : 'text-slate-400 group-hover:text-slate-300'
              }`}
            />
          )}
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums transition-colors duration-150 ${getSlotBadgeClass(
              idx,
            )}`}
          >
            #{idx + 1}
          </span>
        </div>

        {/* Fixed Viewer Number Badge — Streamer Mode ONLY (stays bound to track even when reordered) */}
        {streamerMode && fixedNumber !== undefined && (
          <span
            title={`Numéro fixe pour le chat Twitch : ${fixedNumber}`}
            className={`flex h-9 min-w-[38px] shrink-0 items-center justify-center rounded-xl border px-1.5 font-mono text-xs font-black tabular-nums transition-colors sm:min-w-[44px] sm:px-2 sm:text-sm ${
              isPlaying
                ? 'border-[#C49BFF] bg-[#772CE8] text-white'
                : 'border-[#A970FF]/60 bg-[#9146FF]/22 text-[#EFE7FF]'
            }`}
          >
            N°{fixedNumber}
          </span>
        )}

        {/* Animated Mini Audio Player */}
        <TrackMiniPlayer
          trackId={item.id}
          title={item.title}
          coverUrl={item.coverUrl}
          isPlaying={isPlaying}
          progressRatio={progressRatio}
          elapsedSec={elapsedSec}
          reducedMotion={prefersReducedMotion}
          onToggle={onTogglePlay}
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
        <div className="flex shrink-0 flex-row items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={(e) => {
              e.stopPropagation();
              onMove(idx, -1);
            }}
            aria-label={`Monter ${item.title}`}
            title="Monter"
            className="metallic-steel-btn-secondary flex h-10 w-10 items-center justify-center rounded-lg active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-8 sm:w-8"
          >
            <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
          <button
            type="button"
            disabled={idx === total - 1}
            onClick={(e) => {
              e.stopPropagation();
              onMove(idx, 1);
            }}
            aria-label={`Descendre ${item.title}`}
            title="Descendre"
            className="metallic-steel-btn-secondary flex h-10 w-10 items-center justify-center rounded-lg active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 cursor-pointer sm:h-8 sm:w-8"
          >
            <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export const OrderMusicStage = memo(function OrderMusicStage({
  questionId,
  genreLabel,
  orderCriterion = 'streams',
  items,
  phase,
  hasAnswered,
  streamerMode = false,
  revealOrderResults,
  mySubmittedOrderIds,
  onLocalDraftChange,
  onUpdateDraft,
  onSubmitOrder,
}: OrderMusicStageProps) {
  const isYearMode = orderCriterion === 'year';
  const isViewsMode = orderCriterion === 'views';
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isCoarsePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches,
  );
  const [orderedIds, setOrderedIds] = useState<string[]>(() => items.map((item) => item.id));
  const [hasInteracted, setHasInteracted] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeTrackRef = useRef<{ id: string; url: string; retriedFresh: boolean } | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlushRef = useRef<{ questionId: string; orderedIds: string[] } | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progressRatio, setProgressRatio] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [volume, setVolume] = useState<number>(getInitialVolume);
  const [muted, setMuted] = useState<boolean>(getInitialMuted);

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  // Fixed 1..N number per track based on initial server order (never moves on drag)
  const originalNumberById = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [items]);

  const genreEmoji = useMemo(() => {
    if (!genreLabel) return undefined;
    return BLINDTEST_V2_GENRES.find((g) => g.label === genreLabel)?.emoji;
  }, [genreLabel]);

  const exampleSeq = useMemo(() => buildExampleSequence(items.length), [items.length]);

  const comparedOrder = useMemo(() => {
    if (!revealOrderResults || revealOrderResults.length === 0) return undefined;
    if (mySubmittedOrderIds && mySubmittedOrderIds.length === revealOrderResults.length) {
      return mySubmittedOrderIds;
    }
    return hasInteracted ? orderedIds : undefined;
  }, [revealOrderResults, mySubmittedOrderIds, hasInteracted, orderedIds]);

  const { revealedCount, activeIndex, liveCorrectCount, isComplete, skipReveal } =
    useProgressiveOrderReveal({
      enabled: phase === 'REVEAL' && Boolean(revealOrderResults && revealOrderResults.length > 0),
      questionId,
      revealOrderResults,
      comparedOrder,
      prefersReducedMotion,
      muteStepSfx: Boolean(playingId),
    });

  const effectiveVolume = muted ? 0 : volume;
  const volumePct = Math.round(effectiveVolume * 100);

  // Reset state cleanly when a new question starts
  useEffect(() => {
    setOrderedIds(items.map((item) => item.id));
    setHasInteracted(false);
    setPlayingId(null);
    setProgressRatio(0);
    setElapsedSec(0);
    activeTrackRef.current = null;
    pendingFlushRef.current = null;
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
    const audio = getPersistentMediaAudio('order');
    audio.dataset.active = '1';
    audio.preload = 'none';
    audio.volume = muted ? 0 : volume;
    audio.muted = muted;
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

    const onError = () => {
      const current = activeTrackRef.current;
      if (
        current &&
        !current.retriedFresh &&
        current.url.startsWith('/api/deezer/preview/') &&
        !current.url.includes('fresh=1')
      ) {
        current.retriedFresh = true;
        const freshUrl = `${current.url}${current.url.includes('?') ? '&' : '?'}fresh=1`;
        current.url = freshUrl;
        audio.src = freshUrl;
        audio.load();
        const retryPromise = audio.play();
        if (retryPromise && typeof retryPromise.catch === 'function') {
          retryPromise.catch(() => {
            setPlayingId(null);
          });
        }
        return;
      }
      setPlayingId(null);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      if (pendingFlushRef.current) {
        const pending = pendingFlushRef.current;
        pendingFlushRef.current = null;
        onUpdateDraft(pending.questionId, pending.orderedIds);
      }
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      delete audio.dataset.active;
      activeTrackRef.current = null;
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, [onUpdateDraft]);

  // Sync global volume & mute to active audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
    audio.muted = muted;
  }, [volume, muted]);

  const handleVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    setVolume(clamped);
    const shouldMute = clamped === 0;
    setMuted(shouldMute);
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
      localStorage.setItem(MUTED_STORAGE_KEY, String(shouldMute));
    } catch {
      // ignore storage failures
    }
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      setVolume(0.6);
      try {
        localStorage.setItem(VOLUME_STORAGE_KEY, '0.6');
      } catch {
        // ignore storage failures
      }
    }
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, String(nextMuted));
    } catch {
      // ignore storage failures
    }
  };

  const togglePlayTrack = (trackId: string, previewUrl?: string) => {
    if (!previewUrl) return;
    const audio = audioRef.current;
    if (!audio) return;

    if (playingId === trackId) {
      audio.pause();
      setPlayingId(null);
      return;
    }

    audio.pause();
    activeTrackRef.current = { id: trackId, url: previewUrl, retriedFresh: false };
    audio.volume = muted ? 0 : volume;
    audio.muted = muted;
    audio.src = previewUrl;
    audio.load();
    setPlayingId(trackId);
    setProgressRatio(0);
    setElapsedSec(0);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            audio.dataset.unlocked = '1';
          })
          .catch(() => {
            setPlayingId(null);
          });
      }
    } catch {
      setPlayingId(null);
    }
  };

  const queueDraftSync = (nextIds: string[], immediate = false) => {
    onLocalDraftChange?.(questionId, nextIds);
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (immediate) {
      pendingFlushRef.current = null;
      onUpdateDraft(questionId, nextIds);
      return;
    }
    pendingFlushRef.current = { questionId, orderedIds: nextIds };
    draftTimerRef.current = setTimeout(() => {
      pendingFlushRef.current = null;
      onUpdateDraft(questionId, nextIds);
    }, 350);
  };

  const handleReorder = (nextIds: string[]) => {
    if (phase !== 'QUESTION' || hasAnswered) return;
    setOrderedIds(nextIds);
    const shouldSyncImmediately = !hasInteracted;
    setHasInteracted(true);
    queueDraftSync(nextIds, shouldSyncImmediately);
  };

  const canDrag = phase === 'QUESTION' && !hasAnswered;

  const { draggingId, setItemRef, getHandleProps, getRowProps, prepareMoveFlip } =
    useSmoothSortable({
      ids: orderedIds,
      disabled: !canDrag,
      resetKey: questionId,
      reducedMotion: prefersReducedMotion,
      onReorder: handleReorder,
    });

  const moveItem = (index: number, direction: -1 | 1) => {
    if (!canDrag) return;
    const target = index + direction;
    if (target < 0 || target >= orderedIds.length) return;
    prepareMoveFlip();
    const next = [...orderedIds];
    [next[index], next[target]] = [next[target], next[index]];
    setOrderedIds(next);
    setHasInteracted(true);
    queueDraftSync(next, true);
  };

  const handleValidate = () => {
    if (!canDrag) return;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    pendingFlushRef.current = null;
    onLocalDraftChange?.(questionId, orderedIds);
    onSubmitOrder(orderedIds);
  };

  // Top Header Bar: Category Plaque + Global Volume Control for all audio extracts
  const topHeaderBar = (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2 ${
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
        {genreLabel ? (
          <>
            <span className="text-slate-400">Catégorie :</span>
            <strong className="inline-flex items-center gap-1.5 truncate font-display font-bold text-white">
              {genreEmoji && <span aria-hidden="true">{genreEmoji}</span>}
              <span>{genreLabel}</span>
            </strong>
          </>
        ) : (
          <span className="font-mono text-xs font-semibold text-slate-300">
            {isYearMode
              ? 'Chronologie · Sortie originale'
              : isViewsMode
                ? 'Popularité · Vues YouTube'
                : 'Top All-Time · Écoutes'}
          </span>
        )}
      </div>

      {/* Global audio control for all visible extracts */}
      <div
        className={`flex items-center gap-2 rounded-lg border px-1.5 py-1 sm:px-2 ${
          streamerMode
            ? 'border-[#9146FF]/30 bg-[#0D0A18]'
            : 'border-white/12 bg-[#090C14]/85'
        }`}
      >
        <button
          type="button"
          onClick={toggleMute}
          aria-label={
            muted || effectiveVolume === 0
              ? 'Réactiver le son des extraits'
              : 'Couper le son des extraits'
          }
          title={
            muted || effectiveVolume === 0
              ? 'Réactiver le son de tous les extraits'
              : 'Couper le son de tous les extraits'
          }
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer sm:h-6 sm:w-6"
        >
          {muted || effectiveVolume === 0 ? (
            <VolumeX className="h-4 w-4 text-rose-400" />
          ) : effectiveVolume < 0.5 ? (
            <Volume1 className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>

        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={effectiveVolume}
          onChange={(e) => handleVolumeChange(Number(e.target.value))}
          aria-label="Volume global des extraits audio"
          style={{
            background: `linear-gradient(to right, ${
              streamerMode ? '#A970FF' : '#ECCB76'
            } 0%, ${streamerMode ? '#A970FF' : '#ECCB76'} ${volumePct}%, rgba(255,255,255,0.14) ${volumePct}%, rgba(255,255,255,0.14) 100%)`,
          }}
          className={`hidden h-1.5 w-24 cursor-pointer appearance-none rounded-full sm:block ${
            streamerMode ? 'accent-[#C084FC]' : 'accent-[#ECCB76]'
          }`}
        />

        <span className="hidden w-8 text-right font-mono text-[11px] font-bold tabular-nums text-slate-300 sm:inline">
          {volumePct}%
        </span>
      </div>
    </div>
  );

  // REVEAL VIEW: Progressive step-by-step "Ta réponse" vs "Classement officiel" with playable audio & popularity/year bars
  if (phase === 'REVEAL' && revealOrderResults && revealOrderResults.length > 0) {
    const metricVals = revealOrderResults.map((r) => r.metricValue ?? r.rank ?? 0);
    const maxRank = Math.max(...metricVals, 1);
    const minYearVal = Math.min(...metricVals.filter((v) => v > 0));
    const maxYearVal = Math.max(...metricVals.filter((v) => v > 0));
    const computeBarRatio = (entry: OrderRevealResult, idx: number): number => {
      const val = entry.metricValue ?? entry.rank ?? 0;
      if (isYearMode) {
        if (val > 0 && maxYearVal > minYearVal) {
          return Math.max(0.18, 0.22 + 0.78 * ((val - minYearVal) / (maxYearVal - minYearVal)));
        }
        return Math.max(0.2, 0.2 + idx * 0.2);
      }
      if (val > 0 && maxRank > 0) {
        return Math.max(0.14, Math.min(1, Math.pow(val / maxRank, 0.55)));
      }
      return Math.max(0.18, 1 - idx * 0.17);
    };
    const formatEntryMetric = (entry: OrderRevealResult): string =>
      entry.metricDisplay || formatRankScore(entry.metricValue ?? entry.rank);
    const officialById = new Map(revealOrderResults.map((r) => [r.id, r]));
    const totalCount = revealOrderResults.length;
    const allGood = liveCorrectCount === totalCount;

    return (
      <div className="mt-1 space-y-3">
        {topHeaderBar}

        {/* Calm Live Score Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 ${
            streamerMode
              ? 'border-[#9146FF]/30 bg-[#141022]'
              : 'border-white/10 bg-[#0D121D]'
          }`}
        >
          {comparedOrder ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-display text-sm font-bold text-white sm:text-base">
                  {!isComplete
                    ? `Correction · ${revealedCount}/${totalCount}`
                    : allGood
                      ? `Sans-faute · ${liveCorrectCount}/${totalCount}`
                      : `${liveCorrectCount}/${totalCount} bien placée${liveCorrectCount > 1 ? 's' : ''}`}
                </span>
                {!isComplete && (
                  <button
                    type="button"
                    onClick={skipReveal}
                    className="inline-flex min-h-[38px] items-center rounded-md border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.12] cursor-pointer sm:min-h-0 sm:px-2.5 sm:py-0.5"
                  >
                    Tout afficher
                  </button>
                )}
              </div>
              <span
                className={`font-mono text-xs font-extrabold tabular-nums transition-colors duration-300 sm:text-sm ${
                  !isComplete
                    ? 'text-slate-200'
                    : allGood
                      ? 'text-emerald-300'
                      : liveCorrectCount > 0
                        ? 'text-amber-300'
                        : 'text-rose-300'
                }`}
              >
                +{liveCorrectCount * 2} pts
              </span>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 sm:text-sm">
                Tu n’as pas validé de classement sur cette manche.
              </span>
              {!isComplete && (
                <button
                  type="button"
                  onClick={skipReveal}
                  className="inline-flex min-h-[38px] items-center rounded-md border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.12] cursor-pointer sm:min-h-0 sm:px-2.5 sm:py-0.5"
                >
                  Tout afficher
                </button>
              )}
            </div>
          )}
        </div>

        {comparedOrder ? (
          <div className="space-y-2">
            {/* Column Headers (Desktop 2-col, Compact Mobile Strip) */}
            <div className="hidden md:grid md:grid-cols-2 md:gap-3.5">
              <div className="flex items-center justify-between rounded-t-xl border border-b-0 border-white/10 bg-[#0A0E18]/85 px-3 py-2 text-xs">
                <span className="font-display text-sm font-bold text-white">Ta réponse</span>
              </div>
              <div
                className={`flex items-center justify-between rounded-t-xl border border-b-0 px-3 py-2 text-xs ${
                  streamerMode
                    ? 'border-[#9146FF]/35 bg-[#110D1D]/90'
                    : 'border-[#D6BE86]/25 bg-[#0D111A]/90'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1.5 font-display text-sm font-bold ${
                    streamerMode ? 'text-[#D8BFFF]' : 'text-[#EAD08C]'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  Classement officiel
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {isYearMode
                    ? 'De la + ancienne à la + récente'
                    : isViewsMode
                      ? 'De la + vue à la - vue'
                      : 'Du + au - écouté'}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5 text-xs md:hidden">
              <span className="font-display text-sm font-bold text-white">
                Ta réponse & classement
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {isYearMode
                  ? 'De la + ancienne à la + récente'
                  : isViewsMode
                    ? 'De la + vue à la - vue'
                    : 'Du + au - écouté'}
              </span>
            </div>

            {/* Row-by-Row Calm Paired Reveal */}
            <div className="space-y-2">
              {revealOrderResults.map((officialEntry, idx) => {
                const myId = comparedOrder[idx];
                const myOfficialMeta = officialById.get(myId);
                const myFallbackItem = itemById.get(myId);
                const myTitle = myOfficialMeta?.title ?? myFallbackItem?.title ?? '—';
                const myArtist = myOfficialMeta?.artist ?? myFallbackItem?.artist ?? '';
                const myCoverUrl = myOfficialMeta?.coverUrl ?? myFallbackItem?.coverUrl;
                const myPreviewUrl = myOfficialMeta?.previewUrl ?? myFallbackItem?.previewUrl;

                const isRevealed = idx < revealedCount;
                const isInspecting = idx === activeIndex;
                const isExactMatch = myId === officialEntry.id;

                const popRatio = computeBarRatio(officialEntry, idx);
                const formattedMetric = formatEntryMetric(officialEntry);
                const isPlayingOfficial = playingId === officialEntry.id;
                const isPlayingMine = playingId === myId;
                const originalNum = originalNumberById.get(officialEntry.id);

                return (
                  <div
                    key={`music-pair-${idx}-${officialEntry.id}`}
                    className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-2 md:gap-3.5"
                  >
                    {/* LEFT: Player's Guess for Slot #idx+1 */}
                    <div
                      className={`flex flex-col justify-center rounded-xl border px-2.5 py-2 transition-[background-color,border-color,opacity] duration-300 ease-out ${
                        isRevealed
                          ? isExactMatch
                            ? 'border-emerald-400/50 bg-emerald-500/[0.11] opacity-100'
                            : 'border-rose-400/40 bg-rose-500/[0.08] opacity-100'
                          : isInspecting
                            ? streamerMode
                              ? 'border-[#A970FF]/60 bg-[#1A1330] opacity-100'
                              : 'border-[#EAD08C]/50 bg-[#151B2B] opacity-100'
                            : 'border-white/10 bg-[#0A0E18]/80 opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums transition-colors duration-300 ${
                              isRevealed
                                ? isExactMatch
                                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                  : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                                : isInspecting
                                  ? 'border-[#EAD08C]/55 bg-[#EAD08C]/15 text-[#F6DF9F]'
                                  : 'border-white/15 bg-white/[0.05] text-slate-300'
                            }`}
                          >
                            #{idx + 1}
                          </span>

                          {/* On mobile (< md), validated rows stay single-card, so allow playing directly here */}
                          {isRevealed && isExactMatch && myPreviewUrl ? (
                            <>
                              <div className="md:hidden">
                                <TrackMiniPlayer
                                  trackId={myId}
                                  title={myTitle}
                                  coverUrl={myCoverUrl}
                                  isPlaying={isPlayingMine}
                                  progressRatio={isPlayingMine ? progressRatio : 0}
                                  elapsedSec={isPlayingMine ? elapsedSec : 0}
                                  reducedMotion={prefersReducedMotion}
                                  compact={true}
                                  onToggle={() => togglePlayTrack(myId, myPreviewUrl)}
                                />
                              </div>
                              {myCoverUrl && (
                                <img
                                  src={myCoverUrl}
                                  alt=""
                                  loading="lazy"
                                  draggable={false}
                                  onContextMenu={(e) => e.preventDefault()}
                                  onDragStart={(e) => e.preventDefault()}
                                  className="pointer-events-none hidden h-8 w-8 shrink-0 select-none rounded-md border border-white/15 object-cover [-webkit-user-drag:none] md:block"
                                />
                              )}
                            </>
                          ) : (
                            myCoverUrl && (
                              <img
                                src={myCoverUrl}
                                alt=""
                                loading="lazy"
                                draggable={false}
                                onContextMenu={(e) => e.preventDefault()}
                                onDragStart={(e) => e.preventDefault()}
                                className={`pointer-events-none h-8 w-8 shrink-0 select-none rounded-md border border-white/15 object-cover transition-opacity duration-300 [-webkit-user-drag:none] ${
                                  isRevealed && !isExactMatch ? 'opacity-65' : ''
                                }`}
                              />
                            )
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="relative inline-block max-w-full">
                              <p
                                className={`truncate text-xs font-bold transition-colors duration-300 sm:text-[13px] ${
                                  isRevealed && !isExactMatch ? 'text-rose-100/70' : 'text-white'
                                }`}
                              >
                                {myTitle}
                              </p>
                              {isRevealed && !isExactMatch && (
                                <motion.div
                                  aria-hidden="true"
                                  initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                                  style={{ transformOrigin: 'left' }}
                                  className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-rose-400"
                                />
                              )}
                            </div>
                            {myArtist && (
                              <p className="truncate text-[11px] text-slate-400">{myArtist}</p>
                            )}
                          </div>
                        </div>

                        {isRevealed &&
                          (isExactMatch ? (
                            <motion.span
                              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300"
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                              Juste
                            </motion.span>
                          ) : (
                            <motion.span
                              initial={prefersReducedMotion ? false : { opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.2 }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-rose-200"
                            >
                              <X className="h-3 w-3 stroke-[2.75]" />
                              Place #{myOfficialMeta?.correctPosition ?? '?'}
                            </motion.span>
                          ))}
                      </div>

                      {/* Mobile-only compact popularity bar when exact match collapses the right card */}
                      {isRevealed && isExactMatch && (
                        <div className="mt-1.5 flex items-center gap-2 pl-9 md:hidden">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/55">
                            <motion.div
                              initial={prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }}
                              animate={{ scaleX: popRatio }}
                              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                              style={{ transformOrigin: 'left' }}
                              className="h-full w-full rounded-full bg-emerald-400"
                            />
                          </div>
                          <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-emerald-200">
                            {formattedMetric}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* RIGHT: Official Deezer Ranking for Slot #idx+1 */}
                    <div
                      className={
                        isRevealed && !isExactMatch ? 'block' : 'hidden md:block'
                      }
                    >
                      {isRevealed ? (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                          className={`relative h-full overflow-hidden rounded-xl border px-2.5 py-2 ${
                            isExactMatch
                              ? 'border-emerald-400/50 bg-[#0F1E1A]/90'
                              : 'border-[#D6BE86]/30 bg-[#0B0F18]/95'
                          }`}
                        >
                          {!isExactMatch && (
                            <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#EAD08C] md:hidden">
                              Bonne réponse :
                            </p>
                          )}
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${getSlotBadgeClass(
                                idx,
                              )}`}
                            >
                              #{officialEntry.correctPosition}
                            </span>

                            {streamerMode && originalNum && (
                              <span
                                title={`Numéro fixe du chat Twitch : ${originalNum}`}
                                className="flex h-6 shrink-0 items-center justify-center rounded-md border border-[#A970FF]/50 bg-[#9146FF]/20 px-1.5 font-mono text-[10px] font-extrabold tabular-nums text-[#E5D4FF]"
                              >
                                N°{originalNum}
                              </span>
                            )}

                            <TrackMiniPlayer
                              trackId={officialEntry.id}
                              title={officialEntry.title}
                              coverUrl={officialEntry.coverUrl}
                              isPlaying={isPlayingOfficial}
                              progressRatio={isPlayingOfficial ? progressRatio : 0}
                              elapsedSec={isPlayingOfficial ? elapsedSec : 0}
                              reducedMotion={prefersReducedMotion}
                              compact={true}
                              onToggle={() =>
                                togglePlayTrack(officialEntry.id, officialEntry.previewUrl)
                              }
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <p className="truncate text-xs font-bold text-white sm:text-[13px]">
                                  {officialEntry.title}
                                </p>
                                {isExactMatch && (
                                  <Check
                                    aria-label="Bien placé"
                                    className="h-3.5 w-3.5 shrink-0 stroke-[3] text-emerald-400"
                                  />
                                )}
                              </div>
                              <p className="truncate text-[11px] text-slate-400">
                                {officialEntry.artist}
                              </p>

                              {/* Animated Deezer Popularity Bar */}
                              <div className="mt-1 flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/55">
                                  <motion.div
                                    initial={
                                      prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }
                                    }
                                    animate={{ scaleX: popRatio }}
                                    transition={{
                                      duration: 0.42,
                                      ease: [0.22, 1, 0.36, 1],
                                    }}
                                    style={{ transformOrigin: 'left' }}
                                    className={`h-full w-full rounded-full ${
                                      idx === 0
                                        ? 'bg-[#E6C56F]'
                                        : isExactMatch
                                          ? 'bg-emerald-400'
                                          : 'bg-slate-400/80'
                                    }`}
                                  />
                                </div>
                                <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-slate-300">
                                  {formattedMetric}
                                </span>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex h-full min-h-[60px] items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#0A0E18]/45 px-2.5 py-2 opacity-35">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 font-mono text-xs font-bold text-slate-500">
                            #{officialEntry.correctPosition}
                          </span>
                          <span className="h-2.5 w-28 rounded-full bg-white/10" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Blank-copy fallback: calm progressive reveal */
          <div
            className={`space-y-2 rounded-xl border p-3 ${
              streamerMode
                ? 'border-[#9146FF]/35 bg-[#110D1D]/90'
                : 'border-[#D6BE86]/25 bg-[#0D111A]/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-display text-sm font-bold ${
                  streamerMode ? 'text-[#D8BFFF]' : 'text-[#EAD08C]'
                }`}
              >
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                Classement officiel
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {isYearMode
                  ? 'De la + ancienne à la + récente'
                  : isViewsMode
                    ? 'De la + vue à la - vue'
                    : 'Du + au - écouté'}
              </span>
            </div>

            <div className="space-y-1.5">
              {revealOrderResults.map((entry, idx) => {
                const isRevealed = idx < revealedCount;
                const popRatio = computeBarRatio(entry, idx);
                const formattedMetric = formatEntryMetric(entry);
                const isPlaying = playingId === entry.id;
                const originalNum = originalNumberById.get(entry.id);

                if (!isRevealed) {
                  return (
                    <div
                      key={entry.id}
                      className="flex min-h-[54px] items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#0A0E18]/45 px-2.5 py-2 opacity-35"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 font-mono text-xs font-bold text-slate-500">
                        #{entry.correctPosition}
                      </span>
                      <span className="h-2.5 w-28 rounded-full bg-white/10" />
                    </div>
                  );
                }

                return (
                  <motion.div
                    key={entry.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="relative overflow-hidden rounded-xl border border-white/12 bg-[#0B0F18]/90 px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black tabular-nums ${getSlotBadgeClass(
                          idx,
                        )}`}
                      >
                        #{entry.correctPosition}
                      </span>

                      {streamerMode && originalNum && (
                        <span
                          title={`Numéro fixe du chat Twitch : ${originalNum}`}
                          className="flex h-6 shrink-0 items-center justify-center rounded-md border border-[#A970FF]/50 bg-[#9146FF]/20 px-1.5 font-mono text-[10px] font-extrabold tabular-nums text-[#E5D4FF]"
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
                        compact={true}
                        onToggle={() => togglePlayTrack(entry.id, entry.previewUrl)}
                      />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white sm:text-[13px]">
                          {entry.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">{entry.artist}</p>

                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/55">
                            <motion.div
                              initial={prefersReducedMotion ? { scaleX: popRatio } : { scaleX: 0 }}
                              animate={{ scaleX: popRatio }}
                              transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                              style={{ transformOrigin: 'left' }}
                              className={`h-full w-full rounded-full ${
                                idx === 0 ? 'bg-[#E6C56F]' : 'bg-slate-400/75'
                              }`}
                            />
                          </div>
                          <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-slate-300">
                            {formattedMetric}
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ACTIVE QUESTION VIEW (Normal & Streamer modes): Mouse drag-and-drop + Mini Players
  // In Streamer mode, each track keeps a fixed purple viewer number (N°1..N°5) that never moves.
  return (
    <div className="mt-5 space-y-3">
      {topHeaderBar}

      {/* Streamer Mode Viewer Explanation Callout */}
      {streamerMode && phase === 'QUESTION' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#9146FF]/40 bg-[#17112B]/90 px-3.5 py-2.5 text-xs leading-relaxed text-[#E4DDF5]">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#C49BFF]" />
          <p>
            <strong className="font-bold text-white">Viewers, comment jouer :</strong>{' '}
            repérez le numéro violet fixe (
            <span className="font-mono font-bold text-[#D8BFFF]">N°1</span> à{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">N°{items.length}</span>) de
            chaque musique, puis envoyez les {items.length} chiffres dans le chat{' '}
            <strong className="text-white">
              {isYearMode
                ? 'de la plus ancienne à la plus récente'
                : isViewsMode
                  ? 'de la plus vue à la moins vue sur YouTube'
                  : 'de la plus écoutée à la moins écoutée'}
            </strong>{' '}
            (ex :{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">{exampleSeq.compact}</span> ou{' '}
            <span className="font-mono font-bold text-[#D8BFFF]">{exampleSeq.spaced}</span>).{' '}
            <span className="text-[#B8AFCF]">
              Les numéros violets ne changent pas même quand les titres sont déplacés.
            </span>
          </p>
        </div>
      )}

      {/* Top guidance strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider ${
            streamerMode ? 'text-[#C49BFF]' : 'text-[#EAD08C]'
          }`}
        >
          <ArrowUp className="h-3.5 w-3.5" />
          {isYearMode
            ? '1. Plus ancienne'
            : isViewsMode
              ? '1. Plus vue sur YouTube'
              : '1. Plus écoutée all-time'}
        </span>
        <span className="text-slate-400">
          {isCoarsePointer
            ? 'Glissez la poignée ou utilisez les flèches'
            : 'Glissez les titres ou utilisez les flèches'}{' '}
          · <strong className="text-slate-200">2 pts</strong> / musique bien placée
        </span>
      </div>

      {/* Smooth GPU-composited Track Rack */}
      <div className="relative space-y-2.5">
        {orderedIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const isPlaying = playingId === id;
          const fixedNumber = originalNumberById.get(id);

          return (
            <OrderMusicRow
              key={id}
              id={id}
              idx={idx}
              total={orderedIds.length}
              item={item}
              isPlaying={isPlaying}
              progressRatio={isPlaying ? progressRatio : 0}
              elapsedSec={isPlaying ? elapsedSec : 0}
              fixedNumber={fixedNumber}
              canDrag={canDrag}
              hasAnswered={hasAnswered}
              isDragging={draggingId === id}
              streamerMode={streamerMode}
              prefersReducedMotion={prefersReducedMotion}
              setItemRef={setItemRef}
              handleProps={getHandleProps(id)}
              rowProps={getRowProps(id)}
              onTogglePlay={() => togglePlayTrack(item.id, item.previewUrl)}
              onMove={moveItem}
            />
          );
        })}
      </div>

      {/* Bottom anchor & Submit CTA */}
      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-slate-400">
          <ArrowDown className="h-3.5 w-3.5" />
          {orderedIds.length}.{' '}
          {isYearMode
            ? 'Plus récente'
            : isViewsMode
              ? 'Moins vue sur YouTube'
              : 'Moins écoutée all-time'}
        </span>

        {phase === 'QUESTION' && !hasAnswered ? (
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            onClick={handleValidate}
            className={`${
              streamerMode ? 'arcade-btn-twitch' : 'metallic-steel-btn-primary'
            } inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold cursor-pointer sm:w-auto`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Valider mon classement</span>
          </motion.button>
        ) : phase === 'QUESTION' && hasAnswered ? (
          <span
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
              streamerMode
                ? 'border-[#9146FF]/35 bg-[#1B1630] text-[#D8C7FF]'
                : 'border-[#D6BE86]/35 bg-[#191E2A] text-[#EAD08C]'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>
              {streamerMode
                ? 'Classement verrouillé · Le chat continue de répondre'
                : 'Classement verrouillé · En attente des joueurs'}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
});

