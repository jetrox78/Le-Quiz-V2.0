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

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function ArcadeBackdrop({
  flash,
  streamerMode = false,
}: {
  flash?: BackdropFlash | null;
  streamerMode?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flashStateRef = useRef<{
    type: 'correct' | 'wrong';
    startMs: number;
    key: string;
  } | null>(null);

  useEffect(() => {
    if (!flash) return;
    if (flashStateRef.current?.key === flash.key) return;
    flashStateRef.current = {
      type: flash.type,
      startMs: performance.now(),
      key: flash.key,
    };
  }, [flash]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Fine desktop grid (~20px cells) keeps tight 92px cursor deflections liquid-smooth
    const cols = width < 640 ? 28 : 68;
    const rows = width < 640 ? 22 : 44;
    const field = new Float32Array((cols + 1) * (rows + 1));

    const minorRgb = streamerMode ? '196, 181, 253' : '212, 212, 216';
    const indexRgb = streamerMode ? '196, 181, 253' : '228, 228, 231';
    const baseMinorAlpha = streamerMode ? 0.075 : 0.08;
    const baseIndexAlpha = streamerMode ? 0.145 : 0.145;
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

      // Active correct / wrong contour wave state
      const activeFlash = flashStateRef.current;
      let flashType: 'correct' | 'wrong' | null = null;
      let flashProgress = 0;
      let flashFade = 0;
      let flashDuration = 1.2;

      if (activeFlash && !reducedMotion) {
        const elapsed = (nowMs - activeFlash.startMs) * 0.001;
        flashDuration = activeFlash.type === 'correct' ? 1.25 : 0.95;
        if (elapsed >= 0 && elapsed < flashDuration) {
          flashType = activeFlash.type;
          flashProgress = elapsed / flashDuration;
          // Crisp attack, smooth long tail
          flashFade = Math.sin(clamp01(flashProgress / 0.12) * (Math.PI / 2)) * Math.pow(1 - flashProgress, 1.45);
        } else if (elapsed >= flashDuration) {
          flashStateRef.current = null;
        }
      }

      // Gently settle pointer distortion back to rest
      if (pointer.active && nowMs - pointer.lastMoveTime > DISTORT_IDLE_MS) {
        pointer.targetStrength = 0;
      }

      if (pointer.active) {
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

      // Center wave metrics for correct / wrong curve reactions
      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxR = Math.hypot(cx, cy) * 1.08;
      // Smooth ease-out expansion for the circular wave crest
      const easedWave = 1 - Math.pow(1 - flashProgress, 2.2);
      const waveRadius = easedWave * maxR;
      const waveBand = flashType === 'correct' ? 145 : 110;
      const waveBandSqInv = 1 / (waveBand * waveBand);
      const tremorPhase = flashType === 'wrong' ? flashProgress * Math.PI * 10 : 0;

      const stride = cols + 1;
      for (let j = 0; j <= rows; j++) {
        const ny = j / rows;
        const py = ny * 3.0;
        const wy = j * cellH;
        const inY = useDistort && wy >= minY && wy <= maxY;
        const dy = inY ? wy - pyCursor : 0;
        const dySq = dy * dy;
        const fdy = wy - cy;
        const fdySq = fdy * fdy;
        const rowOff = j * stride;

        for (let i = 0; i <= cols; i++) {
          const nx = i / cols;
          const px = nx * 4.0;
          const wx = i * cellW;
          let v =
            Math.sin(px * 1.05 + t * 0.8 + Math.cos(py * 0.85 - t * 0.5) * 0.95) * 0.52 +
            Math.cos(py * 1.15 - t * 0.6 + Math.sin(px * 0.75 + t * 0.38) * 0.9) * 0.42 +
            Math.sin((px + py) * 0.6 + t * 0.32) * 0.24;

          if (inY && wx >= minX && wx <= maxX) {
            const dx = wx - pxCursor;
            const dSq = dx * dx + dySq;
            if (dSq < DISTORT_RADIUS_SQ) {
              const u = 1 - dSq / DISTORT_RADIUS_SQ;
              const smooth = u * u * u * (u * (u * 6 - 15) + 10);
              v += smooth * amp;
            }
          }

          // Topographic wave reaction on correct / wrong answer
          if (flashType) {
            const fdx = wx - cx;
            const dist = Math.sqrt(fdx * fdx + fdySq);
            const delta = dist - waveRadius;
            if (Math.abs(delta) < waveBand) {
              const k = Math.exp(-(delta * delta) * waveBandSqInv * 2.2);
              if (flashType === 'correct') {
                // Smooth lifting harmonic ring wave
                v += Math.cos((delta / waveBand) * Math.PI * 1.5) * k * flashFade * 0.44;
              } else {
                // Crisp damped shockwave ripple on wrong answer
                v += Math.sin((delta / waveBand) * Math.PI * 2.2 + tremorPhase) * k * flashFade * 0.42;
              }
            }
          }

          field[rowOff + i] = v;
        }
      }

      ctx.clearRect(0, 0, width, height);

      // Subtle damped horizontal jolt on the contours for wrong answers (zero impact on UI cards)
      const hasShake = flashType === 'wrong' && flashFade > 0.01;
      const shakeX = hasShake
        ? Math.sin(flashProgress * Math.PI * 9) * 6.5 * Math.pow(1 - flashProgress, 1.8)
        : 0;
      const shakeY = hasShake
        ? Math.cos(flashProgress * Math.PI * 7) * 2.0 * Math.pow(1 - flashProgress, 2.0)
        : 0;

      ctx.save();
      if (hasShake) {
        ctx.translate(shakeX, shakeY);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Build dynamic radial stroke gradient so the curves themselves light up along the wave
      const buildStroke = (isIndex: boolean): string | CanvasGradient => {
        const baseAlpha = isIndex ? baseIndexAlpha : baseMinorAlpha;
        const baseRgb = isIndex ? indexRgb : minorRgb;

        if (!flashType || flashFade <= 0.01) {
          return `rgba(${baseRgb}, ${baseAlpha})`;
        }

        const accentRgb = flashType === 'correct' ? '52, 211, 153' : '251, 113, 133';
        const peakAlpha =
          flashType === 'correct'
            ? (isIndex ? 0.88 : 0.56) * flashFade
            : (isIndex ? 0.90 : 0.58) * flashFade;
        const tailAlpha =
          flashType === 'correct'
            ? (isIndex ? 0.34 : 0.20) * flashFade
            : (isIndex ? 0.38 : 0.22) * flashFade;

        const innerR = Math.max(0, waveRadius - waveBand * 1.45);
        const outerR = Math.max(12, waveRadius + waveBand * 0.95);
        const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);

        // Smooth ring highlight traveling along the contour lines
        grad.addColorStop(0, `rgba(${accentRgb}, ${(baseAlpha + tailAlpha).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${accentRgb}, ${(baseAlpha + peakAlpha).toFixed(3)})`);
        grad.addColorStop(0.85, `rgba(${accentRgb}, ${(baseAlpha + tailAlpha * 0.6).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${baseRgb}, ${baseAlpha})`);
        return grad;
      };

      const minorStroke = buildStroke(false);
      const indexStroke = buildStroke(true);
      const extraWidth = flashType ? (flashType === 'wrong' ? 0.75 : 0.55) * flashFade : 0;

      for (let li = 0; li < levels.length; li++) {
        const level = levels[li];
        const isIndex = li === 1 || li === 3 || li === 5;
        ctx.beginPath();
        ctx.strokeStyle = isIndex ? indexStroke : minorStroke;
        ctx.lineWidth = (isIndex ? 1.05 : 0.72) + extraWidth;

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

            for (let s = 0; s < segs.length; s += 2) {
              const e1 = segs[s];
              let p1x = x0;
              let p1y = y0;
              if (e1 === 0) {
                p1x = x0 + interp(bl, br, level) * cellW;
                p1y = y1;
              } else if (e1 === 1) {
                p1x = x1;
                p1y = y0 + interp(tr, br, level) * cellH;
              } else if (e1 === 2) {
                p1x = x0 + interp(tl, tr, level) * cellW;
                p1y = y0;
              } else {
                p1x = x0;
                p1y = y0 + interp(tl, bl, level) * cellH;
              }

              const e2 = segs[s + 1];
              let p2x = x0;
              let p2y = y0;
              if (e2 === 0) {
                p2x = x0 + interp(bl, br, level) * cellW;
                p2y = y1;
              } else if (e2 === 1) {
                p2x = x1;
                p2y = y0 + interp(tr, br, level) * cellH;
              } else if (e2 === 2) {
                p2x = x0 + interp(tl, tr, level) * cellW;
                p2y = y0;
              } else {
                p2x = x0;
                p2y = y0 + interp(tl, bl, level) * cellH;
              }

              ctx.moveTo(p1x, p1y);
              ctx.lineTo(p2x, p2y);
            }
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    let rafId = 0;
    let running = !reducedMotion && !document.hidden;
    let lastDraw = 0;
    // Calm 30fps when idle (battery-friendly); instant 60fps during mouse distortion or answer waves
    const tick = (now: number) => {
      if (!running) return;
      const isInteractive = pointer.active || flashStateRef.current !== null;
      const targetFrameMs = isInteractive ? 0 : 33;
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
        flashStateRef.current = null;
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
            ? 'radial-gradient(ellipse 72% 62% at 50% 48%, rgba(20, 17, 32, 0.52) 0%, transparent 100%)'
            : 'radial-gradient(ellipse 68% 58% at 50% 46%, rgba(23, 23, 26, 0.62) 0%, rgba(20, 20, 23, 0.22) 55%, transparent 100%)',
        }}
      />

      {/* Pronounced, cohesive correct / wrong answer ambient wash & edge frame */}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0"
          >
            {/* Full-screen radial glow */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={
                flash.type === 'correct'
                  ? { opacity: [0, 1, 0.52, 0] }
                  : { opacity: [0, 1, 0.34, 0.78, 0] }
              }
              transition={{
                duration: flash.type === 'correct' ? 1.15 : 0.92,
                ease: 'easeOut',
              }}
              className="absolute inset-0"
              style={{
                background:
                  flash.type === 'correct'
                    ? 'radial-gradient(ellipse 96% 82% at 50% 50%, rgba(16, 185, 129, 0.28) 0%, rgba(52, 211, 153, 0.14) 50%, rgba(16, 185, 129, 0.04) 84%, transparent 100%)'
                    : 'radial-gradient(ellipse 96% 82% at 50% 50%, rgba(244, 63, 94, 0.30) 0%, rgba(251, 113, 133, 0.15) 50%, rgba(225, 29, 72, 0.05) 84%, transparent 100%)',
              }}
            />

            {/* Crisp outer vignette pulse for unmistakable peripheral feedback */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={
                flash.type === 'correct'
                  ? { opacity: [0, 0.95, 0.4, 0] }
                  : { opacity: [0, 1, 0.28, 0.85, 0] }
              }
              transition={{
                duration: flash.type === 'correct' ? 1.05 : 0.88,
                ease: 'easeOut',
              }}
              className="absolute inset-0"
              style={{
                boxShadow:
                  flash.type === 'correct'
                    ? 'inset 0 0 110px rgba(52, 211, 153, 0.34)'
                    : 'inset 0 0 120px rgba(244, 63, 94, 0.40)',
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
