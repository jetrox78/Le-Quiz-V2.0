import { Check, Crown, Flame, Trophy, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useMemo, useState } from 'react';
import type { PlayerInfo, RoomPhase } from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';

interface LeaderboardPanelProps {
  players: PlayerInfo[];
  totalPlayersCount: number;
  currentPlayerId: string;
  myPlayer?: PlayerInfo | null;
  phase: RoomPhase;
  streamerMode?: boolean;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

function getFallbackAvatarSrc(seed: string): string {
  return `/api/media/avatar/${encodeURIComponent(seed.trim().toLowerCase() || 'viewer')}.svg`;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9À-ÿ]/g, '')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

export const LeaderboardPanel = memo(function LeaderboardPanel({
  players,
  totalPlayersCount,
  currentPlayerId,
  myPlayer: myPlayerProp,
  phase,
  streamerMode = false,
}: LeaderboardPanelProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isMobilePerf] = useState(() => isLowPowerDevice());

  const { top10, leaderScore, myPlayer, myRank, isMeInTop10 } = useMemo(() => {
    const sorted = [...players].sort((a, b) => {
      const rankA = a.rank ?? 999999;
      const rankB = b.rank ?? 999999;
      if (rankA !== rankB) return rankA - rankB;
      if (b.score !== a.score) return b.score - a.score;
      return a.nickname.localeCompare(b.nickname);
    });
    const top = sorted.slice(0, 10);
    const leader = Math.max(1, top[0]?.score ?? 1);
    const me = myPlayerProp ?? sorted.find((p) => p.id === currentPlayerId) ?? null;
    const rank = me?.rank ?? (sorted.findIndex((p) => p.id === currentPlayerId) + 1 || null);
    const inTop = top.some((p) => p.id === currentPlayerId);
    return {
      top10: top,
      leaderScore: leader,
      myPlayer: me,
      myRank: rank,
      isMeInTop10: inTop,
    };
  }, [players, myPlayerProp, currentPlayerId]);

  const useMotionLayout =
    phase === 'REVEAL' && !prefersReducedMotion && !isMobilePerf && top10.length <= 10;

  const renderPlayerRow = (player: PlayerInfo, rank: number, animateLayout: boolean) => {
    const isMe = player.id === currentPlayerId;
    const scoreRatio = player.score > 0 ? Math.max(0.05, Math.min(1, player.score / leaderScore)) : 0;
    const avatarSrc =
      player.avatarUrl ||
      (player.isTwitchViewer || player.twitchLogin
        ? getFallbackAvatarSrc(player.twitchLogin || player.nickname)
        : null);

    const rowBg = isMe
      ? streamerMode
        ? 'bg-[#9146FF]/[0.14]'
        : 'bg-amber-400/[0.09]'
      : rank === 1
        ? streamerMode
          ? 'bg-[#9146FF]/[0.05]'
          : 'bg-amber-400/[0.035]'
        : 'hover:bg-white/[0.025]';

    const rankPlateClass =
      rank === 1
        ? 'border-[#ECCE82]/45 bg-[#ECCE82]/15 text-[#F6DE9D]'
        : rank === 2
          ? 'border-slate-300/30 bg-slate-200/12 text-slate-200'
          : rank === 3
            ? 'border-amber-600/40 bg-amber-600/15 text-amber-400'
            : 'border-transparent bg-transparent text-slate-500';

    const content = (
      <>
        {/* Subtle relative-to-leader progress hairline */}
        {player.score > 0 && (
          <div
            aria-hidden="true"
            style={{ transform: `scaleX(${scoreRatio})`, transformOrigin: 'left' }}
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isMe
                ? streamerMode
                  ? 'bg-[#A970FF]/70'
                  : 'bg-amber-400/75'
                : rank === 1
                  ? streamerMode
                    ? 'bg-[#9146FF]/55'
                    : 'bg-[#ECCE82]/60'
                  : 'bg-white/[0.12]'
            }`}
          />
        )}

        <div className="relative z-10 flex min-w-0 items-center gap-2.5">
          {/* Studio Medal Rank Square */}
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-extrabold tabular-nums ${rankPlateClass}`}
          >
            {rank === 1 ? <Crown className="h-3.5 w-3.5" /> : rank}
          </span>

          {/* Player Avatar / Clean Studio Monogram */}
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.dataset.fallback) {
                  e.currentTarget.style.display = 'none';
                  return;
                }
                e.currentTarget.dataset.fallback = '1';
                e.currentTarget.src = getFallbackAvatarSrc(player.twitchLogin || player.nickname);
              }}
              className={`h-7 w-7 shrink-0 rounded-lg border object-cover ${
                rank === 1
                  ? 'border-[#ECCE82]/40'
                  : isMe
                    ? streamerMode
                      ? 'border-[#A970FF]/45'
                      : 'border-amber-400/40'
                    : 'border-white/10'
              }`}
            />
          ) : (
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-display text-[11px] font-extrabold ${
                rank === 1
                  ? 'border-[#ECCE82]/35 bg-[#ECCE82]/10 text-[#F6DE9D]'
                  : isMe
                    ? streamerMode
                      ? 'border-[#A970FF]/40 bg-[#9146FF]/18 text-[#E2CEFF]'
                      : 'border-amber-400/35 bg-amber-400/12 text-amber-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-300'
              }`}
            >
              {getInitials(player.nickname)}
            </span>
          )}

          {/* Player Name & Inline Unboxed Status */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                className={`truncate text-sm font-semibold ${
                  isMe ? 'text-white' : rank === 1 ? 'text-[#FAF3DD]' : 'text-slate-100'
                }`}
              >
                {player.nickname}
              </span>

              {isMe && (
                <span
                  className={`shrink-0 text-[11px] font-semibold ${
                    streamerMode ? 'text-[#C49BFF]' : 'text-amber-300'
                  }`}
                >
                  · Vous
                </span>
              )}

              {player.streak >= 2 && (
                <span
                  title={`Série de ${player.streak} bonnes réponses`}
                  className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-400"
                >
                  <Flame className="h-3 w-3" />
                  {player.streak}
                </span>
              )}
            </div>

            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
              {phase === 'QUESTION' && (
                <AnimatePresence mode="wait" initial={false}>
                  {player.hasAnsweredCurrent ? (
                    <motion.span
                      key="answered"
                      initial={prefersReducedMotion ? false : { opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                      className="inline-flex items-center gap-1 font-medium text-emerald-400"
                    >
                      <Check className="h-3 w-3" />
                      <span>Verrouillé</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="waiting"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="text-slate-500"
                    >
                      En réflexion...
                    </motion.span>
                  )}
                </AnimatePresence>
              )}

              {phase === 'REVEAL' && player.lastAnswerCorrect !== null && (
                <motion.span
                  key={`delta-${player.lastAnswerCorrect}-${player.lastDelta}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                    player.lastAnswerCorrect ? 'text-emerald-400' : 'text-rose-400/90'
                  }`}
                >
                  {player.lastAnswerCorrect ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>+{player.lastDelta} pts</span>
                    </>
                  ) : (
                    <>
                      <X className="h-3 w-3" />
                      <span>0 pt</span>
                    </>
                  )}
                </motion.span>
              )}
            </div>
          </div>
        </div>

        {/* Tabular Score */}
        <div className="relative z-10 shrink-0 text-right">
          <span
            className={`font-mono text-sm font-extrabold tabular-nums ${
              rank === 1
                ? 'text-[#F6DE9D]'
                : isMe
                  ? streamerMode
                    ? 'text-[#E2CEFF]'
                    : 'text-amber-300'
                  : 'text-white'
            }`}
          >
            {player.score.toLocaleString('fr-FR')}
          </span>
        </div>
      </>
    );

    const baseRowClass = `relative flex items-center justify-between gap-2.5 overflow-hidden px-4 py-2.5 transition-colors sm:px-5 ${rowBg} ${
      player.connected ? '' : 'opacity-45'
    }`;

    if (animateLayout) {
      return (
        <motion.li
          key={player.id}
          layout
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className={baseRowClass}
        >
          {content}
        </motion.li>
      );
    }

    return (
      <li key={player.id} className={baseRowClass}>
        {content}
      </li>
    );
  };

  return (
    <aside
      className={`${
        streamerMode ? 'streamer-surface' : 'arcade-surface'
      } relative overflow-hidden rounded-2xl`}
    >
      {/* Subtle Top Stage Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-[2px] w-full"
        style={{
          background: streamerMode
            ? 'linear-gradient(90deg, rgba(145,70,255,0.2) 0%, rgba(169,112,255,0.75) 50%, rgba(145,70,255,0.2) 100%)'
            : 'linear-gradient(90deg, rgba(245,158,11,0.15) 0%, rgba(236,206,130,0.65) 50%, rgba(245,158,11,0.15) 100%)',
        }}
      />

      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 border-b px-4 py-3.5 sm:px-5 ${
          streamerMode ? 'border-[#9146FF]/20' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
              streamerMode
                ? 'border-[#9146FF]/35 bg-[#9146FF]/15 text-[#C49BFF]'
                : 'border-amber-400/30 bg-amber-400/12 text-amber-300'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
          </span>
          <h2 className="truncate font-display text-sm font-bold tracking-tight text-white sm:text-base">
            {streamerMode ? 'Top 10 du Chat Twitch' : 'Top 10 en direct'}
          </h2>
        </div>

        <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
          {totalPlayersCount}{' '}
          {streamerMode
            ? `participant${totalPlayersCount > 1 ? 's' : ''}`
            : `joueur${totalPlayersCount > 1 ? 's' : ''}`}
        </span>
      </div>

      {/* Unified Studio Standings Ledger (No nested cards) */}
      <ol className="divide-y divide-white/[0.06]">
        {top10.map((player, idx) =>
          renderPlayerRow(player, player.rank ?? idx + 1, useMotionLayout),
        )}
      </ol>

      {myPlayer && !isMeInTop10 && myRank && (
        <div className="border-t border-dashed border-white/15 bg-[#070A12]/60">
          <div className="flex items-center justify-between px-4 pt-2.5 pb-1 sm:px-5">
            <span
              className={`text-[11px] font-semibold ${
                streamerMode ? 'text-[#C49BFF]' : 'text-amber-300'
              }`}
            >
              Votre position actuelle
            </span>
            <span className="font-mono text-[11px] font-bold tabular-nums text-slate-400">
              #{myRank} / {totalPlayersCount}
            </span>
          </div>
          <ul className="list-none">{renderPlayerRow(myPlayer, myRank, false)}</ul>
        </div>
      )}
    </aside>
  );
});
