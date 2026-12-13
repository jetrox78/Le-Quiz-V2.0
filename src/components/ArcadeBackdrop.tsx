import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';

export interface BackdropFlash {
  type: 'correct' | 'wrong';
  key: string;
}

type ShapeKind =
  | 'circle'
  | 'triangle'
  | 'square'
  | 'diamond'
  | 'question'
  | 'chatBubble'
  | 'snowflake'
  | 'candyCane';

interface FloatingGlyph {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  kind: ShapeKind;
  color: string;
  alpha: number;
  swayPhase: number;
}

export function ArcadeBackdrop({
  flash,
  streamerMode = false,
}: {
  flash?: BackdropFlash | null;
  streamerMode?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const kinds: ShapeKind[] = streamerMode
      ? [
          'chatBubble',
          'snowflake',
          'diamond',
          'candyCane',
          'circle',
          'snowflake',
          'triangle',
          'question',
          'snowflake',
          'candyCane',
        ]
      : [
          'circle',
          'snowflake',
          'triangle',
          'candyCane',
          'square',
          'snowflake',
          'diamond',
          'question',
          'snowflake',
          'candyCane',
        ];
    const colors = streamerMode
      ? ['#9146FF', '#C49BFF', '#A970FF', '#FBBF24', '#818CF8']
      : ['#FBBF24', '#38BDF8', '#34D399', '#FB7185'];

    const glyphs: FloatingGlyph[] = Array.from({ length: 30 }, (_, i) => {
      const kind = kinds[i % kinds.length];
      const isSnowflake = kind === 'snowflake';
      const isCandyCane = kind === 'candyCane';
      return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: isSnowflake ? (Math.random() - 0.5) * 0.14 : (Math.random() - 0.5) * 0.17,
        vy: isSnowflake
          ? 0.14 + Math.random() * 0.16
          : -0.10 - Math.random() * 0.14,
        size: isSnowflake
          ? 13 + (i % 4) * 3.5
          : isCandyCane
            ? 18 + (i % 3) * 4
            : 16 + (i % 4) * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: isSnowflake
          ? (Math.random() - 0.5) * 0.003
          : (Math.random() - 0.5) * 0.0035,
        kind,
        color: isSnowflake
          ? streamerMode
            ? '#DDD6FE'
            : '#BAE6FD'
          : isCandyCane
            ? streamerMode
              ? '#F472B6'
              : '#FB7185'
            : colors[i % colors.length],
        alpha: isSnowflake
          ? streamerMode
            ? 0.1 + (i % 3) * 0.03
            : 0.09 + (i % 3) * 0.03
          : isCandyCane
            ? streamerMode
              ? 0.095 + (i % 2) * 0.025
              : 0.085 + (i % 2) * 0.025
            : streamerMode
              ? 0.075 + (i % 3) * 0.03
              : 0.055 + (i % 3) * 0.025,
        swayPhase: Math.random() * Math.PI * 2,
      };
    });

    const drawCandyCanePath = (size: number) => {
      const h = size * 0.48;
      const hookR = size * 0.18;
      const stemX = size * 0.12;
      ctx.beginPath();
      ctx.moveTo(stemX, h);
      ctx.lineTo(stemX, -h * 0.35);
      ctx.arc(stemX - hookR, -h * 0.35, hookR, 0, Math.PI, true);
      ctx.lineTo(stemX - hookR * 2, -h * 0.12);
    };

    const drawGlyph = (g: FloatingGlyph) => {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      ctx.globalAlpha = g.alpha;
      ctx.strokeStyle = g.color;
      ctx.fillStyle = g.color;
      ctx.lineWidth = 2;

      const s = g.size * 0.5;
      if (g.kind === 'snowflake') {
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        for (let arm = 0; arm < 6; arm++) {
          ctx.save();
          ctx.rotate((arm * Math.PI) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -s);
          // Delicate side branches near the tip
          ctx.moveTo(0, -s * 0.55);
          ctx.lineTo(-s * 0.24, -s * 0.77);
          ctx.moveTo(0, -s * 0.55);
          ctx.lineTo(s * 0.24, -s * 0.77);
          ctx.stroke();
          ctx.restore();
        }
      } else if (g.kind === 'candyCane') {
        const thickness = Math.max(3, g.size * 0.18);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Soft white base cane
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = thickness;
        drawCandyCanePath(g.size);
        ctx.stroke();
        // Peppermint stripes along the same cane path
        ctx.strokeStyle = g.color;
        ctx.lineWidth = thickness;
        ctx.setLineDash([thickness * 1.15, thickness * 1.15]);
        drawCandyCanePath(g.size);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (g.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, s, 0, Math.PI * 2);
        ctx.stroke();
      } else if (g.kind === 'square') {
        ctx.strokeRect(-s, -s, g.size, g.size);
      } else if (g.kind === 'chatBubble') {
        const w = g.size * 1.1;
        const h = g.size * 0.85;
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, -h * 0.5);
        ctx.lineTo(w * 0.5, -h * 0.5);
        ctx.lineTo(w * 0.5, h * 0.35);
        ctx.lineTo(w * 0.1, h * 0.35);
        ctx.lineTo(-w * 0.2, h * 0.65);
        ctx.lineTo(-w * 0.2, h * 0.35);
        ctx.lineTo(-w * 0.5, h * 0.35);
        ctx.closePath();
        ctx.stroke();
      } else if (g.kind === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.15);
        ctx.lineTo(s * 1.15, 0);
        ctx.lineTo(0, s * 1.15);
        ctx.lineTo(-s * 1.15, 0);
        ctx.closePath();
        ctx.stroke();
      } else if (g.kind === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s, s * 0.85);
        ctx.lineTo(-s, s * 0.85);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.font = `800 ${Math.round(g.size * 1.15)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 1);
      }
      ctx.restore();
    };

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const g of glyphs) {
        if (!prefersReduced) {
          if (g.kind === 'snowflake') {
            g.swayPhase += 0.009;
            g.x += g.vx + Math.sin(g.swayPhase) * 0.11;
          } else {
            g.x += g.vx;
          }
          g.y += g.vy;
          g.rot += g.vrot;
          if (g.vy < 0 && g.y < -40) {
            g.y = canvas.height + 40;
            g.x = Math.random() * canvas.width;
          } else if (g.vy > 0 && g.y > canvas.height + 40) {
            g.y = -40;
            g.x = Math.random() * canvas.width;
          }
          if (g.x < -40) g.x = canvas.width + 40;
          if (g.x > canvas.width + 40) g.x = -40;
        }
        drawGlyph(g);
      }
      if (!prefersReduced) {
        animId = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [streamerMode]);

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-300 ${
        streamerMode ? 'bg-[#0B0914]' : 'bg-[#090C15]'
      }`}
      aria-hidden="true"
    >
      {streamerMode ? (
        <>
          {/* Layered Twitch ambient mesh glows */}
          <div
            className="absolute -top-40 left-1/2 h-[540px] w-[820px] -translate-x-1/2 rounded-full opacity-55 blur-[120px] transition-all duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(145, 70, 255, 0.30) 0%, rgba(169, 112, 255, 0.14) 55%, transparent 80%)',
            }}
          />
          <div
            className="absolute -bottom-44 -right-28 h-[480px] w-[600px] rounded-full opacity-45 blur-[120px] transition-all duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(119, 44, 232, 0.30) 0%, rgba(196, 155, 255, 0.08) 55%, transparent 75%)',
            }}
          />
          <div
            className="absolute -bottom-36 -left-28 h-[420px] w-[520px] rounded-full opacity-35 blur-[120px] transition-all duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(99, 102, 241, 0.24) 0%, transparent 72%)',
            }}
          />
          <div
            className="absolute inset-0 opacity-60"
            style={{
              backgroundImage: 'radial-gradient(rgba(196, 181, 253, 0.15) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
        </>
      ) : (
        <>
          {/* Subtle architectural mesh glows */}
          <div
            className="absolute -top-40 left-1/2 h-[540px] w-[780px] -translate-x-1/2 rounded-full opacity-45 blur-[120px] transition-all duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(251, 191, 36, 0.22) 0%, rgba(56, 189, 248, 0.14) 55%, transparent 80%)',
            }}
          />
          <div
            className="absolute -bottom-48 -right-32 h-[480px] w-[580px] rounded-full opacity-35 blur-[120px] transition-all duration-500"
            style={{
              background: 'radial-gradient(circle, rgba(56, 189, 248, 0.25) 0%, transparent 72%)',
            }}
          />
          <div
            className="absolute -bottom-40 -left-32 h-[420px] w-[520px] rounded-full opacity-25 blur-[120px] transition-all duration-500"
            style={{
              background: 'radial-gradient(circle, rgba(16, 185, 129, 0.2) 0%, transparent 72%)',
            }}
          />

          {/* Crisp subtle dot-matrix grid */}
          <div
            className="absolute inset-0 opacity-60"
            style={{
              backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
        </>
      )}

      {/* Animated geometric quiz symbols */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${
          streamerMode ? 'opacity-90' : 'opacity-100'
        }`}
      />

      {/* Dynamic Outcome Flash Overlay */}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.key}
            initial={{ opacity: 0 }}
            animate={
              flash.type === 'correct'
                ? { opacity: [0, 1, 0.72, 0] }
                : { opacity: [0, 1, 0.22, 0.92, 0] }
            }
            exit={{ opacity: 0 }}
            transition={{
              duration: flash.type === 'correct' ? 1.1 : 0.95,
              ease: 'easeOut',
            }}
            className="absolute inset-0"
          >
            <div
              className="absolute inset-0"
              style={{
                background:
                  flash.type === 'correct'
                    ? streamerMode
                      ? 'radial-gradient(circle at 50% 40%, rgba(16, 185, 129, 0.28) 0%, transparent 72%)'
                      : 'radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.42) 0%, rgba(52, 211, 153, 0.18) 42%, rgba(6, 78, 59, 0) 78%)'
                    : streamerMode
                      ? 'radial-gradient(circle at 50% 40%, rgba(244, 63, 94, 0.28) 0%, transparent 72%)'
                      : 'radial-gradient(circle at 50% 42%, rgba(244, 63, 94, 0.44) 0%, rgba(225, 29, 72, 0.2) 42%, rgba(76, 5, 25, 0) 78%)',
              }}
            />

            {!streamerMode && (
              <>
                <div
                  className="absolute inset-0"
                  style={{
                    boxShadow:
                      flash.type === 'correct'
                        ? 'inset 0 0 140px rgba(16, 185, 129, 0.62)'
                        : 'inset 0 0 150px rgba(244, 63, 94, 0.68)',
                  }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <motion.div
                    initial={{ scale: 0.3, opacity: 0.75 }}
                    animate={{ scale: 1.9, opacity: 0 }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    className={`h-[420px] w-[420px] rounded-full border-4 ${
                      flash.type === 'correct' ? 'border-emerald-400/60' : 'border-rose-500/65'
                    }`}
                  />
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
