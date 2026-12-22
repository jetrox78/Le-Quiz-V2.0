import {
  CornerDownLeft,
  Dices,
  Disc3,
  Eye,
  EyeOff,
  Flag,
  FolderKanban,
  History,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Plus,
  Radio,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AdminRoomSummary, AdminTab } from './types.ts';
import { PHASE_LABELS } from './types.ts';
import { EASE_OUT_EXPO, maskCode } from './utils.tsx';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface AdminCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  rooms: AdminRoomSummary[];
  categories: string[];
  discreetMode: boolean;
  emptyRoomsCount: number;
  onNavigate: (tab: AdminTab) => void;
  onOpenRoom: (code: string) => void;
  onOpenCategory: (category: string) => void;
  onSearchQuestionId: (rawId: string) => void;
  onNewQuestion: () => void;
  onOpenDeezer: () => void;
  onRollRandom: () => void;
  onOpenQuality: () => void;
  onToggleDiscreet: () => void;
  onOpenBroadcast: () => void;
  onCleanupEmpty: () => void;
}

export function AdminCommandPalette({
  open,
  onClose,
  rooms,
  categories,
  discreetMode,
  emptyRoomsCount,
  onNavigate,
  onOpenRoom,
  onOpenCategory,
  onSearchQuestionId,
  onNewQuestion,
  onOpenDeezer,
  onRollRandom,
  onOpenQuality,
  onToggleDiscreet,
  onOpenBroadcast,
  onCleanupEmpty,
}: AdminCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: 'act-new',
        group: 'Actions rapides',
        label: 'Nouvelle question',
        hint: 'Éditeur',
        keywords: 'creer ajouter nouvelle question editeur',
        icon: <Plus className="h-4 w-4 text-amber-400" />,
        onSelect: onNewQuestion,
      },
      {
        id: 'act-deezer',
        group: 'Actions rapides',
        label: 'Ajouter via Deezer',
        hint: 'Blindtest',
        keywords: 'deezer musique chanson blindtest importer',
        icon: <Disc3 className="h-4 w-4 text-sky-400" />,
        onSelect: onOpenDeezer,
      },
      {
        id: 'act-random',
        group: 'Actions rapides',
        label: 'Tirer une question au hasard',
        hint: 'Aperçu QA',
        keywords: 'hasard aleatoire random qa de tester',
        icon: <Dices className="h-4 w-4 text-amber-400" />,
        onSelect: onRollRandom,
      },
      {
        id: 'act-quality',
        group: 'Actions rapides',
        label: 'Contrôle qualité de la banque',
        hint: 'Doublons',
        keywords: 'qualite doublons verifier audit erreur',
        icon: <ShieldAlert className="h-4 w-4 text-emerald-400" />,
        onSelect: onOpenQuality,
      },
      {
        id: 'act-discreet',
        group: 'Actions rapides',
        label: discreetMode ? 'Désactiver le mode discret' : 'Activer le mode discret',
        hint: 'Stream',
        keywords: 'discret stream masquer spoiler cacher reponses codes',
        icon: discreetMode ? (
          <Eye className="h-4 w-4 text-slate-300" />
        ) : (
          <EyeOff className="h-4 w-4 text-[#A970FF]" />
        ),
        onSelect: onToggleDiscreet,
      },
      {
        id: 'act-broadcast',
        group: 'Actions rapides',
        label: 'Envoyer une annonce globale',
        hint: 'Tous les salons',
        keywords: 'annonce message broadcast global direct',
        icon: <Megaphone className="h-4 w-4 text-amber-400" />,
        onSelect: onOpenBroadcast,
      },
    ];

    if (emptyRoomsCount > 0) {
      items.push({
        id: 'act-cleanup',
        group: 'Actions rapides',
        label: `Nettoyer les salons vides (${emptyRoomsCount})`,
        hint: 'Maintenance',
        keywords: 'nettoyer vides fermer inactifs salons',
        icon: <Trash2 className="h-4 w-4 text-rose-400" />,
        onSelect: onCleanupEmpty,
      });
    }

    const navDefs: Array<{ tab: AdminTab; label: string; icon: React.ReactNode; kw: string }> = [
      { tab: 'overview', label: 'Vue d’ensemble', icon: <LayoutDashboard className="h-4 w-4" />, kw: 'accueil dashboard kpi stats' },
      { tab: 'live', label: 'En direct', icon: <Radio className="h-4 w-4" />, kw: 'direct live salons parties joueurs' },
      { tab: 'questions', label: 'Questions', icon: <ListChecks className="h-4 w-4" />, kw: 'questions banque ravus' },
      { tab: 'categories', label: 'Catégories', icon: <FolderKanban className="h-4 w-4" />, kw: 'categories themes dossiers' },
      { tab: 'history', label: 'Historique', icon: <History className="h-4 w-4" />, kw: 'historique parties passees csv' },
      { tab: 'reports', label: 'Signalements', icon: <Flag className="h-4 w-4 text-rose-400" />, kw: 'signalements bug erreur question reporter moderation' },
    ];
    for (const n of navDefs) {
      items.push({
        id: `nav-${n.tab}`,
        group: 'Navigation',
        label: n.label,
        keywords: `${n.label} ${n.kw}`.toLowerCase(),
        icon: n.icon,
        onSelect: () => onNavigate(n.tab),
      });
    }

    for (const room of rooms.slice(0, 18)) {
      const title =
        room.mode === 'streamer' && room.streamerChannel
          ? `#${room.streamerChannel}`
          : `Salon ${maskCode(room.code, discreetMode)}`;
      items.push({
        id: `room-${room.code}`,
        group: 'Salons',
        label: title,
        hint: `${PHASE_LABELS[room.phase]} · ${room.humanConnectedCount} joueur${room.humanConnectedCount > 1 ? 's' : ''}`,
        keywords: `salon ${room.code} ${room.hostName} ${room.streamerChannel ?? ''}`.toLowerCase(),
        icon: (
          <Radio
            className={`h-4 w-4 ${
              room.phase === 'QUESTION' ? 'text-emerald-400' : 'text-slate-400'
            }`}
          />
        ),
        onSelect: () => onOpenRoom(room.code),
      });
    }

    for (const cat of categories) {
      items.push({
        id: `cat-${cat}`,
        group: 'Catégories',
        label: cat,
        hint: 'Filtrer',
        keywords: `categorie ${cat}`.toLowerCase(),
        icon: <FolderKanban className="h-4 w-4 text-slate-400" />,
        onSelect: () => onOpenCategory(cat),
      });
    }

    return items;
  }, [
    rooms,
    categories,
    discreetMode,
    emptyRoomsCount,
    onNewQuestion,
    onOpenDeezer,
    onRollRandom,
    onOpenQuality,
    onToggleDiscreet,
    onOpenBroadcast,
    onCleanupEmpty,
    onNavigate,
    onOpenRoom,
    onOpenCategory,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    const cleaned = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const matches = allItems
      .filter((item) => {
        const hay = `${item.label} ${item.keywords}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(cleaned);
      })
      .slice(0, 14);

    if (q.length >= 2) {
      matches.unshift({
        id: `search-id-${q}`,
        group: 'Recherche directe',
        label: `Chercher l’ID ou le code « ${query.trim()} »`,
        hint: 'Questions',
        keywords: q,
        icon: <Search className="h-4 w-4 text-amber-400" />,
        onSelect: () => onSearchQuestionId(query.trim()),
      });
    }
    return matches;
  }, [allItems, query, onSearchQuestionId]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) =>
          filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        const chosen = filtered[activeIndex];
        onClose();
        chosen.onSelect();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, filtered, activeIndex, onClose]);

  const grouped = useMemo(() => {
    const map = new Map<string, Array<{ item: PaletteItem; flatIndex: number }>>();
    filtered.forEach((item, idx) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, flatIndex: idx });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/65 px-4 pt-[12vh]"
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Recherche rapide"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0F1422] shadow-[0_28px_70px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Aller à un salon, une catégorie, une action ou un ID…"
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              <kbd className="hidden rounded border border-white/[0.10] bg-[#0B0F1A] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline-block">
                Échap
              </kbd>
            </div>

            <div className="max-h-[58vh] overflow-y-auto p-2">
              {grouped.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-slate-500">
                  Aucun résultat pour cette recherche.
                </p>
              ) : (
                grouped.map(([group, entries]) => (
                  <div key={group} className="mb-2 last:mb-0">
                    <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-slate-500">
                      {group}
                    </div>
                    {entries.map(({ item, flatIndex }) => {
                      const active = flatIndex === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => {
                            onClose();
                            item.onSelect();
                          }}
                          className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/[0.08] text-white'
                              : 'text-slate-300 hover:bg-white/[0.04]'
                          }`}
                        >
                          <span className="shrink-0 text-slate-400">{item.icon}</span>
                          <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                          {item.hint && (
                            <span className="shrink-0 text-xs text-slate-500">{item.hint}</span>
                          )}
                          {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#0B0F1A] px-4 py-2 text-[11px] text-slate-500">
              <span>↑↓ pour naviguer · Entrée pour ouvrir</span>
              <span className="font-mono">Ctrl K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
