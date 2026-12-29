import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  ZoomIn,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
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

const EASE_CINEMATIC = [0.22, 1, 0.36, 1] as const;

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

/** Crisp vertical rolling number display (no neon, tabular-nums). */
function RollingNumber({ value, className }: { value: string | number; className?: string }) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  return (
    <span className={`relative inline-grid overflow-hidden align-bottom ${className ?? ''}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(value)}
          initial={prefersReducedMotion ? false : { y: '85%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { y: '-85%', opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: EASE_CINEMATIC }}
          className="col-start-1 row-start-1 tabular-nums"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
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
  const instanceId = useId();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isRevealMode = Boolean(reveal);
  const isSeries = clues.mediaKind === 'series' || reveal?.mediaKind === 'series';
  const mediaLabel = isSeries ? 'de la série' : 'du film';
  const frameCount = clues.frameCount || MOVIE_FRAME_COUNT;

  const [revealedCount, setRevealedCount] = useState<number>(() =>
    isRevealMode ? frameCount : Math.max(1, Math.min(frameCount, clues.revealedCount ?? 1)),
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockBurstKey, setUnlockBurstKey] = useState(0);
  const [justUnlockedIdx, setJustUnlockedIdx] = useState<number | null>(null);
  const [newlyUnlockedSet, setNewlyUnlockedSet] = useState<Set<number>>(() => new Set());
  const [btnHovered, setBtnHovered] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [retryMap, setRetryMap] = useState<Record<number, number>>({});
  const [errorMap, setErrorMap] = useState<Record<string, boolean>>({});
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});

  const stripRef = useRef<HTMLDivElement>(null);
  const mainImgRef = useRef<HTMLImageElement | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const prevQuestionIdRef = useRef(questionId);

  // Sync revealedCount independently without wiping already-loaded image state
  useEffect(() => {
    setRevealedCount(
      isRevealMode ? frameCount : Math.max(1, Math.min(frameCount, clues.revealedCount ?? 1)),
    );
  }, [isRevealMode, frameCount, clues.revealedCount]);

  // Reset navigation/state only when switching to a genuinely new question
  useEffect(() => {
    if (prevQuestionIdRef.current === questionId) return;
    prevQuestionIdRef.current = questionId;
    setActiveIndex(0);
    setNavDirection(1);
    setIsUnlocking(false);
    setJustUnlockedIdx(null);
    setNewlyUnlockedSet(new Set());
    setZoomOpen(false);
    setRetryMap({});
    setErrorMap({});
    setLoadedMap({});
  }, [questionId]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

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

  const selectFrame = useCallback(
    (nextIdx: number) => {
      setActiveIndex((prev) => {
        if (nextIdx === prev) return prev;
        setNavDirection(nextIdx > prev ? 1 : -1);
        setJustUnlockedIdx(null);
        return nextIdx;
      });
    },
    [],
  );

  const handleUnlockUpTo = useCallback(
    async (targetCount: number) => {
      if (isRevealMode || hasAnswered || !onRevealFrame || isUnlocking) return;
      const clamped = Math.max(effectiveRevealed, Math.min(frameCount, targetCount));
      if (clamped <= effectiveRevealed) return;
      setIsUnlocking(true);
      try {
        const res = await onRevealFrame(questionId, clamped);
        if (res.ok && typeof res.revealedCount === 'number') {
          const prevCount = effectiveRevealed;
          const nextCount = res.revealedCount;
          const unlockedNow: number[] = [];
          for (let i = prevCount; i < nextCount; i += 1) {
            unlockedNow.push(i);
          }
          if (unlockedNow.length > 0) {
            setNewlyUnlockedSet((prev) => {
              const next = new Set(prev);
              for (const u of unlockedNow) next.add(u);
              return next;
            });
          }
          setNavDirection(1);
          setRevealedCount(nextCount);
          const targetIdx = nextCount - 1;
          setActiveIndex(targetIdx);
          setJustUnlockedIdx(targetIdx);
          setUnlockBurstKey((k) => k + 1);

          if (burstTimerRef.current !== null) {
            window.clearTimeout(burstTimerRef.current);
          }
          burstTimerRef.current = window.setTimeout(() => {
            setJustUnlockedIdx((curr) => (curr === targetIdx ? null : curr));
          }, 950);
        }
      } finally {
        setIsUnlocking(false);
      }
    },
    [
      isRevealMode,
      hasAnswered,
      onRevealFrame,
      isUnlocking,
      effectiveRevealed,
      frameCount,
      questionId,
    ],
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
        selectFrame(Math.max(0, activeIndex - 1));
      } else if (e.key === 'ArrowRight') {
        selectFrame(Math.min(effectiveRevealed - 1, activeIndex + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, effectiveRevealed, selectFrame, zoomOpen]);

  const activeUrl = buildFrameUrl(
    roomCode,
    playerId,
    questionId,
    activeIndex,
    retryMap[activeIndex] ?? 0,
  );
  const activeLoaded = Boolean(loadedMap[activeUrl]);
  const activeError = Boolean(errorMap[activeUrl]);
  const isShutterReveal =
    !prefersReducedMotion && activeLoaded && !activeError && justUnlockedIdx === activeIndex;

  const markUrlLoaded = useCallback((url: string) => {
    setErrorMap((prev) => (prev[url] ? { ...prev, [url]: false } : prev));
    setLoadedMap((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const markUrlError = useCallback((url: string) => {
    setErrorMap((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const handleMainImgRef = useCallback(
    (node: HTMLImageElement | null) => {
      mainImgRef.current = node;
      if (node && node.complete && node.naturalWidth > 0) {
        const srcAttr = node.getAttribute('src');
        if (srcAttr) markUrlLoaded(srcAttr);
      }
    },
    [markUrlLoaded],
  );

  // Catch images already served from memory cache on reveal / rapid frame switch
  useEffect(() => {
    const node = mainImgRef.current;
    if (node && node.complete && node.naturalWidth > 0 && node.getAttribute('src') === activeUrl) {
      markUrlLoaded(activeUrl);
    }
  }, [activeUrl, markUrlLoaded]);

  const blockImageAction = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const retryFrame = (idx: number) => {
    const oldUrl = buildFrameUrl(roomCode, playerId, questionId, idx, retryMap[idx] ?? 0);
    setErrorMap((prev) => ({ ...prev, [oldUrl]: false }));
    setLoadedMap((prev) => ({ ...prev, [oldUrl]: false }));
    setRetryMap((prev) => ({ ...prev, [idx]: (prev[idx] ?? 0) + 1 }));
  };

  const accentSolidBg = streamerMode ? 'bg-[#772CE8]' : 'bg-amber-500';
  const accentRingClass = streamerMode ? 'border-[#772CE8]' : 'border-amber-500';
  const accentTextClass = streamerMode ? 'text-[#C49BFF]' : 'text-amber-400';
  const revealBtnClass = streamerMode ? 'launch-btn-twitch' : 'launch-btn-amber';

  return (
    <div className={`mx-auto w-full ${compact ? 'mt-2 max-w-[680px]' : 'mt-4 max-w-[740px]'}`}>
      {/* Clean inline metadata strip with rolling numbers — zero pills */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-baseline gap-1 font-mono font-semibold text-slate-200 tabular-nums">
            <span>Image</span>
            <RollingNumber value={activeIndex + 1} className="min-w-[0.75em] text-center text-white" />
            <span className="text-slate-500">/</span>
            <span>{frameCount}</span>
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
            <span className="inline-flex flex-wrap items-baseline gap-x-1 text-slate-300">
              <span>Gain max :</span>
              <span className="inline-flex items-baseline gap-0.5 font-mono font-semibold text-white tabular-nums">
                <RollingNumber value={currentBasePoints} />
                <span>pts</span>
              </span>
              {clues.maxSpeedBonus > 0 && (
                <span className="font-mono text-slate-400 tabular-nums">
                  (+{clues.maxSpeedBonus} rapidité)
                </span>
              )}
              {isSeries && (
                <span className="text-slate-500"> · Progressive</span>
              )}
            </span>
          )}
        </div>

        <AnimatePresence initial={false}>
          {!isRevealMode && currentPenalty > 0 && (
            <motion.span
              key="penalty-counter"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="inline-flex items-baseline gap-1 font-mono text-xs text-amber-400 tabular-nums"
            >
              <span>Malus : −</span>
              <RollingNumber value={currentPenalty} />
              <span>pt{currentPenalty > 1 ? 's' : ''}</span>
            </motion.span>
          )}
        </AnimatePresence>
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
          <div className="absolute inset-0 z-0 flex flex-col items-center justify-center gap-2 bg-[#0A0F1A]">
            {!prefersReducedMotion && (
              <motion.div
                aria-hidden="true"
                className={`h-0.5 w-16 overflow-hidden rounded-full bg-white/[0.08]`}
              >
                <motion.div
                  className={`h-full w-8 ${accentSolidBg}`}
                  animate={{ x: ['-100%', '220%'] }}
                  transition={{ duration: 0.95, repeat: Infinity, ease: 'easeInOut' }}
                />
              </motion.div>
            )}
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Chargement de l’image {activeIndex + 1}…
            </span>
          </div>
        )}

        {activeError ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#0A0F1A] px-4 text-center">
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
            <AnimatePresence mode="popLayout" initial={false} custom={navDirection}>
              <motion.div
                key={activeUrl}
                custom={navDirection}
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : isShutterReveal
                      ? { clipPath: 'inset(0% 100% 0% 0%)', scale: 1.07, opacity: 1 }
                      : { x: navDirection * 28, scale: 0.985, opacity: 0 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { clipPath: 'inset(0% 0% 0% 0%)', x: 0, scale: 1, opacity: 1 }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { x: navDirection * -22, scale: 0.99, opacity: 0 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0 : isShutterReveal ? 0.52 : 0.28,
                  ease: EASE_CINEMATIC,
                }}
                className="absolute inset-0 h-full w-full will-change-[transform,clip-path,opacity]"
              >
                <img
                  ref={handleMainImgRef}
                  src={activeUrl}
                  alt={`Image ${activeIndex + 1} ${mediaLabel}`}
                  decoding="async"
                  draggable={false}
                  onLoad={() => markUrlLoaded(activeUrl)}
                  onError={() => markUrlError(activeUrl)}
                  onContextMenu={blockImageAction}
                  className={`pointer-events-none h-full w-full select-none object-contain transition-opacity duration-200 [-webkit-user-drag:none] ${
                    activeLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </motion.div>
            </AnimatePresence>

            {/* Cinematic matte shutter wipe edge & neutral aperture flash on newly unlocked frame */}
            <AnimatePresence>
              {isShutterReveal && (
                <motion.div
                  key={`shutter-${unlockBurstKey}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {/* Sweeping crisp 2px matte shutter edge */}
                  <motion.span
                    className={`absolute inset-y-0 left-0 w-[2px] ${accentSolidBg}`}
                    initial={{ left: '0%', opacity: 1 }}
                    animate={{ left: '100%', opacity: [1, 1, 0] }}
                    transition={{ duration: 0.52, ease: EASE_CINEMATIC }}
                  />
                  {/* Brief neutral matte flash */}
                  <motion.span
                    className="absolute inset-0 bg-white"
                    initial={{ opacity: 0.14 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: 0.42, ease: 'easeOut' }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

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

        {/* Prev / Next arrows with tactile press */}
        {effectiveRevealed > 1 && (
          <>
            <motion.button
              type="button"
              whileHover={prefersReducedMotion || activeIndex <= 0 ? undefined : { x: -1.5 }}
              whileTap={prefersReducedMotion || activeIndex <= 0 ? undefined : { scale: 0.92 }}
              onClick={(e) => {
                e.stopPropagation();
                selectFrame(Math.max(0, activeIndex - 1));
              }}
              disabled={activeIndex <= 0}
              aria-label="Image précédente"
              className="absolute top-1/2 left-2.5 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/[0.14] bg-[#090C15]/88 text-slate-200 shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-colors hover:border-white/25 hover:bg-[#131929] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </motion.button>
            <motion.button
              type="button"
              whileHover={
                prefersReducedMotion || activeIndex >= effectiveRevealed - 1
                  ? undefined
                  : { x: 1.5 }
              }
              whileTap={
                prefersReducedMotion || activeIndex >= effectiveRevealed - 1
                  ? undefined
                  : { scale: 0.92 }
              }
              onClick={(e) => {
                e.stopPropagation();
                selectFrame(Math.min(effectiveRevealed - 1, activeIndex + 1));
              }}
              disabled={activeIndex >= effectiveRevealed - 1}
              aria-label="Image suivante"
              className="absolute top-1/2 right-2.5 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/[0.14] bg-[#090C15]/88 text-slate-200 shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-colors hover:border-white/25 hover:bg-[#131929] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </motion.button>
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

      {/* Crisp 5-segment progress rail under viewer */}
      <div className="mt-2 flex gap-1.5" aria-hidden="true">
        {Array.from({ length: frameCount }).map((_, idx) => {
          const isUnlocked = idx < effectiveRevealed;
          const isActive = idx === activeIndex;
          return (
            <div
              key={idx}
              className="relative h-[3px] flex-1 overflow-hidden rounded-sm bg-white/[0.08]"
            >
              <motion.div
                className={`h-full w-full origin-left ${isUnlocked ? 'bg-white/30' : 'bg-transparent'}`}
                initial={false}
                animate={{ scaleX: isUnlocked ? 1 : 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: EASE_CINEMATIC }}
              />
              {isActive && (
                <motion.div
                  layoutId={`mf-rail-${instanceId}`}
                  transition={{
                    type: prefersReducedMotion ? 'tween' : 'spring',
                    stiffness: 420,
                    damping: 36,
                    duration: prefersReducedMotion ? 0 : undefined,
                  }}
                  className={`absolute inset-0 ${accentSolidBg}`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Horizontal scrollable 5-frame filmstrip with sliding active ring */}
      <div
        ref={stripRef}
        className="mt-2 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]"
      >
        {Array.from({ length: frameCount }).map((_, idx) => {
          const isUnlocked = idx < effectiveRevealed;
          const isActive = idx === activeIndex;
          const wasJustUnlocked = newlyUnlockedSet.has(idx);
          const costIfUnlock = Math.max(
            0,
            getMovieFrameCumulativePenalty(idx + 1) - currentPenalty,
          );
          const thumbUrl = buildFrameUrl(roomCode, playerId, questionId, idx, retryMap[idx] ?? 0);

          if (isUnlocked) {
            return (
              <motion.button
                key={`open-${idx}`}
                data-frame-slot={idx}
                type="button"
                initial={
                  wasJustUnlocked && !prefersReducedMotion
                    ? { scale: 0.84, opacity: 0, rotateX: 35 }
                    : false
                }
                animate={{ scale: 1, opacity: 1, rotateX: 0 }}
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 26,
                }}
                whileHover={prefersReducedMotion ? undefined : { y: -1.5 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => selectFrame(idx)}
                className={`relative aspect-[16/9] min-w-[104px] flex-1 snap-center overflow-hidden rounded-lg border bg-[#0A0F1A] transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 sm:min-w-[116px] ${
                  isActive
                    ? 'border-transparent opacity-100'
                    : 'border-white/[0.08] opacity-70 hover:border-white/25 hover:opacity-100'
                }`}
              >
                <img
                  src={thumbUrl}
                  alt={`Miniature ${idx + 1}`}
                  draggable={false}
                  decoding="async"
                  onLoad={() => markUrlLoaded(thumbUrl)}
                  onContextMenu={blockImageAction}
                  onDragStart={blockImageAction}
                  className="pointer-events-none h-full w-full object-cover select-none [-webkit-user-drag:none]"
                />
                <span className="pointer-events-none absolute top-1 left-1 rounded bg-[#090C15]/88 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-100 tabular-nums">
                  {idx + 1}
                </span>
                {isActive && (
                  <motion.span
                    layoutId={`mf-ring-${instanceId}`}
                    aria-hidden="true"
                    transition={{
                      type: prefersReducedMotion ? 'tween' : 'spring',
                      stiffness: 420,
                      damping: 34,
                      duration: prefersReducedMotion ? 0 : undefined,
                    }}
                    className={`pointer-events-none absolute inset-0 rounded-lg border-2 ${accentRingClass}`}
                  />
                )}
              </motion.button>
            );
          }

          const canUnlock = !hasAnswered && !isRevealMode && Boolean(onRevealFrame) && !isUnlocking;
          const isNextSlot = idx === nextFrameIndex;
          return (
            <motion.button
              key={`lock-${idx}`}
              data-frame-slot={idx}
              type="button"
              disabled={!canUnlock}
              whileHover={canUnlock && !prefersReducedMotion ? { y: -2 } : undefined}
              whileTap={canUnlock && !prefersReducedMotion ? { scale: 0.96 } : undefined}
              onClick={() => void handleUnlockUpTo(idx + 1)}
              title={`Dévoiler jusqu'à l'image ${idx + 1} (−${costIfUnlock} pt${costIfUnlock > 1 ? 's' : ''})`}
              className={`group/lock relative flex aspect-[16/9] min-w-[104px] flex-1 snap-center flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-[#0B0F1A] text-slate-400 transition-colors sm:min-w-[116px] ${
                isNextSlot && canUnlock
                  ? 'border-white/[0.22] hover:border-white/40 hover:bg-[#131A2C] hover:text-slate-100'
                  : 'border-white/[0.12]'
              } ${
                canUnlock
                  ? 'cursor-pointer hover:border-white/30 hover:bg-[#121829] hover:text-slate-100'
                  : 'cursor-not-allowed opacity-55'
              }`}
            >
              <div className="flex items-center gap-1">
                <Lock
                  className={`h-3 w-3 shrink-0 transition-transform duration-200 ${
                    canUnlock ? 'group-hover/lock:-rotate-12 group-hover/lock:scale-110' : ''
                  }`}
                />
                <span className="font-mono text-[11px] font-semibold tabular-nums">{idx + 1}</span>
              </div>
              {!hasAnswered && (
                <span className={`font-mono text-[10px] tabular-nums ${accentTextClass}`}>
                  −{costIfUnlock} pt{costIfUnlock > 1 ? 's' : ''}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Tactile, animated action button to reveal next frame */}
      <AnimatePresence initial={false}>
        {hasNextLockedFrame && onRevealFrame && (
          <motion.div
            key="unlock-cta"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.24, ease: EASE_CINEMATIC }}
            className="mt-3 flex justify-center"
          >
            <motion.button
              type="button"
              disabled={isUnlocking}
              onHoverStart={() => setBtnHovered(true)}
              onHoverEnd={() => setBtnHovered(false)}
              whileHover={isUnlocking || prefersReducedMotion ? undefined : { y: -1.5 }}
              whileTap={isUnlocking || prefersReducedMotion ? undefined : { scale: 0.965, y: 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 28 }}
              onClick={() => void handleUnlockUpTo(nextFrameIndex + 1)}
              className={`${revealBtnClass} relative inline-flex min-h-[44px] items-center gap-2.5 overflow-hidden rounded-lg px-4.5 text-sm font-semibold whitespace-nowrap disabled:opacity-65`}
            >
              {/* Neutral matte diagonal sheen gliding across on hover */}
              {!prefersReducedMotion && (
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-white/25"
                  initial={false}
                  animate={
                    btnHovered && !isUnlocking
                      ? { x: ['0%', '430%'], opacity: [0, 0.7, 0] }
                      : { x: '0%', opacity: 0 }
                  }
                  transition={{ duration: 0.55, ease: EASE_CINEMATIC }}
                />
              )}

              {/* Animated Lock / LockOpen / Loader icon */}
              <span className="relative z-10 inline-flex h-4 w-4 shrink-0 items-center justify-center">
                <AnimatePresence mode="wait" initial={false}>
                  {isUnlocking ? (
                    <motion.span
                      key="icon-loading"
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.7 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex"
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </motion.span>
                  ) : btnHovered && !prefersReducedMotion ? (
                    <motion.span
                      key="icon-open"
                      initial={{ opacity: 0, rotate: -18, scale: 0.85 }}
                      animate={{ opacity: 1, rotate: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className="inline-flex"
                    >
                      <LockOpen className="h-4 w-4" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="icon-locked"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>

              <span className="relative z-10 inline-flex items-baseline gap-1">
                {isUnlocking ? (
                  'Dévoilement…'
                ) : (
                  <>
                    <span>Dévoiler l’image</span>
                    <RollingNumber value={nextFrameIndex + 1} />
                  </>
                )}
              </span>

              <span className="relative z-10 h-4 w-px bg-current/25" aria-hidden="true" />
              <span className="relative z-10 inline-flex items-baseline font-mono text-xs tabular-nums">
                <span>−</span>
                <RollingNumber value={nextStepCost} />
                <span className="ml-0.5">pt{nextStepCost > 1 ? 's' : ''}</span>
              </span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <ImageZoomLightbox
        open={zoomOpen && activeLoaded && !activeError}
        src={activeUrl}
        alt={reveal ? `${reveal.title} — Image ${activeIndex + 1}` : `Image ${activeIndex + 1} ${mediaLabel}`}
        onClose={() => setZoomOpen(false)}
        protectImage={true}
      />
    </div>
  );
}
