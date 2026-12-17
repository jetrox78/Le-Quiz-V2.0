import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Crown,
  Medal,
  RotateCcw,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerInfo, RoomStatePayload } from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';
import { soundFx } from '../utils/soundFx.ts';

interface PodiumViewProps {
  room: RoomStatePayload;
  currentPlayerId: string;
  myPlayer?: PlayerInfo | null;
  isHost: boolean;
  onPlayAgain: () => void;
  onListPlayers?: (params: {
    search?: string;
    offset?: number;
    limit?: number;
  }) => Promise<{ ok: boolean; players: PlayerInfo[]; total: number }>;
}

const AVATAR_TONES = [
  'bg-[#F59E0B] text-[#090D16]',
  'bg-[#38BDF8] text-[#090D16]',
  'bg-[#10B981] text-[#090D16]',
  'bg-[#FB7185] text-[#090D16]',
  'bg-[#A78BFA] text-[#090D16]',
  'bg-[#FBBF24] text-[#090D16]',
];

const PAGE_SIZE = 50;

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getFallbackAvatarSrc(seed: string): string {
  return `/api/media/avatar/${encodeURIComponent(seed.trim().toLowerCase() || 'viewer')}.svg`;
}

function getTierLabel(rank: number, total: number): string {
  if (rank === 1) return 'Vainqueur';
  if (rank <= 3) return 'Sur le podium';
  if (total <= 1) return 'Participant';
  const pct = (rank / total) * 100;
  if (pct <= 10) return 'Top 10 %';
  if (pct <= 25) return 'Top 25 %';
  if (pct <= 50) return 'Première moitié';
  return 'Classement final';
}

function AnimatedScore({
  value,
  active,
  reducedMotion = false,
}: {
  value: number;
  active: boolean;
  reducedMotion?: boolean;
}) {
  const [display, setDisplay] = useState(reducedMotion ? value : 0);

  useEffect(() => {
    if (!active) {
      setDisplay(0);
      return;
    }
    if (reducedMotion) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const duration = 680;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, active, reducedMotion]);

  return <>{display.toLocaleString('fr-FR')}</>;
}

function PlayerAvatar({
  player,
  sizeClass,
  ringClass,
}: {
  player: PlayerInfo;
  sizeClass: string;
  ringClass: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src =
    player.avatarUrl ||
    (player.isTwitchViewer || player.twitchLogin
      ? getFallbackAvatarSrc(player.twitchLogin || player.nickname)
      : null);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={player.nickname}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={(e) => {
          const fallback = getFallbackAvatarSrc(player.twitchLogin || player.nickname);
          if (e.currentTarget.dataset.fallback) {
            setImgFailed(true);
            return;
          }
          e.currentTarget.dataset.fallback = '1';
          e.currentTarget.src = fallback;
        }}
        className={`${sizeClass} ${ringClass} rounded-full object-cover shadow-[0_8px_20px_rgba(0,0,0,0.55)]`}
      />
    );
  }

  const initials = player.nickname.trim().slice(0, 2).toUpperCase() || '?';
  const tone = getAvatarTone(player.nickname);
  return (
    <div
      className={`${sizeClass} ${ringClass} flex items-center justify-center rounded-full font-display font-extrabold shadow-[0_8px_20px_rgba(0,0,0,0.55)] ${tone}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  swayAmp: number;
  swayPhase: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
  alpha: number;
  round: boolean;
}

interface PodiumStageSlotProps {
  place: 1 | 2 | 3;
  player: PlayerInfo;
  firstScore: number;
  secondScore?: number;
  isMe: boolean;
  revealed: boolean;
  isAnticipating?: boolean;
  isStreamerMode: boolean;
  prefersReducedMotion: boolean;
  isMobilePerf: boolean;
  onCelebrateChampion?: () => void;
}

function PodiumStageSlot({
  place,
  player,
  firstScore,
  secondScore,
  isMe,
  revealed,
  isAnticipating = false,
  isStreamerMode,
  prefersReducedMotion,
  isMobilePerf,
  onCelebrateChampion,
}: PodiumStageSlotProps) {
  const isFirst = place === 1;
  const isSecond = place === 2;

  const badgeLabel = isFirst ? '1er' : isSecond ? '2e' : '3e';
  const placeName = isFirst ? 'Champion' : isSecond ? '2e place' : '3e place';

  const avatarSize = isFirst
    ? 'h-20 w-20 text-xl sm:h-[92px] sm:w-[92px] sm:text-2xl'
    : isSecond
      ? 'h-16 w-16 text-lg sm:h-[74px] sm:w-[74px] sm:text-xl'
      : 'h-14 w-14 text-base sm:h-[66px] sm:w-[66px] sm:text-lg';

  const ringClass = isFirst
    ? 'ring-[3px] ring-[#F59E0B] ring-offset-[3px] ring-offset-[#090C15]'
    : isSecond
      ? 'ring-2 ring-slate-300/85 ring-offset-2 ring-offset-[#090C15]'
      : 'ring-2 ring-[#D97736]/85 ring-offset-2 ring-offset-[#090C15]';

  const crestColor = isFirst
    ? '#F59E0B'
    : isSecond
      ? '#CBD5E1'
      : '#D97736';

  const plinthTint = isFirst
    ? 'linear-gradient(180deg, rgba(245, 158, 11, 0.22) 0%, rgba(245, 158, 11, 0.06) 62%, rgba(9, 12, 21, 0) 100%)'
    : isSecond
      ? 'linear-gradient(180deg, rgba(203, 213, 225, 0.16) 0%, rgba(148, 163, 184, 0.04) 62%, rgba(9, 12, 21, 0) 100%)'
      : 'linear-gradient(180deg, rgba(217, 119, 54, 0.16) 0%, rgba(180, 83, 9, 0.04) 62%, rgba(9, 12, 21, 0) 100%)';

  const plinthHeightClass = isFirst
    ? 'h-14 sm:h-32'
    : isSecond
      ? 'h-11 sm:h-24'
      : 'h-9 sm:h-16';

  const badgeToneClass = isFirst
    ? 'border-amber-200/60 bg-[#F59E0B] text-[#090D16]'
    : isSecond
      ? 'border-white/50 bg-slate-200 text-slate-950'
      : 'border-orange-200/45 bg-[#D97736] text-[#1A0D04]';

  const gapText = useMemo(() => {
    if (isFirst) {
      if (secondScore !== undefined && firstScore > secondScore) {
        return `+${(firstScore - secondScore).toLocaleString('fr-FR')} pts d’avance`;
      }
      return 'Victoire finale';
    }
    if (firstScore > player.score) {
      return `−${(firstScore - player.score).toLocaleString('fr-FR')} pts du 1er`;
    }
    return 'Ex æquo avec le 1er';
  }, [isFirst, firstScore, secondScore, player.score]);

  return (
    <div className="relative flex w-full flex-col items-center">
      <AnimatePresence mode="wait">
        {revealed ? (
          <motion.div
            key={`stage-revealed-${place}`}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: isFirst ? 34 : 24, scale: 0.9 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              isFirst
                ? { type: 'spring', stiffness: 280, damping: 20 }
                : { type: 'spring', stiffness: 310, damping: 24 }
            }
            className="flex w-full flex-col items-center"
          >
            {/* Open-air Hero Avatar + Crown/Medal Assembly (no enclosing card box) */}
            <div className={`relative z-10 flex flex-col items-center ${isFirst ? 'pt-7' : 'pt-2'}`}>
              {/* Subtle expanding radial ring pulse on Champion reveal */}
              {isFirst && !prefersReducedMotion && !isMobilePerf && (
                <motion.span
                  aria-hidden="true"
                  initial={{ opacity: 0.7, scale: 0.45 }}
                  animate={{ opacity: 0, scale: 1.95 }}
                  transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute top-7 h-20 w-20 rounded-full border-2 border-[#F59E0B] sm:h-[92px] sm:w-[92px]"
                />
              )}

              {/* Subtle soft spotlight backdrop behind #1 (strictly radial gradient opacity, zero neon box-shadow) */}
              {isFirst && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-3 h-40 w-44 rounded-full opacity-55"
                  style={{
                    background: isStreamerMode
                      ? 'radial-gradient(circle, rgba(167, 139, 250, 0.22) 0%, rgba(245, 158, 11, 0.12) 45%, transparent 72%)'
                      : 'radial-gradient(circle, rgba(245, 158, 11, 0.22) 0%, rgba(245, 158, 11, 0.06) 48%, transparent 72%)',
                  }}
                />
              )}

              {/* Floating Crown for 1st Place */}
              {isFirst && (
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, y: -20, rotate: -14, scale: 0.5 }
                  }
                  animate={
                    prefersReducedMotion || isMobilePerf
                      ? { opacity: 1, y: 0, rotate: 0, scale: 1 }
                      : {
                          opacity: 1,
                          y: [0, -5, 0],
                          rotate: [0, -2, 2, 0],
                          scale: 1,
                        }
                  }
                  transition={
                    prefersReducedMotion || isMobilePerf
                      ? { duration: 0.22 }
                      : {
                          opacity: { delay: 0.12, duration: 0.2 },
                          scale: { delay: 0.12, type: 'spring', stiffness: 360, damping: 16 },
                          y: { delay: 0.55, duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
                          rotate: { delay: 0.55, duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
                        }
                  }
                  className="absolute top-0 left-1/2 -translate-x-1/2"
                >
                  <Crown className="h-7 w-7 fill-[#F59E0B]/30 text-[#FBBF24] sm:h-8 sm:w-8" />
                </motion.div>
              )}

              {/* Interactive champion avatar (click to burst extra confetti) */}
              {isFirst && onCelebrateChampion ? (
                <motion.button
                  type="button"
                  whileHover={!prefersReducedMotion ? { scale: 1.04 } : undefined}
                  whileTap={!prefersReducedMotion ? { scale: 0.96 } : undefined}
                  onClick={onCelebrateChampion}
                  title="Célébrer le vainqueur"
                  aria-label={`Célébrer ${player.nickname}`}
                  className="relative rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F59E0B]"
                >
                  <PlayerAvatar player={player} sizeClass={avatarSize} ringClass={ringClass} />
                </motion.button>
              ) : (
                <PlayerAvatar player={player} sizeClass={avatarSize} ringClass={ringClass} />
              )}

              {/* Rank Crest tucked at bottom edge of avatar */}
              <motion.span
                initial={prefersReducedMotion ? false : { scale: 0, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.12, type: 'spring', stiffness: 380, damping: 18 }}
                className={`relative -mt-3 inline-flex items-center justify-center rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-black tracking-tight shadow-[0_3px_10px_rgba(0,0,0,0.65)] ${badgeToneClass}`}
              >
                {badgeLabel}
              </motion.span>
            </div>

            {/* Clean Open Typography (no box, no card-within-card) */}
            <div className="mt-3 flex max-w-full flex-col items-center px-2 text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold">
                {!isFirst && (
                  <Medal
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSecond ? 'text-slate-300' : 'text-[#D97736]'
                    }`}
                  />
                )}
                <span
                  className={
                    isFirst
                      ? 'text-[#FBBF24]'
                      : isSecond
                        ? 'text-slate-300'
                        : 'text-[#E39A67]'
                  }
                >
                  {placeName}
                </span>
                {isMe && (
                  <>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className={isStreamerMode ? 'text-[#C4B5FD]' : 'text-sky-400'}>
                      Vous
                    </span>
                  </>
                )}
              </div>

              <p
                className={`mt-1 max-w-full break-words font-display font-extrabold leading-tight text-white ${
                  isFirst ? 'text-2xl sm:text-[26px]' : 'text-lg sm:text-xl'
                }`}
              >
                {player.nickname}
              </p>

              {player.twitchLogin &&
                player.twitchLogin.toLowerCase() !== player.nickname.toLowerCase() && (
                  <p className="mt-0.5 max-w-full truncate font-mono text-[11px] text-slate-400">
                    @{player.twitchLogin}
                  </p>
                )}

              <p
                className={`mt-2 font-mono font-black tabular-nums ${
                  isFirst
                    ? 'text-2xl text-[#FBBF24] sm:text-3xl'
                    : isSecond
                      ? 'text-xl text-slate-100 sm:text-2xl'
                      : 'text-lg text-[#F3BA8F] sm:text-xl'
                }`}
              >
                <AnimatedScore
                  value={player.score}
                  active={revealed}
                  reducedMotion={prefersReducedMotion}
                />{' '}
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  pts
                </span>
              </p>

              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                {gapText}
              </p>
            </div>

            {/* Architectural Stepped Plinth Rising Beneath the Finalist */}
            <motion.div
              initial={prefersReducedMotion ? false : { scaleY: 0, opacity: 0.35 }}
              animate={{ scaleY: 1, opacity: 1 }}
              transition={{
                delay: 0.04,
                duration: 0.44,
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{
                transformOrigin: 'bottom',
                background: plinthTint,
              }}
              className={`relative mt-4 flex w-full items-start justify-center overflow-hidden rounded-t-xl border-x border-t ${
                isMe
                  ? isStreamerMode
                    ? 'border-[#A78BFA]/45'
                    : 'border-sky-400/45'
                  : 'border-white/[0.08]'
              } ${plinthHeightClass}`}
            >
              {/* Crisp metallic top crest line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px]"
                style={{ backgroundColor: crestColor }}
              />

              {/* Subtle engraved podium rank numeral */}
              <span
                aria-hidden="true"
                className="mt-2 select-none font-display text-lg font-black tabular-nums opacity-45 sm:mt-3.5 sm:text-3xl"
                style={{ color: crestColor }}
              >
                {place}
              </span>
            </motion.div>
          </motion.div>
        ) : (
          /* Clean Open-Air Suspense Silhouette (zero giant dashed boxes) */
          <motion.div
            key={`stage-suspense-${place}`}
            exit={{ opacity: 0, y: -6, scale: 0.96, transition: { duration: 0.14 } }}
            animate={
              isAnticipating && !prefersReducedMotion
                ? { y: [0, -6, 0, -4, 0], scale: [1, 1.03, 0.99, 1.02, 1] }
                : undefined
            }
            transition={{ duration: 0.36, ease: 'easeInOut' }}
            className="flex w-full flex-col items-center pt-6"
          >
            <div
              className={`flex items-center justify-center rounded-full border ${
                isFirst
                  ? isAnticipating
                    ? 'h-20 w-20 border-[#F59E0B]/70 bg-[#F59E0B]/10 text-[#FBBF24] sm:h-[92px] sm:w-[92px]'
                    : 'h-20 w-20 border-white/15 bg-white/[0.03] text-slate-400 sm:h-[92px] sm:w-[92px]'
                  : isSecond
                    ? 'h-16 w-16 border-white/12 bg-white/[0.03] text-slate-500 sm:h-[74px] sm:w-[74px]'
                    : 'h-14 w-14 border-white/12 bg-white/[0.03] text-slate-500 sm:h-[66px] sm:w-[66px]'
              }`}
            >
              <span className="font-display text-xl font-extrabold tabular-nums sm:text-2xl">
                {place}
              </span>
            </div>

            <span className="mt-3 font-mono text-xs font-semibold text-slate-400">
              {isAnticipating ? 'Révélation du champion...' : placeName}
            </span>

            {/* Dormant low pedestal rail waiting to rise */}
            <div className="mt-5 h-2 w-full rounded-t-md border-t border-white/15 bg-white/[0.03]" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PodiumView({
  room,
  currentPlayerId,
  myPlayer: myPlayerProp,
  isHost,
  onPlayAgain,
  onListPlayers,
}: PodiumViewProps) {
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const myRowRef = useRef<HTMLLIElement | null>(null);
  const leaderboardSectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());

  const rankedTop = useMemo(() => {
    return [...room.players].sort((a, b) => {
      const rankA = a.rank ?? 999999;
      const rankB = b.rank ?? 999999;
      if (rankA !== rankB) return rankA - rankB;
      if (b.score !== a.score) return b.score - a.score;
      return a.nickname.localeCompare(b.nickname);
    });
  }, [room.players]);

  const totalCount = room.totalPlayersCount ?? rankedTop.length;
  const isStreamerMode = room.mode === 'streamer';
  const first = rankedTop[0];
  const second = rankedTop[1];
  const third = rankedTop[2];
  const topScore = Math.max(1, first?.score ?? 1);
  const hostPlayer = room.players.find((p) => p.isHost);
  const hostNickname = room.hostNickname || hostPlayer?.nickname || 'l’hôte';

  const myPlayer = myPlayerProp ?? rankedTop.find((p) => p.id === currentPlayerId) ?? null;
  const myRank =
    myPlayer?.rank ??
    (rankedTop.findIndex((p) => p.id === currentPlayerId) >= 0
      ? rankedTop.findIndex((p) => p.id === currentPlayerId) + 1
      : null);

  // Reveal choreography:
  // 0 = tension start, 1 = 3rd revealed, 2 = 2nd revealed, 3 = 1st anticipation beat, 4 = 1st revealed, 5 = complete
  const [revealStep, setRevealStep] = useState<number>(() => (prefersReducedMotion ? 5 : 0));
  const [confettiSeed, setConfettiSeed] = useState(0);
  const revealTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const hasSecondRef = useRef(Boolean(second));
  const hasThirdRef = useRef(Boolean(third));
  hasSecondRef.current = Boolean(second);
  hasThirdRef.current = Boolean(third);

  const show3 = revealStep >= 1;
  const show2 = revealStep >= 2;
  const show1 = revealStep >= 4;

  const handleSkipReveal = useCallback(() => {
    revealTimersRef.current.forEach(clearTimeout);
    revealTimersRef.current = [];
    setRevealStep(5);
    setConfettiSeed((s) => s + 1);
    soundFx.playPodiumReveal(1);
  }, []);

  const handleCelebrateChampion = useCallback(() => {
    setConfettiSeed((s) => s + 1);
    soundFx.playPodiumReveal(1);
  }, []);

  useEffect(() => {
    soundFx.preloadPodiumSfx();
    revealTimersRef.current.forEach(clearTimeout);
    revealTimersRef.current = [];

    if (prefersReducedMotion) {
      setRevealStep(5);
      soundFx.playVictory();
      return () => {
        soundFx.stopPodiumSfx();
      };
    }

    const timers: ReturnType<typeof setTimeout>[] = [];
    const hasThird = hasThirdRef.current;
    const hasSecond = hasSecondRef.current;

    // Gentle low tension pulse at start
    timers.push(setTimeout(() => soundFx.playDrumrollPulse(1), 60));
    timers.push(setTimeout(() => soundFx.playDrumrollPulse(3), 240));

    let t = 460;
    if (hasThird) {
      timers.push(
        setTimeout(() => {
          setRevealStep(1);
          soundFx.playPodiumReveal(3);
        }, t),
      );
      t += 680;
    }

    if (hasSecond) {
      timers.push(
        setTimeout(() => {
          setRevealStep(2);
          soundFx.playPodiumReveal(2);
        }, t),
      );
      t += 720;
    }

    // Brief beat of anticipation for #1 Champion
    timers.push(
      setTimeout(() => {
        setRevealStep(3);
        soundFx.playDrumrollPulse(6);
      }, t),
    );
    t += 380;

    // #1 Champion reveal + royalty-free winning chimes + dual confetti cannons
    timers.push(
      setTimeout(() => {
        setRevealStep(4);
        setConfettiSeed((s) => s + 1);
        soundFx.playPodiumReveal(1);
      }, t),
    );

    timers.push(
      setTimeout(() => {
        setRevealStep(5);
      }, t + 420),
    );

    revealTimersRef.current = timers;
    return () => {
      timers.forEach(clearTimeout);
      revealTimersRef.current = [];
      soundFx.stopPodiumSfx();
    };
  }, [prefersReducedMotion]);

  // Dual-cannon + falling confetti triggered cleanly on Champion #1 reveal
  useEffect(() => {
    if (confettiSeed === 0) return;
    const canvas = confettiRef.current;
    if (!canvas) return;
    if (prefersReducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const colors = isStreamerMode
      ? ['#F59E0B', '#A78BFA', '#E9D5FF', '#38BDF8', '#F8FAFC']
      : ['#F59E0B', '#38BDF8', '#10B981', '#FB7185', '#F8FAFC'];

    const pieces: ConfettiPiece[] = [];
    const w = canvas.width;
    const h = canvas.height;

    const cannonCount = isMobilePerf ? 20 : 44;
    const canopyCount = isMobilePerf ? 12 : 30;

    for (let i = 0; i < cannonCount; i++) {
      const fromLeft = i % 2 === 0;
      const speed = 7 + Math.random() * 7;
      const angle = fromLeft
        ? -Math.PI / 3 + (Math.random() - 0.5) * 0.45
        : (-2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.45;
      pieces.push({
        x: fromLeft ? w * 0.16 : w * 0.84,
        y: h * 0.56,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.18,
        drag: 0.985,
        swayAmp: 0.25 + Math.random() * 0.45,
        swayPhase: Math.random() * Math.PI * 2,
        w: 6 + Math.random() * 5,
        h: 3.5 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.16,
        color: colors[i % colors.length],
        alpha: 0.92,
        round: i % 5 === 0,
      });
    }

    for (let i = 0; i < canopyCount; i++) {
      pieces.push({
        x: Math.random() * w,
        y: -24 - Math.random() * 180,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.7 + Math.random() * 2,
        gravity: 0.015,
        drag: 0.996,
        swayAmp: 0.4 + Math.random() * 0.65,
        swayPhase: Math.random() * Math.PI * 2,
        w: 5 + Math.random() * 4,
        h: 3 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.09,
        color: colors[(i + 2) % colors.length],
        alpha: 0.84,
        round: i % 4 === 0,
      });
    }

    let frame = 0;
    let animId = 0;
    let lastTs = 0;
    const draw = (ts = 0) => {
      if (isMobilePerf && ts && ts - lastTs < 32) {
        animId = requestAnimationFrame(draw);
        return;
      }
      lastTs = ts;
      frame += isMobilePerf ? 2 : 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const stepScale = isMobilePerf ? 1.85 : 1;
      for (const p of pieces) {
        p.vx *= Math.pow(p.drag, stepScale);
        p.vy = p.vy * Math.pow(p.drag, stepScale) + p.gravity * stepScale;
        p.x += (p.vx + Math.sin(frame * 0.045 + p.swayPhase) * p.swayAmp) * stepScale;
        p.y += p.vy * stepScale;
        p.rot += p.vrot * stepScale;
        if (frame > 165) p.alpha = Math.max(0, p.alpha - 0.014 * stepScale);
        if (p.alpha <= 0) continue;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      if (frame < 240) {
        animId = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    animId = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [confettiSeed, prefersReducedMotion, isStreamerMode, isMobilePerf]);

  // Full leaderboard exploration for large rooms (Top paginated / Around Me / Search)
  type ViewTab = 'top' | 'around';
  const [viewTab, setViewTab] = useState<ViewTab>('top');
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fetchedRows, setFetchedRows] = useState<PlayerInfo[] | null>(null);
  const [fetchedTotal, setFetchedTotal] = useState<number>(totalCount);
  const [loadingList, setLoadingList] = useState(false);
  const [playerAboveGap, setPlayerAboveGap] = useState<{
    rank: number;
    gap: number;
    nickname: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(0);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch exact neighbor right above me if myRank > 30
  useEffect(() => {
    if (!myRank || myRank <= 1 || !myPlayer) {
      setPlayerAboveGap(null);
      return;
    }
    const localAbove = rankedTop.find((p, idx) => (p.rank ?? idx + 1) === myRank - 1);
    if (localAbove) {
      setPlayerAboveGap({
        rank: myRank - 1,
        gap: Math.max(0, localAbove.score - myPlayer.score),
        nickname: localAbove.nickname,
      });
      return;
    }
    if (!onListPlayers) return;
    let cancelled = false;
    void onListPlayers({ offset: Math.max(0, myRank - 2), limit: 1 }).then((res) => {
      if (cancelled || !res.ok || res.players.length === 0) return;
      const above = res.players[0];
      if (above && (above.rank ?? myRank - 1) === myRank - 1) {
        setPlayerAboveGap({
          rank: myRank - 1,
          gap: Math.max(0, above.score - myPlayer.score),
          nickname: above.nickname,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [myRank, myPlayer, rankedTop, onListPlayers]);

  useEffect(() => {
    if (!onListPlayers) {
      setFetchedRows(null);
      return;
    }

    const needsServerFetch =
      debouncedSearch.length > 0 ||
      viewTab === 'around' ||
      page > 0 ||
      totalCount > rankedTop.length;

    if (!needsServerFetch) {
      setFetchedRows(null);
      setFetchedTotal(totalCount);
      return;
    }

    let cancelled = false;
    setLoadingList(true);

    const params = debouncedSearch
      ? { search: debouncedSearch, offset: page * PAGE_SIZE, limit: PAGE_SIZE }
      : viewTab === 'around' && myRank
        ? { offset: Math.max(0, myRank - 6), limit: 11 }
        : { offset: page * PAGE_SIZE, limit: PAGE_SIZE };

    void onListPlayers(params).then((res) => {
      if (cancelled) return;
      setLoadingList(false);
      if (res.ok) {
        setFetchedRows(res.players);
        setFetchedTotal(res.total);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [onListPlayers, debouncedSearch, viewTab, page, myRank, totalCount, rankedTop.length]);

  const displayedRows = useMemo(() => {
    if (fetchedRows !== null) return fetchedRows;
    return rankedTop.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  }, [fetchedRows, rankedTop, page]);

  const effectiveTotal = debouncedSearch ? fetchedTotal : totalCount;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / PAGE_SIZE));
  const isMeVisibleInRows = displayedRows.some((p) => p.id === currentPlayerId);

  const handleJumpToMyPosition = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setPage(0);
    if (myRank && myRank > 10 && onListPlayers) {
      setViewTab('around');
    } else {
      setViewTab('top');
    }
    setTimeout(() => {
      if (myRowRef.current) {
        myRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        leaderboardSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const ease = [0.16, 1, 0.3, 1] as const;
  const myTier = myRank ? getTierLabel(myRank, totalCount) : null;

  return (
    <main className="relative z-10 mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
      <canvas
        ref={confettiRef}
        className="pointer-events-none fixed inset-0 z-30 h-full w-full"
        aria-hidden="true"
      />

      {/* Editorial Header */}
      <motion.header
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease }}
        className="flex flex-col items-center text-center"
      >
        <p
          className={`text-xs font-semibold tracking-wide ${
            isStreamerMode ? 'text-[#C4B5FD]' : 'text-[#FBBF24]/90'
          }`}
        >
          {isStreamerMode
            ? `Mode Streamer · #${room.streamerChannel} · ${room.totalQuestions} questions · ${totalCount} participant${totalCount > 1 ? 's' : ''}`
            : `Fin de la partie · ${room.totalQuestions} questions · ${totalCount} joueur${totalCount > 1 ? 's' : ''}`}
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl text-balance">
          {isStreamerMode ? 'Podium du Chat Twitch' : 'Podium final'}
        </h1>

        {revealStep < 4 && !prefersReducedMotion && (
          <button
            type="button"
            onClick={handleSkipReveal}
            className="mt-2.5 text-xs font-medium text-slate-400 underline-offset-4 transition-colors hover:text-white hover:underline cursor-pointer"
          >
            Passer la révélation
          </button>
        )}
      </motion.header>

      {/* Open-Air Architectural Stepped Podium Stage (no enclosing giant boxes) */}
      <section aria-label="Podium des trois premiers" className="mt-8 sm:mt-10">
        <div className="grid grid-cols-1 items-end gap-6 sm:grid-cols-3 sm:gap-5">
          {/* 2nd Place (Silver — Left on desktop) */}
          <div className="order-2 min-w-0 sm:order-1">
            {second && (
              <PodiumStageSlot
                place={2}
                player={second}
                firstScore={first?.score ?? second.score}
                isMe={second.id === currentPlayerId}
                revealed={show2}
                isStreamerMode={isStreamerMode}
                prefersReducedMotion={prefersReducedMotion}
                isMobilePerf={isMobilePerf}
              />
            )}
          </div>

          {/* 1st Place (Gold Champion — Center Hero) */}
          <div className="order-1 min-w-0 sm:order-2">
            {first && (
              <PodiumStageSlot
                place={1}
                player={first}
                firstScore={first.score}
                secondScore={second?.score}
                isMe={first.id === currentPlayerId}
                revealed={show1}
                isAnticipating={revealStep === 3}
                isStreamerMode={isStreamerMode}
                prefersReducedMotion={prefersReducedMotion}
                isMobilePerf={isMobilePerf}
                onCelebrateChampion={handleCelebrateChampion}
              />
            )}
          </div>

          {/* 3rd Place (Bronze — Right on desktop) */}
          <div className="order-3 min-w-0">
            {third && (
              <PodiumStageSlot
                place={3}
                player={third}
                firstScore={first?.score ?? third.score}
                isMe={third.id === currentPlayerId}
                revealed={show3}
                isStreamerMode={isStreamerMode}
                prefersReducedMotion={prefersReducedMotion}
                isMobilePerf={isMobilePerf}
              />
            )}
          </div>
        </div>
      </section>

      {/* Personal Placement Spotlight + Primary Host Action */}
      <motion.section
        aria-label="Votre résultat personnel"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: prefersReducedMotion ? 0 : 0.2, duration: 0.32, ease }}
        className={`mt-6 flex flex-col gap-4 rounded-xl border p-4 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
          isStreamerMode
            ? 'border-[#9146FF]/25 bg-[#141022]'
            : 'border-white/[0.08] bg-[#0F1422]'
        }`}
      >
        {myPlayer && myRank ? (
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex shrink-0 flex-col items-center border-r border-white/10 pr-4">
              <span
                className={`font-mono text-2xl font-black leading-none tabular-nums ${
                  myRank === 1
                    ? 'text-[#F59E0B]'
                    : myRank <= 3
                      ? 'text-white'
                      : isStreamerMode
                        ? 'text-[#C4B5FD]'
                        : 'text-sky-400'
                }`}
              >
                #{myRank}
              </span>
              <span className="mt-1 font-mono text-[11px] font-medium text-slate-400 tabular-nums">
                / {totalCount}
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                <span
                  className={`font-semibold ${
                    myRank <= 3
                      ? 'text-[#FBBF24]'
                      : isStreamerMode
                        ? 'text-[#C4B5FD]'
                        : 'text-sky-400'
                  }`}
                >
                  {myTier}
                </span>
                {playerAboveGap && playerAboveGap.gap > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      À {playerAboveGap.gap.toLocaleString('fr-FR')} pts du #{playerAboveGap.rank}
                    </span>
                  </>
                )}
              </div>

              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="truncate font-display text-lg font-bold text-white sm:text-xl">
                  {myPlayer.nickname}
                </span>
                <span className="font-mono text-base font-extrabold tabular-nums text-[#F59E0B] sm:text-lg">
                  {myPlayer.score.toLocaleString('fr-FR')} pts
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-300">
            {isHost
              ? 'Partie terminée — relancez une manche quand vous êtes prêt.'
              : (
                <>
                  En attente que <strong className="text-[#F59E0B]">{hostNickname}</strong> relance une partie...
                </>
              )}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:shrink-0">
          {myRank && myRank > 10 && onListPlayers && (
            <button
              type="button"
              onClick={handleJumpToMyPosition}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer sm:text-sm"
            >
              <Crosshair className="h-4 w-4 shrink-0 text-sky-400" />
              <span>Voir ma position</span>
            </button>
          )}

          {isHost ? (
            <button
              type="button"
              onClick={onPlayAgain}
              className={`${
                isStreamerMode ? 'launch-btn-twitch' : 'launch-btn-amber'
              } inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer`}
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>{isStreamerMode ? 'Rejouer (studio)' : 'Rejouer'}</span>
            </button>
          ) : myPlayer && myRank ? (
            <p className="text-xs text-slate-400 sm:text-right">
              En attente de <strong className="text-[#F59E0B]">{hostNickname}</strong>
            </p>
          ) : null}
        </div>
      </motion.section>

      {/* Complete Searchable & Paginated Leaderboard */}
      <motion.section
        ref={leaderboardSectionRef}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: prefersReducedMotion ? 0 : 0.26, duration: 0.34, ease }}
        className={`mt-5 rounded-xl border p-4 sm:mt-6 sm:p-6 ${
          isStreamerMode
            ? 'border-[#9146FF]/25 bg-[#141022]'
            : 'border-white/[0.08] bg-[#0F1422]'
        }`}
      >
        <div
          className={`flex flex-col gap-3 border-b pb-4 ${
            isStreamerMode ? 'border-[#9146FF]/20' : 'border-white/[0.08]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Trophy
                className={`h-4 w-4 shrink-0 ${
                  isStreamerMode ? 'text-[#A970FF]' : 'text-[#F59E0B]'
                }`}
              />
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {isStreamerMode ? 'Classement du Chat Twitch' : 'Classement complet'}
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                · {totalCount} {isStreamerMode ? 'participants' : 'joueurs'}
              </span>
            </div>

            {myRank && myRank > 10 && onListPlayers && !debouncedSearch && (
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#080B14] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setViewTab('top');
                    setPage(0);
                  }}
                  className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-0 ${
                    viewTab === 'top'
                      ? isStreamerMode
                        ? 'bg-[#772CE8] text-white'
                        : 'bg-[#F59E0B] text-[#090D16]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Top classement
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('around')}
                  className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-0 ${
                    viewTab === 'around'
                      ? isStreamerMode
                        ? 'bg-[#772CE8] text-white'
                        : 'bg-[#F59E0B] text-[#090D16]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Autour de moi (#{myRank})
                </button>
              </div>
            )}
          </div>

          {onListPlayers && totalCount > 10 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un pseudo dans le classement..."
                aria-label="Rechercher un pseudo dans le classement"
                className="w-full rounded-lg border border-white/10 bg-[#080B14] py-2.5 pl-9 pr-11 text-base text-white placeholder:text-slate-500 focus:border-[#F59E0B]/60 focus:outline-none sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setDebouncedSearch('');
                  }}
                  aria-label="Effacer la recherche"
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {loadingList ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Chargement du classement...
          </div>
        ) : displayedRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            {debouncedSearch
              ? `Aucun joueur trouvé pour « ${debouncedSearch} ».`
              : 'Aucun joueur classé.'}
          </div>
        ) : (
          <ol className="mt-2 divide-y divide-white/[0.06]">
            {displayedRows.map((player, idx) => {
              const isMe = player.id === currentPlayerId;
              const displayRank = player.rank ?? page * PAGE_SIZE + idx + 1;
              const ratio = Math.max(0.03, Math.min(1, player.score / topScore));
              const rankColor =
                displayRank === 1
                  ? 'text-[#F59E0B]'
                  : displayRank === 2
                    ? 'text-slate-200'
                    : displayRank === 3
                      ? 'text-[#D97736]'
                      : isMe
                        ? 'text-sky-400'
                        : 'text-slate-400';

              return (
                <motion.li
                  key={player.id}
                  ref={isMe ? myRowRef : undefined}
                  initial={
                    prefersReducedMotion || idx >= 15
                      ? false
                      : { opacity: 0, y: 6 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: idx < 15 ? idx * 0.02 : 0,
                    duration: 0.22,
                    ease,
                  }}
                  className={`relative flex items-center justify-between gap-3 overflow-hidden rounded-lg px-2.5 py-2.5 transition-colors sm:px-3.5 ${
                    isMe
                      ? isStreamerMode
                        ? 'bg-[#772CE8]/18 ring-1 ring-[#A970FF]/45'
                        : 'bg-sky-500/12 ring-1 ring-sky-400/40'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  {/* Subtle proportional score bar (compositor-only scaleX) */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-0 left-0 origin-left ${
                      isMe
                        ? isStreamerMode
                          ? 'bg-[#772CE8]/12'
                          : 'bg-sky-400/10'
                        : displayRank === 1
                          ? 'bg-[#F59E0B]/[0.07]'
                          : 'bg-white/[0.02]'
                    }`}
                    style={{
                      width: '100%',
                      transform: `scaleX(${ratio})`,
                    }}
                  />

                  <div className="relative flex min-w-0 items-center gap-3">
                    <span
                      className={`w-9 shrink-0 text-right font-mono text-xs font-extrabold tabular-nums sm:w-11 sm:text-sm ${rankColor}`}
                    >
                      #{displayRank}
                    </span>

                    <PlayerAvatar
                      player={player}
                      sizeClass="h-8 w-8 text-xs shrink-0"
                      ringClass={
                        displayRank === 1
                          ? 'ring-1 ring-[#F59E0B]/75'
                          : displayRank === 2
                            ? 'ring-1 ring-slate-300/55'
                            : displayRank === 3
                              ? 'ring-1 ring-[#D97736]/65'
                              : isMe
                                ? 'ring-1 ring-sky-400/70'
                                : 'ring-1 ring-white/10'
                      }
                    />

                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                        {displayRank <= 3 && (
                          <Medal
                            className={`h-3.5 w-3.5 shrink-0 ${
                              displayRank === 1
                                ? 'text-[#F59E0B]'
                                : displayRank === 2
                                  ? 'text-slate-300'
                                  : 'text-[#D97736]'
                            }`}
                          />
                        )}
                        <span className="truncate">{player.nickname}</span>
                        {isMe && (
                          <span
                            className={`shrink-0 text-xs font-semibold ${
                              isStreamerMode ? 'text-[#D8C8FF]' : 'text-sky-400'
                            }`}
                          >
                            · Vous
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`relative shrink-0 font-mono text-sm font-extrabold tabular-nums ${
                      displayRank === 1
                        ? 'text-[#F59E0B]'
                        : isMe
                          ? 'text-white'
                          : isStreamerMode
                            ? 'text-[#D8C8FF]'
                            : 'text-slate-200'
                    }`}
                  >
                    {player.score.toLocaleString('fr-FR')} pts
                  </span>
                </motion.li>
              );
            })}
          </ol>
        )}

        {/* Pagination Controls for Large Rooms */}
        {(viewTab === 'top' || debouncedSearch.length > 0) && totalPages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
            <span className="font-mono text-xs tabular-nums text-slate-400">
              Page {page + 1} / {totalPages} · {effectiveTotal} résultat{effectiveTotal > 1 ? 's' : ''}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0 || loadingList}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px] sm:px-3"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Précédent</span>
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages || loadingList}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px] sm:px-3"
              >
                <span>Suivant</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Fallback pinned row if "Vous" is outside the current page/filter */}
        {myPlayer && !isMeVisibleInRows && myRank && !debouncedSearch && (
          <div className="mt-4 border-t border-dashed border-white/15 pt-3.5">
            <p
              className={`mb-2 text-xs font-semibold ${
                isStreamerMode ? 'text-[#C4B5FD]' : 'text-sky-400'
              }`}
            >
              Votre position dans le classement
            </p>
            <div
              className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 sm:px-3.5 ${
                isStreamerMode
                  ? 'bg-[#772CE8]/16 ring-1 ring-[#A970FF]/35'
                  : 'bg-sky-500/12 ring-1 ring-sky-400/35'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="w-9 shrink-0 text-right font-mono text-xs font-extrabold tabular-nums text-sky-300 sm:w-11 sm:text-sm">
                  #{myRank}
                </span>
                <PlayerAvatar
                  player={myPlayer}
                  sizeClass="h-8 w-8 text-xs shrink-0"
                  ringClass="ring-1 ring-sky-400/60"
                />
                <span className="truncate text-sm font-semibold text-white">
                  {myPlayer.nickname}
                  <span
                    className={`ml-1.5 text-xs font-medium ${
                      isStreamerMode ? 'text-[#D8C8FF]' : 'text-sky-400'
                    }`}
                  >
                    · Vous
                  </span>
                </span>
              </div>
              <span className="shrink-0 font-mono text-sm font-extrabold tabular-nums text-white">
                {myPlayer.score.toLocaleString('fr-FR')} pts
              </span>
            </div>
          </div>
        )}
      </motion.section>
    </main>
  );
}
