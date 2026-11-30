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
// Everything below is driven by the scriptlab store, so the same panel works
// identically in both places: Pine Editor · Backtest · Performance · Options ·
// Library · Dataset. The SplitDivider is the draggable chart/panel split
// (double-click resets, ↑/↓ nudges).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useRef } from 'react';
import {
  Code2, Library, FlaskConical, Sparkles, Database, Gauge, BrainCircuit,
  ChevronsDown, ChevronsUp, TrendingUp, TrendingDown, Repeat, Dices, SlidersHorizontal,
} from 'lucide-react';
import { useScriptLab, type BottomTab } from '@/stores/scriptlab-store';
import { EditorPanel } from './editor-panel';
import { BacktestPanel } from './backtest-panel';
import { PerformancePanel } from './performance-panel';
import { SimPanel } from './sim-panel';
import { LoopPanel } from './loop-panel';
import { SettingsLabPanel } from './settings-lab-panel';
import { OptionsPanel } from './options-panel';
import { LibraryPanel } from './library-panel';
import { DataPanel } from './data-panel';
import { AiPanel } from './ai-panel';

export const BOTTOM_TABS: { id: BottomTab; label: string; icon: React.ReactNode; hint: string }[] = [
  { id: 'editor', label: 'Pine Editor', icon: <Code2 className="h-3.5 w-3.5" />, hint: 'pinescript-style code · settings · the AI desk writes it with you' },
  { id: 'backtest', label: 'Backtest', icon: <FlaskConical className="h-3.5 w-3.5" />, hint: 'equity curve · fills · trade list' },
  { id: 'performance', label: 'Performance', icon: <Gauge className="h-3.5 w-3.5" />, hint: 'drawdown · distributions · streaks · monthly returns' },
  { id: 'simulation', label: 'Simulation', icon: <Dices className="h-3.5 w-3.5" />, hint: 'Monte Carlo over the trade list — resample/shuffle, equity fan chart, P95-P99 drawdown, risk of ruin, streaks & recovery' },
  { id: 'loop', label: 'AI Loop', icon: <Repeat className="h-3.5 w-3.5" />, hint: 'the backtest loop — the desk autonomously improves the applied strategy, every attempt scored in-sample AND out-of-sample, curve fits flagged' },
  { id: 'settings', label: 'Settings Lab', icon: <SlidersHorizontal className="h-3.5 w-3.5" />, hint: 'same strategy · different settings — sweep up to 3 inputs over ladders, every combination scored in/out-of-sample, defaults as the baseline' },
  { id: 'options', label: 'Options', icon: <Sparkles className="h-3.5 w-3.5" />, hint: 'EXPERIMENTAL · the Strategy Lab bridge — 131 options strategies compile into VolScript and apply to this chart' },
  { id: 'ai', label: 'AI Desk', icon: <BrainCircuit className="h-3.5 w-3.5" />, hint: 'the strategy copilot — compose strategies in plain English · translate Pine (verified) · issues in the script resolved by AI' },
  { id: 'library', label: 'Library', icon: <Library className="h-3.5 w-3.5" />, hint: '18 categories · templates + saved scripts' },
  { id: 'data', label: 'Dataset', icon: <Database className="h-3.5 w-3.5" />, hint: 'bars provenance · coverage · refresh' },
];

/** the unified panel: everything about the running script, below the chart. */
export function ScriptPanel() {
  const {
    bottomTab, setBottomTab, bottomCollapsed, toggleBottomCollapsed,
    result, scriptName,
  } = useScriptLab();

  // glance chip for the tab strip when a strategy is applied to the chart
  const strat = result?.ok && result.kind === 'strategy' ? result.backtest : null;

  return (
    <div className={`flex min-h-0 flex-col ${bottomCollapsed ? 'shrink-0' : 'flex-1'}`}>
      {/* tab strip */}
      <div className="flex min-h-[34px] flex-wrap items-center gap-1 border-y border-zinc-800/70 bg-zinc-950/70 px-2 py-1">
        {BOTTOM_TABS.map((t) => {
          const active = !bottomCollapsed && bottomTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => (bottomCollapsed && bottomTab === t.id ? toggleBottomCollapsed() : setBottomTab(t.id))}
              title={`${t.label} — ${t.hint}`}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium transition ${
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
        <div className="min-h-[240px] flex-1 overflow-hidden">
          {bottomTab === 'editor' && <EditorPanel />}
          {bottomTab === 'backtest' && <BacktestPanel />}
          {bottomTab === 'performance' && <PerformancePanel />}
          {bottomTab === 'simulation' && <SimPanel />}
          {bottomTab === 'loop' && <LoopPanel />}
          {bottomTab === 'settings' && <SettingsLabPanel />}
          {bottomTab === 'options' && <OptionsPanel />}
          {bottomTab === 'ai' && <AiPanel />}
          {bottomTab === 'library' && <LibraryPanel />}
          {bottomTab === 'data' && <DataPanel />}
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
