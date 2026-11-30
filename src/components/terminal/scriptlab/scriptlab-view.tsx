'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — the unified studio. The indicator/strategy applies directly to
// the price chart up top (candles + plots + trade markers), and EVERYTHING
// about that script lives in ONE panel below the chart (the shared ScriptPanel
// the Chart Desk studio also uses):
//
//   • Pine Editor    — the PineScript-style code editor with the AI desk
//                     embedded beside it (AI writes / explains / fixes /
//                     translates any indicator or analysis tool)
//   • Backtest      — equity curve, trade list, fills (a strategy applied to
//                     the chart IS the backtest — no separate module)
//   • Performance   — the deep analytics: drawdown, distributions, streaks,
//                     monthly returns, buy & hold comparison
//   • Options       — the Strategy Lab bridge (EXPERIMENTAL): any of the 131
//                     catalog options strategies compiles into VolScript and
//                     applies to this same chart+panel pipeline
//   • Library       — the 18-category script browser
//   • Dataset       — bar provenance + coverage
//
// Bar replay (EXPERIMENTAL) rides the same pipeline: replay slices the bars
// before the chart AND the script engine, so the applied indicator, its
// backtest and its performance all replay bar-by-bar.
//
// The chart/panel split is a draggable divider (double-click resets); the
// panel collapses to its tab strip. Dataset + draft + layout persist.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useRef } from 'react';
import { Braces, History, Database, Sparkles } from 'lucide-react';
import {
  useScriptLab, SCRIPTLAB_SYMBOLS, SCRIPTLAB_TFS, REPLAY_SPEEDS, rehydrateScriptLab,
} from '@/stores/scriptlab-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScriptChart } from './script-chart';
import { ScriptPanel, SplitDivider } from './script-panel';
import { QuantCopilot } from './quant-copilot';

export function ScriptLabView() {
  const {
    symbol, tf, limit, bars, barsSource, barsLoading, result, running,
    bottomCollapsed, chartSplitPct,
    replayActive, replayIdx, replayPlaying, replaySpeedMs,
    enterReplay, exitReplay, replayStep, replaySeek, replayTogglePlay, replaySetSpeed,
    quantOpen, showQuantDrawings,
  } = useScriptLab();

  const workspaceRef = useRef<HTMLDivElement>(null);

  // first mount: restore persisted studio state, then fetch bars + scripts.
  // unmount: stop the replay tape (the module-level timer survives navigation)
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    rehydrateScriptLab();
    void useScriptLab.getState().fetchUserScripts();
    void useScriptLab.getState().refreshBars();
    return () => useScriptLab.getState().replayPause();
  }, []);

  // dataset changes re-fetch (then auto re-run inside refreshBars)
  const firstDataset = useRef(true);
  useEffect(() => {
    if (firstDataset.current) {
      firstDataset.current = false;
      return;
    }
    void useScriptLab.getState().refreshBars();
  }, [symbol, tf, limit]);

  // ── bar replay: the visible dataset — bars revealed so far only ──────────
  const visibleBars = useMemo(
    () => (replayActive && bars ? bars.slice(0, Math.min(bars.length, replayIdx + 1)) : bars),
    [bars, replayActive, replayIdx],
  );
  const cursorTime = replayActive && bars && bars[replayIdx] ? bars[replayIdx].ts : null;

  // replay keyboard nav (←/→ step, space play/pause) — only when the editor
  // / inputs don't own the keystroke
  useEffect(() => {
    if (!replayActive) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        useScriptLab.getState().replayStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        useScriptLab.getState().replayStep(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        useScriptLab.getState().replayTogglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [replayActive]);

  const sourceBadge =
    barsSource === 'live' ? { label: 'live sweep', cls: 'text-emerald-300 bg-emerald-950/60 ring-emerald-500/30' } : barsSource
      ? { label: 'kline mirror', cls: 'text-teal-300 bg-teal-950/60 ring-teal-500/30' }
      : { label: 'no data', cls: 'text-zinc-400 bg-zinc-900' };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ── toolbar ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-800/70 bg-zinc-950/60 px-3 py-1.5">
        <Braces className="h-3.5 w-3.5 text-teal-400" />
        <span className="text-[11px] font-bold tracking-tight text-zinc-100">
          Vol<span className="text-teal-400">Script</span>
          <span className="ml-1.5 text-[8px] font-semibold uppercase tracking-[0.16em] text-zinc-500">pine-v5-style · on-chart · ai codegen</span>
        </span>

        {/* symbol */}
        <div className="ml-2 flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
          {SCRIPTLAB_SYMBOLS.map((s) => (
            <button
              key={s}
              onClick={() => useScriptLab.getState().setDataset({ symbol: s })}
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] transition ${
                symbol === s ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {/* tf */}
        <Select value={tf} onValueChange={(v) => useScriptLab.getState().setDataset({ tf: v as (typeof SCRIPTLAB_TFS)[number] })}>
          <SelectTrigger className="h-6 w-[70px] border-zinc-800 bg-zinc-950 font-mono text-[10px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SCRIPTLAB_TFS.map((t) => (
              <SelectItem key={t} value={t} className="font-mono text-[10px]">
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* bar window */}
        <Select value={String(limit)} onValueChange={(v) => useScriptLab.getState().setDataset({ limit: Number(v) })}>
          <SelectTrigger className="h-6 w-[64px] border-zinc-800 bg-zinc-950 font-mono text-[10px]" title="Bar window">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[240, 500, 1000].map((l) => (
              <SelectItem key={l} value={String(l)} className="font-mono text-[10px]">
                {l} bars
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* bar replay (EXPERIMENTAL) — the tape control rides the chart */}
        <button
          onClick={() => (replayActive ? exitReplay() : enterReplay())}
          className={`ml-1 flex items-center gap-1 rounded-lg border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider transition ${
            replayActive
              ? 'border-amber-500/40 bg-amber-950/60 text-amber-300'
              : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-amber-500/30 hover:text-amber-300'
          }`}
          title={replayActive ? 'Exit bar replay' : 'Bar replay — hide future bars and step/play the tape; the applied script replays with it (EXPERIMENTAL)'}
        >
          <History className="h-3 w-3" />
          <span className="hidden sm:inline">{replayActive ? `replay ${replayIdx + 1}/${bars?.length ?? 0}` : 'replay'}</span>
        </button>

        {/* Quant copilot (the "Quant 2.0" desk) */}
        <button
          onClick={() => useScriptLab.getState().toggleQuantOpen()}
          className={`ml-auto flex items-center gap-1 rounded-lg border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider transition ${
            quantOpen
              ? 'border-teal-500/50 bg-teal-950/60 text-teal-300'
              : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-teal-600/40 hover:text-teal-300'
          }`}
          title="Quant — the strategy copilot: brief → plan → backtest loop → Monte Carlo"
        >
          <Sparkles className="h-3 w-3" />
          <span className="hidden sm:inline">Quant</span>
        </button>

        {/* provenance */}
        <span className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ring-1 ${sourceBadge.cls}`}>
          <Database className="h-2.5 w-2.5" />
          {sourceBadge.label}
          {bars ? ` · ${bars.length} bars` : ''}
        </span>

        {/* compile health */}
        {result && (
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[8.5px] font-bold ring-1 ${
              result.ok
                ? 'bg-emerald-950/60 text-emerald-300 ring-emerald-500/30'
                : 'bg-rose-950/60 text-rose-300 ring-rose-500/30'
            }`}
            title={result.ok ? `${result.title} — ${result.runtimeMs}ms` : `line ${result.error?.line}: ${result.error?.message}`}
          >
            {result.ok ? `${result.kind} · ${result.runtimeMs}ms` : `line ${result.error?.line ?? '?'} ✕`}
          </span>
        )}
      </div>

      {/* ── workspace: chart on top · the script panel below ────────────── */}
      <div ref={workspaceRef} className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#04060a]">
        {/* chart — the applied indicator/strategy draws right here. In replay
            mode the chart only sees bars revealed so far, and the control bar
            floats over the canvas */}
        <div
          className={`relative min-h-[240px] overflow-hidden ${bottomCollapsed ? 'flex-1' : 'flex-none'}`}
          style={bottomCollapsed ? undefined : { height: `${chartSplitPct}%` }}
        >
          <ScriptChart
            bars={visibleBars}
            result={result}
            showTradeMarkers={showQuantDrawings}
            replay={
              replayActive
                ? {
                    active: true,
                    idx: replayIdx,
                    total: bars?.length ?? 0,
                    playing: replayPlaying,
                    speedMs: replaySpeedMs,
                    onTogglePlay: replayTogglePlay,
                    onStep: replayStep,
                    onSeek: replaySeek,
                    onExit: exitReplay,
                    onSpeed: replaySetSpeed,
                    cursorTime,
                    speeds: REPLAY_SPEEDS,
                  }
                : undefined
            }
          />
          {barsLoading && (
            <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950/90 px-2 py-1 text-[9px] text-zinc-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-teal-400" />
              loading bars…
            </div>
          )}
        </div>

        {/* the draggable divider between the chart and the script panel */}
        <SplitDivider containerRef={workspaceRef} />

        {/* ── the panel: code + backtest + performance, all below the chart ─ */}
        <ScriptPanel />

        {/* the Quant copilot drawer (right side, over the workspace) */}
        <QuantCopilot />

        {/* running pulse */}
        {running && (
          <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950/90 px-2 py-1 text-[9px] text-zinc-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal-400" />
            compiling…
          </div>
        )}
      </div>
    </div>
  );
}
