'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Settings Lab — same strategy, different settings. The applied Pine strategy
// keeps its logic; you sweep up to three of its numeric inputs over value
// ladders. EVERY combination is backtested on the studio's dataset, split
// 70/30 in/out-of-sample and scored by the same walk-forward judge the AI
// Backtest Loop uses. The ranked table answers the only question that
// matters: which settings HELD UP out of sample — and the default-settings
// baseline sits on top so the improvement (or lack of it) is impossible to
// miss. Apply lands the chosen settings straight onto the chart + editor.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo } from 'react';
import { FlaskConical, Loader2, Play, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useScriptLab, type SweepRunRow } from '@/stores/scriptlab-store';
import { isPineScript } from '@/lib/pinewasm/detect';
import { combosOf } from '@/lib/pinewasm/sweep-core';
import type { SweepAxis } from '@/lib/pinewasm/sweep-core';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const VERDICT_STYLE: Record<SweepRunRow['verdict'], { label: string; cls: string }> = {
  heldUp: { label: 'held up', cls: 'bg-emerald-950/70 text-emerald-300 ring-emerald-500/40' },
  curveFit: { label: 'curve fit', cls: 'bg-amber-950/70 text-amber-300 ring-amber-500/40' },
  weak: { label: 'weak', cls: 'bg-rose-950/70 text-rose-300 ring-rose-500/40' },
  missed: { label: 'missed', cls: 'bg-zinc-900 text-zinc-400 ring-zinc-700' },
  noTrades: { label: 'no trades', cls: 'bg-zinc-900 text-zinc-400 ring-zinc-700' },
  error: { label: 'error', cls: 'bg-rose-950/70 text-rose-300 ring-rose-500/40' },
};

function VerdictChip({ v }: { v: SweepRunRow['verdict'] }) {
  const s = VERDICT_STYLE[v];
  return <span className={`rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ring-1 ${s.cls}`}>{s.label}</span>;
}

const pct = (v: number | undefined | null) =>
  v == null || !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;

export function SettingsLabPanel() {
  const {
    scriptCode, scriptName, result, engine,
    symbol, tf, bars,
    sweepAxes, sweepRunning, sweepError, sweepResult, sweepCode,
    setSweepAxis, autoSweepAxes, runSweep, applySweepInputs, setBottomTab,
  } = useScriptLab();

  const isPine = isPineScript(scriptCode);

  // prefill suggested ladders when a fresh strategy lands (never clobbers edits)
  useEffect(() => {
    autoSweepAxes();
  }, [autoSweepAxes, result]);

  const numericInputs = useMemo(
    () => (result?.ok ? result.inputs.filter((i) => i.type === 'int' || i.type === 'float') : []),
    [result],
  );

  const comboCount = useMemo(() => combosOf({ axes: sweepAxes }).length, [sweepAxes]);
  const staleResult = sweepResult != null && sweepCode != null && sweepCode !== scriptCode;

  const titleOf = (key: string) => numericInputs.find((i) => i.key === key)?.title ?? key;

  const updateAxis = (idx: number, patch: Partial<SweepAxis>) => {
    const cur = sweepAxes[idx];
    if (!cur) return;
    setSweepAxis(idx, { ...cur, ...patch });
  };

  // ── not a pine strategy: honest hint, no dead controls ─────────────────────
  if (!isPine) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-zinc-800 bg-zinc-950/70 p-5 text-center">
          <SlidersHorizontal className="mx-auto h-5 w-5 text-teal-400" />
          <h3 className="mt-2 text-[13px] font-semibold text-zinc-100">The Settings Lab sweeps Pine strategies</h3>
          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
            The applied script <span className="font-mono text-zinc-300">{scriptName || 'untitled'}</span> runs on the
            VolScript engine (pine-v5-style). Load a real Pine v3-v6 strategy — 20 engine-tested classics live in the
            Library — and its settings become sweepable here.
          </p>
          <Button
            size="sm"
            className="mt-3 h-7 gap-1 bg-teal-600 px-2.5 text-[10px] font-semibold text-zinc-950 hover:bg-teal-500"
            onClick={() => setBottomTab('library')}
          >
            <FlaskConical className="h-3 w-3" /> browse the Pine library
          </Button>
        </div>
      </div>
    );
  }

  const canAddAxis = sweepAxes.length < 3 && numericInputs.length > sweepAxes.length;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* ── header: what's being swept, on what data ─────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-800/70 bg-zinc-950/60 px-3 py-1.5">
        <SlidersHorizontal className="h-3.5 w-3.5 text-teal-400" />
        <span className="text-[11px] font-bold tracking-tight text-zinc-100">
          Settings <span className="text-teal-400">Lab</span>
        </span>
        <span className="font-mono text-[9px] text-zinc-500">
          {scriptName || 'untitled'} · pine v6 · {symbol} {tf} · {bars?.length ?? 0} bars · 70/30 in/out
        </span>
        {engine === 'pine' && (
          <span className="rounded bg-teal-950/60 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-teal-300 ring-1 ring-teal-500/30">
            pinewasm
          </span>
        )}
        <span className="ml-auto font-mono text-[9px] text-zinc-500">
          {comboCount} combination{comboCount === 1 ? '' : 's'}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* ── axes: which settings, which ladders ─────────────────────────── */}
        <div className="border-b border-zinc-800/70 px-3 py-2.5">
          <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            sweep axes — pick the settings, keep the logic
          </div>
          <div className="flex flex-col gap-1.5">
            {sweepAxes.map((ax, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-1.5 rounded-md border border-zinc-800/80 bg-zinc-950/50 px-2 py-1.5">
                <Select
                  value={ax.key}
                  onValueChange={(v) => updateAxis(idx, { key: v })}
                >
                  <SelectTrigger className="h-6 w-[150px] border-zinc-800 bg-zinc-950 text-[10px]" aria-label={`Axis ${idx + 1} input`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {numericInputs.map((inp) => (
                      <SelectItem key={inp.key} value={inp.key} className="text-[10px]">
                        {inp.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(['from', 'to', 'step'] as const).map((f) => (
                  <label key={f} className="flex items-center gap-1">
                    <span className="text-[8.5px] font-semibold uppercase tracking-wider text-zinc-500">{f}</span>
                    <Input
                      type="number"
                      value={String(ax[f])}
                      onChange={(e) => updateAxis(idx, { [f]: Number(e.target.value) })}
                      className="h-6 w-[64px] border-zinc-800 bg-zinc-950 font-mono text-[10px]"
                      aria-label={`Axis ${idx + 1} ${f}`}
                    />
                  </label>
                ))}
                <span className="ml-1 font-mono text-[8.5px] text-zinc-600">
                  {Math.max(0, Math.floor((ax.to - ax.from) / Math.max(1e-9, ax.step)) + 1)} values
                </span>
                <button
                  onClick={() => setSweepAxis(idx, null)}
                  className="ml-auto rounded p-1 text-zinc-600 transition hover:bg-zinc-900 hover:text-rose-300"
                  title="Remove this axis"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {canAddAxis && (
              <button
                onClick={() => {
                  const used = new Set(sweepAxes.map((a) => a.key));
                  const next = numericInputs.find((i) => !used.has(i.key));
                  if (next) {
                    setSweepAxis(sweepAxes.length, {
                      key: next.key,
                      from: Math.max(next.minval ?? 2, Math.round((typeof next.def === 'number' ? next.def : 10) * 0.5)),
                      to: Math.round((typeof next.def === 'number' ? next.def : 10) * 2),
                      step: Math.max(1, Math.round((typeof next.def === 'number' ? next.def : 10) / 4)),
                    });
                  }
                }}
                className="flex w-fit items-center gap-1 rounded-md border border-dashed border-zinc-700 px-2 py-1 text-[9.5px] text-zinc-500 transition hover:border-teal-600/50 hover:text-teal-300"
              >
                <Plus className="h-3 w-3" /> add axis
              </button>
            )}
            {sweepAxes.length === 0 && (
              <p className="py-1 text-[10px] text-zinc-500">
                No axes yet — add one (or re-apply the strategy) to prefill suggested ladders.
              </p>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <Button
              size="sm"
              className="h-7 gap-1 bg-teal-600 px-3 text-[10px] font-semibold text-zinc-950 hover:bg-teal-500"
              onClick={() => void runSweep()}
              disabled={sweepRunning || !bars || sweepAxes.length === 0}
              title={`Backtest all ${comboCount} combinations on ${symbol} ${tf}, scored in/out-of-sample`}
            >
              {sweepRunning ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              {sweepRunning ? 'sweeping…' : `run sweep${comboCount ? ` · ${comboCount}` : ''}`}
            </Button>
            {sweepResult && !sweepRunning && (
              <span className="font-mono text-[9px] text-zinc-500">
                last sweep: {sweepResult.total} combos · {sweepResult.runs.filter((r) => r.heldUp).length} held up
              </span>
            )}
          </div>

          {sweepError && (
            <p className="mt-1.5 rounded border border-rose-900/50 bg-rose-950/30 px-2 py-1 font-mono text-[9.5px] text-rose-300">
              {sweepError}
            </p>
          )}
          {staleResult && (
            <p className="mt-1.5 rounded border border-amber-900/50 bg-amber-950/20 px-2 py-1 font-mono text-[9.5px] text-amber-300">
              the code changed since this sweep — apply is disabled, re-run to refresh
            </p>
          )}
        </div>

        {/* ── results: baseline + ranked combinations ─────────────────────── */}
        {sweepResult && (
          <div className="px-3 py-2.5">
            {/* baseline: the strategy's own defaults */}
            {sweepResult.baseline && (
              <div className="mb-2 rounded-md border border-zinc-800 bg-zinc-950/60 px-2.5 py-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">default settings</span>
                  <VerdictChip v={sweepResult.baseline.verdict} />
                  <span className="font-mono text-[10px] text-zinc-300">{pct(sweepResult.baseline.full?.netProfitPct)}</span>
                  <span className="font-mono text-[9px] text-zinc-500">
                    {sweepResult.baseline.full?.trades ?? 0} trades · PF {(sweepResult.baseline.full?.profitFactor ?? 0).toFixed(2)} · score {sweepResult.baseline.score}
                  </span>
                </div>
              </div>
            )}

            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-800 text-[8.5px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-1 pr-2">#</th>
                  <th className="py-1 pr-2">settings</th>
                  <th className="py-1 pr-2">verdict</th>
                  <th className="py-1 pr-2 text-right">score</th>
                  <th className="py-1 pr-2 text-right">in</th>
                  <th className="py-1 pr-2 text-right">out</th>
                  <th className="py-1 pr-2 text-right">trades</th>
                  <th className="py-1 pr-2 text-right">pf (out)</th>
                  <th className="py-1" />
                </tr>
              </thead>
              <tbody>
                {sweepResult.runs.map((r, i) => (
                  <tr key={r.id} className="border-b border-zinc-900/80 hover:bg-zinc-900/40">
                    <td className="py-1 pr-2 font-mono text-[9.5px] text-zinc-600">{i + 1}</td>
                    <td className="py-1 pr-2 font-mono text-[9.5px] text-zinc-300">
                      {Object.entries(r.inputs).map(([k, v]) => `${titleOf(k)}=${v}`).join(' · ')}
                    </td>
                    <td className="py-1 pr-2"><VerdictChip v={r.verdict} /></td>
                    <td className="py-1 pr-2 text-right font-mono text-[9.5px] text-zinc-400">{r.ok ? r.score : '—'}</td>
                    <td className={`py-1 pr-2 text-right font-mono text-[9.5px] ${(r.inStats?.netProfitPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {pct(r.inStats?.netProfitPct)}
                    </td>
                    <td className={`py-1 pr-2 text-right font-mono text-[9.5px] ${(r.outStats?.netProfitPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {pct(r.outStats?.netProfitPct)}
                    </td>
                    <td className="py-1 pr-2 text-right font-mono text-[9.5px] text-zinc-400">{r.full?.trades ?? 0}</td>
                    <td className="py-1 pr-2 text-right font-mono text-[9.5px] text-zinc-400">
                      {r.outStats?.profitFactor != null ? r.outStats.profitFactor.toFixed(2) : '—'}
                    </td>
                    <td className="py-1 text-right">
                      <button
                        onClick={() => applySweepInputs(r.inputs)}
                        disabled={staleResult}
                        className={`rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ring-1 transition ${
                          staleResult
                            ? 'cursor-not-allowed bg-zinc-900 text-zinc-600 ring-zinc-800'
                            : 'bg-teal-950/60 text-teal-300 ring-teal-500/30 hover:bg-teal-900/50'
                        }`}
                        title="Apply these settings to the chart + editor"
                      >
                        apply
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 font-mono text-[8.5px] leading-relaxed text-zinc-600">
              judged out-of-sample: PF ≥ {sweepResult.total ? '1.4' : '1.4'} · win rate ≥ 55% · drawdown ≤ 10% · ranked held-up first, then OOS profit
            </p>
          </div>
        )}

        {/* ── empty state ─────────────────────────────────────────────────── */}
        {!sweepResult && !sweepRunning && !sweepError && (
          <div className="px-3 py-6 text-center">
            <p className="mx-auto max-w-md text-[10.5px] leading-relaxed text-zinc-500">
              Same strategy, different settings: every combination of the axes above is backtested on{' '}
              <span className="font-mono text-zinc-300">{symbol} {tf}</span>, split 70/30 in/out-of-sample and scored by
              the walk-forward judge (PF, win rate, drawdown, trade count). Defaults are the baseline; the table ranks
              what actually held up.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
