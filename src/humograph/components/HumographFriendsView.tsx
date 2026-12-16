import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid3X3,
  Loader2,
  Search,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  cancelOrRemove,
  fetchFriendYear,
  fetchFriendsActivity,
  fetchPendingRequests,
  respondToRequest,
  searchUsers,
  sendFriendRequest,
  type FriendActivity,
  type FriendRequest,
  type FriendUser,
  type FriendYearPayload,
} from '../services/friendsClient';
import {
  dayKey,
  formatRelativeDate,
  getMonthLengths,
  tierFor,
} from '../humographTheme';
import { HumographYearGrid } from './HumographYearGrid';
import { HumographYearChart } from './HumographYearChart';
import { HumographStatsView } from './HumographStatsView';
import { FriendDayDialog } from './HumographRatingModal';

export interface HumographFriendsViewProps {
  today: Date;
  todayIso: string;
  onPendingCountChange: (count: number) => void;
}

export function HumographFriendsView({
  today,
  todayIso,
  onPendingCountChange,
}: HumographFriendsViewProps) {
  const [friends, setFriends] = useState<FriendActivity[]>([]);
  const [received, setReceived] = useState<FriendRequest[]>([]);
  const [sent, setSent] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Selected friend for detailed journal view
  const [selectedFriend, setSelectedFriend] = useState<FriendUser | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [actRes, reqRes] = await Promise.all([
        fetchFriendsActivity(),
        fetchPendingRequests(),
      ]);
      setFriends(actRes.friends);
      setReceived(reqRes.received);
      setSent(reqRes.sent);
      onPendingCountChange(reqRes.received.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les amis.');
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Debounced user search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchUsers(trimmed)
        .then((res) => {
          if (!cancelled) setSearchResults(res.users);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const friendSet = useMemo(() => new Set(friends.map((f) => f.username)), [friends]);
  const sentSet = useMemo(() => new Set(sent.map((r) => r.username)), [sent]);
  const receivedSet = useMemo(() => new Set(received.map((r) => r.username)), [received]);

  async function handleSendRequest(user: FriendUser) {
    setBusyUser(user.username);
    setNotice(null);
    setError(null);
    try {
      const res = await sendFriendRequest(user.username);
      setNotice(
        res.status === 'accepted'
          ? `Vous êtes maintenant amis avec ${res.friend.displayName}.`
          : `Demande envoyée à ${res.friend.displayName}.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusyUser(null);
    }
  }

  async function handleRespond(username: string, action: 'accept' | 'decline') {
    setBusyUser(username);
    setNotice(null);
    setError(null);
    try {
      await respondToRequest(username, action);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusyUser(null);
    }
  }

  async function handleCancelSent(username: string) {
    setBusyUser(username);
    setError(null);
    try {
      await cancelOrRemove(username, 'sent-request');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusyUser(null);
    }
  }

  if (selectedFriend) {
    return (
      <FriendJournalDetail
        friend={selectedFriend}
        today={today}
        todayIso={todayIso}
        onBack={() => setSelectedFriend(null)}
        onRemoved={async () => {
          setSelectedFriend(null);
          await loadAll();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 px-4 py-3 text-xs text-[#34D399]">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[#34D399]/80 hover:text-[#34D399] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/25 px-4 py-3 text-xs text-[#FDA4AF]"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Friends Activity Feed */}
        <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111520] overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.3)]">
          <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.06]">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-[#38BDF8]" />
              <div>
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Tes amis
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Consulte leurs courbes et grilles (les notes écrites restent privées)
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-xs text-[#64748B]">
              {friends.length}
            </span>
          </div>

          {loading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-sm text-[#94A3B8]">
              <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
              <span>Chargement...</span>
            </div>
          ) : friends.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#F8FAFC]">
                Aucun ami pour le moment
              </p>
              <p className="text-sm text-[#94A3B8] max-w-sm mx-auto">
                Recherche un pseudo à droite pour envoyer une invitation et suivre mutuellement vos humeurs.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {friends.map((friend) => {
                const lastTier = friend.lastEntry ? tierFor(friend.lastEntry.score) : null;
                const avgTier =
                  friend.averageAllTime !== null ? tierFor(friend.averageAllTime) : null;
                const initial = (friend.displayName || friend.username).slice(0, 1).toUpperCase();

                return (
                  <li key={friend.username}>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFriend({
                          username: friend.username,
                          displayName: friend.displayName,
                        })
                      }
                      className="w-full text-left px-5 sm:px-6 py-4 hover:bg-white/[0.025] transition-colors flex items-center justify-between gap-4 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className="w-11 h-11 rounded-xl font-display text-base font-bold flex items-center justify-center shrink-0 border border-white/[0.08]"
                          style={
                            lastTier
                              ? { backgroundColor: lastTier.softBg, color: lastTier.color }
                              : { backgroundColor: 'rgba(255,255,255,0.05)', color: '#94A3B8' }
                          }
                        >
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-medium text-sm text-[#F8FAFC] truncate group-hover:text-[#38BDF8] transition-colors">
                              {friend.displayName}
                            </span>
                            <span className="text-xs text-[#64748B] truncate">
                              @{friend.username}
                            </span>
                          </div>
                          <div className="text-xs text-[#94A3B8] mt-0.5 flex flex-wrap items-center gap-x-2">
                            {friend.lastEntry ? (
                              <>
                                <span>
                                  Dernière note {formatRelativeDate(friend.lastEntry.date, today)}
                                </span>
                                <span className="text-[#475569]">·</span>
                                <span
                                  className="font-mono tabular-nums font-semibold"
                                  style={{ color: lastTier?.color }}
                                >
                                  {friend.lastEntry.score.toFixed(1)}/10
                                </span>
                              </>
                            ) : (
                              <span className="text-[#64748B]">Aucune note publiée</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right hidden sm:block">
                          <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
                            Moyenne
                          </div>
                          <div
                            className="font-mono tabular-nums text-sm font-bold"
                            style={{ color: avgTier ? avgTier.color : '#64748B' }}
                          >
                            {friend.averageAllTime !== null
                              ? friend.averageAllTime.toFixed(1)
                              : '—'}
                          </div>
                          <div className="font-mono text-[10px] text-[#64748B]">
                            {friend.entriesCount} j
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#64748B] group-hover:text-[#F8FAFC] group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Add Friend + Pending Requests */}
        <div className="lg:col-span-5 space-y-5">
          {/* Search & Invite */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111520] p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                Ajouter un ami
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Recherche par pseudo (minimum 2 caractères)
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pseudo de ton ami..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/[0.08] text-sm text-[#F8FAFC] placeholder:text-[#475569] focus:outline-none focus:border-[#38BDF8] transition-colors"
              />
            </div>

            {searching && (
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
                <span>Recherche...</span>
              </div>
            )}

            {!searching && query.trim().length >= 2 && searchResults.length === 0 && (
              <p className="text-xs text-[#64748B]">Aucun utilisateur trouvé pour « {query} ».</p>
            )}

            {searchResults.length > 0 && (
              <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-[#0D111A] overflow-hidden">
                {searchResults.map((u) => {
                  const isFriend = friendSet.has(u.username);
                  const isSent = sentSet.has(u.username);
                  const isReceived = receivedSet.has(u.username);
                  const isBusy = busyUser === u.username;

                  return (
                    <li
                      key={u.username}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                          {u.displayName}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">@{u.username}</div>
                      </div>

                      {isFriend ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
                          <UserCheck className="w-3.5 h-3.5" />
                          Ami
                        </span>
                      ) : isSent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
                          <Clock className="w-3.5 h-3.5" />
                          Envoyée
                        </span>
                      ) : isReceived ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRespond(u.username, 'accept')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#34D399] text-[#090D14] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Accepter
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSendRequest(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#56CCF9] text-[#0B0E14] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Ajouter</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Received Requests */}
          {received.length > 0 && (
            <section className="rounded-2xl border border-[#38BDF8]/25 bg-[#111520] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Demandes reçues
                </h3>
                <span className="font-mono text-xs text-[#38BDF8] font-semibold">
                  {received.length}
                </span>
              </div>
              <ul className="space-y-2">
                {received.map((req) => (
                  <li
                    key={req.username}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#0D111A] border border-white/[0.06] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {req.displayName}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">@{req.username}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyUser === req.username}
                        onClick={() => handleRespond(req.username, 'accept')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#34D399] text-[#090D14] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Accepter
                      </button>
                      <button
                        type="button"
                        disabled={busyUser === req.username}
                        onClick={() => handleRespond(req.username, 'decline')}
                        className="p-1.5 rounded-lg border border-white/[0.08] text-[#94A3B8] hover:text-[#FDA4AF] cursor-pointer disabled:opacity-50"
                        aria-label="Refuser"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Sent Requests */}
          {sent.length > 0 && (
            <section className="rounded-2xl border border-white/[0.08] bg-[#111520] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Demandes envoyées
                </h3>
                <span className="font-mono text-xs text-[#64748B]">{sent.length}</span>
              </div>
              <ul className="space-y-2">
                {sent.map((req) => (
                  <li
                    key={req.username}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#0D111A] border border-white/[0.06] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {req.displayName}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">@{req.username}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busyUser === req.username}
                      onClick={() => handleCancelSent(req.username)}
                      className="px-2.5 py-1 rounded-lg text-xs text-[#94A3B8] hover:text-[#FDA4AF] hover:bg-[#F43F5E]/10 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Annuler
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function FriendJournalDetail({
  friend,
  today,
  todayIso,
  onBack,
  onRemoved,
}: {
  friend: FriendUser;
  today: Date;
  todayIso: string;
  onBack: () => void;
  onRemoved: () => Promise<void>;
}) {
  const [year, setYear] = useState(today.getFullYear());
  const [viewMode, setViewMode] = useState<'grid' | 'chart' | 'stats'>('grid');
  const [payload, setPayload] = useState<FriendYearPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<{ monthIndex: number; day: number; score: number } | null>(
    null,
  );
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  const monthLengths = useMemo(() => getMonthLengths(year), [year]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchFriendYear(friend.username, year)
      .then((res) => {
        if (!cancelled) setPayload(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Impossible de charger ce journal.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [friend.username, year]);

  async function handleRemoveFriend() {
    setRemoving(true);
    try {
      await cancelOrRemove(friend.username, 'friend');
      await onRemoved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer cet ami.');
      setRemoving(false);
    }
  }

  const entries = payload?.entries ?? {};

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#111520] px-4 sm:px-6 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.08] bg-[#0B0E14] hover:bg-[#192030] text-xs font-medium text-[#E2E8F0] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Amis</span>
          </button>

          <div>
            <h2 className="font-display text-lg font-bold text-[#F8FAFC] leading-tight">
              {friend.displayName}
            </h2>
            <p className="text-xs text-[#64748B]">@{friend.username} · Lecture seule</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Year Switcher */}
          <div className="inline-flex items-center rounded-xl bg-[#0B0E14] border border-white/[0.08] p-0.5">
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              aria-label="Année précédente"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-mono tabular-nums text-xs font-semibold text-[#F8FAFC]">
              {year}
            </span>
            <button
              type="button"
              disabled={year >= today.getFullYear()}
              onClick={() => setYear((y) => y + 1)}
              aria-label="Année suivante"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] disabled:opacity-30 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Way View Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[#0B0E14] border border-white/[0.08]">
            {(
              [
                { id: 'grid', label: 'Grille', icon: Grid3X3 },
                { id: 'chart', label: 'Courbe', icon: TrendingUp },
                { id: 'stats', label: 'Stats', icon: BarChart3 },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hg-friend-view-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#1D2434] border border-white/[0.08]"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Inline Remove Friend Confirmation */}
          {confirmRemove ? (
            <div className="inline-flex items-center gap-1.5 pl-1">
              <button
                type="button"
                disabled={removing}
                onClick={handleRemoveFriend}
                className="px-3 py-1.5 rounded-xl bg-[#F43F5E] hover:bg-[#FB7185] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {removing ? 'Suppression...' : 'Confirmer'}
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={() => setConfirmRemove(false)}
                className="px-2 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              title="Retirer cet ami"
              className="w-9 h-9 rounded-xl border border-white/[0.08] bg-[#0B0E14] text-[#94A3B8] hover:text-[#FDA4AF] hover:border-[#F43F5E]/30 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <UserMinus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/25 px-4 py-3 text-xs text-[#FDA4AF]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#111520] p-16 flex items-center justify-center gap-2 text-sm text-[#94A3B8]">
          <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
          <span>Chargement du journal de {friend.displayName}...</span>
        </div>
      ) : (
        <>
          {viewMode === 'chart' && (
            <HumographYearChart
              year={year}
              entries={entries}
              monthLengths={monthLengths}
              today={today}
              readOnly
              onPointActivate={(m, d) => {
                const e = entries[dayKey(m, d)];
                if (e) setSelectedDay({ monthIndex: m, day: d, score: e.score });
              }}
            />
          )}

          {viewMode === 'grid' && (
            <HumographYearGrid
              year={year}
              entries={entries}
              monthLengths={monthLengths}
              today={today}
              todayIso={todayIso}
              firstEntryDate={payload?.firstEntryDate ?? null}
              readOnly
              onSelectDay={(m, d) => {
                const e = entries[dayKey(m, d)];
                if (e) setSelectedDay({ monthIndex: m, day: d, score: e.score });
              }}
            />
          )}

          {viewMode === 'stats' && (
            <HumographStatsView
              year={year}
              entries={entries}
              monthLengths={monthLengths}
              today={today}
              showMemories={false}
            />
          )}
        </>
      )}

      <AnimatePresence>
        {selectedDay && (
          <FriendDayDialog
            friendName={friend.displayName}
            year={year}
            monthIndex={selectedDay.monthIndex}
            day={selectedDay.day}
            score={selectedDay.score}
            onClose={() => setSelectedDay(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
