import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Grid3X3,
  Loader2,
  LogOut,
  Plus,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  deleteEntry,
  fetchSession,
  fetchYear,
  importData,
  logout,
  saveEntry,
  type HumographUser,
  type YearEntries,
} from './services/humographClient';
import { fetchPendingRequests } from './services/friendsClient';
import {
  setYearViewMode,
  type YearViewMode,
} from './utils/viewModePreference';
import {
  computeYearAnalytics,
  dayKey,
  getMonthLengths,
  isoDay,
  tierFor,
} from './humographTheme';
import { HumographAuthView } from './components/HumographAuthView';
import { HumographYearChart } from './components/HumographYearChart';
import { HumographYearGrid } from './components/HumographYearGrid';
import { RatingDialog } from './components/HumographRatingModal';
import { HumographStatsView } from './components/HumographStatsView';
import { HumographFriendsView } from './components/HumographFriendsView';
import { MoodFace } from './components/MoodFace';
import './humograph.css';

type MainTab = 'journal' | 'stats' | 'friends';

export function HumographPage() {
  const [user, setUser] = useState<HumographUser | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Humograph — Journal d’humeur';
    document.body.classList.add('humograph-body');
    return () => {
      document.title = prevTitle;
      document.body.classList.remove('humograph-body');
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSession()
      .then((res) => {
        if (!cancelled) setUser(res.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setSessionLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (sessionLoading) {
    return (
      <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#38BDF8]" />
        <span className="text-xs text-[#94A3B8]">Chargement d’Humograph...</span>
      </div>
    );
  }

  if (!user) {
    return <HumographAuthView onAuthenticated={setUser} />;
  }

  return <HumographWorkspace user={user} onLoggedOut={() => setUser(null)} />;
}

function HumographWorkspace({
  user,
  onLoggedOut,
}: {
  user: HumographUser;
  onLoggedOut: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();
  const todayIso = useMemo(
    () => isoDay(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );
  const todayKey = useMemo(
    () => dayKey(today.getMonth(), today.getDate()),
    [today],
  );

  const [activeTab, setActiveTab] = useState<MainTab>('journal');
  const [year, setYear] = useState(currentYear);
  const [viewMode, setViewMode] = useState<YearViewMode>('grid');

  // Shared year entries across Journal & Stats for instant switching
  const [entries, setEntries] = useState<YearEntries>({});
  const [prevYearEntries, setPrevYearEntries] = useState<YearEntries>({});
  const [firstEntryDate, setFirstEntryDate] = useState<string | null>(null);
  const [loadingYear, setLoadingYear] = useState(true);
  const [yearError, setYearError] = useState<string | null>(null);
  const [justSavedKey, setJustSavedKey] = useState<string | null>(null);
  const [quickSavingScore, setQuickSavingScore] = useState<number | null>(null);

  // Selected day for RatingDialog
  const [editingDay, setEditingDay] = useState<{ monthIndex: number; day: number } | null>(null);

  // Friends pending requests count for subtle nav badge
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

  // Account dropdown + JSON import
  const [menuOpen, setMenuOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const monthLengths = useMemo(() => getMonthLengths(year), [year]);

  const loadYearData = useCallback(async (targetYear: number) => {
    setLoadingYear(true);
    setYearError(null);
    try {
      const payload = await fetchYear(targetYear);
      setEntries(payload.entries ?? {});
      setFirstEntryDate(payload.firstEntryDate ?? null);
    } catch (err) {
      setYearError(
        err instanceof Error ? err.message : 'Impossible de charger les données de l’année.',
      );
    } finally {
      setLoadingYear(false);
    }
  }, []);

  useEffect(() => {
    void loadYearData(year);
  }, [year, loadYearData]);

  // Quietly load previous year entries for curve comparison overlay ("vs year - 1")
  useEffect(() => {
    let cancelled = false;
    fetchYear(year - 1)
      .then((res) => {
        if (!cancelled) setPrevYearEntries(res.entries ?? {});
      })
      .catch(() => {
        if (!cancelled) setPrevYearEntries({});
      });
    return () => {
      cancelled = true;
    };
  }, [year]);

  // Auto-clear celebratory tile pop
  useEffect(() => {
    if (!justSavedKey) return;
    const t = window.setTimeout(() => setJustSavedKey(null), 900);
    return () => window.clearTimeout(t);
  }, [justSavedKey]);

  // Load pending friend requests count once on mount
  useEffect(() => {
    let cancelled = false;
    fetchPendingRequests()
      .then((res) => {
        if (!cancelled) setPendingRequestsCount(res.received.length);
      })
      .catch(() => {
        // silent
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Close account dropdown on outside click
  useEffect(() => {
    if (!menuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const analytics = useMemo(
    () => computeYearAnalytics(year, entries, monthLengths, today),
    [year, entries, monthLengths, today],
  );

  const todayEntry = year === currentYear ? entries[todayKey] ?? null : null;

  function handleChangeViewMode(mode: YearViewMode) {
    setViewMode(mode);
    setYearViewMode(mode);
  }

  function openRateToday() {
    if (year !== currentYear) {
      setYear(currentYear);
    }
    if (activeTab === 'friends') {
      setActiveTab('journal');
    }
    setEditingDay({ monthIndex: today.getMonth(), day: today.getDate() });
  }

  async function handleSaveDay(
    monthIndex: number,
    day: number,
    score: number,
    note: string,
    options?: { addToHistory?: boolean; reason?: string },
  ) {
    const key = dayKey(monthIndex, day);
    const iso = isoDay(year, monthIndex, day);
    const prevEntries = entries;

    // Optimistic update
    setEntries((curr) => ({
      ...curr,
      [key]: { score, note },
    }));
    if (!firstEntryDate || iso < firstEntryDate) {
      setFirstEntryDate(iso);
    }

    try {
      await saveEntry(iso, score, note, options?.addToHistory, options?.reason);
      setJustSavedKey(key);
    } catch (err) {
      setEntries(prevEntries);
      throw err;
    }
  }

  async function handleQuickRateToday(score: number) {
    if (quickSavingScore !== null) return;
    setQuickSavingScore(score);
    try {
      await handleSaveDay(today.getMonth(), today.getDate(), score, '');
      setToast({
        kind: 'ok',
        text: `Aujourd’hui noté ${score.toFixed(1)}/10 (${tierFor(score).name}).`,
      });
    } catch (err) {
      setToast({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible d’enregistrer.',
      });
    } finally {
      setQuickSavingScore(null);
    }
  }

  async function handleDeleteDay(monthIndex: number, day: number) {
    const key = dayKey(monthIndex, day);
    const iso = isoDay(year, monthIndex, day);
    const prevEntries = entries;

    setEntries((curr) => {
      const next = { ...curr };
      delete next[key];
      return next;
    });

    try {
      await deleteEntry(iso);
    } catch (err) {
      setEntries(prevEntries);
      throw err;
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setMenuOpen(false);
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importData(parsed);
      setToast({
        kind: 'ok',
        text: `Import terminé : ${res.imported} entrée${res.imported > 1 ? 's' : ''} importée${res.imported > 1 ? 's' : ''} sur ${res.found}.`,
      });
      await loadYearData(year);
    } catch (err) {
      setToast({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Fichier JSON invalide ou import impossible.',
      });
    } finally {
      setImporting(false);
    }
  }

  function handleExportYearJson() {
    setMenuOpen(false);
    const payload = {
      [String(year)]: entries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `humograph-${year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast({ kind: 'ok', text: `Sauvegarde humograph-${year}.json téléchargée.` });
  }

  async function handleLogout() {
    setMenuOpen(false);
    try {
      await logout();
    } finally {
      onLoggedOut();
    }
  }

  const userInitial = (user.displayName || user.username).slice(0, 1).toUpperCase();

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] flex flex-col">
      {/* Hidden JSON file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Sticky 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-xl bg-[#141B2A] border border-white/[0.1] flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M3 16C6 16 7 8 10.5 8C14 8 14.5 14 17.5 14C19.5 14 20.5 10 21.5 7"
                  stroke="#38BDF8"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="21" cy="7" r="2.2" fill="#10B981" />
              </svg>
            </div>
            <span className="font-display text-base font-bold tracking-tight text-[#F8FAFC]">
              Humograph
            </span>
          </button>

          {/* Center: Primary Navigation Tabs (Desktop) */}
          <nav className="hidden md:flex items-center gap-1 h-full" aria-label="Navigation principale">
            {(
              [
                { id: 'journal', label: 'Journal', icon: TrendingUp },
                { id: 'stats', label: 'Statistiques', icon: BarChart3 },
                { id: 'friends', label: 'Amis', icon: Users },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`relative h-full px-4 inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
                    active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                  {id === 'friends' && pendingRequestsCount > 0 && (
                    <span className="font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#38BDF8] text-[#0B0E14] leading-none">
                      {pendingRequestsCount}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="hg-nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#38BDF8]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Rate Today CTA + Account Menu */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openRateToday}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer active:scale-[0.98]"
              style={
                todayEntry
                  ? {
                      backgroundColor: tierFor(todayEntry.score).softBg,
                      color: tierFor(todayEntry.score).color,
                      border: `1px solid ${tierFor(todayEntry.score).color}40`,
                    }
                  : {
                      backgroundColor: '#38BDF8',
                      color: '#090D14',
                    }
              }
            >
              {todayEntry ? (
                <>
                  <MoodFace score={todayEntry.score} size={18} showSparkles={false} />
                  <span className="hidden sm:inline">Aujourd’hui</span>
                  <span className="font-mono tabular-nums font-bold">
                    {todayEntry.score.toFixed(1)}
                  </span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span className="hidden sm:inline">Noter aujourd’hui</span>
                  <span className="sm:hidden">Noter</span>
                </>
              )}
            </button>

            {/* Account dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label="Menu du compte"
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl border border-white/[0.08] bg-[#111520] hover:bg-[#171E2E] transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-[#1E263A] text-[#38BDF8] font-display text-xs font-bold inline-flex items-center justify-center">
                  {userInitial}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-[#E2E8F0] max-w-[110px] truncate">
                  {user.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-56 rounded-xl border border-white/[0.1] bg-[#141926] shadow-[0_20px_50px_rgba(0,0,0,0.6)] py-1.5 z-40"
                  >
                    <div className="px-3.5 py-2 border-b border-white/[0.06]">
                      <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {user.displayName}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">@{user.username}</div>
                    </div>

                    <button
                      type="button"
                      disabled={importing}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full px-3.5 py-2 text-left text-xs text-[#CBD5E1] hover:bg-white/[0.05] hover:text-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#94A3B8]" />
                      <span>Importer un data.json</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportYearJson}
                      className="w-full px-3.5 py-2 text-left text-xs text-[#CBD5E1] hover:bg-white/[0.05] hover:text-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#94A3B8]" />
                      <span>Exporter {year} (JSON)</span>
                    </button>

                    <div className="my-1 border-t border-white/[0.06]" />

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full px-3.5 py-2 text-left text-xs text-[#FDA4AF] hover:bg-[#F43F5E]/10 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Se déconnecter</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Mobile Secondary Tab Bar */}
        <div className="md:hidden border-t border-white/[0.06] grid grid-cols-3">
          {(
            [
              { id: 'journal', label: 'Journal', icon: TrendingUp },
              { id: 'stats', label: 'Stats', icon: BarChart3 },
              { id: 'friends', label: 'Amis', icon: Users },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#38BDF8] text-[#F8FAFC]'
                    : 'border-transparent text-[#94A3B8]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {id === 'friends' && pendingRequestsCount > 0 && (
                  <span className="font-mono text-[10px] font-bold px-1.5 rounded bg-[#38BDF8] text-[#0B0E14]">
                    {pendingRequestsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Toast feedback */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs border ${
                toast.kind === 'ok'
                  ? 'bg-[#10B981]/12 border-[#10B981]/25 text-[#34D399]'
                  : 'bg-[#F43F5E]/12 border-[#F43F5E]/25 text-[#FDA4AF]'
              }`}
            >
              <div className="flex items-center gap-2">
                {toast.kind === 'ok' && <Check className="w-4 h-4 shrink-0" />}
                <span>{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Shared Year & View Control Header for Journal and Stats */}
        {activeTab !== 'friends' && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              {/* Year Switcher */}
              <div className="inline-flex items-center rounded-xl bg-[#111520] border border-white/[0.08] p-1">
                <button
                  type="button"
                  onClick={() => setYear((y) => y - 1)}
                  aria-label="Année précédente"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 font-display text-base font-bold font-mono tabular-nums text-[#F8FAFC]">
                  {year}
                </span>
                <button
                  type="button"
                  disabled={year >= currentYear}
                  onClick={() => setYear((y) => y + 1)}
                  aria-label="Année suivante"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-default"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Inline Compact Summary Metadata */}
              {!loadingYear && analytics.count > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#94A3B8]">
                  <span>
                    Moyenne{' '}
                    <strong
                      className="font-mono tabular-nums font-bold"
                      style={{ color: tierFor(analytics.average ?? 7).color }}
                    >
                      {analytics.average?.toFixed(2)}
                    </strong>
                  </span>
                  <span className="text-[#334155]">·</span>
                  <span className="font-mono tabular-nums text-[#CBD5E1]">
                    {analytics.count} jour{analytics.count > 1 ? 's' : ''}
                  </span>
                  {analytics.currentStreak > 0 && (
                    <>
                      <span className="text-[#334155]">·</span>
                      <span className="inline-flex items-center gap-1 text-[#CBD5E1]">
                        <Flame className="w-3.5 h-3.5 text-[#FB923C]" />
                        <span className="font-mono tabular-nums font-semibold">
                          {analytics.currentStreak}j
                        </span>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Journal View Switcher: Grille / Courbe */}
            {activeTab === 'journal' && (
              <div
                className="inline-flex items-center p-1 rounded-xl bg-[#111520] border border-white/[0.08]"
                role="group"
                aria-label="Mode d'affichage du journal"
              >
                {(
                  [
                    { id: 'grid', label: 'Grille', icon: Grid3X3 },
                    { id: 'chart', label: 'Courbe', icon: TrendingUp },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = viewMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleChangeViewMode(id)}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="hg-journal-mode-pill"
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
            )}
          </div>
        )}

        {/* Year Error */}
        {yearError && activeTab !== 'friends' && (
          <div
            role="alert"
            className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/25 px-4 py-3 text-xs text-[#FDA4AF]"
          >
            {yearError}
          </div>
        )}

        {/* Sleek 1-Tap Quick Daily Check-in when today is not yet rated */}
        <AnimatePresence>
          {activeTab === 'journal' && year === currentYear && !loadingYear && !todayEntry && (
            <motion.section
              initial={reducedMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="rounded-2xl border border-[#3898F6]/25 bg-[#111726] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <MoodFace score={7.5} size={34} showSparkles={false} />
                <div>
                  <div className="text-sm font-semibold text-[#F8FAFC]">
                    Comment se passe ta journée ?
                  </div>
                  <div className="text-xs text-[#94A3B8]">
                    Note rapide en un clic ou ouvre le journal pour ajouter un souvenir
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[2.0, 4.0, 5.5, 7.0, 8.5, 10.0].map((val) => {
                  const t = tierFor(val);
                  const busy = quickSavingScore === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      disabled={quickSavingScore !== null}
                      onClick={() => void handleQuickRateToday(val)}
                      className="hg-tile hg-tile-rated hg-tile-interactive h-9 min-w-[46px] px-2.5 rounded-[7px] font-mono tabular-nums text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                      style={{ backgroundColor: t.color }}
                      title={`Noter aujourd'hui ${val.toFixed(1)}/10 (${t.name})`}
                    >
                      {busy ? '…' : val.toFixed(1)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={openRateToday}
                  className="h-9 px-3 rounded-[7px] border border-white/[0.1] bg-[#0B0E14] hover:bg-[#192030] text-xs font-medium text-[#E2E8F0] transition-colors cursor-pointer ml-1"
                >
                  + Note
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Active Tab View */}
        <AnimatePresence mode="wait">
          {activeTab === 'journal' && (
            <motion.div
              key={`journal-${viewMode}`}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {loadingYear ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#111520] py-24 flex items-center justify-center gap-2.5 text-sm text-[#94A3B8]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#3898F6]" />
                  <span>Chargement de {year}...</span>
                </div>
              ) : viewMode === 'chart' ? (
                <HumographYearChart
                  year={year}
                  entries={entries}
                  previousYearEntries={prevYearEntries}
                  monthLengths={monthLengths}
                  today={today}
                  onPointActivate={(m, d) => setEditingDay({ monthIndex: m, day: d })}
                  onRateToday={openRateToday}
                />
              ) : (
                <HumographYearGrid
                  year={year}
                  entries={entries}
                  monthLengths={monthLengths}
                  today={today}
                  todayIso={todayIso}
                  firstEntryDate={firstEntryDate}
                  justSavedKey={justSavedKey}
                  onSelectDay={(m, d) => setEditingDay({ monthIndex: m, day: d })}
                />
              )}
            </motion.div>
          )}

          {activeTab === 'stats' && (
            <motion.div
              key="stats"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {loadingYear ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#111520] py-24 flex items-center justify-center gap-2.5 text-sm text-[#94A3B8]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
                  <span>Calcul des statistiques {year}...</span>
                </div>
              ) : (
                <HumographStatsView
                  year={year}
                  entries={entries}
                  monthLengths={monthLengths}
                  today={today}
                  showMemories
                  onOpenDay={(m, d) => setEditingDay({ monthIndex: m, day: d })}
                  onRateToday={openRateToday}
                />
              )}
            </motion.div>
          )}

          {activeTab === 'friends' && (
            <motion.div
              key="friends"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <HumographFriendsView
                today={today}
                todayIso={todayIso}
                onPendingCountChange={setPendingRequestsCount}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Rating Modal */}
      <AnimatePresence>
        {editingDay && (
          <RatingDialog
            year={year}
            monthIndex={editingDay.monthIndex}
            day={editingDay.day}
            initial={entries[dayKey(editingDay.monthIndex, editingDay.day)] ?? null}
            onSave={(score, note, options) =>
              handleSaveDay(editingDay.monthIndex, editingDay.day, score, note, options)
            }
            onDelete={() => handleDeleteDay(editingDay.monthIndex, editingDay.day)}
            onClose={() => setEditingDay(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default HumographPage;
