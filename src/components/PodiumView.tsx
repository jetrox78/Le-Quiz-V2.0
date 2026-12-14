import { Crown, RotateCcw, Trophy } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerInfo, RoomStatePayload } from '../shared/types.ts';
import { soundFx } from '../utils/soundFx.ts';

interface PodiumViewProps {
  room: RoomStatePayload;
  currentPlayerId: string;
  myPlayer?: PlayerInfo | null;
  isHost: boolean;
  onPlayAgain: () => void;
}

const AVATAR_GRADIENTS = [
  'from-amber-400 to-orange-500 text-slate-950',
  'from-sky-400 to-indigo-500 text-slate-950',
  'from-emerald-400 to-teal-500 text-slate-950',
  'from-rose-400 to-pink-500 text-white',
  'from-violet-400 to-fuchsia-500 text-white',
  'from-cyan-400 to-blue-500 text-slate-950',
];

function getAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

function getFallbackAvatarSrc(seed: string): string {
  return `/api/media/avatar/${encodeURIComponent(seed.trim().toLowerCase() || 'viewer')}.svg`;
}

function AnimatedScore({
  value,
  delayMs = 0,
  reducedMotion = false,
}: {
  value: number;
  delayMs?: number;
  reducedMotion?: boolean;
}) {
  const [display, setDisplay] = useState(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const timeoutId = setTimeout(() => {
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
    }, delayMs);

    return () => {
      clearTimeout(timeoutId);
      cancelAnimationFrame(rafId);
    };
  }, [value, delayMs, reducedMotion]);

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
        onError={(e) => {
          const fallback = getFallbackAvatarSrc(player.twitchLogin || player.nickname);
          if (e.currentTarget.dataset.fallback) {
            setImgFailed(true);
            return;
          }
          e.currentTarget.dataset.fallback = '1';
          e.currentTarget.src = fallback;
        }}
        className={`${sizeClass} ${ringClass} rounded-full object-cover shadow-lg`}
      />
    );
  }

  const initials = player.nickname.trim().slice(0, 2).toUpperCase() || '?';
  const gradient = getAvatarGradient(player.nickname);
  return (
    <div
      className={`${sizeClass} ${ringClass} flex items-center justify-center rounded-full bg-gradient-to-br font-display font-extrabold shadow-lg ${gradient}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

export function PodiumView({ room, currentPlayerId, myPlayer: myPlayerProp, isHost, onPlayAgain }: PodiumViewProps) {
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    soundFx.playVictory();
  }, []);

  useEffect(() => {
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

    const isStreamer = room.mode === 'streamer';
    const colors = isStreamer
      ? ['#FBBF24', '#A970FF', '#C4B5FD', '#38BDF8', '#F8FAFC']
      : ['#FBBF24', '#38BDF8', '#34D399', '#F472B6', '#F8FAFC'];

    const pieces = Array.from({ length: 64 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: -30 - Math.random() * 260,
      vx: (Math.random() - 0.5) * 1.8,
      vy: 1.5 + Math.random() * 2.1,
      swayAmp: 0.4 + Math.random() * 0.8,
      swayPhase: Math.random() * Math.PI * 2,
      w: 5 + Math.random() * 5,
      h: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.09,
      color: colors[i % colors.length],
      alpha: 0.88,
    }));

    let frame = 0;
    let animId = 0;
    const draw = () => {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx + Math.sin(frame * 0.04 + p.swayPhase) * p.swayAmp;
        p.y += p.vy;
        p.rot += p.vrot;
        if (frame > 150) p.alpha = Math.max(0, p.alpha - 0.012);
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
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
  }, [prefersReducedMotion, room.mode]);

  const ranked = useMemo(() => {
    return [...room.players].sort((a, b) => {
      const rankA = a.rank ?? 999999;
      const rankB = b.rank ?? 999999;
      if (rankA !== rankB) return rankA - rankB;
      if (b.score !== a.score) return b.score - a.score;
      return a.nickname.localeCompare(b.nickname);
    });
  }, [room.players]);

  const totalCount = room.totalPlayersCount ?? ranked.length;
  const isStreamerMode = room.mode === 'streamer';
  const first = ranked[0];
  const second = ranked[1];
  const third = ranked[2];
  const hostPlayer = room.players.find((p) => p.isHost);
  const hostNickname = room.hostNickname || hostPlayer?.nickname || 'l’hôte';

  const myPlayer = myPlayerProp ?? ranked.find((p) => p.id === currentPlayerId) ?? null;
  const isMeInRanked = ranked.some((p) => p.id === currentPlayerId);
  const myRank =
    myPlayer?.rank ??
    (ranked.findIndex((p) => p.id === currentPlayerId) >= 0
      ? ranked.findIndex((p) => p.id === currentPlayerId) + 1
      : null);

  const ease = [0.16, 1, 0.3, 1] as const;

  return (
    <main className="relative z-10 mx-auto w-full min-w-0 max-w-4xl flex-1 px-3.5 py-6 sm:px-6 sm:py-9">
      <canvas
        ref={confettiRef}
        className="pointer-events-none fixed inset-0 z-30 h-full w-full"
        aria-hidden="true"
      />

      {/* Ambient subtle stage halo behind champion */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-24 -z-10 h-72 w-[min(92vw,36rem)] -translate-x-1/2 rounded-full opacity-55 blur-3xl"
        style={{
          background: isStreamerMode
            ? 'radial-gradient(circle, rgba(251,191,36,0.18) 0%, rgba(145,70,255,0.18) 45%, transparent 75%)'
            : 'radial-gradient(circle, rgba(251,191,36,0.22) 0%, rgba(56,189,248,0.12) 48%, transparent 75%)',
        }}
      />

      {/* Header */}
      <motion.header
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease }}
        className="text-center"
      >
        <p
          className={`text-xs font-semibold tracking-wider ${
            isStreamerMode ? 'text-[#C4B5FD]' : 'text-amber-300/90'
          }`}
        >
          {isStreamerMode
            ? `Mode Streamer · #${room.streamerChannel} · ${room.totalQuestions} questions · ${totalCount} participant${totalCount > 1 ? 's' : ''}`
            : `Fin de la partie · ${room.totalQuestions} questions · ${totalCount} joueur${totalCount > 1 ? 's' : ''}`}
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl text-balance">
          {isStreamerMode ? 'Podium du Chat Twitch' : 'Podium final'}
        </h1>
      </motion.header>

      {/* Stepped Architectural Podium Stage (3 -> 2 -> 1 reveal) */}
      <section aria-label="Podium des trois premiers" className="mt-8 sm:mt-11">
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3 sm:gap-5">
          {/* 2nd Place (Silver) */}
          <div className="order-2 min-w-0 sm:order-1">
            {second && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 32 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.34, duration: 0.42, ease }}
                className="relative flex flex-col items-center"
              >
                <div className="relative mb-3">
                  <PlayerAvatar
                    player={second}
                    sizeClass="h-16 w-16 text-lg sm:h-[72px] sm:w-[72px] sm:text-xl"
                    ringClass="ring-2 ring-slate-300/80 ring-offset-2 ring-offset-[#0D101B]"
                  />
                  <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-slate-300/60 bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-100 shadow">
                    2e
                  </span>
                </div>

                <div
                  className={`w-full rounded-2xl border px-4 py-5 text-center sm:min-h-[164px] sm:py-6 flex flex-col justify-between ${
                    isStreamerMode
                      ? 'border-slate-300/20 bg-gradient-to-b from-[#232136]/95 to-[#151322]/98'
                      : 'border-slate-300/20 bg-gradient-to-b from-slate-800/75 to-[#0D1220]/95'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold text-white sm:text-xl">
                      {second.nickname}
                    </p>
                    {second.twitchLogin &&
                      second.twitchLogin.toLowerCase() !== second.nickname.toLowerCase() && (
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                          @{second.twitchLogin}
                        </p>
                      )}
                  </div>

                  <div className="mt-4">
                    <p className="font-mono text-2xl font-extrabold tabular-nums text-slate-100 sm:text-[26px]">
                      <AnimatedScore
                        value={second.score}
                        delayMs={380}
                        reducedMotion={prefersReducedMotion}
                      />{' '}
                      <span className="text-sm font-semibold text-slate-400">pts</span>
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {/* 1st Place (Gold Champion) */}
          <div className="order-1 min-w-0 sm:order-2">
            {first && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 40, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.56, duration: 0.48, ease }}
                className="relative flex flex-col items-center"
              >
                {/* Floating Crown + Champion Avatar */}
                <div className="relative mb-3.5 pt-5">
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -12, rotate: -10, scale: 0.7 }}
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1, y: 0, rotate: 0, scale: 1 }
                        : {
                            opacity: 1,
                            y: [0, -4, 0],
                            rotate: 0,
                            scale: 1,
                          }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.2 }
                        : {
                            opacity: { delay: 0.72, duration: 0.25 },
                            scale: { delay: 0.72, type: 'spring', stiffness: 320, damping: 18 },
                            rotate: { delay: 0.72, type: 'spring', stiffness: 260, damping: 16 },
                            y: { delay: 1.05, duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
                          }
                    }
                    className="absolute -top-1 left-1/2 -translate-x-1/2"
                  >
                    <Crown className="h-7 w-7 fill-amber-400/25 text-amber-400 drop-shadow-[0_4px_12px_rgba(251,191,36,0.5)]" />
                  </motion.div>

                  <PlayerAvatar
                    player={first}
                    sizeClass="h-20 w-20 text-xl sm:h-24 sm:w-24 sm:text-2xl"
                    ringClass="ring-[3px] ring-amber-400 ring-offset-[3px] ring-offset-[#0D101B]"
                  />
                  <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-amber-300/80 bg-gradient-to-b from-amber-300 to-amber-500 px-2.5 py-0.5 font-mono text-[11px] font-black text-slate-950 shadow-md">
                    1er
                  </span>
                </div>

                {/* Champion Pedestal Card with Subtle Diagonal Light Sheen */}
                <div
                  className={`relative w-full overflow-hidden rounded-2xl border px-5 py-6 text-center sm:min-h-[208px] sm:py-7 flex flex-col justify-between ${
                    isStreamerMode
                      ? 'border-amber-400/55 bg-gradient-to-b from-[#2E2547] via-[#211B36] to-[#151223] shadow-[0_24px_60px_-16px_rgba(251,191,36,0.28)]'
                      : 'border-amber-400/60 bg-gradient-to-b from-amber-500/18 via-[#141A2E] to-[#0B101D] shadow-[0_24px_60px_-16px_rgba(251,191,36,0.34)]'
                  }`}
                >
                  {!prefersReducedMotion && (
                    <motion.div
                      aria-hidden="true"
                      initial={{ x: '-130%' }}
                      animate={{ x: '230%' }}
                      transition={{
                        delay: 1.0,
                        duration: 1.15,
                        repeat: Infinity,
                        repeatDelay: 4.5,
                        ease: 'easeInOut',
                      }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/10 to-transparent"
                    />
                  )}

                  <div className="relative min-w-0">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                      Vainqueur
                    </span>
                    <p className="mt-1.5 truncate font-display text-2xl font-extrabold text-white sm:text-[26px]">
                      {first.nickname}
                    </p>
                    {first.twitchLogin &&
                      first.twitchLogin.toLowerCase() !== first.nickname.toLowerCase() && (
                        <p className="mt-0.5 truncate font-mono text-xs text-amber-200/70">
                          @{first.twitchLogin}
                        </p>
                      )}
                  </div>

                  <div className="relative mt-5">
                    <p className="font-mono text-3xl font-black tabular-nums text-amber-400 sm:text-4xl">
                      <AnimatedScore
                        value={first.score}
                        delayMs={600}
                        reducedMotion={prefersReducedMotion}
                      />{' '}
                      <span className="text-base font-bold text-amber-300/80">pts</span>
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {/* 3rd Place (Bronze) */}
          <div className="order-3 min-w-0">
            {third && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14, duration: 0.4, ease }}
                className="relative flex flex-col items-center"
              >
                <div className="relative mb-3">
                  <PlayerAvatar
                    player={third}
                    sizeClass="h-14 w-14 text-base sm:h-16 sm:w-16 sm:text-lg"
                    ringClass="ring-2 ring-amber-600/80 ring-offset-2 ring-offset-[#0D101B]"
                  />
                  <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-amber-500/60 bg-amber-950 px-2 py-0.5 font-mono text-[11px] font-extrabold text-amber-300 shadow">
                    3e
                  </span>
                </div>

                <div
                  className={`w-full rounded-2xl border px-4 py-4 text-center sm:min-h-[136px] sm:py-5 flex flex-col justify-between ${
                    isStreamerMode
                      ? 'border-amber-600/25 bg-gradient-to-b from-[#211B2E]/95 to-[#141220]/98'
                      : 'border-amber-600/25 bg-gradient-to-b from-[#171928]/90 to-[#0B0F1A]/95'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold text-white">
                      {third.nickname}
                    </p>
                    {third.twitchLogin &&
                      third.twitchLogin.toLowerCase() !== third.nickname.toLowerCase() && (
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                          @{third.twitchLogin}
                        </p>
                      )}
                  </div>

                  <div className="mt-3">
                    <p className="font-mono text-xl font-extrabold tabular-nums text-amber-200/95 sm:text-2xl">
                      <AnimatedScore
                        value={third.score}
                        delayMs={180}
                        reducedMotion={prefersReducedMotion}
                      />{' '}
                      <span className="text-sm font-semibold text-slate-400">pts</span>
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* Primary Action Directly Accessible Under Podium */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.3, ease }}
        className="mt-6 flex justify-center sm:mt-7"
      >
        {isHost ? (
          <button
            type="button"
            onClick={onPlayAgain}
            className={`${
              isStreamerMode ? 'arcade-btn-twitch' : 'arcade-btn-amber'
            } inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-extrabold whitespace-nowrap cursor-pointer sm:w-auto`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{isStreamerMode ? 'Rejouer (retour au studio)' : 'Rejouer (retour au salon)'}</span>
          </button>
        ) : (
          <p className="text-sm text-slate-300">
            En attente que{' '}
            <strong className="text-amber-400">{hostNickname}</strong> relance une partie...
          </p>
        )}
      </motion.div>

      {/* Clean Hairline-Divided Standings (No nested boxes) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.82, duration: 0.34, ease }}
        className={`${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} mt-6 rounded-2xl p-4 sm:mt-7 sm:p-6`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3.5 ${
            isStreamerMode ? 'border-[#9146FF]/20' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2">
            <Trophy className={`h-4 w-4 shrink-0 ${isStreamerMode ? 'text-[#A970FF]' : 'text-amber-400'}`} />
            <h2 className="font-display text-base font-bold text-white">
              {isStreamerMode ? 'Top du Chat Twitch' : 'Classement complet'}
            </h2>
          </div>
          {myRank && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                isStreamerMode ? 'text-[#C4B5FD]' : 'text-sky-400'
              }`}
            >
              Votre rang : #{myRank} / {totalCount}
            </span>
          )}
        </div>

        <ol className="mt-1 max-h-[340px] divide-y divide-white/[0.06] overflow-y-auto pr-1 sm:max-h-[400px]">
          {ranked.map((player, idx) => {
            const isMe = player.id === currentPlayerId;
            const displayRank = player.rank ?? idx + 1;
            const rankColor =
              displayRank === 1
                ? 'text-amber-400'
                : displayRank === 2
                  ? 'text-slate-200'
                  : displayRank === 3
                    ? 'text-amber-500'
                    : 'text-slate-500';

            return (
              <li
                key={player.id}
                className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors sm:px-3.5 ${
                  isMe
                    ? isStreamerMode
                      ? 'bg-[#9146FF]/16'
                      : 'bg-sky-400/12'
                    : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`w-7 shrink-0 text-right font-mono text-xs font-extrabold tabular-nums sm:w-8 sm:text-sm ${rankColor}`}
                  >
                    #{displayRank}
                  </span>

                  <PlayerAvatar
                    player={player}
                    sizeClass="h-8 w-8 text-xs shrink-0"
                    ringClass={
                      displayRank === 1
                        ? 'ring-1 ring-amber-400/70'
                        : displayRank === 2
                          ? 'ring-1 ring-slate-300/50'
                          : displayRank === 3
                            ? 'ring-1 ring-amber-600/60'
                            : 'ring-1 ring-white/10'
                    }
                  />

                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-white">
                      {player.nickname}
                      {isMe && (
                        <span
                          className={`ml-1.5 text-xs font-medium ${
                            isStreamerMode ? 'text-[#C4B5FD]' : 'text-sky-400'
                          }`}
                        >
                          · Vous
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <span
                  className={`shrink-0 font-mono text-sm font-extrabold tabular-nums ${
                    displayRank === 1
                      ? 'text-amber-400'
                      : isStreamerMode
                        ? 'text-[#D8C8FF]'
                        : 'text-slate-200'
                  }`}
                >
                  {player.score.toLocaleString('fr-FR')} pts
                </span>
              </li>
            );
          })}
        </ol>

        {myPlayer && !isMeInRanked && myRank && (
          <div className="mt-3 border-t border-dashed border-white/15 pt-3">
            <p
              className={`mb-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                isStreamerMode ? 'text-[#C4B5FD]' : 'text-sky-400'
              }`}
            >
              Votre position
            </p>
            <div
              className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 sm:px-3.5 ${
                isStreamerMode ? 'bg-[#9146FF]/16' : 'bg-sky-400/12'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="w-7 shrink-0 text-right font-mono text-xs font-extrabold tabular-nums text-slate-300 sm:w-8 sm:text-sm">
                  #{myRank}
                </span>
                <PlayerAvatar
                  player={myPlayer}
                  sizeClass="h-8 w-8 text-xs shrink-0"
                  ringClass="ring-1 ring-white/20"
                />
                <span className="truncate text-sm font-semibold text-white">
                  {myPlayer.nickname}
                  <span
                    className={`ml-1.5 text-xs font-medium ${
                      isStreamerMode ? 'text-[#C4B5FD]' : 'text-sky-400'
                    }`}
                  >
                    · Vous
                  </span>
                </span>
              </div>
              <span
                className={`shrink-0 font-mono text-sm font-extrabold tabular-nums ${
                  isStreamerMode ? 'text-[#D8C8FF]' : 'text-slate-200'
                }`}
              >
                {myPlayer.score.toLocaleString('fr-FR')} pts
              </span>
            </div>
          </div>
        )}
      </motion.section>
    </main>
  );
}
