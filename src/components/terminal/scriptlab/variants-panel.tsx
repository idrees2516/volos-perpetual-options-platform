'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — VariantsPanel. The deterministic optimization tab: pick one or
// two numeric inputs of the APPLIED strategy, give each a value ladder, and
// every combination is backtested on the chart's own bars — split in-sample /
// out-of-sample exactly like the AI Backtest Loop and scored with the same
// walk-forward scorer. The ranked table shows each variant's score, verdict
// (HELD UP OUT OF SAMPLE / CURVE FIT / WEAK / MISSED), in+out profit, PF, DD
// and trades; one click applies any variant (or the best) back to the editor,
// the chart and the backtest tab.
//
// Works on BOTH engines — VolScript templates and the real Pine v6 TradeIQ
// catalog strategies — because the sweep runs through runUnified.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo } from 'react';
import {
  SlidersHorizontal, Play, Square, Loader2, Trophy, Check, X, Zap, TreePine, ArrowRight,
} from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { combosOf, MAX_COMBOS } from '@/lib/scriptlang/variants';
import type { VariantRun } from '@/lib/scriptlang/variants';
import { BUILTIN_PINE_SCRIPTS } from '@/lib/pinewasm/library';
import { switchChartDataset } from '@/components/terminal/chartdesk/chart-push';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

function pct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

/** the quick-pick presets — strategies that TRADE (so the sweep table is
 *  interesting from the first run), each on the dataset it was built for.
 *  ORB headlines: 100+ trades on BTC 1h. */
const QUICK_PICKS: Array<{ name: string; symbol: string; tf: string; why: string }> = [
  { name: 'Opening Range Breakout', symbol: 'BTC', tf: '1h', why: 'trades 100+ times on BTC 1h — the richest sweep table' },
  { name: 'Scalping Combo 1m', symbol: 'BTC', tf: '1m', why: 'the 1m scalper on its native chart' },
  { name: 'Impulse Breakout Bot', symbol: 'BTC', tf: '15m', why: 'the AI-built breakout on its 15m chart' },
  { name: 'Turtle Donchian System', symbol: 'BTC', tf: '4h', why: 'the classic trend system, slow-burn sweep' },
];

const VERDICT_META: Record<VariantRun['verdict'], { label: string; cls: string }> = {
  heldUp: { label: 'held up oos', cls: 'bg-emerald-950/70 text-emerald-300 ring-1 ring-emerald-500/30' },
  curveFit: { label: 'curve fit', cls: 'bg-amber-950/70 text-amber-300 ring-1 ring-amber-500/30' },
  weak: { label: 'weak', cls: 'bg-zinc-800 text-zinc-400 ring-1 ring-zinc-700' },
  missed: { label: 'missed', cls: 'bg-rose-950/60 text-rose-300 ring-1 ring-rose-500/25' },
  noTrades: { label: 'no trades', cls: 'bg-zinc-800 text-zinc-400 ring-1 ring-zinc-700' },
  error: { label: 'error', cls: 'bg-rose-950/60 text-rose-300 ring-1 ring-rose-500/25' },
};

/** one sweep axis editor (label + key select + from/step/to) */
function AxisEditor({
  label,
  axis,
  keys,
  onChange,
  accent,
}: {
  label: string;
  axis: { key: string; from: number; to: number; step: number };
  keys: Array<{ key: string; title: string }>;
  onChange: (patch: Partial<{ key: string; from: number; to: number; step: number }>) => void;
  accent: 'violet' | 'teal';
}) {
  const num =
    'h-6 w-[52px] border-zinc-800 bg-zinc-950 px-1.5 font-mono text-[9.5px] text-zinc-200';
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-zinc-800/80 bg-zinc-950/40 px-2 py-1.5">
      <span className={`w-4 shrink-0 font-mono text-[9px] font-bold ${accent === 'violet' ? 'text-violet-400' : 'text-teal-400'}`}>
        {label}
      </span>
      <Select
        value={axis.key || '__off'}
        onValueChange={(v) => onChange({ key: v === '__off' ? '' : v })}
      >
        <SelectTrigger className="h-6 w-[110px] border-zinc-800 bg-zinc-950 px-1.5 text-[9.5px] text-zinc-200">
          <SelectValue placeholder="off" />
        </SelectTrigger>
        <SelectContent className="border-zinc-800 bg-zinc-950 text-zinc-200">
          <SelectItem value="__off" className="text-[10px]">— off —</SelectItem>
          {keys.map((k) => (
            <SelectItem key={k.key} value={k.key} className="text-[10px]">
              {k.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {axis.key && (
        <>
          {(['from', 'step', 'to'] as const).map((f) => (
            <label key={f} className="flex items-center gap-1">
              <span className="text-[7.5px] font-bold uppercase tracking-wider text-zinc-600">{f}</span>
              <Input
                type="number"
                value={axis[f]}
                onChange={(e) => onChange({ [f]: Number(e.target.value) })}
                className={num}
                aria-label={`${label} ${f}`}
              />
            </label>
          ))}
        </>
      )}
    </div>
  );
}

export function VariantsPanel() {
  const {
    result, scriptName, scriptEngine, bars, variantCfg, setVariantCfg,
    variantRuns, variantRunning, variantProgress, runVariantSweep, abortVariantSweep,
    applyVariant, variantBestId, loopCriteria, setLoopConfig, loopTrainPct,
    loadScript, rerun,
  } = useScriptLab();

  // numeric inputs of the applied strategy — the sweepable settings
  const numericKeys = useMemo(() => {
    if (!result?.ok) return [];
    return result.inputs
      .filter((s) => s.type === 'int' || s.type === 'float')
      .map((s) => ({ key: s.key, title: s.title }));
  }, [result]);

  const combos = useMemo(() => combosOf(variantCfg), [variantCfg]);
  const isStrategy = result?.ok && result.kind === 'strategy' && result.backtest;
  const best = variantRuns.find((r) => r.id === variantBestId) ?? null;

  const crit = (label: string, field: 'minProfitFactor' | 'minWinRatePct' | 'maxDrawdownPct' | 'minTrades', suffix: string) => (
    <label className="flex items-center gap-1" title={`${label} — checked in BOTH windows (shared with the AI loop)`}>
      <span className="text-[7.5px] font-bold uppercase tracking-wider text-zinc-600">{label}</span>
      <Input
        type="number"
        step={field === 'minProfitFactor' ? 0.1 : 1}
        value={loopCriteria[field]}
        onChange={(e) =>
          setLoopConfig({ criteria: { ...loopCriteria, [field]: Number(e.target.value) } })
        }
        className="h-6 w-[46px] border-zinc-800 bg-zinc-950 px-1 font-mono text-[9.5px] text-zinc-200"
        aria-label={label}
      />
      <span className="font-mono text-[8px] text-zinc-600">{suffix}</span>
    </label>
  );

  if (!isStrategy) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2.5 text-zinc-600">
        <SlidersHorizontal className="h-5 w-5 opacity-60" />
        <p className="text-[11px]">variant sweep — optimization settings</p>
        <p className="max-w-[300px] text-center text-[9px] leading-relaxed text-zinc-700">
          open a <span className="text-violet-300">strategy()</span> script — or start from a quick pick below; the sweep
          axes pre-fill from the strategy's own settings, every combination gets backtested in-sample AND
          out-of-sample, and the best applies back to the chart.
        </p>
        {/* quick picks — one click loads the strategy on its best dataset */}
        <div className="mt-1 flex max-w-[560px] flex-wrap items-center justify-center gap-1.5">
          {QUICK_PICKS.map((p) => {
            const hit = BUILTIN_PINE_SCRIPTS.find((s) => s.name === p.name);
            if (!hit) return null;
            return (
              <button
                key={p.name}
                onClick={() => {
                  const { symbol, tf: curTf } = useScriptLab.getState();
                  if (p.symbol !== symbol || p.tf !== curTf) switchChartDataset({ symbol: p.symbol, tf: p.tf });
                  loadScript({ name: hit.name, code: hit.code, category: hit.category, description: hit.description });
                  if (bars) setTimeout(() => rerun({ code: hit.code, inputs: {} }), 0);
                }}
                title={p.why}
                className="group flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/50 px-2.5 py-1 text-[9px] font-medium text-zinc-400 transition hover:border-violet-700/60 hover:bg-violet-950/40 hover:text-violet-200"
              >
                <TreePine className="h-2.5 w-2.5 text-violet-400/80" />
                {p.name}
                <span className="font-mono text-[8px] text-zinc-600 group-hover:text-violet-300/80">{p.symbol} · {p.tf}</span>
                <ArrowRight className="h-2.5 w-2.5 opacity-0 transition group-hover:opacity-100" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden p-2.5">
      {/* header: what is being optimized + shared criteria */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-1.5">
        <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-zinc-200">
          {scriptEngine === 'pine' ? <TreePine className="h-3 w-3 text-violet-400" /> : <SlidersHorizontal className="h-3 w-3 text-teal-400" />}
          {scriptName}
          <span className="rounded bg-zinc-800/80 px-1 py-px text-[7px] font-bold uppercase tracking-wider text-zinc-400">
            {scriptEngine === 'pine' ? 'pine v6' : 'volscript'}
          </span>
        </span>
        <span className="text-[8px] text-zinc-600">{bars?.length ?? 0} bars · in-sample {Math.round(loopTrainPct * 100)}%</span>
        <div className="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {crit('pf ≥', 'minProfitFactor', '')}
          {crit('wr ≥', 'minWinRatePct', '%')}
          {crit('dd ≤', 'maxDrawdownPct', '%')}
          {crit('trades ≥', 'minTrades', '')}
          <label className="flex items-center gap-1.5" title="where the in-sample window ends and out-of-sample begins (shared with the AI loop)">
            <span className="text-[7.5px] font-bold uppercase tracking-wider text-zinc-600">split</span>
            <input
              type="range"
              min={50}
              max={80}
              value={Math.round(loopTrainPct * 100)}
              onChange={(e) => setLoopConfig({ trainPct: Number(e.target.value) / 100 })}
              className="h-1 w-[70px] accent-violet-500"
              aria-label="in-sample share"
            />
            <span className="font-mono text-[8px] text-zinc-500">{Math.round(loopTrainPct * 100)}/{100 - Math.round(loopTrainPct * 100)}</span>
          </label>
        </div>
      </div>

      {/* the sweep axes + run controls */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <AxisEditor
          label="A"
          axis={variantCfg.a}
          keys={numericKeys}
          onChange={(patch) => setVariantCfg({ a: patch })}
          accent="violet"
        />
        <AxisEditor
          label="B"
          axis={variantCfg.b}
          keys={numericKeys}
          onChange={(patch) => setVariantCfg({ b: patch })}
          accent="teal"
        />
        <span className="font-mono text-[9px] text-zinc-500">
          {combos.length}
          {combos.length > MAX_COMBOS ? `+ (capped at ${MAX_COMBOS})` : ''} combos
        </span>
        {variantRunning ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-6 gap-1 border-rose-900/60 bg-rose-950/40 px-2 text-[9px] text-rose-300 hover:bg-rose-950/70"
              onClick={abortVariantSweep}
            >
              <Square className="h-2.5 w-2.5" /> stop
            </Button>
            <span className="flex items-center gap-1.5 font-mono text-[9px] text-violet-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              {variantProgress ? `${variantProgress.done}/${variantProgress.total}` : ''}
            </span>
          </>
        ) : (
          <Button
            size="sm"
            className="h-6 gap-1 bg-violet-600/90 px-2.5 text-[9px] font-semibold text-zinc-950 hover:bg-violet-500"
            disabled={!combos.length || !bars || bars.length < 60}
            onClick={() => void runVariantSweep()}
            title="Backtest every input combination in-sample + out-of-sample"
          >
            <Play className="h-2.5 w-2.5" /> run sweep
          </Button>
        )}
        {variantProgress && (
          <div className="h-1 min-w-[80px] flex-1 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-violet-500 transition-all"
              style={{ width: `${variantProgress.total ? (variantProgress.done / variantProgress.total) * 100 : 0}%` }}
            />
          </div>
        )}
        {best?.ok && !variantRunning && (
          <Button
            size="sm"
            className="h-6 gap-1 bg-emerald-600/90 px-2.5 text-[9px] font-semibold text-zinc-950 hover:bg-emerald-500"
            onClick={() => applyVariant(best.id)}
            title="Apply the best variant (held-up first, then score) to the editor, chart and backtest"
          >
            <Trophy className="h-2.5 w-2.5" /> apply best ({best.id})
          </Button>
        )}
      </div>

      {/* results table */}
      <ScrollArea className="min-h-0 flex-1 rounded-md border border-zinc-800/80">
        {variantRuns.length === 0 ? (
          <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 text-zinc-600">
            <Zap className="h-4 w-4 opacity-50" />
            <p className="text-[10px]">no sweep yet — set the ladders above and run</p>
            <p className="text-[8.5px] text-zinc-700">
              each combo runs on the chart's own {bars?.length ?? 0} bars · ranked: held-up first, then score
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left font-mono text-[9px]">
            <thead className="sticky top-0 bg-zinc-950/95 text-[7.5px] uppercase tracking-wider text-zinc-600">
              <tr>
                <th className="px-2 py-1.5">variant</th>
                <th className="px-2 py-1.5">score</th>
                <th className="px-2 py-1.5">verdict</th>
                <th className="px-2 py-1.5 text-right">in net</th>
                <th className="px-2 py-1.5 text-right">out net</th>
                <th className="px-2 py-1.5 text-right">in/out pf</th>
                <th className="px-2 py-1.5 text-right">out dd</th>
                <th className="px-2 py-1.5 text-right">trades</th>
                <th className="px-2 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {variantRuns.map((r) => {
                const meta = VERDICT_META[r.verdict];
                const isBest = r.id === variantBestId;
                return (
                  <tr
                    key={r.id}
                    className={`border-t border-zinc-800/60 hover:bg-zinc-900/40 ${isBest ? 'bg-emerald-950/20' : ''}`}
                  >
                    <td className="px-2 py-1 font-semibold text-zinc-200">{r.id}</td>
                    <td className="px-2 py-1">
                      {r.ok ? (
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block h-1.5 w-[46px] overflow-hidden rounded-full bg-zinc-800">
                            <span
                              className={`block h-full ${r.score >= 75 ? 'bg-emerald-500' : r.score >= 40 ? 'bg-amber-500' : 'bg-zinc-600'}`}
                              style={{ width: `${Math.max(3, Math.min(100, r.score))}%` }}
                            />
                          </span>
                          <span className="text-zinc-300">{r.score.toFixed(0)}</span>
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-2 py-1">
                      <span className={`rounded px-1 py-px text-[7.5px] font-bold uppercase ${meta.cls}`}>
                        {r.ok && r.heldUp ? <Check className="mr-0.5 inline h-2 w-2" /> : r.ok ? <X className="mr-0.5 inline h-2 w-2" /> : null}
                        {meta.label}
                      </span>
                    </td>
                    <td className={`px-2 py-1 text-right ${(r.inStats?.netProfitPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {r.inStats ? pct(r.inStats.netProfitPct) : '—'}
                    </td>
                    <td className={`px-2 py-1 text-right ${(r.outStats?.netProfitPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {r.outStats ? pct(r.outStats.netProfitPct) : '—'}
                    </td>
                    <td className="px-2 py-1 text-right text-zinc-400">
                      {r.inStats ? r.inStats.profitFactor.toFixed(2) : '—'}/{r.outStats ? r.outStats.profitFactor.toFixed(2) : '—'}
                    </td>
                    <td className="px-2 py-1 text-right text-rose-400/80">
                      {r.outStats ? `-${r.outStats.maxDrawdownPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-2 py-1 text-right text-zinc-500">
                      {r.inStats ? `${r.inStats.trades}/${r.outStats?.trades ?? 0}` : r.full ? r.full.trades : '—'}
                    </td>
                    <td className="px-2 py-1 text-right">
                      {r.ok && (
                        <Button
                          size="sm"
                          className={`h-5 gap-1 px-1.5 text-[8px] font-semibold text-zinc-950 ${
                            isBest ? 'bg-emerald-600/90 hover:bg-emerald-500' : 'bg-zinc-200/90 hover:bg-zinc-100'
                          }`}
                          onClick={() => applyVariant(r.id)}
                          title="Apply these input values to the editor + chart and open the backtest"
                        >
                          apply
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
