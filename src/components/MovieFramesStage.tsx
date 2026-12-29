import { ChevronLeft, ChevronRight, Lock, RefreshCw, ZoomIn } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeMovieFrameBasePoints,
  getMovieFrameCumulativePenalty,
  MOVIE_FRAME_COUNT,
} from '../shared/types.ts';
import type {
  MovieFrameClues,
  MovieFrameReveal,
  MovieFrameRevealAck,
} from '../shared/types.ts';
import { ImageZoomLightbox } from './ImageZoomLightbox.tsx';

export interface MovieFramesStageProps {
  roomCode: string;
  playerId: string;
  questionId: string;
  clues: MovieFrameClues;
  reveal?: MovieFrameReveal;
  hasAnswered?: boolean;
  streamerMode?: boolean;
  compact?: boolean;
  framesUsed?: number;
  onRevealFrame?: (questionId: string, targetCount: number) => Promise<MovieFrameRevealAck>;
}

function buildFrameUrl(
  roomCode: string,
  playerId: string,
  questionId: string,
  index: number,
  retryNonce: number,
): string {
  const base = `/api/movie-frames/${encodeURIComponent(roomCode)}/${encodeURIComponent(questionId)}/${index}`;
  const params = new URLSearchParams();
  if (playerId) params.set('p', playerId);
  if (retryNonce > 0) params.set('r', String(retryNonce));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function MovieFramesStage({
  roomCode,
  playerId,
  questionId,
  clues,
  reveal,
  hasAnswered = false,
  streamerMode = false,
  compact = false,
  framesUsed,
  onRevealFrame,
}: MovieFramesStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isRevealMode = Boolean(reveal);
  const frameCount = clues.frameCount || MOVIE_FRAME_COUNT;

  const [revealedCount, setRevealedCount] = useState<number>(() =>
    isRevealMode ? frameCount : Math.max(1, Math.min(frameCount, clues.revealedCount ?? 1)),
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [retryMap, setRetryMap] = useState<Record<number, number>>({});
  const [errorMap, setErrorMap] = useState<Record<number, boolean>>({});
  const [loadedMap, setLoadedMap] = useState<Record<number, boolean>>({});

  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRevealedCount(
      isRevealMode ? frameCount : Math.max(1, Math.min(frameCount, clues.revealedCount ?? 1)),
    );
    setActiveIndex(0);
    setIsUnlocking(false);
    setZoomOpen(false);
    setRetryMap({});
    setErrorMap({});
    setLoadedMap({});
  }, [questionId, isRevealMode, frameCount, clues.revealedCount]);

  // Keep active thumbnail visible in horizontal filmstrip
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const activeBtn = strip.querySelector<HTMLElement>(`[data-frame-slot="${activeIndex}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeIndex, prefersReducedMotion]);

  const effectiveRevealed = isRevealMode ? frameCount : revealedCount;
  const currentPenalty = getMovieFrameCumulativePenalty(effectiveRevealed);
  const currentBasePoints = computeMovieFrameBasePoints(clues.basePoints, effectiveRevealed);
  const nextFrameIndex = effectiveRevealed;
  const hasNextLockedFrame = !isRevealMode && !hasAnswered && effectiveRevealed < frameCount;
  const nextCumulativePenalty = getMovieFrameCumulativePenalty(effectiveRevealed + 1);
  const nextStepCost = Math.max(0, nextCumulativePenalty - currentPenalty);

  const handleUnlockUpTo = useCallback(
    async (targetCount: number) => {
      if (isRevealMode || hasAnswered || !onRevealFrame || isUnlocking) return;
      const clamped = Math.max(effectiveRevealed, Math.min(frameCount, targetCount));
      if (clamped <= effectiveRevealed) return;
      setIsUnlocking(true);
      try {
        const res = await onRevealFrame(questionId, clamped);
        if (res.ok && typeof res.revealedCount === 'number') {
          setRevealedCount(res.revealedCount);
          setActiveIndex(res.revealedCount - 1);
        }
      } finally {
        setIsUnlocking(false);
      }
    },
    [isRevealMode, hasAnswered, onRevealFrame, isUnlocking, effectiveRevealed, frameCount, questionId],
  );

  // Left/Right arrow navigation between unlocked frames (ignored while typing)
  useEffect(() => {
    if (zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);
      if (isEditable) return;
      if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : prev));
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev < effectiveRevealed - 1 ? prev + 1 : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveRevealed, zoomOpen]);

  const activeUrl = buildFrameUrl(
    roomCode,
    playerId,
    questionId,
    activeIndex,
    retryMap[activeIndex] ?? 0,
  );
  const activeLoaded = Boolean(loadedMap[activeIndex]);
  const activeError = Boolean(errorMap[activeIndex]);

  const blockImageAction = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const retryFrame = (idx: number) => {
    setErrorMap((prev) => ({ ...prev, [idx]: false }));
    setLoadedMap((prev) => ({ ...prev, [idx]: false }));
    setRetryMap((prev) => ({ ...prev, [idx]: (prev[idx] ?? 0) + 1 }));
  };

  const accentBorderClass = streamerMode
    ? 'border-[#772CE8] ring-1 ring-[#772CE8]/40'
    : 'border-amber-500 ring-1 ring-amber-500/35';

  const revealBtnClass = streamerMode
    ? 'launch-btn-twitch'
    : 'launch-btn-amber';

  return (
    <div className={`mx-auto w-full ${compact ? 'mt-2 max-w-[680px]' : 'mt-4 max-w-[740px]'}`}>
      {/* Clean inline metadata strip — zero pills */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono font-semibold text-slate-200 tabular-nums">
            Image {activeIndex + 1} / {frameCount}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          {isRevealMode && reveal ? (
            <span className="text-slate-300">
              {reveal.year} · {reveal.director}
              {typeof framesUsed === 'number' && (
                <>
                  {' '}
                  · <span className="font-mono tabular-nums">{framesUsed}/{frameCount}</span> vue{framesUsed > 1 ? 's' : ''}
                </>
              )}
            </span>
          ) : (
            <span className="text-slate-300">
              Gain max :{' '}
              <span className="font-mono font-semibold text-white tabular-nums">
                {currentBasePoints} pts
              </span>
              {clues.maxSpeedBonus > 0 && (
                <span className="font-mono text-slate-400 tabular-nums">
                  {' '}(+{clues.maxSpeedBonus} rapidité)
                </span>
              )}
            </span>
          )}
        </div>

        {!isRevealMode && currentPenalty > 0 && (
          <span className="font-mono text-xs text-amber-400 tabular-nums">
            Malus : −{currentPenalty} pt{currentPenalty > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Main widescreen frame viewer */}
      <div
        className="group relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#070A12] shadow-[0_10px_28px_rgba(0,0,0,0.45)] select-none [-webkit-touch-callout:none]"
        onContextMenu={blockImageAction}
        onDragStart={blockImageAction}
        onCopy={blockImageAction}
        onCut={blockImageAction}
      >
        {!activeLoaded && !activeError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0A0F1A]">
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Chargement de l’image {activeIndex + 1}…
            </span>
          </div>
        )}

        {activeError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0A0F1A] px-4 text-center">
            <p className="text-xs text-slate-400">Impossible de charger cette image.</p>
            <button
              type="button"
              onClick={() => retryFrame(activeIndex)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#121829] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-[#192136] hover:text-white active:translate-y-px"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        ) : (
          <>
            <motion.img
              key={activeUrl}
              src={activeUrl}
              alt={`Image ${activeIndex + 1} du film`}
              decoding="async"
              draggable={false}
              initial={prefersReducedMotion ? undefined : { opacity: 0.25 }}
              animate={{ opacity: activeLoaded ? 1 : 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onLoad={() => setLoadedMap((prev) => ({ ...prev, [activeIndex]: true }))}
              onError={() => setErrorMap((prev) => ({ ...prev, [activeIndex]: true }))}
              onContextMenu={blockImageAction}
              className="pointer-events-none h-full w-full select-none object-contain [-webkit-user-drag:none]"
            />

            {/* Full-image click-to-zoom trigger (also blocks right-click/save on img) */}
            <button
              type="button"
              onClick={() => {
                if (activeLoaded && !activeError) setZoomOpen(true);
              }}
              onContextMenu={blockImageAction}
              onDragStart={blockImageAction}
              aria-label={`Zoomer sur l'image ${activeIndex + 1}`}
              title="Cliquer pour zoomer"
              className="absolute inset-0 z-10 cursor-zoom-in bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-400"
            />
          </>
        )}

        {/* Prev / Next arrows */}
        {effectiveRevealed > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((prev) => Math.max(0, prev - 1));
              }}
              disabled={activeIndex <= 0}
              aria-label="Image précédente"
              className="absolute top-1/2 left-2.5 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/[0.14] bg-[#090C15]/88 text-slate-200 shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-colors hover:border-white/25 hover:bg-[#131929] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((prev) => Math.min(effectiveRevealed - 1, prev + 1));
              }}
              disabled={activeIndex >= effectiveRevealed - 1}
              aria-label="Image suivante"
              className="absolute top-1/2 right-2.5 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/[0.14] bg-[#090C15]/88 text-slate-200 shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-colors hover:border-white/25 hover:bg-[#131929] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* Zoom hint button */}
        {!activeError && activeLoaded && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.14] bg-[#090C15]/88 px-2.5 text-xs font-medium text-slate-200 shadow-[0_2px_8px_rgba(0,0,0,0.55)] transition-colors group-hover:border-white/25 group-hover:bg-[#131929] group-hover:text-white"
          >
            <ZoomIn className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Zoomer</span>
          </span>
        )}
      </div>

      {/* Horizontal scrollable 5-frame filmstrip */}
      <div
        ref={stripRef}
        className="mt-2.5 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]"
      >
        {Array.from({ length: frameCount }).map((_, idx) => {
          const isUnlocked = idx < effectiveRevealed;
          const isActive = idx === activeIndex;
          const costIfUnlock = Math.max(
            0,
            getMovieFrameCumulativePenalty(idx + 1) - currentPenalty,
          );
          const thumbUrl = buildFrameUrl(roomCode, playerId, questionId, idx, retryMap[idx] ?? 0);

          if (isUnlocked) {
            return (
              <button
                key={idx}
                data-frame-slot={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`relative aspect-[16/9] min-w-[104px] flex-1 snap-center overflow-hidden rounded-lg border bg-[#0A0F1A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 sm:min-w-[116px] ${
                  isActive
                    ? accentBorderClass
                    : 'border-white/[0.08] opacity-75 hover:border-white/25 hover:opacity-100'
                }`}
              >
                <img
                  src={thumbUrl}
                  alt={`Miniature ${idx + 1}`}
                  draggable={false}
                  decoding="async"
                  onContextMenu={blockImageAction}
                  onDragStart={blockImageAction}
                  className="pointer-events-none h-full w-full object-cover select-none [-webkit-user-drag:none]"
                />
                <span className="pointer-events-none absolute top-1 left-1 rounded bg-[#090C15]/88 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-100 tabular-nums">
                  {idx + 1}
                </span>
              </button>
            );
          }

          const canUnlock = !hasAnswered && !isRevealMode && Boolean(onRevealFrame) && !isUnlocking;
          return (
            <button
              key={idx}
              data-frame-slot={idx}
              type="button"
              disabled={!canUnlock}
              onClick={() => void handleUnlockUpTo(idx + 1)}
              title={`Dévoiler jusqu'à l'image ${idx + 1} (−${costIfUnlock} pt${costIfUnlock > 1 ? 's' : ''})`}
              className={`relative flex aspect-[16/9] min-w-[104px] flex-1 snap-center flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-white/[0.12] bg-[#0B0F1A] text-slate-400 transition-colors sm:min-w-[116px] ${
                canUnlock
                  ? 'cursor-pointer hover:border-white/30 hover:bg-[#121829] hover:text-slate-100 active:translate-y-px'
                  : 'cursor-not-allowed opacity-55'
              }`}
            >
              <div className="flex items-center gap-1">
                <Lock className="h-3 w-3 shrink-0" />
                <span className="font-mono text-[11px] font-semibold tabular-nums">{idx + 1}</span>
              </div>
              {!hasAnswered && (
                <span className="font-mono text-[10px] text-amber-400/90 tabular-nums">
                  −{costIfUnlock} pt{costIfUnlock > 1 ? 's' : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Direct action button to reveal next frame (clearest on mobile & desktop) */}
      {hasNextLockedFrame && onRevealFrame && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            disabled={isUnlocking}
            onClick={() => void handleUnlockUpTo(nextFrameIndex + 1)}
            className={`${revealBtnClass} inline-flex min-h-[42px] items-center gap-2.5 rounded-lg px-4 text-sm font-semibold whitespace-nowrap disabled:opacity-55`}
          >
            <span>
              {isUnlocking ? 'Dévoilement…' : `Dévoiler l’image ${nextFrameIndex + 1}`}
            </span>
            <span className="h-4 w-px bg-current/25" aria-hidden="true" />
            <span className="font-mono text-xs tabular-nums">
              −{nextStepCost} pt{nextStepCost > 1 ? 's' : ''}
            </span>
          </button>
        </div>
      )}

      <ImageZoomLightbox
        open={zoomOpen && activeLoaded && !activeError}
        src={activeUrl}
        alt={reveal ? `${reveal.title} — Image ${activeIndex + 1}` : `Image ${activeIndex + 1} du film`}
        onClose={() => setZoomOpen(false)}
        protectImage={true}
      />
    </div>
  );
}
