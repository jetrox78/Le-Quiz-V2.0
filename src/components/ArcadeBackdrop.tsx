import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface BackdropFlash {
  type: 'correct' | 'wrong';
  key: string;
}

// Fast bilinear marching-squares segment table (4-bit mask: BL=1, BR=2, TR=4, TL=8)
// Edges: 0=bottom, 1=right, 2=top, 3=left
const MS_SEGMENTS: ReadonlyArray<ReadonlyArray<number>> = [
  [],
  [3, 0],
  [0, 1],
  [3, 1],
  [1, 2],
  [3, 0, 1, 2],
  [0, 2],
  [3, 2],
  [2, 3],
  [2, 0],
  [2, 3, 0, 1],
  [2, 1],
  [1, 3],
  [1, 0],
  [0, 3],
  [],
];

function interp(a: number, b: number, level: number): number {
  const diff = b - a;
  if (Math.abs(diff) < 1e-6) return 0.5;
  return (level - a) / diff;
}

export function ArcadeBackdrop({
  flash,
  streamerMode = false,
}: {
  flash?: BackdropFlash | null;
  streamerMode?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Fine desktop grid (~20px cells) keeps tight 92px cursor deflections liquid-smooth
    const cols = width < 640 ? 28 : 68;
    const rows = width < 640 ? 22 : 44;
    const field = new Float32Array((cols + 1) * (rows + 1));

    const minorStroke = streamerMode ? 'rgba(196, 181, 253, 0.075)' : 'rgba(212, 212, 216, 0.08)';
    const indexStroke = streamerMode ? 'rgba(196, 181, 253, 0.145)' : 'rgba(228, 228, 231, 0.145)';
    // 7 well-spaced elevation levels for a crisp, uncluttered topographic feel
    const levels = [-0.66, -0.44, -0.22, 0.0, 0.22, 0.44, 0.66];

    // Lightweight pointer state (enabled only for fine mouse pointers)
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const pointer = {
      active: false,
      targetX: -9999,
      targetY: -9999,
      x: -9999,
      y: -9999,
      strength: 0,
      targetStrength: 0,
      lastMoveTime: 0,
    };
    const DISTORT_RADIUS = 92;
    const DISTORT_RADIUS_SQ = DISTORT_RADIUS * DISTORT_RADIUS;
    const DISTORT_IDLE_MS = 220;
    const MAX_AMPLITUDE = 0.155;

    const handlePointerMove = (e: PointerEvent) => {
      if (!canHover || reducedMotion || e.pointerType !== 'mouse') return;
      if (!pointer.active) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      }
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.targetStrength = 1;
      pointer.lastMoveTime = performance.now();
    };

    const handlePointerLeave = () => {
      pointer.targetStrength = 0;
    };

    let lastTimeMs = performance.now();
    let ambientPhase = 12.5;

    const renderFrame = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) * 0.001));
      lastTimeMs = nowMs;
      // Calm, unhurried ambient drift
      ambientPhase += dt * 0.055;
      const t = ambientPhase;

      const cellW = width / cols;
      const cellH = height / rows;

      // Gently settle back to rest after pointer stops moving
      if (pointer.active && nowMs - pointer.lastMoveTime > DISTORT_IDLE_MS) {
        pointer.targetStrength = 0;
      }

      if (pointer.active) {
        // Soft frame-rate independent exponential damping for liquid, zero-jitter response
        const posLerp = 1 - Math.exp(-9.5 * dt);
        const strLerp = 1 - Math.exp(-(pointer.targetStrength > pointer.strength ? 7.5 : 3.2) * dt);
        pointer.x += (pointer.targetX - pointer.x) * posLerp;
        pointer.y += (pointer.targetY - pointer.y) * posLerp;
        pointer.strength += (pointer.targetStrength - pointer.strength) * strLerp;
        if (pointer.strength < 0.003 && pointer.targetStrength === 0) {
          pointer.strength = 0;
          pointer.active = false;
        }
      }

      const useDistort = pointer.strength > 0.003;
      const pxCursor = pointer.x;
      const pyCursor = pointer.y;
      const minX = useDistort ? pxCursor - DISTORT_RADIUS : 0;
      const maxX = useDistort ? pxCursor + DISTORT_RADIUS : 0;
      const minY = useDistort ? pyCursor - DISTORT_RADIUS : 0;
      const maxY = useDistort ? pyCursor + DISTORT_RADIUS : 0;
      const amp = MAX_AMPLITUDE * pointer.strength;

      const stride = cols + 1;
      for (let j = 0; j <= rows; j++) {
        const ny = j / rows;
        const py = ny * 3.0;
        const wy = j * cellH;
        const inY = useDistort && wy >= minY && wy <= maxY;
        const dy = inY ? wy - pyCursor : 0;
        const dySq = dy * dy;
        const rowOff = j * stride;

        for (let i = 0; i <= cols; i++) {
          const nx = i / cols;
          const px = nx * 4.0;
          let v =
            Math.sin(px * 1.05 + t * 0.8 + Math.cos(py * 0.85 - t * 0.5) * 0.95) * 0.52 +
            Math.cos(py * 1.15 - t * 0.6 + Math.sin(px * 0.75 + t * 0.38) * 0.9) * 0.42 +
            Math.sin((px + py) * 0.6 + t * 0.32) * 0.24;

          if (inY) {
            const wx = i * cellW;
            if (wx >= minX && wx <= maxX) {
              const dx = wx - pxCursor;
              const dSq = dx * dx + dySq;
              if (dSq < DISTORT_RADIUS_SQ) {
                const u = 1 - dSq / DISTORT_RADIUS_SQ;
                // Quintic smootherstep (C2 continuous) for crisp, kink-free contour deflection
                const smooth = u * u * u * (u * (u * 6 - 15) + 10);
                v += smooth * amp;
              }
            }
          }

          field[rowOff + i] = v;
        }
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let li = 0; li < levels.length; li++) {
        const level = levels[li];
        const isIndex = li === 1 || li === 3 || li === 5;
        ctx.beginPath();
        ctx.strokeStyle = isIndex ? indexStroke : minorStroke;
        ctx.lineWidth = isIndex ? 1.05 : 0.72;

        for (let j = 0; j < rows; j++) {
          const rowOff = j * stride;
          const y0 = j * cellH;
          const y1 = y0 + cellH;
          for (let i = 0; i < cols; i++) {
            const tl = field[rowOff + i];
            const tr = field[rowOff + i + 1];
            const bl = field[rowOff + stride + i];
            const br = field[rowOff + stride + i + 1];

            let mask = 0;
            if (bl >= level) mask |= 1;
            if (br >= level) mask |= 2;
            if (tr >= level) mask |= 4;
            if (tl >= level) mask |= 8;

            const segs = MS_SEGMENTS[mask];
            if (segs.length === 0) continue;

            const x0 = i * cellW;
            const x1 = x0 + cellW;

            const getPoint = (edge: number): [number, number] => {
              switch (edge) {
                case 0:
                  return [x0 + interp(bl, br, level) * cellW, y1];
                case 1:
                  return [x1, y0 + interp(tr, br, level) * cellH];
                case 2:
                  return [x0 + interp(tl, tr, level) * cellW, y0];
                default:
                  return [x0, y0 + interp(tl, bl, level) * cellH];
              }
            };

            for (let s = 0; s < segs.length; s += 2) {
              const p1 = getPoint(segs[s]);
              const p2 = getPoint(segs[s + 1]);
              ctx.moveTo(p1[0], p1[1]);
              ctx.lineTo(p2[0], p2[1]);
            }
          }
        }
        ctx.stroke();
      }
    };

    let rafId = 0;
    let running = !reducedMotion && !document.hidden;
    let lastDraw = 0;
    // Steady 60fps on desktop hover devices for silky continuity; lightweight 30fps on touch devices
    const targetFrameMs = canHover ? 0 : 33;

    const tick = (now: number) => {
      if (!running) return;
      if (targetFrameMs === 0 || now - lastDraw >= targetFrameMs) {
        lastDraw = now;
        renderFrame(now);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    renderFrame(lastTimeMs);
    if (running) {
      rafId = window.requestAnimationFrame(tick);
    }

    const handleVisibility = () => {
      if (document.hidden) {
        running = false;
        window.cancelAnimationFrame(rafId);
      } else if (!reducedMotion) {
        lastTimeMs = performance.now();
        running = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        pointer.strength = 0;
        pointer.targetStrength = 0;
        pointer.active = false;
        running = false;
        window.cancelAnimationFrame(rafId);
        renderFrame(lastTimeMs);
      } else if (!document.hidden) {
        lastTimeMs = performance.now();
        running = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('resize', resize);
    if (canHover) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.addEventListener('pointerleave', handlePointerLeave);
    }
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (canHover) {
        window.removeEventListener('pointermove', handlePointerMove);
        document.removeEventListener('pointerleave', handlePointerLeave);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [streamerMode]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-300"
      style={{
        background: streamerMode
          ? 'linear-gradient(165deg, #1B1628 0%, #141120 55%, #0E0C17 100%)'
          : 'linear-gradient(168deg, #1E1E21 0%, #17171A 54%, #121214 100%)',
      }}
      aria-hidden="true"
    >
      {/* Animated smooth topographic contour lines */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Soft center clearing veil so typography and cards sit effortlessly on calm dark ground */}
      <div
        className="absolute inset-0"
        style={{
          background: streamerMode
            ? 'radial-gradient(ellipse 72% 62% at 50% 48%, rgba(20, 17, 32, 0.56) 0%, transparent 100%)'
            : 'radial-gradient(ellipse 68% 58% at 50% 46%, rgba(23, 23, 26, 0.68) 0%, rgba(20, 20, 23, 0.24) 55%, transparent 100%)',
        }}
      />

      {/* Subtle tactile answer feedback wash */}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="absolute inset-0"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={
                flash.type === 'correct'
                  ? { opacity: [0, 0.85, 0.35, 0] }
                  : { opacity: [0, 0.8, 0.25, 0.52, 0] }
              }
              transition={{
                duration: flash.type === 'correct' ? 0.9 : 0.82,
                ease: 'easeOut',
              }}
              className="absolute inset-0"
              style={{
                background:
                  flash.type === 'correct'
                    ? streamerMode
                      ? 'radial-gradient(ellipse 90% 74% at 50% 50%, rgba(52, 211, 153, 0.16) 0%, transparent 82%)'
                      : 'radial-gradient(ellipse 90% 74% at 50% 50%, rgba(52, 211, 153, 0.16) 0%, transparent 82%)'
                    : streamerMode
                      ? 'radial-gradient(ellipse 90% 74% at 50% 50%, rgba(251, 113, 133, 0.18) 0%, transparent 82%)'
                      : 'radial-gradient(ellipse 90% 74% at 50% 50%, rgba(251, 113, 133, 0.18) 0%, transparent 82%)',
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
