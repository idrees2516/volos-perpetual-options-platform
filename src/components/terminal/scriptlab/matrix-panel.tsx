'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — MatrixPanel (the Optimize tab's "timeframe matrix" view).
// The professional backtester: pick any strategies × symbols × timeframes and
// every combination runs on its own real bars through the same unified engine
// as the chart — PineWASM for pine v6, the in-page interpreter for VolScript —
// split in/out-of-sample and scored by the shared walk-forward scorer, with
// the full professional metric set (net, PF, WR, DD, Sharpe, Sortino, Calmar,
// CAGR, payoff, streaks).
//
// The table grows live while the matrix runs (ranked: held-up first), any row
// applies its script + dataset back to the studio in one click.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import {
  LayoutGrid, Play, Square, Loader2, Check, X, Zap, TreePine, Braces, ArrowRight, Trophy,
} from 'lucide-react';
import { useScriptLab, SCRIPTLAB_SYMBOLS, SCRIPTLAB_TFS, resolveMatrixScripts, DEFAULT_MATRIX_CFG } from '@/stores/scriptlab-store';
import { matrixSummary, MAX_MATRIX_RUNS } from '@/lib/scriptlang/matrix';
import type { MatrixRow } from '@/lib/scriptlang/matrix';
import { BUILTIN_PINE_SCRIPTS } from '@/lib/pinewasm/library';
import { BUILTIN_SCRIPTS } from '@/lib/scriptlang/library';
import { switchChartDataset } from '@/components/terminal/chartdesk/chart-push';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';

function pct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

/** net-% heat tint for a table cell */
function heat(v: number): string {
  if (!Number.isFinite(v) || v === 0) return 'text-zinc-400';
  const a = Math.min(1, Math.abs(v) / 8) * 0.55 + 0.45;
  return v > 0 ? `text-emerald-400` : 'text-rose-400';
}

export function MatrixPanel() {
  const {
    matrixCfg, setMatrixCfg, matrixRows, matrixRunning, matrixProgress,
    runMatrix, abortMatrix, userScripts, loadScript, rerun, bars,
    loopTrainPct, loopCriteria,
  } = useScriptLab();
  const [showPicker, setShowPicker] = useState(false);

  // the selectable strategy catalog — every strategy on both engines + saved
  const strategies = useMemo(() => {
    const pine = BUILTIN_PINE_SCRIPTS.filter((s) => s.kind === 'strategy').map((s) => ({
      name: s.name,
      engine: 'pine' as const,
      preferredTf: s.preferredTf,
      category: s.category,
    }));
    const vol = BUILTIN_SCRIPTS.filter((s) => s.kind === 'strategy').map((s) => ({
      name: s.name,
      engine: 'volscript' as const,
      preferredTf: undefined,
      category: s.category,
    }));
    const saved = userScripts
      .filter((s) => s.kind === 'strategy' || s.kind === 'pine-strategy')
      .map((s) => ({ name: s.name, engine: (s.kind === 'pine-strategy' ? 'pine' : 'volscript') as 'pine' | 'volscript', preferredTf: undefined, category: s.category }));
    return [...pine, ...vol, ...saved];
  }, [userScripts]);

  const resolved = useMemo(
    () => resolveMatrixScripts(matrixCfg.scriptNames, userScripts),
    [matrixCfg.scriptNames, userScripts],
  );
  const total = Math.min(resolved.length * matrixCfg.symbols.length * matrixCfg.tfs.length, MAX_MATRIX_RUNS);
  const summary = useMemo(() => matrixSummary(matrixRows), [matrixRows]);
  const best = summary.best;

  /** apply a matrix row's script + dataset to the studio (editor → chart → backtest) */
  const applyRow = (r: MatrixRow) => {
    const hit = resolved.find((s) => s.name === r.script);
    if (!hit) return;
    const { symbol, tf } = useScriptLab.getState();
    if (r.symbol !== symbol || r.tf !== tf) switchChartDataset({ symbol: r.symbol, tf: r.tf });
    loadScript({ name: hit.name, code: hit.code, category: 'trend', description: `matrix pick — ${r.symbol} ${r.tf}` });
    if (bars) setTimeout(() => rerun({ code: hit.code, inputs: {} }), 0);
  };

  const toggle = (arr: string[], v: string): string[] =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden p-2.5">
      {/* header: the matrix config */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-1.5">
        <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-zinc-200">
          <LayoutGrid className="h-3 w-3 text-violet-400" />
          {resolved.length} strategies × {matrixCfg.symbols.length} symbols × {matrixCfg.tfs.length} timeframes
        </span>
        <span className="font-mono text-[9px] text-zinc-500">
          = {total} runs · in-sample {Math.round(loopTrainPct * 100)}% · pf ≥ {loopCriteria.minProfitFactor} · wr ≥ {loopCriteria.minWinRatePct}% · dd ≤ {loopCriteria.maxDrawdownPct}%
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-6 border-zinc-800 bg-zinc-950 px-2 text-[9px]"
            onClick={() => setShowPicker((s) => !s)}
            title="Pick the strategies, symbols and timeframes of the matrix"
          >
            pick
          </Button>
          {matrixRunning ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="h-6 gap-1 border-rose-900/60 bg-rose-950/40 px-2 text-[9px] text-rose-300 hover:bg-rose-950/70"
                onClick={abortMatrix}
              >
                <Square className="h-2.5 w-2.5" /> stop
              </Button>
              <span className="flex items-center gap-1.5 font-mono text-[9px] text-violet-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                {matrixProgress ? `${matrixProgress.done}/${matrixProgress.total}` : ''}
              </span>
            </>
          ) : (
            <Button
              size="sm"
              className="h-6 gap-1 bg-violet-600/90 px-2.5 text-[9px] font-semibold text-zinc-950 hover:bg-violet-500"
              disabled={!resolved.length || !matrixCfg.symbols.length || !matrixCfg.tfs.length}
              onClick={() => void runMatrix()}
              title="Backtest every strategy × symbol × timeframe combination, in-sample + out-of-sample"
            >
              <Play className="h-2.5 w-2.5" /> run matrix
            </Button>
          )}
          {best?.ok && !matrixRunning && matrixRows.length > 0 && (
            <Button
              size="sm"
              className="h-6 gap-1 bg-emerald-600/90 px-2.5 text-[9px] font-semibold text-zinc-950 hover:bg-emerald-500"
              onClick={() => applyRow(best)}
              title={`Apply the best row — ${best.script} on ${best.symbol} ${best.tf} (out ${pct(best.outNetPct)})`}
            >
              <Trophy className="h-2.5 w-2.5" /> best: {best.script} · {best.symbol} {best.tf}
            </Button>
          )}
        </div>
        {matrixProgress && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-violet-500 transition-all"
              style={{ width: `${matrixProgress.total ? (matrixProgress.done / matrixProgress.total) * 100 : 0}%` }}
            />
          </div>
        )}
      </div>

      {/* the picker — strategies / symbols / timeframes */}
      {showPicker && (
        <div className="flex shrink-0 flex-col gap-2 rounded-md border border-zinc-800/80 bg-zinc-950/60 p-2.5">
          {/* symbols */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-[7.5px] font-bold uppercase tracking-wider text-zinc-600">symbols</span>
            {SCRIPTLAB_SYMBOLS.map((s) => (
              <button
                key={s}
                onClick={() => setMatrixCfg({ symbols: toggle(matrixCfg.symbols, s) })}
                className={`rounded-md px-2 py-1 font-mono text-[9px] transition ${
                  matrixCfg.symbols.includes(s)
                    ? 'bg-teal-950/70 text-teal-300 ring-1 ring-teal-500/40'
                    : 'bg-zinc-900/60 text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          {/* timeframes */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-[7.5px] font-bold uppercase tracking-wider text-zinc-600">timeframes</span>
            {SCRIPTLAB_TFS.map((t) => (
              <button
                key={t}
                onClick={() => setMatrixCfg({ tfs: toggle(matrixCfg.tfs, t) })}
                className={`rounded-md px-2 py-1 font-mono text-[9px] transition ${
                  matrixCfg.tfs.includes(t)
                    ? 'bg-violet-950/70 text-violet-300 ring-1 ring-violet-500/40'
                    : 'bg-zinc-900/60 text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          {/* strategies */}
          <div className="flex max-h-[168px] flex-wrap gap-1 overflow-y-auto rounded border border-zinc-800/60 p-1.5">
            {strategies.map((s) => (
              <button
                key={`${s.engine}:${s.name}`}
                onClick={() => setMatrixCfg({ scriptNames: toggle(matrixCfg.scriptNames, s.name) })}
                title={s.preferredTf ? `built for ${s.preferredTf}` : s.category}
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] transition ${
                  matrixCfg.scriptNames.includes(s.name)
                    ? 'bg-emerald-950/60 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'bg-zinc-900/60 text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {s.engine === 'pine' ? <TreePine className="h-2.5 w-2.5 text-violet-400/80" /> : <Braces className="h-2.5 w-2.5 text-teal-400/80" />}
                {s.name}
                {s.preferredTf && <span className="font-mono text-[7px] text-amber-400/80">{s.preferredTf}</span>}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMatrixCfg({ scriptNames: [...DEFAULT_MATRIX_CFG.scriptNames] })}
              className="text-[8px] uppercase tracking-wider text-zinc-500 hover:text-zinc-300"
            >
              reset to starter set
            </button>
            <span className="ml-auto font-mono text-[8px] text-zinc-600">{matrixCfg.scriptNames.length} selected · cap {MAX_MATRIX_RUNS} runs</span>
          </div>
        </div>
      )}

      {/* summary strip after a run */}
      {matrixRows.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-zinc-800/60 bg-zinc-950/40 px-2.5 py-1 font-mono text-[9px] text-zinc-500">
          <span>{summary.runs} runs</span>
          <span>{summary.ok} clean</span>
          <span>{summary.trading} trading</span>
          <span className="text-emerald-400">{summary.positive} net-positive</span>
          <span className="text-teal-300">{summary.heldUp} held up oos</span>
          {best?.ok && (
            <span className="text-zinc-300">
              best oos: {best.script} · {best.symbol} {best.tf} · {pct(best.outNetPct)} (pf {best.profitFactor.toFixed(2)}, {best.trades} trades)
            </span>
          )}
        </div>
      )}

      {/* results table */}
      <ScrollArea className="min-h-0 flex-1 rounded-md border border-zinc-800/80">
        {matrixRows.length === 0 ? (
          <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 text-zinc-600">
            <Zap className="h-4 w-4 opacity-50" />
            <p className="text-[10px]">no matrix yet — pick your strategies, symbols and timeframes, then run</p>
            <p className="text-[8.5px] text-zinc-700">
              every combination backtests on its own real bars · professional metrics · ranked: held-up first
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left font-mono text-[9px]">
            <thead className="sticky top-0 bg-zinc-950/95 text-[7.5px] uppercase tracking-wider text-zinc-600">
              <tr>
                <th className="px-2 py-1.5">strategy</th>
                <th className="px-2 py-1.5">sym · tf</th>
                <th className="px-2 py-1.5 text-right">trades</th>
                <th className="px-2 py-1.5 text-right">net</th>
                <th className="px-2 py-1.5 text-right">in / out</th>
                <th className="px-2 py-1.5 text-right">pf</th>
                <th className="px-2 py-1.5 text-right">wr</th>
                <th className="px-2 py-1.5 text-right">dd</th>
                <th className="px-2 py-1.5 text-right">sharpe</th>
                <th className="px-2 py-1.5 text-right">sortino</th>
                <th className="px-2 py-1.5 text-right">calmar</th>
                <th className="px-2 py-1.5 text-right">cagr</th>
                <th className="px-2 py-1.5 text-right">payoff</th>
                <th className="px-2 py-1.5">oos</th>
                <th className="px-2 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {matrixRows.map((r, i) => (
                <tr
                  key={`${r.script}:${r.symbol}:${r.tf}:${i}`}
                  className={`border-t border-zinc-800/60 hover:bg-zinc-900/40 ${best && r.script === best.script && r.symbol === best.symbol && r.tf === best.tf ? 'bg-emerald-950/20' : ''}`}
                >
                  <td className="max-w-[170px] truncate px-2 py-1 font-semibold text-zinc-200" title={`${r.script} (${r.engine})`}>
                    {r.engine === 'pine' ? <TreePine className="mr-1 inline h-2.5 w-2.5 text-violet-400/80" /> : <Braces className="mr-1 inline h-2.5 w-2.5 text-teal-400/70" />}
                    {r.script}
                  </td>
                  <td className="px-2 py-1 text-zinc-400">{r.symbol} · {r.tf}</td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? r.trades : '—'}</td>
                  <td className={`px-2 py-1 text-right font-semibold ${heat(r.netPct)}`}>
                    {r.ok ? pct(r.netPct) : <span className="font-normal text-zinc-600" title={r.error}>{r.error ? 'error' : '—'}</span>}
                  </td>
                  <td className="px-2 py-1 text-right text-zinc-500">
                    {r.ok ? `${pct(r.inNetPct)} / ${pct(r.outNetPct)}` : '—'}
                  </td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? r.profitFactor.toFixed(2) : '—'}</td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? `${r.winRate.toFixed(0)}%` : '—'}</td>
                  <td className="px-2 py-1 text-right text-rose-400/80">{r.ok ? `-${r.maxDDPct.toFixed(1)}%` : '—'}</td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? r.sharpe.toFixed(2) : '—'}</td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? r.sortino.toFixed(2) : '—'}</td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? r.calmar.toFixed(2) : '—'}</td>
                  <td className={`px-2 py-1 text-right ${heat(r.cagrPct)}`}>{r.ok ? pct(r.cagrPct) : '—'}</td>
                  <td className="px-2 py-1 text-right text-zinc-400">{r.ok ? r.payoff.toFixed(2) : '—'}</td>
                  <td className="px-2 py-1">
                    {r.ok ? (
                      <span
                        className={`inline-flex items-center rounded px-1 py-px text-[7.5px] font-bold uppercase ${
                          r.heldUp ? 'bg-emerald-950/70 text-emerald-300 ring-1 ring-emerald-500/30' : 'bg-zinc-800 text-zinc-500 ring-1 ring-zinc-700'
                        }`}
                      >
                        {r.heldUp ? <Check className="mr-0.5 inline h-2 w-2" /> : <X className="mr-0.5 inline h-2 w-2" />}
                        {r.heldUp ? 'held up' : `score ${r.score.toFixed(0)}`}
                      </span>
                    ) : (
                      <span className="text-zinc-700">—</span>
                    )}
                  </td>
                  <td className="px-2 py-1 text-right">
                    {r.ok && (
                      <Button
                        size="sm"
                        className="h-5 gap-1 px-1.5 text-[8px] font-semibold text-zinc-950 bg-zinc-200/90 hover:bg-zinc-100"
                        onClick={() => applyRow(r)}
                        title={`Load ${r.script} on ${r.symbol} ${r.tf} — editor, chart and backtest`}
                      >
                        apply <ArrowRight className="h-2 w-2" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
