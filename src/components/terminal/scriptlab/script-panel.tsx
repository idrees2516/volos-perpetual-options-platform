'use client';

// ─────────────────────────────────────────────────────────────────────────────
// ScriptPanel + SplitDivider — the script half of the studio, shared by BOTH
// chart surfaces:
//
//   • Script Lab  — below its own canvas chart
//   • Chart Desk  — below the big OpenAlgoCharts widget (the full-screen
//                   studio: backtesting and pinescript live right under the
//                   price chart)
//
// MINIMALISM: the strip used to carry ten top-level tabs; it now carries
// FOUR, each with its own internal sub-views —
//
//   Editor      the code + the AI desk + pine v6 import, side by side
//   Backtest    results · performance · monte carlo
//   Optimize    input sweep · timeframe matrix · AI loop
//   Library     volscript templates · tradeiq pine v6 · options · dataset
//
// The SplitDivider is the draggable chart/panel split (double-click resets,
// ↑/↓ nudges).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useRef } from 'react';
import {
  Code2, Library, FlaskConical, ChevronsDown, ChevronsUp, TrendingUp, TrendingDown,
  SlidersHorizontal, Gauge, Dices, Repeat, LayoutGrid, BarChart3, Waves,
} from 'lucide-react';
import { useScriptLab, type BottomTab, type BacktestView, type OptimizeView } from '@/stores/scriptlab-store';
import { EditorPanel } from './editor-panel';
import { BacktestPanel } from './backtest-panel';
import { PerformancePanel } from './performance-panel';
import { SimPanel } from './sim-panel';
import { LoopPanel } from './loop-panel';
import { VariantsPanel } from './variants-panel';
import { MatrixPanel } from './matrix-panel';
import { LibraryPanel } from './library-panel';

export const BOTTOM_TABS: { id: BottomTab; label: string; icon: React.ReactNode; hint: string }[] = [
  { id: 'editor', label: 'Editor', icon: <Code2 className="h-3.5 w-3.5" />, hint: 'pinescript-style code · settings · pine v6 import · the AI desk writes and fixes it with you' },
  { id: 'backtest', label: 'Backtest', icon: <FlaskConical className="h-3.5 w-3.5" />, hint: 'equity curve · fills · performance analytics · monte carlo' },
  { id: 'optimize', label: 'Optimize', icon: <SlidersHorizontal className="h-3.5 w-3.5" />, hint: 'input sweep · the strategies × timeframes matrix · the AI backtest loop' },
  { id: 'library', label: 'Library', icon: <Library className="h-3.5 w-3.5" />, hint: 'volscript templates · tradeiq pine v6 ports · the options bridge · the dataset' },
];

const BACKTEST_VIEWS: { id: BacktestView; label: string; icon: React.ReactNode }[] = [
  { id: 'results', label: 'results', icon: <BarChart3 className="h-3 w-3" /> },
  { id: 'performance', label: 'performance', icon: <Gauge className="h-3 w-3" /> },
  { id: 'sim', label: 'monte carlo', icon: <Dices className="h-3 w-3" /> },
];

const OPTIMIZE_VIEWS: { id: OptimizeView; label: string; icon: React.ReactNode }[] = [
  { id: 'sweep', label: 'input sweep', icon: <SlidersHorizontal className="h-3 w-3" /> },
  { id: 'matrix', label: 'timeframe matrix', icon: <LayoutGrid className="h-3 w-3" /> },
  { id: 'loop', label: 'ai loop', icon: <Repeat className="h-3 w-3" /> },
];

/** a compact segmented control — the sub-view switcher inside a tab */
function SubNav<T extends string>({
  views,
  value,
  onChange,
}: {
  views: Array<{ id: T; label: string; icon: React.ReactNode }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-zinc-800/80 bg-zinc-950/60 p-0.5">
      {views.map((v) => (
        <button
          key={v.id}
          onClick={() => onChange(v.id)}
          className={`flex items-center gap-1 rounded px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider transition ${
            value === v.id
              ? 'bg-teal-950/60 text-teal-300 ring-1 ring-teal-500/30'
              : 'text-zinc-500 hover:text-zinc-200'
          }`}
        >
          {v.icon}
          <span>{v.label}</span>
        </button>
      ))}
    </div>
  );
}

/** the unified panel: everything about the running script, below the chart. */
export function ScriptPanel() {
  const {
    bottomTab, setBottomTab,
    backtestView, setBacktestView,
    optimizeView, setOptimizeView,
    bottomCollapsed, toggleBottomCollapsed,
    result, scriptName,
  } = useScriptLab();

  // glance chip for the tab strip when a strategy is applied to the chart
  const strat = result?.ok && result.kind === 'strategy' ? result.backtest : null;

  return (
    <div className={`flex min-h-0 flex-col ${bottomCollapsed ? 'shrink-0' : 'flex-1'}`}>
      {/* tab strip — four tabs, one glance chip, one collapse */}
      <div className="flex min-h-[34px] flex-wrap items-center gap-1 border-y border-zinc-800/70 bg-zinc-950/70 px-2 py-1">
        {BOTTOM_TABS.map((t) => {
          const active = !bottomCollapsed && bottomTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => (bottomCollapsed && bottomTab === t.id ? toggleBottomCollapsed() : setBottomTab(t.id))}
              title={`${t.label} — ${t.hint}`}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[10px] font-medium transition ${
                active
                  ? 'bg-teal-950/50 text-teal-300 ring-1 ring-teal-500/30'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}

        {/* strategy glance — jump straight to the backtest */}
        {strat && (
          <button
            onClick={() => setBottomTab('backtest')}
            className={`ml-1 flex items-center gap-2 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold ring-1 transition ${
              strat.stats.netProfitPct >= 0
                ? 'bg-emerald-950/60 text-emerald-300 ring-emerald-500/30 hover:bg-emerald-900/50'
                : 'bg-rose-950/60 text-rose-300 ring-rose-500/30 hover:bg-rose-900/50'
            }`}
            title={`${strat.stats.trades} trades · win rate ${strat.stats.winRate.toFixed(1)}% · PF ${strat.stats.profitFactor.toFixed(2)} — open the backtest tab`}
          >
            {strat.stats.netProfitPct >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
            {strat.stats.netProfitPct >= 0 ? '+' : ''}{strat.stats.netProfitPct.toFixed(2)}%
            <span className="font-normal text-zinc-500">{strat.stats.trades} trades</span>
          </button>
        )}

        {/* applied script */}
        {!strat && scriptName && (
          <span className="ml-1 hidden max-w-[220px] items-center gap-1.5 truncate font-mono text-[9px] text-zinc-500 md:flex">
            <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-zinc-400">
              applied
            </span>
            <span className="truncate text-zinc-300">{scriptName}</span>
          </span>
        )}

        {/* collapse toggle */}
        <button
          onClick={toggleBottomCollapsed}
          className="ml-auto flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[9px] text-zinc-500 transition hover:text-zinc-200"
          title={bottomCollapsed ? 'Expand the script panel' : 'Collapse the script panel to its tab strip'}
        >
          {bottomCollapsed ? <ChevronsUp className="h-3 w-3" /> : <ChevronsDown className="h-3 w-3" />}
          <span className="hidden sm:inline">{bottomCollapsed ? 'expand' : 'collapse'}</span>
        </button>
      </div>

      {/* tab body */}
      {!bottomCollapsed && (
        <div className="flex min-h-[240px] flex-1 flex-col overflow-hidden">
          {bottomTab === 'editor' && <EditorPanel />}

          {bottomTab === 'backtest' && (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-zinc-800/60 bg-zinc-950/40 px-2.5 py-1">
                <SubNav views={BACKTEST_VIEWS} value={backtestView} onChange={setBacktestView} />
                {backtestView === 'performance' && (
                  <span className="flex items-center gap-1 text-[8px] uppercase tracking-wider text-zinc-600">
                    <Waves className="h-2.5 w-2.5" /> drawdown · distributions · streaks · monthly
                  </span>
                )}
              </div>
              <div className="min-h-0 flex-1">
                {backtestView === 'results' && <BacktestPanel />}
                {backtestView === 'performance' && <PerformancePanel />}
                {backtestView === 'sim' && <SimPanel />}
              </div>
            </>
          )}

          {bottomTab === 'optimize' && (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-zinc-800/60 bg-zinc-950/40 px-2.5 py-1">
                <SubNav views={OPTIMIZE_VIEWS} value={optimizeView} onChange={setOptimizeView} />
                <span className="text-[8px] uppercase tracking-wider text-zinc-600">
                  one set of criteria drives every optimizer
                </span>
              </div>
              <div className="min-h-0 flex-1">
                {optimizeView === 'sweep' && <VariantsPanel />}
                {optimizeView === 'matrix' && <MatrixPanel />}
                {optimizeView === 'loop' && <LoopPanel />}
              </div>
            </>
          )}

          {bottomTab === 'library' && <LibraryPanel />}
        </div>
      )}
    </div>
  );
}

/** the draggable divider between the chart and the script panel. */
export function SplitDivider({ containerRef }: { containerRef: React.RefObject<HTMLDivElement | null> }) {
  const { chartSplitPct, setChartSplitPct, resetChartSplit, bottomCollapsed } = useScriptLab();
  const dragging = useRef(false);
  if (bottomCollapsed) return null;

  return (
    <div
      role="separator"
      aria-label="Resize chart versus script panel"
      aria-orientation="horizontal"
      tabIndex={0}
      className="group relative z-10 h-1.5 shrink-0 cursor-row-resize select-none bg-zinc-900/80 transition-colors hover:bg-teal-700/40"
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragging.current || !containerRef.current) return;
        const r = containerRef.current.getBoundingClientRect();
        if (r.height <= 0) return;
        setChartSplitPct(((e.clientY - r.top) / r.height) * 100);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onDoubleClick={() => resetChartSplit()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') setChartSplitPct(chartSplitPct + 2);
        if (e.key === 'ArrowDown') setChartSplitPct(chartSplitPct - 2);
      }}
      title="Drag to resize · double-click resets · ↑/↓ nudges"
    >
      <span className="absolute left-1/2 top-1/2 h-[3px] w-9 -translate-x-1/2 -translate-y-1/2 rounded bg-zinc-700 group-hover:bg-teal-500" />
    </div>
  );
}
