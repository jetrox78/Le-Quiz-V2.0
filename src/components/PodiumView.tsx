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
import { useEffect, useMemo, useRef, useState } from 'react';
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

const AVATAR_GRADIENTS = [
  'from-amber-400 to-orange-500 text-slate-950',
  'from-sky-400 to-indigo-500 text-slate-950',
  'from-emerald-400 to-teal-500 text-slate-950',
  'from-rose-400 to-pink-500 text-white',
  'from-violet-400 to-fuchsia-500 text-white',
  'from-cyan-400 to-blue-500 text-slate-950',
];

const PAGE_SIZE = 50;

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

function SuspenseTickerScore() {
  const [tickVal, setTickVal] = useState(420);
  useEffect(() => {
    const id = setInterval(() => {
      setTickVal(Math.floor(150 + Math.random() * 8400));
    }, 115);
    return () => clearInterval(id);
  }, []);
  return <>{tickVal.toLocaleString('fr-FR')}</>;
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
        className={`${sizeClass} ${ringClass} rounded-full object-cover shadow-md`}
      />
    );
  }

  const initials = player.nickname.trim().slice(0, 2).toUpperCase() || '?';
  const gradient = getAvatarGradient(player.nickname);
  return (
    <div
      className={`${sizeClass} ${ringClass} flex items-center justify-center rounded-full bg-gradient-to-br font-display font-extrabold shadow-md ${gradient}`}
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
  // 0 = drumroll suspense, 1 = 3rd revealed, 2 = 2nd revealed, 3 = 1st anticipation, 4 = 1st champion revealed, 5 = complete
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

  useEffect(() => {
    revealTimersRef.current.forEach(clearTimeout);
    revealTimersRef.current = [];

    if (prefersReducedMotion) {
      setRevealStep(5);
      soundFx.playVictory();
      return;
    }

    const timers: ReturnType<typeof setTimeout>[] = [];
    const hasThird = hasThirdRef.current;
    const hasSecond = hasSecondRef.current;

    // Subtle drumroll tension pulses at start
    timers.push(setTimeout(() => soundFx.playDrumrollPulse(1), 70));
    timers.push(setTimeout(() => soundFx.playDrumrollPulse(3), 230));
    timers.push(setTimeout(() => soundFx.playDrumrollPulse(5), 390));

    let t = 520;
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

    // Brief beat of anticipation for #1
    timers.push(
      setTimeout(() => {
        setRevealStep(3);
        soundFx.playDrumrollPulse(8);
      }, t),
    );
    t += 360;

    // #1 Champion reveal + Victory sound + Dual confetti cannons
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
      ? ['#FBBF24', '#A970FF', '#E9D5FF', '#38BDF8', '#F8FAFC']
      : ['#FBBF24', '#38BDF8', '#34D399', '#F472B6', '#F8FAFC'];

    const pieces: ConfettiPiece[] = [];
    const w = canvas.width;
    const h = canvas.height;

    const cannonCount = isMobilePerf ? 22 : 48;
    const canopyCount = isMobilePerf ? 14 : 36;

    // Left & right side cannons shooting up in celebratory arcs
    for (let i = 0; i < cannonCount; i++) {
      const fromLeft = i % 2 === 0;
      const speed = 7 + Math.random() * 7.5;
      const angle = fromLeft
        ? -Math.PI / 3 + (Math.random() - 0.5) * 0.48
        : (-2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.48;
      pieces.push({
        x: fromLeft ? w * 0.14 : w * 0.86,
        y: h * 0.58,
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
        alpha: 0.94,
      });
    }

    // Gentle top canopy fall
    for (let i = 0; i < canopyCount; i++) {
      pieces.push({
        x: Math.random() * w,
        y: -24 - Math.random() * 180,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.7 + Math.random() * 2.1,
        gravity: 0.015,
        drag: 0.996,
        swayAmp: 0.4 + Math.random() * 0.65,
        swayPhase: Math.random() * Math.PI * 2,
        w: 5 + Math.random() * 4,
        h: 3 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.09,
        color: colors[(i + 2) % colors.length],
        alpha: 0.85,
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
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (frame < 245) {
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
  }, [confettiSeed, prefersReducedMotion, isStreamerMode]);

  // Full leaderboard exploration for large rooms (Top paginated / Around Me / Search)
  type ViewTab = 'top' | 'around';
  const [viewTab, setViewTab] = useState<ViewTab>('top');
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fetchedRows, setFetchedRows] = useState<PlayerInfo[] | null>(null);
  const [fetchedTotal, setFetchedTotal] = useState<number>(totalCount);
  const [loadingList, setLoadingList] = useState(false);
  const [playerAboveGap, setPlayerAboveGap] = useState<{ rank: number; gap: number; nickname: string } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(0);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch exact neighbor right above me if myRank > 30 (so the "À X pts du #N" insight works even in 300-player rooms)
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

  // Fetch leaderboard slice from server when searching, paginating beyond top 30, or viewing "Autour de moi"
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
    <main className="relative z-10 mx-auto w-full min-w-0 max-w-5xl flex-1 px-3.5 py-6 sm:px-6 sm:py-8">
      <canvas
        ref={confettiRef}
        className="pointer-events-none fixed inset-0 z-30 h-full w-full"
        aria-hidden="true"
      />

      {/* Header */}
      <motion.header
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease }}
        className="flex flex-col items-center text-center"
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
        <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl text-balance">
          {isStreamerMode ? 'Podium du Chat Twitch' : 'Classement final'}
        </h1>
      </motion.header>

      {/* Architectural Stepped Podium Stage (3 -> 2 -> 1 Suspense Choreography) */}
      <section aria-label="Podium des trois premiers" className="mt-7 sm:mt-10">
        <div className="grid grid-cols-1 items-end gap-5 sm:grid-cols-3 sm:gap-5">
          {/* 2nd Place (Silver - Left on desktop) */}
          <div className="order-2 min-w-0 sm:order-1 sm:pt-10">
            {second && (
              <div className="relative flex flex-col items-center">
                <AnimatePresence mode="wait">
                  {show2 ? (
                    <motion.div
                      key="podium-2-revealed"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, y: 36, scale: 0.92 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.42, ease }}
                      className="flex w-full flex-col items-center"
                    >
                      <div className="relative z-10 mb-3">
                        <PlayerAvatar
                          player={second}
                          sizeClass="h-16 w-16 text-lg sm:h-[76px] sm:w-[76px] sm:text-xl"
                          ringClass="ring-2 ring-slate-200/85 ring-offset-2 ring-offset-[#090C15]"
                        />
                        <motion.span
                          initial={prefersReducedMotion ? false : { scale: 0, rotate: -20 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ delay: 0.14, type: 'spring', stiffness: 360, damping: 18 }}
                          className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-lg border border-white/55 px-2.5 py-0.5 font-mono text-[11px] font-black tracking-tight text-slate-950 shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
                          style={{
                            background:
                              'linear-gradient(160deg, #F8FAFC 0%, #CBD5E1 52%, #94A3B8 100%)',
                          }}
                        >
                          2e
                        </motion.span>
                      </div>

                      <div
                        className={`relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border px-4 pb-4 pt-4 text-center shadow-[0_22px_44px_-18px_rgba(0,0,0,0.9)] sm:min-h-[206px] ${
                          second.id === currentPlayerId
                            ? 'border-sky-400/70'
                            : 'border-slate-300/35'
                        }`}
                        style={{
                          background: isStreamerMode
                            ? 'linear-gradient(162deg, #24213A 0%, #161526 48%, #10101B 100%)'
                            : 'linear-gradient(162deg, #232B3D 0%, #151B28 48%, #0F131D 100%)',
                          boxShadow:
                            'inset 0 1px 0 rgba(241, 245, 249, 0.20), 0 22px 44px -18px rgba(0, 0, 0, 0.9)',
                        }}
                      >
                        {/* Top Brushed Platinum Crest Bar */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                          style={{
                            background:
                              'linear-gradient(90deg, rgba(148,163,184,0.2) 0%, #F1F5F9 50%, rgba(148,163,184,0.2) 100%)',
                          }}
                        />

                        <div className="flex items-center justify-center gap-1.5 border-b border-white/[0.08] pb-2.5">
                          <Medal className="h-3.5 w-3.5 text-slate-200" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-slate-200">
                            Argent
                          </span>
                          {second.id === currentPlayerId && (
                            <>
                              <span aria-hidden="true" className="text-slate-500">·</span>
                              <span className="font-mono text-[11px] font-bold text-sky-300">
                                Vous
                              </span>
                            </>
                          )}
                        </div>

                        <div className="my-3.5 min-w-0">
                          <p className="break-words font-display text-lg font-extrabold leading-snug text-white sm:text-xl">
                            {second.nickname}
                          </p>
                          {second.twitchLogin &&
                            second.twitchLogin.toLowerCase() !== second.nickname.toLowerCase() && (
                              <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                                @{second.twitchLogin}
                              </p>
                            )}
                        </div>

                        {/* Recessed Telemetry Score Bay */}
                        <div
                          className="rounded-xl border border-slate-300/15 bg-[#080B12]/90 px-3 py-2.5"
                          style={{
                            boxShadow:
                              'inset 0 2px 8px rgba(0, 0, 0, 0.85), 0 1px 0 rgba(255, 255, 255, 0.05)',
                          }}
                        >
                          <p className="font-mono text-2xl font-black tabular-nums text-slate-100 sm:text-[26px]">
                            <AnimatedScore
                              value={second.score}
                              active={show2}
                              reducedMotion={prefersReducedMotion}
                            />{' '}
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                              pts
                            </span>
                          </p>
                          {first && (
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                              {first.score > second.score
                                ? `−${(first.score - second.score).toLocaleString('fr-FR')} pts du 1er`
                                : 'Ex æquo avec le 1er'}
                            </p>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="podium-2-mystery"
                      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14 } }}
                      className="flex w-full flex-col items-center"
                    >
                      <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-slate-400/35 bg-[#101422] font-display text-xl font-extrabold text-slate-400 sm:h-[76px] sm:w-[76px]">
                        ?
                      </div>
                      <div className="relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0D111E] px-4 py-5 text-center sm:min-h-[206px]">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-slate-400/25"
                        />
                        <div>
                          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                            2e place · Argent
                          </span>
                          <p className="mt-3 font-display text-base font-bold text-slate-500">
                            Révélation imminente...
                          </p>
                        </div>
                        <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#070A11] px-3 py-2.5">
                          <p className="font-mono text-xl font-extrabold tabular-nums text-slate-500">
                            <SuspenseTickerScore /> <span className="text-xs">pts</span>
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* 1st Place (Gold Champion - Center Hero) */}
          <div className="order-1 min-w-0 sm:order-2">
            {first && (
              <div className="relative flex flex-col items-center">
                <AnimatePresence mode="wait">
                  {show1 ? (
                    <motion.div
                      key="podium-1-revealed"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, y: 44, scale: 0.9 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                      className="flex w-full flex-col items-center"
                    >
                      <div className="relative z-10 mb-3.5 pt-6">
                        <motion.div
                          initial={
                            prefersReducedMotion
                              ? false
                              : { opacity: 0, y: -22, rotate: -18, scale: 0.55 }
                          }
                          animate={
                            prefersReducedMotion || isMobilePerf
                              ? { opacity: 1, y: 0, rotate: 0, scale: 1 }
                              : {
                                  opacity: 1,
                                  y: [0, -5, 0],
                                  rotate: [0, 0, 0],
                                  scale: 1,
                                }
                          }
                          transition={
                            prefersReducedMotion || isMobilePerf
                              ? { duration: 0.24 }
                              : {
                                  opacity: { delay: 0.16, duration: 0.2 },
                                  scale: {
                                    delay: 0.16,
                                    type: 'spring',
                                    stiffness: 340,
                                    damping: 15,
                                  },
                                  rotate: {
                                    delay: 0.16,
                                    type: 'spring',
                                    stiffness: 260,
                                    damping: 14,
                                  },
                                  y: {
                                    delay: 0.65,
                                    duration: 2.8,
                                    repeat: Infinity,
                                    ease: 'easeInOut',
                                  },
                                }
                          }
                          className="absolute -top-0.5 left-1/2 -translate-x-1/2"
                        >
                          <Crown className="h-8 w-8 fill-amber-400/35 text-amber-300" />
                        </motion.div>

                        <PlayerAvatar
                          player={first}
                          sizeClass="h-20 w-20 text-xl sm:h-24 sm:w-24 sm:text-2xl"
                          ringClass="ring-[3px] ring-[#F4D06F] ring-offset-[3px] ring-offset-[#090C15]"
                        />
                        <motion.span
                          initial={prefersReducedMotion ? false : { scale: 0, rotate: -15 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ delay: 0.18, type: 'spring', stiffness: 360, damping: 16 }}
                          className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-lg border border-amber-100/75 px-3 py-0.5 font-mono text-[11px] font-black tracking-tight text-[#171105] shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
                          style={{
                            background:
                              'linear-gradient(160deg, #FEF0B8 0%, #F5C353 52%, #C98B22 100%)',
                          }}
                        >
                          1er
                        </motion.span>
                      </div>

                      <div
                        className={`relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border px-5 pb-5 pt-4 text-center sm:min-h-[246px] ${
                          first.id === currentPlayerId
                            ? 'border-[#F7D77E]/80'
                            : 'border-[#E6BE62]/60'
                        }`}
                        style={{
                          background: isStreamerMode
                            ? 'linear-gradient(162deg, #2D223B 0%, #1C1624 46%, #131018 100%)'
                            : 'linear-gradient(162deg, #2D2310 0%, #1A150D 46%, #110F0B 78%, #221B0E 100%)',
                          boxShadow:
                            'inset 0 1px 0 rgba(254, 240, 184, 0.26), 0 26px 52px -18px rgba(0, 0, 0, 0.94)',
                        }}
                      >
                        {/* Top Brushed Gold Crest Bar */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                          style={{
                            background:
                              'linear-gradient(90deg, rgba(217,119,6,0.25) 0%, #FDE68A 50%, rgba(217,119,6,0.25) 100%)',
                          }}
                        />

                        {!prefersReducedMotion && !isMobilePerf && (
                          <motion.div
                            aria-hidden="true"
                            initial={{ x: '-140%' }}
                            animate={{ x: '240%' }}
                            transition={{
                              delay: 0.3,
                              duration: 1.05,
                              repeat: Infinity,
                              repeatDelay: 4.5,
                              ease: 'easeInOut',
                            }}
                            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/14 to-transparent"
                          />
                        )}

                        <div className="relative flex items-center justify-center gap-1.5 border-b border-amber-200/15 pb-2.5">
                          <Trophy className="h-3.5 w-3.5 text-[#F6D57A]" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#F6D57A]">
                            Vainqueur
                          </span>
                          {first.id === currentPlayerId && (
                            <>
                              <span aria-hidden="true" className="text-amber-300/40">·</span>
                              <span className="font-mono text-[11px] font-bold text-emerald-300">
                                Vous
                              </span>
                            </>
                          )}
                        </div>

                        <div className="relative my-4 min-w-0">
                          <p className="break-words font-display text-2xl font-extrabold leading-tight text-white sm:text-[28px]">
                            {first.nickname}
                          </p>
                          {first.twitchLogin &&
                            first.twitchLogin.toLowerCase() !== first.nickname.toLowerCase() && (
                              <p className="mt-1 truncate font-mono text-xs text-amber-200/75">
                                @{first.twitchLogin}
                              </p>
                            )}
                        </div>

                        {/* Recessed Championship Score Bay */}
                        <div
                          className="relative rounded-xl border border-amber-200/20 bg-[#090B0E]/92 px-4 py-3"
                          style={{
                            boxShadow:
                              'inset 0 2px 9px rgba(0, 0, 0, 0.88), 0 1px 0 rgba(254, 240, 184, 0.08)',
                          }}
                        >
                          <p className="font-mono text-3xl font-black tabular-nums text-[#F8D676] sm:text-4xl">
                            <AnimatedScore
                              value={first.score}
                              active={show1}
                              reducedMotion={prefersReducedMotion}
                            />{' '}
                            <span className="text-sm font-bold uppercase tracking-wider text-amber-200/75">
                              pts
                            </span>
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-amber-100/65">
                            {second && first.score > second.score
                              ? `+${(first.score - second.score).toLocaleString('fr-FR')} pts d’avance`
                              : 'Champion de la partie'}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="podium-1-mystery"
                      exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.14 } }}
                      animate={
                        revealStep === 3 && !prefersReducedMotion
                          ? { scale: [1, 1.03, 0.985, 1.02, 1] }
                          : undefined
                      }
                      transition={{ duration: 0.34, ease: 'easeInOut' }}
                      className="flex w-full flex-col items-center pt-6"
                    >
                      <div className="mb-3.5 flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-amber-400/50 bg-[#121625] font-display text-3xl font-black text-amber-400 sm:h-24 sm:w-24">
                        ?
                      </div>
                      <div
                        className={`relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border px-5 py-6 text-center sm:min-h-[246px] ${
                          revealStep === 3
                            ? 'border-amber-400/60 bg-[#171513]'
                            : 'border-white/[0.1] bg-[#0E1220]'
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-amber-400/35"
                        />
                        <div>
                          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400/90">
                            1re place · Or
                          </span>
                          <p className="mt-3 font-display text-xl font-bold text-slate-300">
                            {revealStep === 3 ? 'Roulement de tambour...' : 'Qui remporte le titre ?'}
                          </p>
                        </div>
                        <div className="mt-5 rounded-xl border border-amber-200/12 bg-[#080A10] px-4 py-3">
                          <p className="font-mono text-2xl font-black tabular-nums text-amber-400/65 sm:text-3xl">
                            <SuspenseTickerScore /> <span className="text-sm">pts</span>
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* 3rd Place (Bronze - Right on desktop) */}
          <div className="order-3 min-w-0 sm:pt-16">
            {third && (
              <div className="relative flex flex-col items-center">
                <AnimatePresence mode="wait">
                  {show3 ? (
                    <motion.div
                      key="podium-3-revealed"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, y: 32, scale: 0.92 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.4, ease }}
                      className="flex w-full flex-col items-center"
                    >
                      <div className="relative z-10 mb-3">
                        <PlayerAvatar
                          player={third}
                          sizeClass="h-14 w-14 text-base sm:h-[68px] sm:w-[68px] sm:text-lg"
                          ringClass="ring-2 ring-[#E08A4E]/90 ring-offset-2 ring-offset-[#090C15]"
                        />
                        <motion.span
                          initial={prefersReducedMotion ? false : { scale: 0, rotate: -20 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ delay: 0.14, type: 'spring', stiffness: 360, damping: 18 }}
                          className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-lg border border-orange-200/55 px-2.5 py-0.5 font-mono text-[11px] font-black tracking-tight text-[#1E0E04] shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
                          style={{
                            background:
                              'linear-gradient(160deg, #FED7AA 0%, #EA8D4B 52%, #B45309 100%)',
                          }}
                        >
                          3e
                        </motion.span>
                      </div>

                      <div
                        className={`relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border px-4 pb-4 pt-3.5 text-center sm:min-h-[178px] ${
                          third.id === currentPlayerId
                            ? 'border-sky-400/70'
                            : 'border-[#D98245]/45'
                        }`}
                        style={{
                          background: isStreamerMode
                            ? 'linear-gradient(162deg, #271C2B 0%, #18131E 48%, #100E16 100%)'
                            : 'linear-gradient(162deg, #271A13 0%, #17110E 48%, #100D0B 100%)',
                          boxShadow:
                            'inset 0 1px 0 rgba(253, 186, 116, 0.18), 0 18px 38px -18px rgba(0, 0, 0, 0.9)',
                        }}
                      >
                        {/* Top Brushed Copper-Bronze Crest Bar */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                          style={{
                            background:
                              'linear-gradient(90deg, rgba(194,65,12,0.22) 0%, #FDBA74 50%, rgba(194,65,12,0.22) 100%)',
                          }}
                        />

                        <div className="flex items-center justify-center gap-1.5 border-b border-orange-200/10 pb-2">
                          <Medal className="h-3.5 w-3.5 text-[#F3AD76]" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#F3AD76]">
                            Bronze
                          </span>
                          {third.id === currentPlayerId && (
                            <>
                              <span aria-hidden="true" className="text-orange-200/35">·</span>
                              <span className="font-mono text-[11px] font-bold text-sky-300">
                                Vous
                              </span>
                            </>
                          )}
                        </div>

                        <div className="my-3 min-w-0">
                          <p className="break-words font-display text-lg font-extrabold leading-snug text-white">
                            {third.nickname}
                          </p>
                          {third.twitchLogin &&
                            third.twitchLogin.toLowerCase() !== third.nickname.toLowerCase() && (
                              <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                                @{third.twitchLogin}
                              </p>
                            )}
                        </div>

                        {/* Recessed Telemetry Score Bay */}
                        <div
                          className="rounded-xl border border-orange-300/15 bg-[#09080A]/90 px-3 py-2"
                          style={{
                            boxShadow:
                              'inset 0 2px 8px rgba(0, 0, 0, 0.85), 0 1px 0 rgba(255, 255, 255, 0.04)',
                          }}
                        >
                          <p className="font-mono text-xl font-black tabular-nums text-[#F8D0A8] sm:text-2xl">
                            <AnimatedScore
                              value={third.score}
                              active={show3}
                              reducedMotion={prefersReducedMotion}
                            />{' '}
                            <span className="text-xs font-bold uppercase tracking-wider text-orange-200/60">
                              pts
                            </span>
                          </p>
                          {first && (
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                              {first.score > third.score
                                ? `−${(first.score - third.score).toLocaleString('fr-FR')} pts du 1er`
                                : 'Ex æquo avec le 1er'}
                            </p>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="podium-3-mystery"
                      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14 } }}
                      className="flex w-full flex-col items-center"
                    >
                      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-dashed border-amber-600/40 bg-[#101422] font-display text-lg font-extrabold text-amber-500/75 sm:h-[68px] sm:w-[68px]">
                        ?
                      </div>
                      <div className="relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0D111E] px-4 py-4 text-center sm:min-h-[178px] sm:py-5">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-orange-400/25"
                        />
                        <div>
                          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#E69E68]/80">
                            3e place · Bronze
                          </span>
                          <p className="mt-2.5 font-display text-base font-bold text-slate-500">
                            Révélation imminente...
                          </p>
                        </div>
                        <div className="mt-3 rounded-xl border border-white/[0.06] bg-[#070A11] px-3 py-2">
                          <p className="font-mono text-lg font-extrabold tabular-nums text-slate-500">
                            <SuspenseTickerScore /> <span className="text-xs">pts</span>
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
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
        className={`${
          isStreamerMode ? 'streamer-surface' : 'arcade-surface'
        } mt-6 overflow-hidden rounded-2xl sm:mt-8`}
      >
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          {myPlayer && myRank ? (
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <div
                className={`flex h-14 min-w-[3.75rem] shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 ${
                  myRank === 1
                    ? 'border-amber-400/50 bg-amber-400/12 text-amber-300'
                    : myRank <= 3
                      ? 'border-slate-300/30 bg-white/[0.05] text-white'
                      : isStreamerMode
                        ? 'border-[#9146FF]/40 bg-[#9146FF]/15 text-[#D8C8FF]'
                        : 'border-sky-400/35 bg-sky-500/10 text-sky-300'
                }`}
              >
                <span className="font-mono text-xl font-black leading-none tabular-nums">
                  #{myRank}
                </span>
                <span className="mt-1 font-mono text-[10px] font-medium text-slate-400 tabular-nums">
                  / {totalCount}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                  <span
                    className={`font-semibold ${
                      myRank <= 3
                        ? 'text-amber-300'
                        : isStreamerMode
                          ? 'text-[#C4B5FD]'
                          : 'text-sky-400'
                    }`}
                  >
                    Votre placement · {myTier}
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

                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="truncate font-display text-lg font-bold text-white sm:text-xl">
                    {myPlayer.nickname}
                  </span>
                  <span className="font-mono text-base font-extrabold tabular-nums text-amber-400 sm:text-lg">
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
                    En attente que <strong className="text-amber-400">{hostNickname}</strong> relance une partie...
                  </>
                )}
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:shrink-0">
            {myRank && myRank > 10 && onListPlayers && (
              <button
                type="button"
                onClick={handleJumpToMyPosition}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-sky-400/50 hover:bg-white/[0.09] whitespace-nowrap cursor-pointer sm:text-sm"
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
                } inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold whitespace-nowrap cursor-pointer`}
              >
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>{isStreamerMode ? 'Rejouer (studio)' : 'Rejouer'}</span>
              </button>
            ) : myPlayer && myRank ? (
              <p className="text-xs text-slate-400 sm:text-right">
                En attente de <strong className="text-amber-400">{hostNickname}</strong>
              </p>
            ) : null}
          </div>
        </div>
      </motion.section>

      {/* Complete Searchable & Paginated Leaderboard */}
      <motion.section
        ref={leaderboardSectionRef}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: prefersReducedMotion ? 0 : 0.28, duration: 0.34, ease }}
        className={`${isStreamerMode ? 'streamer-surface' : 'arcade-surface'} mt-5 rounded-2xl p-4 sm:mt-6 sm:p-6`}
      >
        <div
          className={`flex flex-col gap-3 border-b pb-4 ${
            isStreamerMode ? 'border-[#9146FF]/20' : 'border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Trophy
                className={`h-4 w-4 shrink-0 ${
                  isStreamerMode ? 'text-[#A970FF]' : 'text-amber-400'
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
                  className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer sm:min-h-0 ${
                    viewTab === 'top'
                      ? isStreamerMode
                        ? 'bg-[#772CE8] text-white'
                        : 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Top classement
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('around')}
                  className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer sm:min-h-0 ${
                    viewTab === 'around'
                      ? isStreamerMode
                        ? 'bg-[#772CE8] text-white'
                        : 'bg-amber-400 text-slate-950'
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
                className="w-full rounded-lg border border-white/10 bg-[#070A10]/85 py-2.5 pl-9 pr-11 text-base text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none sm:text-sm"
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
                  ? 'text-amber-400'
                  : displayRank === 2
                    ? 'text-slate-200'
                    : displayRank === 3
                      ? 'text-amber-500'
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
                        ? 'bg-[#9146FF]/18 ring-1 ring-[#A970FF]/45'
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
                          ? 'bg-[#9146FF]/12'
                          : 'bg-sky-400/10'
                        : displayRank === 1
                          ? 'bg-amber-400/[0.07]'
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
                          ? 'ring-1 ring-amber-400/75'
                          : displayRank === 2
                            ? 'ring-1 ring-slate-300/55'
                            : displayRank === 3
                              ? 'ring-1 ring-amber-600/65'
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
                                ? 'text-amber-400'
                                : displayRank === 2
                                  ? 'text-slate-300'
                                  : 'text-amber-500'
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
                        ? 'text-amber-400'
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
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35 cursor-pointer sm:min-h-[38px] sm:px-3"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Précédent</span>
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages || loadingList}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35 cursor-pointer sm:min-h-[38px] sm:px-3"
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
                  ? 'bg-[#9146FF]/16 ring-1 ring-[#A970FF]/35'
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
