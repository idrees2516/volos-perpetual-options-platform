'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Pine Lab — real Pine Script v6 in the terminal. The PineWASM engine (Rust
// compiler + CSIL VM compiled to WASM) runs in the browser; the script's
// plots draw on the chart above and everything about the script lives in the
// panel below (editor / backtest / performance / TradeIQ library / dataset).
//
// The chart/panel split is a draggable divider (double-click resets) and the
// panel collapses to its tab strip, mirroring the VolScript studio.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef } from 'react';
import { TreePine, Database, History } from 'lucide-react';
import { usePineLab, PINE_SYMBOLS, PINE_TFS, rehydratePineLab, type PineTf } from '@/stores/pine-store';
import { pineEngineVersion } from '@/lib/pinewasm';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScriptChart } from '@/components/terminal/scriptlab/script-chart';
import { PinePanel, PineSplitDivider } from './pine-panel';

export function PineLabView() {
  const {
    symbol, tf, limit, bars, barsSource, barsLoading, barsError, result, running,
    bottomCollapsed, chartSplitPct,
  } = usePineLab();

  const workspaceRef = useRef<HTMLDivElement>(null);

  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    rehydratePineLab();
    void usePineLab.getState().fetchUserScripts();
    void usePineLab.getState().refreshBars();
    void pineEngineVersion().then((v) => {
      if (v) usePineLab.setState({ engineVersion: v });
    });
  }, []);

  const firstDataset = useRef(true);
  useEffect(() => {
    if (firstDataset.current) {
      firstDataset.current = false;
      return;
    }
    void usePineLab.getState().refreshBars();
  }, [symbol, tf, limit]);

  // re-run when the draft code changes (store debounces the engine call)
  useEffect(() => {
    const unsub = usePineLab.subscribe((s, prev) => {
      if (s.scriptCode !== prev.scriptCode) usePineLab.getState().rerun();
    });
    return unsub;
  }, []);

  const sourceBadge =
    barsSource === 'live'
      ? { label: 'live sweep', cls: 'text-emerald-300 bg-emerald-950/60 ring-emerald-500/30' }
      : barsSource
        ? { label: 'kline mirror', cls: 'text-teal-300 bg-teal-950/60 ring-teal-500/30' }
        : { label: 'no data', cls: 'text-zinc-400 bg-zinc-900' };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ── toolbar ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-800/70 bg-zinc-950/60 px-3 py-1.5">
        <TreePine className="h-3.5 w-3.5 text-teal-400" />
        <span className="text-[11px] font-bold tracking-tight text-zinc-100">
          Pine<span className="text-teal-400">Lab</span>
          <span className="ml-1.5 text-[8px] font-semibold uppercase tracking-[0.16em] text-zinc-500">pine script v6 · pinewasm · in-browser</span>
        </span>

        {/* symbol */}
        <div className="ml-2 flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
          {PINE_SYMBOLS.map((s) => (
            <button
              key={s}
              onClick={() => usePineLab.getState().setDataset({ symbol: s })}
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] transition ${
                symbol === s ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {/* tf */}
        <Select value={tf} onValueChange={(v) => usePineLab.getState().setDataset({ tf: v as PineTf })}>
          <SelectTrigger className="h-6 w-[70px] border-zinc-800 bg-zinc-950 font-mono text-[10px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PINE_TFS.map((t) => (
              <SelectItem key={t} value={t} className="font-mono text-[10px]">
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* bar window */}
        <Select value={String(limit)} onValueChange={(v) => usePineLab.getState().setDataset({ limit: Number(v) })}>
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

        {/* provenance */}
        <span className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ring-1 ${sourceBadge.cls}`}>
          <Database className="h-2.5 w-2.5" />
          {sourceBadge.label}
          {bars ? ` · ${bars.length} bars` : ''}
        </span>

        {/* engine + compile health */}
        <span className="rounded-full bg-indigo-950/60 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-indigo-300 ring-1 ring-indigo-500/30" title="PineWASM engine version">
          pinewasm {usePineLab.getState().engineVersion ?? '…'}
        </span>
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
        {barsError && (
          <span className="rounded-full bg-rose-950/60 px-1.5 py-0.5 font-mono text-[8.5px] text-rose-300 ring-1 ring-rose-500/30">
            {barsError.slice(0, 50)}
          </span>
        )}
      </div>

      {/* ── workspace: chart on top · the pine panel below ──────────────── */}
      <div ref={workspaceRef} className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#04060a]">
        <div
          className={`relative min-h-[240px] overflow-hidden ${bottomCollapsed ? 'flex-1' : 'flex-none'}`}
          style={bottomCollapsed ? undefined : { height: `${chartSplitPct}%` }}
        >
          <ScriptChart bars={bars} result={result} />
          {barsLoading && (
            <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950/90 px-2 py-1 text-[9px] text-zinc-400">
              <History className="h-2.5 w-2.5 animate-pulse text-teal-400" />
              loading bars…
            </div>
          )}
        </div>

        <PineSplitDivider containerRef={workspaceRef} />

        <PinePanel />

        {running && (
          <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950/90 px-2 py-1 text-[9px] text-zinc-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal-400" />
            compiling pine…
          </div>
        )}
      </div>
    </div>
  );
}
