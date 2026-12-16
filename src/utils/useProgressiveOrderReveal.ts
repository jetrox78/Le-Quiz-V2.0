import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OrderRevealResult } from '../shared/types.ts';
import { soundFx } from './soundFx.ts';

interface UseProgressiveOrderRevealOptions {
  enabled: boolean;
  questionId: string;
  revealOrderResults?: OrderRevealResult[];
  comparedOrder?: string[];
  prefersReducedMotion: boolean;
  muteStepSfx?: boolean;
}

export interface ProgressiveOrderRevealState {
  /** Number of slots (0..total) whose verdict has been revealed so far. */
  revealedCount: number;
  /** Index of the slot currently highlighted / next up (-1 once complete). */
  activeIndex: number;
  /** Live running count of exact matches among revealed slots so far. */
  liveCorrectCount: number;
  /** True when all slots have finished revealing. */
  isComplete: boolean;
  /** Immediately reveal all remaining slots without further sound spam. */
  skipReveal: () => void;
}

export function useProgressiveOrderReveal({
  enabled,
  questionId,
  revealOrderResults,
  comparedOrder,
  prefersReducedMotion,
  muteStepSfx = false,
}: UseProgressiveOrderRevealOptions): ProgressiveOrderRevealState {
  const total = revealOrderResults?.length ?? 0;
  const hasComparison = Boolean(comparedOrder && comparedOrder.length === total && total > 0);

  const [revealedCount, setRevealedCount] = useState<number>(() =>
    prefersReducedMotion && enabled ? total : 0,
  );
  const muteRef = useRef(muteStepSfx);
  muteRef.current = muteStepSfx;

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) {
      clearTimeout(t);
    }
    timersRef.current = [];
  }, []);

  // Preload tiny (~31 KB total) royalty-free SFX as soon as an order question mounts
  useEffect(() => {
    soundFx.preloadOrderRevealSfx();
  }, [questionId]);

  useEffect(() => {
    clearTimers();
    if (!enabled || total === 0) {
      setRevealedCount(0);
      return;
    }

    if (prefersReducedMotion) {
      setRevealedCount(total);
      return;
    }

    setRevealedCount(0);

    const resultsSnapshot = revealOrderResults ?? [];
    const guessSnapshot = comparedOrder;
    const stepMs = hasComparison ? 480 : 300;
    const initialDelayMs = hasComparison ? 280 : 180;

    let finalCorrect = 0;
    let consecutiveWrongs = 0;

    for (let i = 0; i < total; i++) {
      const targetId = resultsSnapshot[i]?.id;
      const guessId = guessSnapshot?.[i];
      const isMatch = Boolean(hasComparison && targetId && guessId === targetId);
      if (isMatch) {
        finalCorrect += 1;
        consecutiveWrongs = 0;
      } else if (hasComparison) {
        consecutiveWrongs += 1;
      }
      const wrongStreakAtStep = Math.max(0, consecutiveWrongs - 1);

      const delay = initialDelayMs + i * stepMs;
      const timer = setTimeout(() => {
        setRevealedCount(i + 1);
        if (!muteRef.current) {
          if (hasComparison) {
            if (isMatch) {
              soundFx.playOrderStepValid(i);
            } else {
              soundFx.playOrderStepWrong(wrongStreakAtStep);
            }
          } else {
            soundFx.playOrderStepFocus(i);
          }
        }
      }, delay);

      timersRef.current.push(timer);
    }

    if (hasComparison && finalCorrect === total && total > 0) {
      const perfectDelay = initialDelayMs + (total - 1) * stepMs + 380;
      const perfectTimer = setTimeout(() => {
        if (!muteRef.current) {
          soundFx.playOrderPerfect();
        }
      }, perfectDelay);
      timersRef.current.push(perfectTimer);
    }

    return () => {
      clearTimers();
      soundFx.stopOrderSfx();
    };
  }, [enabled, questionId, total, hasComparison, prefersReducedMotion, clearTimers]);

  const skipReveal = useCallback(() => {
    clearTimers();
    soundFx.stopOrderSfx();
    setRevealedCount(total);
  }, [clearTimers, total]);

  const liveCorrectCount = useMemo(() => {
    if (!hasComparison || !comparedOrder || !revealOrderResults) return 0;
    const limit = Math.min(revealedCount, total);
    let count = 0;
    for (let i = 0; i < limit; i++) {
      if (revealOrderResults[i]?.id === comparedOrder[i]) {
        count += 1;
      }
    }
    return count;
  }, [hasComparison, comparedOrder, revealOrderResults, revealedCount, total]);

  const isComplete = total > 0 && revealedCount >= total;
  const activeIndex = enabled && total > 0 && !isComplete ? revealedCount : -1;

  return {
    revealedCount,
    activeIndex,
    liveCorrectCount,
    isComplete,
    skipReveal,
  };
}
