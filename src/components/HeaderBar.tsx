import { Bug, Heart, LogOut, Volume2, VolumeX } from 'lucide-react';
import { TwitchViewerBadge } from './TwitchViewerBadge.tsx';

interface HeaderBarProps {
  muted: boolean;
  onToggleMute: () => void;
  roomCode?: string | null;
  phaseLabel?: string;
  streamerMode?: boolean;
  streamerChannel?: string;
  twitchConnected?: boolean;
  twitchViewerCount?: number;
  twitchStreamLive?: boolean;
  onLeaveRoom?: () => void;
  onReportBug?: () => void;
}

export function HeaderBar({
  muted,
  onToggleMute,
  roomCode,
  phaseLabel,
  streamerMode = false,
  streamerChannel,
  twitchConnected = false,
  twitchViewerCount = 0,
  twitchStreamLive = false,
  onLeaveRoom,
  onReportBug,
}: HeaderBarProps) {
  return (
    <header
      className={`sticky top-0 z-20 w-full border-b pt-[env(safe-area-inset-top,0px)] lg:backdrop-blur-md transition-colors ${
        streamerMode
          ? 'border-[#9146FF]/25 bg-[#151220]/92 lg:bg-[#151220]/60'
          : 'border-white/[0.08] bg-[#18181B]/92 lg:bg-[#17171A]/55'
      }`}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-2.5 py-1.5 sm:gap-6 sm:px-6 sm:py-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <a
            href="/"
            onClick={(e) => {
              if (roomCode && onLeaveRoom) {
                e.preventDefault();
                onLeaveRoom();
              }
            }}
            className="relative inline-flex items-center font-display text-[17px] font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors sm:text-xl"
          >
            <svg
              viewBox="0 0 36 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="pointer-events-none absolute -left-2 -top-2 h-[17px] w-[20px] -rotate-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] sm:-left-2.5 sm:-top-2.5 sm:h-5 sm:w-6"
            >
              <path
                d="M6 21C7 10.5 13 4 21 5C25.8 5.6 29 9.5 30.5 14C27 13.1 24 14.6 22 18.5L6 21Z"
                fill="#EF4444"
              />
              <path
                d="M21 5C24.5 5.6 27.6 8.3 29.5 12.2C26.5 12.2 24.4 13.7 22.8 16.5L19.5 18.2C20.8 13.2 21 8.8 21 5Z"
                fill="#DC2626"
              />
              <rect x="3.5" y="17.2" width="20" height="6.2" rx="3.1" fill="#F8FAFC" />
              <circle cx="30.6" cy="14.2" r="3.6" fill="#FFFFFF" />
            </svg>
            <span>Le Quiz</span>
          </a>
          {roomCode && streamerMode ? (
            <div className="flex min-w-0 items-center gap-1.5 md:hidden">
              <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[11px] font-bold tracking-wide text-[#ADADB8]">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    twitchConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span className="truncate">#{streamerChannel || 'stream'}</span>
              </span>
              <TwitchViewerBadge
                count={twitchViewerCount}
                isLive={twitchStreamLive}
                compact
              />
            </div>
          ) : (
            roomCode && (
              <span className="shrink-0 rounded-md border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-amber-400 md:hidden">
                {roomCode}
              </span>
            )
          )}
        </div>

        {roomCode && streamerMode ? (
          <div className="hidden md:flex items-center gap-2.5 text-xs font-medium text-[#ADADB8] whitespace-nowrap shrink-0">
            <span
              className={`h-2 w-2 rounded-full ${
                twitchConnected ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="font-semibold text-[#A970FF]">Mode Streamer</span>
            {streamerChannel && (
              <>
                <span aria-hidden="true" className="text-white/20">·</span>
                <span className="font-mono font-bold text-[#EFEFF1]">#{streamerChannel}</span>
              </>
            )}
            {phaseLabel && (
              <>
                <span aria-hidden="true" className="text-white/20">·</span>
                <span className="text-[#ADADB8]">{phaseLabel}</span>
              </>
            )}
            <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/12" />
            <TwitchViewerBadge
              count={twitchViewerCount}
              isLive={twitchStreamLive}
            />
          </div>
        ) : (
          roomCode && (
            <div className="hidden md:flex items-center gap-3 text-sm text-zinc-300 whitespace-nowrap shrink-0">
              <span className="font-mono font-bold tracking-widest text-amber-400">
                CODE {roomCode}
              </span>
              {phaseLabel && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="text-zinc-200">{phaseLabel}</span>
                </>
              )}
            </div>
          )
        )}

        <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
          <a
            href="https://ko-fi.com/jetrox"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Me soutenir"
            title="Me soutenir"
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/12 px-2 py-1.5 text-xs font-bold text-amber-300 hover:border-amber-400/65 hover:bg-amber-400/20 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 sm:min-h-[38px] sm:min-w-0 sm:rounded-xl sm:px-3.5 sm:py-2"
          >
            <Heart className="h-4 w-4 text-amber-400 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Me soutenir</span>
          </a>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Activer les effets sonores' : 'Couper les effets sonores'}
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/5 px-2 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px] sm:min-w-[38px] sm:rounded-xl sm:px-3 sm:py-2"
          >
            {muted ? <VolumeX className="h-4 w-4 text-zinc-400" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
            <span className="hidden sm:inline">{muted ? 'Muet' : 'Son'}</span>
          </button>

          {onReportBug && (
            <button
              type="button"
              onClick={onReportBug}
              title="Signaler un bug"
              aria-label="Signaler un bug"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:border-amber-400/45 hover:bg-amber-400/10 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px] sm:min-w-[38px] sm:rounded-xl sm:px-2.5 sm:py-2"
            >
              <Bug className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden lg:inline">Bug</span>
            </button>
          )}

          {roomCode && onLeaveRoom && (
            <button
              type="button"
              onClick={onLeaveRoom}
              aria-label="Quitter la partie"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2 py-1.5 text-xs font-medium text-zinc-200 hover:border-rose-500/50 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px] sm:min-w-[38px] sm:rounded-xl sm:px-3 sm:py-2"
            >
              <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Quitter</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
