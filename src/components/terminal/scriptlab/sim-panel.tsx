'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — SimPanel. Monte Carlo simulation over the applied strategy's
// trade list (the video's "Simulation" tab): resample or shuffle the backtest
// trades, then measure the distribution of outcomes — probability of profit,
// median outcome, P95-P99 drawdown, risk of ruin, the equity-path FAN CHART
// (5-95 / 25-75 percentile bands around the actual run), net-profit and
// max-drawdown histograms, and the streaks & recovery table
// (actual vs simulated median / P95).
//
// All math is the pure montecarlo module (seeded → stable across renders);
// this panel is presentation + config.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Shuffle, RefreshCw, Gauge, TrendingDown, Skull, Trophy, Building2, Zap } from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { runMonteCarlo, histogram, type MonteCarloResult } from '@/lib/scriptlang/montecarlo';
import {
  evaluateAllChallenges, stressTestChallenge, CHALLENGES,
  type ChallengeStress,
} from '@/lib/scriptlang/challenge';
import { ScrollArea } from '@/components/ui/scroll-area';

function fmtMoney(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}

// ── equity fan chart (trade-indexed percentile bands + actual line) ─────────

function FanChart({ mc, initial }: { mc: MonteCarloResult; initial: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(420);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setW(Math.max(280, e[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useMemo(() => () => {
    const c = canvas.current;
    if (!c) return;
    const n = mc.bands.median.length;
    if (n < 2) return;
    const h = 150;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const all = [...mc.bands.p5, ...mc.bands.p95, mc.actual.length ? Math.min(...mc.actual) : initial, initial];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.01 || 1;
    const dLo = lo - pad;
    const dHi = hi + pad;
    const x = (i: number) => (w * i) / (n - 1 || 1);
    const y = (v: number) => ((dHi - v) / (dHi - dLo || 1)) * h;

    // initial capital baseline
    ctx.strokeStyle = 'rgba(113, 113, 122, 0.45)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y(initial));
    ctx.lineTo(w, y(initial));
    ctx.stroke();
    ctx.setLineDash([]);

    // bands: 5-95 (light) then 25-75 (denser)
    const band = (a: number[], b: number[], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x(0), y(a[0]));
      for (let i = 1; i < n; i++) ctx.lineTo(x(i), y(a[i]));
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(x(i), y(b[i]));
      ctx.closePath();
      ctx.fill();
    };
    band(mc.bands.p95, mc.bands.p5, 'rgba(45, 212, 191, 0.07)');
    band(mc.bands.p75, mc.bands.p25, 'rgba(45, 212, 191, 0.12)');

    // median simulation (dotted)
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.75)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (i === 0) ctx.moveTo(x(i), y(mc.bands.median[i]));
      else ctx.lineTo(x(i), y(mc.bands.median[i]));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // actual backtest path (solid)
    const up = mc.actual[n - 1] >= initial;
    ctx.strokeStyle = up ? '#2dd4bf' : '#fb7185';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (i === 0) ctx.moveTo(x(i), y(mc.actual[i]));
      else ctx.lineTo(x(i), y(mc.actual[i]));
    }
    ctx.stroke();

    // labels
    ctx.font = '500 8px var(--font-geist-mono), ui-monospace, monospace';
    ctx.fillStyle = '#71717a';
    ctx.textBaseline = 'top';
    ctx.fillText(`${fmtMoney(dHi)} peak`, 4, 2);
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${fmtMoney(dLo)} trough`, 4, h - 2);
    ctx.textAlign = 'right';
    ctx.fillText(`final ${fmtMoney(mc.actual[n - 1])}`, w - 4, h - 2);
    ctx.textAlign = 'center';
    ctx.fillText(`trade #1 → #${n - 1}`, w / 2, h - 2);
  }, [mc, initial, w]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div ref={wrap} className="w-full">
      <canvas ref={canvas} />
    </div>
  );
}

// ── generic histogram canvas ─────────────────────────────────────────────────

function HistChart({
  values, color, label, h = 84,
}: {
  values: number[];
  color: string;
  label: string;
  h?: number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(200);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setW(Math.max(140, e[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useMemo(() => () => {
    const c = canvas.current;
    if (!c || !values.length) return;
    const { lo, hi, counts } = histogram(values, 24);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const max = Math.max(...counts) || 1;
    const padB = 12;
    const bw = w / counts.length;
    for (let i = 0; i < counts.length; i++) {
      const bh = ((h - padB) * counts[i]) / max;
      // color buckets by side of zero
      const edge = lo + ((hi - lo) * (i + 0.5)) / counts.length;
      ctx.fillStyle = edge < 0 ? '#fb7185' : color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(i * bw + 0.5, h - padB - bh, Math.max(1, bw - 1), bh);
    }
    ctx.globalAlpha = 1;
    // zero line
    if (lo < 0 && hi > 0) {
      const zx = ((0 - lo) / (hi - lo)) * w;
      ctx.strokeStyle = 'rgba(161, 161, 170, 0.5)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(zx, 0);
      ctx.lineTo(zx, h - padB);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.font = '500 7.5px var(--font-geist-mono), ui-monospace, monospace';
    ctx.fillStyle = '#71717a';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText(`${fmtMoney(lo)}`, 2, h);
    ctx.textAlign = 'right';
    ctx.fillText(`${fmtMoney(hi)}`, w - 2, h);
  }, [values, color, w, h]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div ref={wrap} className="w-full">
      <canvas ref={canvas} />
      <p className="pt-0.5 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">{label}</p>
    </div>
  );
}

// ── the panel ────────────────────────────────────────────────────────────────

export function SimPanel() {
  const { result, bars, simMethod, simRuns, simSeed, simRuinDdPct, setSimConfig } = useScriptLab();
  const [reseed, setReseed] = useState(0);
  const [stress, setStress] = useState<Record<string, ChallengeStress>>({});
  const [stressBusy, setStressBusy] = useState<string | null>(null);

  const bt = result?.ok && result.kind === 'strategy' ? result.backtest : null;

  const mc = useMemo(() => {
    if (!bt || bt.trades.length === 0) return null;
    return runMonteCarlo(bt.trades, {
      initialCapital: bt.stats.initialCapital,
      runs: simRuns,
      method: simMethod,
      seed: simSeed + reseed * 101,
      ruinDdPct: simRuinDdPct,
    });
  }, [bt, simRuns, simMethod, simSeed, simRuinDdPct, reseed]);

  // prop firm challenges: replay the trade list day-by-day through every rule set
  const challenges = useMemo(() => {
    if (!bt || !bars || bt.trades.length < 2) return null;
    return evaluateAllChallenges(bt.trades, bars, bt.stats.initialCapital);
  }, [bt, bars]);

  const runStress = (challengeId: string) => {
    if (!bt || !bars || stressBusy) return;
    setStressBusy(challengeId);
    // compute in a macrotask so the button feedback paints first
    setTimeout(() => {
      const ch = CHALLENGES.find((c) => c.id === challengeId);
      if (ch) {
        const s = stressTestChallenge(bt.trades, bars, bt.stats.initialCapital, ch, { runs: 600, seed: simSeed });
        setStress((prev) => ({ ...prev, [challengeId]: s }));
      }
      setStressBusy(null);
    }, 30);
  };

  if (!bt) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-zinc-600">
        <Dices className="h-5 w-5 opacity-60" />
        <p className="text-[11px]">simulation</p>
        <p className="max-w-[260px] text-center text-[9px] leading-relaxed text-zinc-700">
          run a <span className="text-violet-300">strategy()</span> script — its closed trades are resampled /
          shuffled into thousands of alternate orderings, and the distribution of outcomes (profit, drawdown,
          streaks) renders here.
        </p>
      </div>
    );
  }

  if (bt.trades.length < 2) {
    return (
      <div className="flex h-full items-center justify-center text-[10px] text-zinc-600">
        the strategy produced {bt.trades.length} trade{bt.trades.length === 1 ? '' : 's'} — a simulation needs at
        least 2 to sample
      </div>
    );
  }

  const stat = (
    label: string,
    value: string,
    tone?: 'up' | 'down' | 'warn',
    icon?: React.ReactNode,
    title?: string,
  ) => (
    <div className="rounded-md border border-zinc-800/80 bg-zinc-950/50 px-2 py-1.5" title={title}>
      <p className="flex items-center gap-1 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">
        {icon}
        {label}
      </p>
      <p
        className={`font-mono text-[12px] font-semibold ${
          tone === 'up' ? 'text-emerald-400' : tone === 'down' ? 'text-rose-400' : tone === 'warn' ? 'text-amber-400' : 'text-zinc-200'
        }`}
      >
        {value}
      </p>
    </div>
  );

  const initial = bt.stats.initialCapital;

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden p-2">
      {/* config row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1 rounded-md border border-teal-800/50 bg-teal-950/30 px-1.5 py-1 text-[8.5px] font-bold uppercase tracking-wider text-teal-300">
          <Dices className="h-3 w-3" /> simulation
        </span>
        <div className="flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
          {(['resample', 'shuffle'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setSimConfig({ method: m })}
              className={`flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[9.5px] transition ${
                simMethod === m ? 'bg-zinc-800 text-teal-300' : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title={
                m === 'resample'
                  ? 'bootstrap: draw trades WITH replacement (new luck, same edge)'
                  : 'shuffle: same trades, every possible ordering (drawdown sequencing risk)'
              }
            >
              {m === 'resample' ? <RefreshCw className="h-2.5 w-2.5" /> : <Shuffle className="h-2.5 w-2.5" />}
              {m}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1" title="number of simulated paths">
          <span className="text-[8px] font-bold uppercase tracking-wider text-zinc-500">runs</span>
          <input
            type="number"
            value={simRuns}
            min={100}
            max={5000}
            step={100}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setSimConfig({ runs: v });
            }}
            className="w-[56px] bg-transparent text-right font-mono text-[10px] font-semibold text-zinc-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
        </label>
        <label className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1" title="max drawdown that counts as ruin">
          <span className="text-[8px] font-bold uppercase tracking-wider text-zinc-500">ruin DD</span>
          <input
            type="number"
            value={simRuinDdPct}
            min={5}
            max={90}
            step={1}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setSimConfig({ ruinDdPct: v });
            }}
            className="w-[36px] bg-transparent text-right font-mono text-[10px] font-semibold text-zinc-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="font-mono text-[8px] text-zinc-600">%</span>
        </label>
        <button
          onClick={() => setReseed((v) => v + 1)}
          className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[9.5px] text-zinc-400 transition hover:border-teal-700/50 hover:text-teal-300"
          title="re-roll the simulation with a fresh seed"
        >
          <RefreshCw className="h-2.5 w-2.5" /> re-roll
        </button>
        <span className="ml-auto font-mono text-[8.5px] text-zinc-600">
          {bt.trades.length} trades · seed {simSeed + reseed * 101} · {simRuns} paths
        </span>
      </div>

      {mc && (
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-1.5 pr-1">
            {/* headline stats */}
            <div className="grid grid-cols-3 gap-1.5 md:grid-cols-6">
              {stat('probability of profit', `${mc.pProfit.toFixed(1)}%`, mc.pProfit >= 50 ? 'up' : 'down', <Gauge className="h-2.5 w-2.5" />)}
              {stat('median outcome', fmtMoney(mc.medianNet), mc.medianNet >= 0 ? 'up' : 'down')}
              {stat('P95 – P99 drawdown', `${mc.p95DdPct.toFixed(1)}–${mc.p99DdPct.toFixed(1)}%`, 'warn', <TrendingDown className="h-2.5 w-2.5" />)}
              {stat(`risk of ruin (≥${simRuinDdPct}% DD)`, `${mc.riskOfRuinPct.toFixed(1)}%`, mc.riskOfRuinPct > 1 ? 'down' : 'up', <Skull className="h-2.5 w-2.5" />)}
              {stat('P(worse than actual DD)', `${mc.pWorseThanActualDd.toFixed(1)}%`)}
              {stat('P5 net', fmtMoney(mc.p5Net), mc.p5Net >= 0 ? 'up' : 'down')}
            </div>

            {/* fan chart */}
            <div className="rounded-md border border-zinc-800/80 bg-[#07090d] p-1.5">
              <p className="px-1 pb-0.5 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">
                distribution of net profit paths
                <span className="ml-1.5 font-normal normal-case text-zinc-700">
                  solid = backtest · dotted = median simulation · bands = 25-75% / 5-95%
                </span>
              </p>
              <FanChart mc={mc} initial={initial} />
            </div>

            {/* histograms */}
            <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
              <div className="rounded-md border border-zinc-800/80 bg-[#07090d] p-1.5">
                <HistChart values={mc.finals} color="#2dd4bf" label="final net profit distribution (USD)" />
              </div>
              <div className="rounded-md border border-zinc-800/80 bg-[#07090d] p-1.5">
                <HistChart values={mc.maxDds} color="#fbbf24" label="open max drawdown distribution (%)" />
              </div>
            </div>

            {/* streaks & recovery */}
            <div className="rounded-md border border-zinc-800/80 bg-zinc-950/40 p-1.5">
              <p className="px-1 pb-1 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">
                streaks &amp; recovery — actual backtest vs simulated
              </p>
              <table className="w-full border-collapse text-left font-mono text-[9px]">
                <thead>
                  <tr className="text-[7.5px] uppercase tracking-wider text-zinc-600">
                    <th className="px-1.5 py-1">metric</th>
                    <th className="px-1.5 py-1 text-right">actual</th>
                    <th className="px-1.5 py-1 text-right">median sim</th>
                    <th className="px-1.5 py-1 text-right">P95 sim</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-zinc-800/60">
                    <td className="px-1.5 py-1 text-zinc-400">longest losing streak (trades)</td>
                    <td className="px-1.5 py-1 text-right font-bold text-zinc-100">{mc.streaks.actualLosingStreak}</td>
                    <td className="px-1.5 py-1 text-right text-zinc-400">{mc.streaks.medianLosingStreak.toFixed(1)}</td>
                    <td className="px-1.5 py-1 text-right text-amber-400">{mc.streaks.p95LosingStreak.toFixed(1)}</td>
                  </tr>
                  <tr className="border-t border-zinc-800/60">
                    <td className="px-1.5 py-1 text-zinc-400">recovery duration (trades from deepest trough to new high)</td>
                    <td className="px-1.5 py-1 text-right font-bold text-zinc-100">
                      {mc.streaks.actualRecovery > 0 ? mc.streaks.actualRecovery : '—'}
                    </td>
                    <td className="px-1.5 py-1 text-right text-zinc-400">{mc.streaks.medianRecovery.toFixed(1)}</td>
                    <td className="px-1.5 py-1 text-right text-amber-400">{mc.streaks.p95Recovery.toFixed(1)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="px-1.5 pt-1 text-[8px] leading-relaxed text-zinc-600">
                simulated paths re-order or re-draw the backtest&apos;s own trades; drawdown and recovery measure the
                sequencing risk of the SAME edge — historical frequency, not a prediction.
              </p>
            </div>

            {/* prop firm challenges */}
            {challenges && (
              <div className="rounded-md border border-zinc-800/80 bg-zinc-950/40 p-1.5">
                <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
                  <p className="flex items-center gap-1 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">
                    <Building2 className="h-2.5 w-2.5" /> prop firm challenge mode
                  </p>
                  <span className="flex items-center gap-1 rounded-full bg-emerald-950/60 px-1.5 py-px font-mono text-[8.5px] font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                    <Trophy className="h-2.5 w-2.5" />
                    {challenges.passes.length} of {CHALLENGES.length} · {challenges.firms} firm{challenges.firms === 1 ? '' : 's'}
                  </span>
                  {challenges.nearMisses.length > 0 && (
                    <span className="rounded-full bg-amber-950/50 px-1.5 py-px font-mono text-[8.5px] font-bold text-amber-300 ring-1 ring-amber-500/30">
                      {challenges.nearMisses.length} near miss{challenges.nearMisses.length === 1 ? '' : 'es'}
                    </span>
                  )}
                </div>
                <table className="w-full border-collapse text-left font-mono text-[9px]">
                  <thead>
                    <tr className="text-[7.5px] uppercase tracking-wider text-zinc-600">
                      <th className="px-1.5 py-1">challenge</th>
                      <th className="px-1.5 py-1 text-right">account</th>
                      <th className="px-1.5 py-1 text-right">verdict</th>
                      <th className="px-1.5 py-1 text-right">days to pass</th>
                      <th className="px-1.5 py-1 text-right">room left</th>
                      <th className="px-1.5 py-1 text-right">start dates</th>
                      <th className="px-1.5 py-1 text-right">stress-test</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...challenges.passes, ...challenges.nearMisses, ...challenges.noFits].map((r) => {
                      const ch = CHALLENGES.find((c) => c.id === r.challengeId)!;
                      const s = stress[r.challengeId];
                      const busy = stressBusy === r.challengeId;
                      return (
                        <React.Fragment key={r.challengeId}>
                          <tr className="border-t border-zinc-800/60 hover:bg-zinc-900/40">
                            <td className="px-1.5 py-1 text-zinc-300">
                              <span className="text-zinc-500">{ch.firm}</span> · {ch.name}
                            </td>
                            <td className="px-1.5 py-1 text-right text-zinc-400">{fmtMoney(ch.account)}</td>
                            <td className="px-1.5 py-1 text-right">
                              <span
                                className={`rounded px-1 py-px text-[7.5px] font-bold uppercase ${
                                  r.verdict === 'pass'
                                    ? 'bg-emerald-950/70 text-emerald-300'
                                    : r.verdict === 'nearMiss'
                                      ? 'bg-amber-950/70 text-amber-300'
                                      : 'bg-zinc-800 text-zinc-500'
                                }`}
                                title={r.failedRule ? `failed: ${r.failedRule} · peak profit ${r.peakProfitPct.toFixed(1)}% (target ${ch.profitTargetPct}%)` : `passed ${ch.profitTargetPct}% target · ${ch.maxLoss.kind} max loss ${ch.maxLoss.pct}% · daily ${ch.dailyLossPct}%`}
                              >
                                {r.verdict === 'pass' ? 'pass' : r.verdict === 'nearMiss' ? 'almost' : 'no fit'}
                              </span>
                            </td>
                            <td className="px-1.5 py-1 text-right text-zinc-300">{r.daysToPass ?? '—'}</td>
                            <td className="px-1.5 py-1 text-right text-zinc-400" title="closest the equity came to the max-loss limit (100 = never close)">
                              {r.closestCallPct.toFixed(0)}%
                            </td>
                            <td className="px-1.5 py-1 text-right text-zinc-400">
                              {r.startDatesPassed}/{r.startDatesProbed}
                            </td>
                            <td className="px-1.5 py-1 text-right">
                              <button
                                onClick={() => runStress(r.challengeId)}
                                disabled={busy}
                                className="inline-flex items-center gap-0.5 rounded border border-zinc-700/60 bg-zinc-900/60 px-1.5 py-px text-[8px] text-zinc-300 transition hover:border-teal-600/60 hover:text-teal-300 disabled:opacity-40"
                                title="reshuffle the trades into 600 simulated histories — how many pass the same rules?"
                              >
                                <Zap className="h-2.5 w-2.5" />
                                {busy ? '…' : 'stress'}
                              </button>
                            </td>
                          </tr>
                          {s && (
                            <tr className="border-t border-zinc-800/40 bg-[#07090d]/60">
                              <td colSpan={7} className="px-2 py-1">
                                <p className="text-[8px] text-zinc-400">
                                  <span className="font-bold text-teal-300">{s.passRatePct}%</span> of {s.runs} reshuffled
                                  histories pass the same challenge
                                  <span className="text-zinc-600"> · 95% range {s.p95LoPct}–{s.p95HiPct}%</span>
                                  <span className="text-zinc-600"> · pass rate by size:</span>{' '}
                                  {s.sizeRow.map((x) => (
                                    <span key={x.mult} className={`mr-1.5 ${x.mult === 1 ? 'font-bold text-zinc-200' : 'text-zinc-500'}`}>
                                      {x.mult}× {x.passRatePct.toFixed(0)}%
                                    </span>
                                  ))}
                                  <span className="text-zinc-600">— where sizing up starts to cost passes</span>
                                </p>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
                <p className="px-1.5 pt-1 text-[8px] leading-relaxed text-zinc-600">
                  each backtest is replayed day by day through every rule set (profit target, trailing/static max loss,
                  daily loss limit, min trading days{challenges.passes.length > 0 ? ' — several passed' : ''}). News and
                  automation rules aren&apos;t checked; the strategy&apos;s % returns are scaled to each account size.
                </p>
              </div>
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
