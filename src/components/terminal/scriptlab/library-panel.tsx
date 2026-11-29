'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — LibraryPanel. The script browser below the chart, with BOTH
// engines side by side:
//
//   • VolScript — the platform's 18-category curated template library + the
//     user's saved scripts (SQLite, merged into their categories)
//   • Pine v6 — the TradeIQ YouTube catalog (47 ports, 8 categories, every
//     entry carrying the video it came from) + the user's saved pine scripts
//
// One click on a script opens it in the editor AND runs it: indicators apply
// as chart studies, strategies apply AND reveal the backtest below — on the
// OpenAlgo chart above, whatever the language.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp, Gauge, Waves, BarChart3, Network, Compass, Boxes, AudioWaveform,
  Shapes, Ruler, Sigma, Cpu, Clock, HeartPulse, Shield, Braces, BadgeCheck,
  ChevronLeft, Search, Trash2, Play, Sparkles, Youtube, TreePine, Braces as VolIcon,
} from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { SCRIPT_CATEGORIES, BUILTIN_SCRIPTS } from '@/lib/scriptlang/library';
import { PINE_CATEGORIES, BUILTIN_PINE_SCRIPTS, type PineLibraryScript } from '@/lib/pinewasm/library';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  trend: <TrendingUp className="h-4 w-4" />,
  momentum: <Gauge className="h-4 w-4" />,
  volatility: <Waves className="h-4 w-4" />,
  volume_flow: <BarChart3 className="h-4 w-4" />,
  structure: <Network className="h-4 w-4" />,
  smc_ict: <Compass className="h-4 w-4" />,
  wyckoff: <Boxes className="h-4 w-4" />,
  elliott_harmonics: <AudioWaveform className="h-4 w-4" />,
  patterns: <Shapes className="h-4 w-4" />,
  levels: <Ruler className="h-4 w-4" />,
  statistics: <Sigma className="h-4 w-4" />,
  machine_learning: <Cpu className="h-4 w-4" />,
  time_sessions: <Clock className="h-4 w-4" />,
  sentiment_breadth: <HeartPulse className="h-4 w-4" />,
  risk_exits: <Shield className="h-4 w-4" />,
  meta: <Braces className="h-4 w-4" />,
  validation: <BadgeCheck className="h-4 w-4" />,
};

type Source = 'volscript' | 'pine';

interface SavedPineScript {
  id: string;
  name: string;
  description: string | null;
  category: string;
  kind: string;
  code: string;
}

export function LibraryPanel() {
  const { userScripts, loadScript, deleteUserScript, rerun, bars } = useScriptLab();
  const [source, setSource] = useState<Source>('volscript');
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [savedPine, setSavedPine] = useState<SavedPineScript[]>([]);

  // the user's saved pine scripts (SQLite through /api/pinewasm/scripts)
  useEffect(() => {
    let dead = false;
    void (async () => {
      try {
        const res = await fetch('/api/pinewasm/scripts');
        const j = (await res.json()) as { ok?: boolean; data?: SavedPineScript[] };
        if (!dead && j.ok && j.data) setSavedPine(j.data);
      } catch {
        /* offline — the builtin catalog still works */
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  const volCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const cat of SCRIPT_CATEGORIES) c[cat.key] = 0;
    for (const s of BUILTIN_SCRIPTS) c[s.category] = (c[s.category] ?? 0) + 1;
    for (const s of userScripts) c[s.category] = (c[s.category] ?? 0) + 1;
    return c;
  }, [userScripts]);

  const pineCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const cat of PINE_CATEGORIES) c[cat.key] = 0;
    for (const s of BUILTIN_PINE_SCRIPTS) c[s.category] = (c[s.category] ?? 0) + 1;
    for (const s of savedPine) c[s.category] = (c[s.category] ?? 0) + 1;
    return c;
  }, [savedPine]);

  // the pine listing: builtin TradeIQ ports + the user's saved pine scripts
  const pineScripts = useMemo<PineLibraryScript[]>(
    () => [
      ...BUILTIN_PINE_SCRIPTS,
      ...savedPine.map((s) => ({
        name: s.name,
        category: s.category || 'core',
        kind: s.kind === 'pine-strategy' || s.kind === 'strategy' ? ('strategy' as const) : ('indicator' as const),
        description: s.description ?? '',
        code: s.code,
      })),
    ],
    [savedPine],
  );

  const listing = useMemo(() => {
    if (source === 'pine') {
      const items = pineScripts.map((s, i) => ({ ...s, user: i >= BUILTIN_PINE_SCRIPTS.length, id: `p:${s.name}` }));
      if (category) return items.filter((s) => s.category === category);
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return items.filter(
          (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q),
        );
      }
      return [];
    }
    const items = [
      ...BUILTIN_SCRIPTS.map((s) => ({ ...s, user: false, id: `b:${s.name}` })),
      ...userScripts.map((s) => ({
        name: s.name,
        category: s.category,
        kind: (s.kind === 'strategy' ? 'strategy' : 'indicator') as 'strategy' | 'indicator',
        description: s.description ?? '',
        code: s.code,
        user: true,
        id: s.id,
      })),
    ];
    if (category) return items.filter((s) => s.category === category);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return items.filter(
        (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q) || s.category.includes(q),
      );
    }
    return [];
  }, [source, category, query, userScripts, pineScripts]);

  const open = (s: { name: string; code: string; category: string; description: string }) => {
    loadScript(s);
    // run immediately — bars are already loaded (pine runs on PineWASM,
    // volscript on the in-page interpreter; the store picks the engine)
    if (bars) setTimeout(() => rerun({ code: s.code, inputs: {} }), 0);
  };

  const cats = source === 'pine' ? PINE_CATEGORIES : SCRIPT_CATEGORIES;
  const catMeta = category ? cats.find((c) => c.key === category) : null;
  const isPine = source === 'pine';

  return (
    <div className="flex h-full min-h-0 flex-col p-2.5">
      {/* source switch + search */}
      <div className="mb-2 flex items-center gap-2">
        <div className="flex shrink-0 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
          <button
            onClick={() => {
              setSource('volscript');
              setCategory(null);
            }}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[9.5px] font-semibold transition ${
              !isPine ? 'bg-teal-950/60 text-teal-300 ring-1 ring-teal-500/30' : 'text-zinc-500 hover:text-zinc-300'
            }`}
            title="The platform's VolScript template library + your saved scripts"
          >
            <VolIcon className="h-3 w-3" /> volscript
          </button>
          <button
            onClick={() => {
              setSource('pine');
              setCategory(null);
            }}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[9.5px] font-semibold transition ${
              isPine ? 'bg-violet-950/60 text-violet-300 ring-1 ring-violet-500/30' : 'text-zinc-500 hover:text-zinc-300'
            }`}
            title="Real Pine Script v6 — the TradeIQ YouTube catalog on the PineWASM engine"
          >
            <TreePine className="h-3 w-3" /> pine v6 · tradeiq
          </button>
        </div>
        {category && (
          <Button
            variant="outline"
            size="sm"
            className="h-7 shrink-0 border-zinc-800 bg-zinc-950 px-1.5 text-[10px]"
            onClick={() => setCategory(null)}
            title="Back to categories"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
        )}
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-[10px] top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-600" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value) setCategory(null);
            }}
            placeholder={category ? `search ${catMeta?.label}…` : isPine ? 'search the tradeiq pine catalog…' : 'search 17 categories…'}
            aria-label="Search scripts"
            className="h-7 border-zinc-800 bg-zinc-950 pl-6 text-[10.5px]"
          />
        </div>
      </div>

      {/* body */}
      <ScrollArea className="min-h-0 flex-1">
        {category === null && !query.trim() ? (
          <div className="grid grid-cols-2 gap-1.5 pr-2">
            {cats.map((c) => {
              const count = isPine ? pineCounts[c.key] ?? 0 : volCounts[c.key] ?? 0;
              return (
                <button
                  key={c.key}
                  onClick={() => setCategory(c.key)}
                  title={c.description}
                  className={`group flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                    isPine
                      ? 'border-zinc-800/90 bg-zinc-900/40 hover:border-violet-700/60 hover:bg-violet-950/30'
                      : 'border-zinc-800/90 bg-zinc-900/40 hover:border-teal-700/60 hover:bg-teal-950/30'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-800/80 group-hover:bg-zinc-900 ${
                      isPine ? 'text-violet-400/90 group-hover:text-violet-300' : 'text-teal-400/90 group-hover:text-teal-300'
                    }`}
                  >
                    {isPine ? <Youtube className="h-4 w-4" /> : CATEGORY_ICONS[c.key]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10.5px] font-semibold text-zinc-200">{c.label}</span>
                    <span className="block truncate text-[8.5px] text-zinc-600">{c.description}</span>
                  </span>
                  <span className="shrink-0 rounded bg-zinc-800/70 px-1.5 py-0.5 font-mono text-[9px] text-zinc-400 group-hover:text-zinc-200">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1 pr-2">
            {catMeta && !query && (
              <p className="px-0.5 pb-1 text-[9.5px] text-zinc-500">
                {catMeta.label} — {catMeta.description}
              </p>
            )}
            {listing.map((s) => {
              const src = 'source' in s ? (s as PineLibraryScript).source : undefined;
              return (
                <div
                  key={s.id}
                  className={`group flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                    isPine
                      ? 'border-zinc-800/70 bg-zinc-900/30 hover:border-violet-700/50 hover:bg-zinc-900/60'
                      : 'border-zinc-800/70 bg-zinc-900/30 hover:border-teal-700/50 hover:bg-zinc-900/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5">
                      <span className="truncate text-[10.5px] font-semibold text-zinc-200">{s.name}</span>
                      <span
                        className={`shrink-0 rounded px-1 py-px text-[7px] font-bold uppercase tracking-wider ${
                          s.kind === 'strategy'
                            ? 'bg-violet-950/70 text-violet-300 ring-1 ring-violet-500/25'
                            : 'bg-teal-950/60 text-teal-300 ring-1 ring-teal-500/25'
                        }`}
                      >
                        {s.kind === 'strategy' ? 'strat' : 'ind'}
                      </span>
                      {isPine && (
                        <span className="shrink-0 rounded bg-zinc-800/80 px-1 py-px font-mono text-[7px] font-bold uppercase tracking-wider text-zinc-400">
                          pine v6
                        </span>
                      )}
                      {src && (
                        <a
                          href={`https://www.youtube.com/watch?v=${src.videoId}`}
                          target="_blank"
                          rel="noreferrer"
                          title={`from the TradeIQ video: ${src.title} (${src.date})`}
                          className="flex shrink-0 items-center gap-0.5 text-[7.5px] font-bold uppercase tracking-wider text-rose-400/90 hover:text-rose-300"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Youtube className="h-2.5 w-2.5" /> video
                        </a>
                      )}
                      {s.user && (
                        <span className="shrink-0 text-[7.5px] font-bold uppercase tracking-wider text-amber-400/90">
                          <Sparkles className="inline h-2.5 w-2.5" /> saved
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[8.5px] text-zinc-600">{s.description}</p>
                  </div>
                  <Button
                    size="sm"
                    className={`h-6 shrink-0 gap-1 px-2 text-[9px] font-semibold text-zinc-950 ${
                      isPine ? 'bg-violet-600/90 hover:bg-violet-500' : 'bg-teal-600/90 hover:bg-teal-500'
                    }`}
                    onClick={() => open(s)}
                    title="Open in the editor, run it and apply it to the chart (strategies reveal their backtest)"
                  >
                    <Play className="h-2.5 w-2.5" /> open
                  </Button>
                  {s.user && !isPine && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6 shrink-0 border-zinc-800 bg-zinc-950 px-1.5 text-[9px] text-zinc-500 hover:text-rose-300"
                      onClick={() => deleteUserScript(s.id)}
                      title="Delete saved script"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </Button>
                  )}
                </div>
              );
            })}
            {listing.length === 0 && (
              <p className="px-1 py-4 text-center text-[10px] text-zinc-600">
                nothing here yet — clear the search or pick another category
              </p>
            )}
          </div>
        )}
      </ScrollArea>

      <p className="mt-1.5 border-t border-zinc-800/60 pt-1.5 text-[8.5px] text-zinc-600">
        {isPine
          ? `${BUILTIN_PINE_SCRIPTS.length} TradeIQ pine v6 ports (youtube-provenanced) · ${savedPine.length} saved by you · real pine on the pinewasm engine`
          : `${BUILTIN_SCRIPTS.length} built-in VolScript templates · ${userScripts.length} saved by you · pine v5-style syntax`}
      </p>
    </div>
  );
}
