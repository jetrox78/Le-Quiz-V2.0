import { ArrowUpRight, Search } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import { THEME_GROUPS, isBetaCategory } from '../../shared/types.ts';
import { CategoryIllustration } from '../CategoryIllustration.tsx';
import type { AdminOverviewData } from './types.ts';
import { EASE_OUT_EXPO, SegmentedControl, formatNumber } from './utils.tsx';

type CatSort = 'volume' | 'alpha' | 'ravus';

interface AdminCategoriesTabProps {
  overview: AdminOverviewData | null;
  onOpenCategory: (category: string) => void;
}

export function AdminCategoriesTab({
  overview,
  onOpenCategory,
}: AdminCategoriesTabProps) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<CatSort>('volume');

  const byCategory = overview?.byCategory ?? {};
  const ravusByCategory = overview?.ravusByCategory ?? {};

  const groups = useMemo(() => {
    const knownSet = new Set(THEME_GROUPS.flatMap((g) => g.categories));
    const extra = Object.keys(byCategory)
      .filter((c) => !knownSet.has(c))
      .sort((a, b) => a.localeCompare(b, 'fr'));

    const allGroups = [
      ...THEME_GROUPS.map((g) => ({ id: g.id, label: g.label, categories: [...g.categories] })),
      ...(extra.length > 0 ? [{ id: 'custom', label: 'Personnalisées', categories: extra }] : []),
    ];

    const q = search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    return allGroups
      .map((g) => {
        const items = g.categories
          .filter((cat) => {
            if (!q) return true;
            return cat.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
          })
          .map((cat) => {
            const total = byCategory[cat] ?? 0;
            const ravus = ravusByCategory[cat] ?? 0;
            const ratio = total > 0 ? ravus / total : 0;
            return { category: cat, total, ravus, ratio, beta: isBetaCategory(cat) };
          });

        if (sort === 'volume') {
          items.sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, 'fr'));
        } else if (sort === 'alpha') {
          items.sort((a, b) => a.category.localeCompare(b.category, 'fr'));
        } else {
          items.sort((a, b) => b.ratio - a.ratio || b.ravus - a.ravus);
        }

        const groupTotal = items.reduce((acc, i) => acc + i.total, 0);
        return { ...g, items, groupTotal };
      })
      .filter((g) => g.items.length > 0);
  }, [byCategory, ravusByCategory, search, sort]);

  const totalCount = overview?.totalQuestions ?? 0;
  const totalRavus = overview?.ravusCount ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher une catégorie…"
              className="w-56 rounded-lg border border-white/[0.08] bg-[#0B0F1A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-600 focus:border-white/[0.18] focus:outline-none sm:w-64"
            />
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {formatNumber(totalCount)} questions · {formatNumber(totalRavus)} Mode Ravus
          </span>
        </div>

        <SegmentedControl
          name="categories-sort"
          size="xs"
          value={sort}
          onChange={setSort}
          options={[
            { value: 'volume', label: 'Par volume' },
            { value: 'alpha', label: 'A → Z' },
            { value: 'ravus', label: '% Mode Ravus' },
          ]}
        />
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1422] px-6 py-12 text-center text-sm text-slate-500">
          Aucune catégorie ne correspond à cette recherche.
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section
              key={group.id}
              className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1422]"
            >
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3">
                <h2 className="font-display text-sm font-semibold text-white">{group.label}</h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {formatNumber(group.groupTotal)} Q.
                </span>
              </div>

              <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-2 md:divide-y-0">
                {group.items.map((item, idx) => {
                  const pct = Math.round(item.ratio * 100);
                  return (
                    <motion.button
                      key={item.category}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.22), ease: EASE_OUT_EXPO }}
                      whileHover="hover"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => onOpenCategory(item.category)}
                      className={`group flex w-full flex-col justify-between gap-3 p-4 text-left transition-colors hover:bg-white/[0.03] md:border-b md:border-white/[0.06] cursor-pointer ${
                        idx % 2 === 0 ? 'md:border-r' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <motion.div
                            variants={{ hover: { rotate: -6, scale: 1.07 } }}
                            transition={{ type: 'spring', stiffness: 440, damping: 20 }}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0B0F1A]"
                          >
                            <CategoryIllustration category={item.category} className="h-6 w-6" />
                          </motion.div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-white group-hover:text-amber-300 transition-colors">
                                {item.category.replace(/\s*\(Bêta\)\s*/i, '')}
                              </span>
                              {item.beta && (
                                <span className="text-[11px] font-medium text-sky-400">· Bêta</span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                              {formatNumber(item.total)} question{item.total > 1 ? 's' : ''}
                              {item.ravus > 0 ? (
                                <span className="text-[#A970FF]">
                                  {' '}
                                  · {formatNumber(item.ravus)} Ravus ({pct}%)
                                </span>
                              ) : (
                                <span className="text-slate-600"> · 0 Ravus</span>
                              )}
                            </p>
                          </div>
                        </div>

                        <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                      </div>

                      <div className="h-1 w-full overflow-hidden rounded-sm bg-white/[0.06]">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: item.ratio > 0 ? Math.max(0.02, item.ratio) : 0 }}
                          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
                          className="h-full origin-left bg-[#A970FF]/80"
                        />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
