import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

interface TwitchViewerBadgeProps {
  count: number;
  isLive: boolean;
  compact?: boolean;
}

const ODOMETER_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function TwitchViewerBadge({
  count,
  isLive,
  compact = false,
}: TwitchViewerBadgeProps) {
  const prefersReducedMotion = useReducedMotion();
  const prevCountRef = useRef<number>(count);
  const [trend, setTrend] = useState<'up' | 'down' | null>(null);
  const [deltaValue, setDeltaValue] = useState<number>(0);
  const [pulseKey, setPulseKey] = useState<number>(0);

  useEffect(() => {
    const prev = prevCountRef.current;
    if (prev !== count) {
      const diff = count - prev;
      prevCountRef.current = count;
      setTrend(diff > 0 ? 'up' : 'down');
      setDeltaValue(diff);
      setPulseKey((k) => k + 1);
      const timer = window.setTimeout(() => {
        setTrend(null);
      }, 1800);
      return () => window.clearTimeout(timer);
    }
  }, [count]);

  const formatted = new Intl.NumberFormat('fr-FR').format(Math.max(0, count));
  const chars = formatted.split('');
  const slideDir = trend === 'down' ? -1 : 1;

  return (
    <div
      title={
        isLive
          ? `${formatted} viewer${count > 1 ? 's' : ''} en direct sur Twitch`
          : 'Stream Twitch hors ligne'
      }
      className={`relative inline-flex items-center overflow-hidden rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
        isLive
          ? 'border-[#EB0400]/35 bg-[#1B1018]/90 text-[#EFEFF1]'
          : 'border-white/10 bg-[#151221]/85 text-[#9B99AE]'
      } ${compact ? 'gap-1.5 px-2 py-1 text-[11px]' : 'gap-2 px-2.5 py-1 text-xs'}`}
    >
      {/* Subtle sheen sweep across badge when count updates */}
      {pulseKey > 0 && isLive && !prefersReducedMotion && (
        <motion.span
          key={`sheen-${pulseKey}`}
          aria-hidden="true"
          initial={{ x: '-110%', opacity: 0.7 }}
          animate={{ x: '170%', opacity: 0 }}
          transition={{ duration: 0.75, ease: ODOMETER_EASE }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#FF6B6B]/22 to-transparent"
        />
      )}

      {/* Twitch Red REC / Live Dot */}
      <span className="relative flex h-2 w-2 shrink-0 items-center justify-center" aria-hidden="true">
        {isLive && !prefersReducedMotion && (
          <span
            className="absolute inline-flex h-full w-full rounded-full bg-[#EB0400] opacity-60 animate-ping"
            style={{ animationDuration: '2.2s' }}
          />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${
            isLive ? 'bg-[#EB0400] shadow-[0_0_8px_rgba(235,4,0,0.75)]' : 'bg-slate-500'
          }`}
        />
      </span>

      {/* Red Twitch Viewer Silhouette */}
      <svg
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        className={`shrink-0 ${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} ${
          isLive ? 'text-[#FF4F4D]' : 'text-slate-400'
        }`}
      >
        <path d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm0 1.75c-3.34 0-6.25 1.85-6.25 4.25 0 .69.56 1.25 1.25 1.25h10c.69 0 1.25-.56 1.25-1.25 0-2.4-2.91-4.25-6.25-4.25Z" />
      </svg>

      {/* Odometer Viewer Count */}
      {isLive || compact ? (
        <span className="inline-flex items-center font-mono font-bold tabular-nums tracking-tight text-white">
          {chars.map((ch, idx) => {
            const reverseIndex = chars.length - 1 - idx;
            const isDigit = /\d/.test(ch);
            if (!isDigit) {
              return (
                <span key={`sep-${reverseIndex}`} className="inline-block w-[0.3em] text-center">
                  {ch}
                </span>
              );
            }
            return (
              <span
                key={`slot-${reverseIndex}`}
                className="relative inline-flex h-[1.2em] w-[0.62em] items-center justify-center overflow-hidden"
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={ch}
                    initial={
                      prefersReducedMotion
                        ? false
                        : { y: slideDir * 10, opacity: 0, filter: 'blur(1.5px)' }
                    }
                    animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                    exit={
                      prefersReducedMotion
                        ? undefined
                        : { y: slideDir * -10, opacity: 0, filter: 'blur(1.5px)' }
                    }
                    transition={{ duration: 0.28, ease: ODOMETER_EASE }}
                    className="inline-block leading-none"
                  >
                    {ch}
                  </motion.span>
                </AnimatePresence>
              </span>
            );
          })}
        </span>
      ) : (
        <span className="font-mono text-[11px] font-semibold text-[#9B99AE]">Hors ligne</span>
      )}

      {/* Brief subtle delta indicator on 10s update */}
      <AnimatePresence>
        {!compact && trend && deltaValue !== 0 && isLive && (
          <motion.span
            key={`delta-${pulseKey}`}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -4, scale: 0.85 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, y: trend === 'up' ? -4 : 4 }}
            transition={{ duration: 0.22, ease: ODOMETER_EASE }}
            className={`font-mono text-[10px] font-bold tabular-nums ${
              trend === 'up' ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {deltaValue > 0 ? `+${deltaValue}` : deltaValue}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
