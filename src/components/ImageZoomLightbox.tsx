import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;
const DOUBLE_CLICK_ZOOM = 2.25;
const CLICK_DRAG_THRESHOLD_PX = 6;

export interface ImageZoomLightboxProps {
  open: boolean;
  src: string;
  alt: string;
  onClose: () => void;
  protectImage?: boolean;
}

interface Point {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pointerDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function ImageZoomLightbox({
  open,
  src,
  alt,
  onClose,
  protectImage = true,
}: ImageZoomLightboxProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  const pointersRef = useRef<Map<number, Point>>(new Map());
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const pinchStateRef = useRef<{
    initialDistance: number;
    initialZoom: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const clampPan = useCallback((nextPan: Point, nextZoom: number): Point => {
    if (nextZoom <= MIN_ZOOM + 0.01) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) {
      return {
        x: clamp(nextPan.x, -400 * nextZoom, 400 * nextZoom),
        y: clamp(nextPan.y, -400 * nextZoom, 400 * nextZoom),
      };
    }
    const baseW = img.offsetWidth || stage.clientWidth;
    const baseH = img.offsetHeight || stage.clientHeight;
    const maxX = Math.max(0, (baseW * nextZoom - stage.clientWidth * 0.72) / 2);
    const maxY = Math.max(0, (baseH * nextZoom - stage.clientHeight * 0.72) / 2);
    return {
      x: clamp(nextPan.x, -maxX, maxX),
      y: clamp(nextPan.y, -maxY, maxY),
    };
  }, []);

  const applyZoom = useCallback(
    (rawNext: number, anchorClient?: Point) => {
      const nextZoom = clamp(Number(rawNext.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
      const prevZoom = zoomRef.current;
      if (nextZoom <= MIN_ZOOM + 0.01) {
        setZoom(MIN_ZOOM);
        setPan({ x: 0, y: 0 });
        return;
      }
      if (anchorClient && stageRef.current && prevZoom > 0 && prevZoom !== nextZoom) {
        const rect = stageRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const relX = anchorClient.x - cx;
        const relY = anchorClient.y - cy;
        const ratio = nextZoom / prevZoom;
        const nextPan = {
          x: relX - (relX - panRef.current.x) * ratio,
          y: relY - (relY - panRef.current.y) * ratio,
        };
        setZoom(nextZoom);
        setPan(clampPan(nextPan, nextZoom));
      } else {
        setZoom(nextZoom);
        setPan((prev) => clampPan(prev, nextZoom));
      }
    },
    [clampPan],
  );

  const resetView = useCallback(() => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    dragStateRef.current = null;
    pinchStateRef.current = null;
    pointersRef.current.clear();
  }, []);

  // Reset zoom/pan when opening or switching image
  useEffect(() => {
    if (open) {
      resetView();
    }
  }, [open, src, resetView]);

  // Capture-phase keyboard handling so Escape only closes the lightbox
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);
      if (isEditable) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        e.stopPropagation();
        applyZoom(zoomRef.current + ZOOM_STEP);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        e.stopPropagation();
        applyZoom(zoomRef.current - ZOOM_STEP);
      } else if (e.key === '0') {
        e.preventDefault();
        e.stopPropagation();
        resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose, applyZoom, resetView]);

  // Prevent background scroll while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Non-passive wheel listener for smooth zoom
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      applyZoom(zoomRef.current + delta, { x: e.clientX, y: e.clientY });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open, applyZoom]);

  const blockImageAction = (e: React.SyntheticEvent) => {
    if (protectImage) {
      e.preventDefault();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      pinchStateRef.current = {
        initialDistance: Math.max(10, pointerDistance(p1, p2)),
        initialZoom: zoomRef.current,
      };
      dragStateRef.current = null;
      setIsDragging(false);
      suppressClickRef.current = true;
      return;
    }

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: panRef.current.x,
      originY: panRef.current.y,
      moved: false,
    };
    suppressClickRef.current = false;
    if (zoomRef.current > MIN_ZOOM + 0.01) {
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStateRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = pointerDistance(p1, p2);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const scaled = (dist / pinchStateRef.current.initialDistance) * pinchStateRef.current.initialZoom;
      applyZoom(scaled, mid);
      return;
    }

    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > CLICK_DRAG_THRESHOLD_PX) {
      drag.moved = true;
      suppressClickRef.current = true;
    }
    if (zoomRef.current > MIN_ZOOM + 0.01) {
      setPan(clampPan({ x: drag.originX + dx, y: drag.originY + dy }, zoomRef.current));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDragging(false);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore release error
      }
    }
  };

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (zoomRef.current > MIN_ZOOM + 0.01) {
      resetView();
    } else {
      applyZoom(DOUBLE_CLICK_ZOOM, { x: e.clientX, y: e.clientY });
    }
  };

  const isZoomed = zoom > MIN_ZOOM + 0.01;
  const zoomPercent = Math.round(zoom * 100);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu agrandi de l'image"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="fixed inset-0 z-[120] flex flex-col bg-[#060911]/95 backdrop-blur-xs select-none [-webkit-touch-callout:none]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          onContextMenu={blockImageAction}
          onCopy={blockImageAction}
          onCut={blockImageAction}
        >
          {/* Top bar */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#090C15] px-4 py-2.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5 text-xs text-slate-400">
              <span className="truncate font-medium text-slate-200">{alt}</span>
              <span className="hidden text-slate-600 sm:inline">·</span>
              <span className="hidden shrink-0 sm:inline">
                Molette, pincement ou clic pour zoomer
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer l'image agrandie"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-[#0F1422] text-slate-200 transition-colors hover:border-white/25 hover:bg-[#161D30] hover:text-white active:translate-y-px"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Interactive zoom & pan canvas */}
          <div
            ref={stageRef}
            onClick={(e) => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              if (e.target === e.currentTarget) {
                onClose();
              }
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 touch-none sm:p-6 ${
              isZoomed ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
          >
            <div
              onClick={handleImageClick}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: isDragging || prefersReducedMotion ? 'none' : 'transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1)',
              }}
              className="relative flex max-h-full max-w-full items-center justify-center will-change-transform"
            >
              <img
                ref={imgRef}
                src={src}
                alt={alt}
                referrerPolicy="no-referrer"
                decoding="async"
                draggable={false}
                onContextMenu={blockImageAction}
                onDragStart={blockImageAction}
                className="pointer-events-none max-h-[calc(100dvh-132px)] max-w-[calc(100vw-32px)] rounded-lg border border-white/[0.1] bg-[#070A12] object-contain shadow-[0_12px_40px_rgba(0,0,0,0.75)] select-none [-webkit-user-drag:none] sm:max-w-[calc(100vw-64px)]"
              />
              {protectImage && (
                <div
                  aria-hidden="true"
                  onContextMenu={blockImageAction}
                  onDragStart={blockImageAction}
                  className="absolute inset-0 select-none [-webkit-touch-callout:none]"
                />
              )}
            </div>
          </div>

          {/* Bottom matte zoom toolbar */}
          <div className="flex shrink-0 items-center justify-center border-t border-white/[0.08] bg-[#090C15] px-4 py-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0F1422] p-1 shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
              <button
                type="button"
                onClick={() => applyZoom(zoom - ZOOM_STEP)}
                disabled={zoom <= MIN_ZOOM + 0.01}
                aria-label="Dézoomer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white active:translate-y-px disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <span className="h-4 w-px bg-white/[0.1]" aria-hidden="true" />

              <button
                type="button"
                onClick={resetView}
                title="Réinitialiser le zoom (0)"
                className="inline-flex h-8 min-w-[58px] items-center justify-center rounded-lg px-2 font-mono text-xs font-semibold text-slate-100 tabular-nums transition-colors hover:bg-white/[0.08]"
              >
                {zoomPercent}%
              </button>

              <span className="h-4 w-px bg-white/[0.1]" aria-hidden="true" />

              <button
                type="button"
                onClick={() => applyZoom(zoom + ZOOM_STEP)}
                disabled={zoom >= MAX_ZOOM - 0.01}
                aria-label="Zoomer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white active:translate-y-px disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              <span className="h-4 w-px bg-white/[0.1]" aria-hidden="true" />

              <button
                type="button"
                onClick={resetView}
                disabled={!isZoomed}
                aria-label="Réinitialiser le zoom"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white active:translate-y-px disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Réinitialiser</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
