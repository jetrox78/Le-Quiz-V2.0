import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type React from 'react';

interface UseSmoothSortableOptions {
  ids: string[];
  disabled: boolean;
  resetKey: string;
  reducedMotion?: boolean;
  onReorder: (nextIds: string[]) => void;
}

interface ItemRect {
  top: number;
  bottom: number;
  height: number;
  centerY: number;
}

interface DragSession {
  draggedId: string;
  draggedEl: HTMLElement;
  ids: string[];
  els: (HTMLElement | null)[];
  rects: ItemRect[];
  startIndex: number;
  targetIndex: number;
  startClientY: number;
  minDy: number;
  maxDy: number;
  draggedStep: number;
  isTouch: boolean;
}

const SIBLING_TRANSITION = 'transform 170ms cubic-bezier(0.2, 0, 0, 1)';
const FLIP_TRANSITION = 'transform 190ms cubic-bezier(0.16, 1, 0.3, 1)';
const SETTLE_TRANSITION = 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)';

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('button, a, input, select, textarea, [data-no-drag="true"]'));
}

function triggerHaptic(ms: number) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore vibration blocks
    }
  }
}

export function useSmoothSortable({
  ids,
  disabled,
  resetKey,
  reducedMotion = false,
  onReorder,
}: UseSmoothSortableOptions) {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const itemElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const idsRef = useRef(ids);
  idsRef.current = ids;

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const dragSessionRef = useRef<DragSession | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const latestClientYRef = useRef<number>(0);

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTouchRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    latestY: number;
    identifier: number;
  } | null>(null);

  const mousePendingRef = useRef<{
    id: string;
    startX: number;
    startY: number;
  } | null>(null);

  const flipPrevTopsRef = useRef<Map<string, number> | null>(null);
  const flipCleanupTimersRef = useRef<number[]>([]);
  const settleTimerRef = useRef<number | null>(null);

  const cleanupRef = useRef<() => void>(() => {});

  const clearItemStyles = (el: HTMLElement | null) => {
    if (!el) return;
    el.style.transition = '';
    el.style.transform = '';
    el.style.zIndex = '';
    el.style.willChange = '';
  };

  const cancelPendingTriggers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pendingTouchRef.current = null;
    mousePendingRef.current = null;
  }, []);

  const endDrag = useCallback((commit: boolean) => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    cancelPendingTriggers();
    cleanupRef.current();

    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    setDraggingId(null);

    if (typeof document !== 'undefined') {
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
    }

    if (!session) return;

    const hasMovedSlot = commit && session.targetIndex !== session.startIndex;

    if (hasMovedSlot) {
      const nextIds = [...session.ids];
      const [moved] = nextIds.splice(session.startIndex, 1);
      nextIds.splice(session.targetIndex, 0, moved);

      // Clear all transforms synchronously right before React commits the new order
      // so swapped items stay visually anchored with zero jump.
      for (const el of session.els) {
        if (!el) continue;
        el.style.transition = 'none';
        el.style.transform = '';
        el.style.zIndex = '';
        el.style.willChange = '';
      }
      if (session.els[0]) {
        void session.els[0].offsetHeight;
      }
      for (const el of session.els) {
        if (el) el.style.transition = '';
      }

      onReorderRef.current(nextIds);
      return;
    }

    // Cancelled or dropped back in original slot
    if (!commit || reducedMotionRef.current) {
      for (const el of session.els) {
        clearItemStyles(el);
      }
      return;
    }

    for (let i = 0; i < session.els.length; i += 1) {
      const el = session.els[i];
      if (!el) continue;
      if (i === session.startIndex) {
        el.style.transition = SETTLE_TRANSITION;
        el.style.transform = 'translate3d(0, 0, 0)';
      } else {
        el.style.transition = SIBLING_TRANSITION;
        el.style.transform = '';
      }
    }

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      for (const el of session.els) {
        clearItemStyles(el);
      }
    }, 175);
  }, [cancelPendingTriggers]);

  const flushDragFrame = useCallback(() => {
    rafIdRef.current = null;
    const session = dragSessionRef.current;
    if (!session) return;

    const rawDy = latestClientYRef.current - session.startClientY;
    const dy = Math.max(session.minDy, Math.min(session.maxDy, rawDy));

    const scalePart = reducedMotionRef.current ? '' : ' scale(1.016)';
    session.draggedEl.style.transform = `translate3d(0, ${dy}px, 0)${scalePart}`;

    const draggedCenterY =
      session.rects[session.startIndex].top +
      session.rects[session.startIndex].height / 2 +
      dy;

    let nextTarget = session.startIndex;
    const hysteresis = 5;

    for (let i = session.startIndex + 1; i < session.rects.length; i += 1) {
      const rect = session.rects[i];
      const threshold = rect.centerY + (session.targetIndex >= i ? -hysteresis : hysteresis);
      if (draggedCenterY > threshold) {
        nextTarget = i;
      }
    }

    if (nextTarget === session.startIndex) {
      for (let i = session.startIndex - 1; i >= 0; i -= 1) {
        const rect = session.rects[i];
        const threshold = rect.centerY + (session.targetIndex <= i ? hysteresis : -hysteresis);
        if (draggedCenterY < threshold) {
          nextTarget = i;
        }
      }
    }

    if (nextTarget !== session.targetIndex) {
      session.targetIndex = nextTarget;
      if (session.isTouch && !reducedMotionRef.current) {
        triggerHaptic(10);
      }

      for (let i = 0; i < session.els.length; i += 1) {
        if (i === session.startIndex) continue;
        const el = session.els[i];
        if (!el) continue;

        let shift = 0;
        if (nextTarget > session.startIndex && i > session.startIndex && i <= nextTarget) {
          shift = -session.draggedStep;
        } else if (nextTarget < session.startIndex && i >= nextTarget && i < session.startIndex) {
          shift = session.draggedStep;
        }

        el.style.transform = shift === 0 ? '' : `translate3d(0, ${shift}px, 0)`;
      }
    }
  }, []);

  const scheduleDragFrame = useCallback(
    (clientY: number) => {
      latestClientYRef.current = clientY;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(flushDragFrame);
      }
    },
    [flushDragFrame],
  );

  const startDragSession = useCallback(
    (id: string, clientY: number, isTouch: boolean) => {
      if (disabledRef.current || dragSessionRef.current) return;
      const currentIds = idsRef.current;
      const startIndex = currentIds.indexOf(id);
      if (startIndex === -1) return;

      const els = currentIds.map((itemId) => itemElsRef.current.get(itemId) ?? null);
      const draggedEl = els[startIndex];
      if (!draggedEl) return;

      // Clear any leftover transition/transform from an earlier FLIP swap
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      for (const el of els) {
        if (!el) continue;
        el.style.transition = 'none';
        el.style.transform = '';
      }

      const rects: ItemRect[] = els.map((el, idx) => {
        if (!el) {
          const fallbackTop = idx * 64;
          return { top: fallbackTop, bottom: fallbackTop + 56, height: 56, centerY: fallbackTop + 28 };
        }
        const r = el.getBoundingClientRect();
        return {
          top: r.top,
          bottom: r.bottom,
          height: r.height,
          centerY: r.top + r.height / 2,
        };
      });

      const gap = rects.length >= 2 ? Math.max(0, rects[1].top - rects[0].bottom) : 10;
      const startRect = rects[startIndex];
      const firstRect = rects[0];
      const lastRect = rects[rects.length - 1];

      const minDy = firstRect.top - startRect.top - 14;
      const maxDy = lastRect.bottom - startRect.bottom + 14;
      const draggedStep = startRect.height + gap;

      for (let i = 0; i < els.length; i += 1) {
        const el = els[i];
        if (!el) continue;
        el.style.willChange = 'transform';
        if (i === startIndex) {
          el.style.transition = 'none';
          el.style.zIndex = '30';
          el.style.transform = reducedMotionRef.current
            ? 'translate3d(0, 0, 0)'
            : 'translate3d(0, 0, 0) scale(1.016)';
        } else {
          el.style.transition = reducedMotionRef.current ? 'none' : SIBLING_TRANSITION;
          el.style.zIndex = '1';
        }
      }

      dragSessionRef.current = {
        draggedId: id,
        draggedEl,
        ids: [...currentIds],
        els,
        rects,
        startIndex,
        targetIndex: startIndex,
        startClientY: clientY,
        minDy,
        maxDy,
        draggedStep,
        isTouch,
      };

      latestClientYRef.current = clientY;
      setDraggingId(id);

      if (typeof document !== 'undefined') {
        document.body.style.userSelect = 'none';
        document.body.style.webkitUserSelect = 'none';
      }

      const onWindowPointerMove = (ev: PointerEvent) => {
        if (!dragSessionRef.current) return;
        if (ev.pointerType !== 'touch') {
          scheduleDragFrame(ev.clientY);
        }
      };

      const onWindowPointerUp = (ev: PointerEvent) => {
        if (!dragSessionRef.current) return;
        if (ev.pointerType !== 'touch') {
          endDrag(true);
        }
      };

      const onWindowPointerCancel = () => {
        if (!dragSessionRef.current) return;
        endDrag(false);
      };

      const onDocTouchMove = (ev: TouchEvent) => {
        if (!dragSessionRef.current) return;
        if (ev.cancelable) {
          ev.preventDefault();
        }
        const t = ev.touches[0];
        if (t) {
          scheduleDragFrame(t.clientY);
        }
      };

      const onDocTouchEnd = () => {
        if (!dragSessionRef.current) return;
        endDrag(true);
      };

      const onDocTouchCancel = () => {
        if (!dragSessionRef.current) return;
        endDrag(false);
      };

      const onWindowBlur = () => {
        if (dragSessionRef.current) endDrag(false);
      };

      if (isTouch) {
        document.addEventListener('touchmove', onDocTouchMove, { passive: false });
        document.addEventListener('touchend', onDocTouchEnd, { passive: true });
        document.addEventListener('touchcancel', onDocTouchCancel, { passive: true });
      } else {
        window.addEventListener('pointermove', onWindowPointerMove);
        window.addEventListener('pointerup', onWindowPointerUp);
        window.addEventListener('pointercancel', onWindowPointerCancel);
      }
      window.addEventListener('blur', onWindowBlur);

      cleanupRef.current = () => {
        document.removeEventListener('touchmove', onDocTouchMove);
        document.removeEventListener('touchend', onDocTouchEnd);
        document.removeEventListener('touchcancel', onDocTouchCancel);
        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', onWindowPointerUp);
        window.removeEventListener('pointercancel', onWindowPointerCancel);
        window.removeEventListener('blur', onWindowBlur);
      };
    },
    [endDrag, scheduleDragFrame],
  );

  // Clean up active drag immediately if question changes or list gets locked
  useEffect(() => {
    if (dragSessionRef.current) {
      endDrag(false);
    } else {
      cancelPendingTriggers();
    }
  }, [disabled, resetKey, endDrag, cancelPendingTriggers]);

  // Global unmount cleanup
  useEffect(() => {
    return () => {
      endDrag(false);
      for (const t of flipCleanupTimersRef.current) {
        window.clearTimeout(t);
      }
      flipCleanupTimersRef.current = [];
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, [endDrag]);

  // Global document listeners for pending press-and-hold (touch) or threshold (mouse)
  useEffect(() => {
    const onDocTouchMovePre = (ev: TouchEvent) => {
      const pending = pendingTouchRef.current;
      if (!pending) return;
      for (let i = 0; i < ev.touches.length; i += 1) {
        const t = ev.touches[i];
        if (t.identifier === pending.identifier) {
          pending.latestY = t.clientY;
          if (Math.abs(t.clientX - pending.startX) > 8 || Math.abs(t.clientY - pending.startY) > 8) {
            // User is scrolling or swiping horizontally; cancel long-press drag cleanly
            cancelPendingTriggers();
          }
          break;
        }
      }
    };

    const onDocTouchEndPre = () => {
      if (pendingTouchRef.current) {
        cancelPendingTriggers();
      }
    };

    const onWinPointerMovePre = (ev: PointerEvent) => {
      const pending = mousePendingRef.current;
      if (!pending || ev.pointerType === 'touch') return;
      if (Math.abs(ev.clientY - pending.startY) > 4 || Math.abs(ev.clientX - pending.startX) > 4) {
        const { id } = pending;
        mousePendingRef.current = null;
        startDragSession(id, ev.clientY, false);
      }
    };

    const onWinPointerUpPre = () => {
      mousePendingRef.current = null;
    };

    document.addEventListener('touchmove', onDocTouchMovePre, { passive: true });
    document.addEventListener('touchend', onDocTouchEndPre, { passive: true });
    document.addEventListener('touchcancel', onDocTouchEndPre, { passive: true });
    window.addEventListener('pointermove', onWinPointerMovePre);
    window.addEventListener('pointerup', onWinPointerUpPre);
    window.addEventListener('pointercancel', onWinPointerUpPre);

    return () => {
      document.removeEventListener('touchmove', onDocTouchMovePre);
      document.removeEventListener('touchend', onDocTouchEndPre);
      document.removeEventListener('touchcancel', onDocTouchEndPre);
      window.removeEventListener('pointermove', onWinPointerMovePre);
      window.removeEventListener('pointerup', onWinPointerUpPre);
      window.removeEventListener('pointercancel', onWinPointerUpPre);
    };
  }, [cancelPendingTriggers, startDragSession]);

  // Smooth GPU FLIP animation after arrow button swaps (↑ / ↓)
  useLayoutEffect(() => {
    const prevTops = flipPrevTopsRef.current;
    if (!prevTops) return;
    flipPrevTopsRef.current = null;
    if (reducedMotionRef.current || dragSessionRef.current) return;

    const movedEls: HTMLElement[] = [];

    for (const id of ids) {
      const el = itemElsRef.current.get(id);
      const prevTop = prevTops.get(id);
      if (!el || prevTop === undefined) continue;
      const newTop = el.getBoundingClientRect().top;
      const delta = prevTop - newTop;
      if (Math.abs(delta) > 0.5) {
        el.style.transition = 'none';
        el.style.transform = `translate3d(0, ${delta}px, 0)`;
        el.style.willChange = 'transform';
        movedEls.push(el);
      }
    }

    if (movedEls.length === 0) return;

    void movedEls[0].offsetHeight;

    requestAnimationFrame(() => {
      for (const el of movedEls) {
        el.style.transition = FLIP_TRANSITION;
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    });

    const timer = window.setTimeout(() => {
      for (const el of movedEls) {
        clearItemStyles(el);
      }
      flipCleanupTimersRef.current = flipCleanupTimersRef.current.filter((t) => t !== timer);
    }, 215);
    flipCleanupTimersRef.current.push(timer);
  }, [ids]);

  const prepareMoveFlip = useCallback(() => {
    if (reducedMotionRef.current || dragSessionRef.current) return;
    const map = new Map<string, number>();
    for (const id of idsRef.current) {
      const el = itemElsRef.current.get(id);
      if (el) {
        map.set(id, el.getBoundingClientRect().top);
      }
    }
    flipPrevTopsRef.current = map;
  }, []);

  const setItemRef = useCallback((id: string, el: HTMLElement | null) => {
    if (el) {
      itemElsRef.current.set(id, el);
    } else {
      itemElsRef.current.delete(id);
    }
  }, []);

  const getHandleProps = useCallback(
    (id: string) => ({
      onTouchStart: (e: React.TouchEvent) => {
        if (disabledRef.current || dragSessionRef.current) return;
        if (e.touches.length !== 1) return;
        e.stopPropagation();
        cancelPendingTriggers();
        const t = e.touches[0];
        triggerHaptic(12);
        startDragSession(id, t.clientY, true);
      },
      onPointerDown: (e: React.PointerEvent) => {
        if (disabledRef.current || dragSessionRef.current) return;
        if (e.pointerType === 'touch') return; // handled by onTouchStart
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        cancelPendingTriggers();
        startDragSession(id, e.clientY, false);
      },
    }),
    [cancelPendingTriggers, startDragSession],
  );

  const getRowProps = useCallback(
    (id: string) => ({
      onTouchStart: (e: React.TouchEvent) => {
        if (disabledRef.current || dragSessionRef.current) return;
        if (e.touches.length !== 1 || isInteractiveTarget(e.target)) return;
        const t = e.touches[0];
        cancelPendingTriggers();
        pendingTouchRef.current = {
          id,
          startX: t.clientX,
          startY: t.clientY,
          latestY: t.clientY,
          identifier: t.identifier,
        };
        holdTimerRef.current = setTimeout(() => {
          holdTimerRef.current = null;
          const pending = pendingTouchRef.current;
          pendingTouchRef.current = null;
          if (!pending || disabledRef.current || dragSessionRef.current) return;
          triggerHaptic(16);
          startDragSession(pending.id, pending.latestY, true);
        }, 140);
      },
      onPointerDown: (e: React.PointerEvent) => {
        if (disabledRef.current || dragSessionRef.current) return;
        if (e.pointerType === 'touch') return;
        if (e.button !== 0 || isInteractiveTarget(e.target)) return;
        cancelPendingTriggers();
        mousePendingRef.current = {
          id,
          startX: e.clientX,
          startY: e.clientY,
        };
      },
    }),
    [cancelPendingTriggers, startDragSession],
  );

  return {
    draggingId,
    setItemRef,
    getHandleProps,
    getRowProps,
    prepareMoveFlip,
  };
}
