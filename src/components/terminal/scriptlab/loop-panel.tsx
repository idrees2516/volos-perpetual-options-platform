'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — LoopPanel. The AI Backtest Loop (the "Quant 2.0" workflow from
// the demo): set acceptance criteria + the in/out-of-sample split, then the
// desk autonomously improves the applied strategy — AI variants alternating
// with deterministic input tuning, every attempt scored 0-100 with criteria
// checked IN-SAMPLE and OUT-OF-SAMPLE, curve-fit variants flagged ("meets
// every criterion, not out of sample") and the best variant offered back with
// its equity curve and one-click apply to the chart.
//
// The job runs server-side (/api/scriptlab/loop); this panel polls it live:
// score-by-attempt chart, attempts log, best-so-far card, progress + verdict.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Repeat, Play, Square, Loader2, Check, X, TrendingUp, TrendingDown,
  Sparkles, SlidersHorizontal, Trophy, AlertTriangle, Clock, FileCode2, RotateCcw,
} from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { isPineScript } from '@/lib/pinewasm/detect';
import type { LoopJobPublic, LoopAttemptPublic } from '@/lib/ai/backtest-loop';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

function fmtMoney(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}

function pct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

function fmtDur(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

// ── score-by-attempt canvas ──────────────────────────────────────────────────

function ScoreByAttempt({ job }: { job: LoopJobPublic }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(340);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setW(Math.max(240, e[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const attempts = job.attempts;
    const h = 118;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (attempts.length < 1) return;

    const padL = 18;
    const padR = 34;
    const padY = 12;
    const n = Math.max(attempts.length, job.maxAttempts + 1);
    const x = (i: number) => padL + ((w - padL - padR) * (i + 0.5)) / n;
    const y = (s: number) => padY + ((100 - s) / 100) * (h - 2 * padY);

    // grid: 0 / 50 / 100
    ctx.font = '500 8px var(--font-geist-mono), ui-monospace, monospace';
    ctx.fillStyle = '#52525b';
    ctx.textAlign = 'right';
    ctx.strokeStyle = 'rgba(63, 63, 70, 0.35)';
    ctx.lineWidth = 1;
    for (const g of [0, 25, 50, 75, 100]) {
      ctx.beginPath();
      ctx.moveTo(padL, y(g));
      ctx.lineTo(w - padR, y(g));
      ctx.stroke();
      ctx.fillText(String(g), padL - 3, y(g) + 2.5);
    }

    // baseline score line
    const baseScore = job.baselineScore;
    ctx.strokeStyle = 'rgba(113, 113, 122, 0.6)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y(baseScore));
    ctx.lineTo(w - padR, y(baseScore));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#71717a';
    ctx.fillText('baseline', w - padR + 4, y(baseScore) + 2.5);

    // connecting line over compiled attempts
    const compiled = attempts.filter((a) => a.compileOk);
    if (compiled.length > 1) {
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      let started = false;
      for (const a of compiled) {
        if (!started) {
          ctx.moveTo(x(a.idx), y(a.score));
          started = true;
        } else ctx.lineTo(x(a.idx), y(a.score));
      }
      ctx.stroke();
    }

    // dots per attempt
    for (const a of attempts) {
      const isBest = job.best?.idx === a.idx;
      const color = !a.compileOk
        ? '#f43f5e'
        : a.kind === 'baseline'
          ? '#a1a1aa'
          : a.kind === 'ai'
            ? '#8b5cf6'
            : '#2dd4bf';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x(a.idx), y(a.score), isBest ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (a.heldUp) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x(a.idx), y(a.score), 6.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isBest) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 8px var(--font-geist-mono), ui-monospace, monospace';
        ctx.textAlign = 'center';
        const label = `${a.score}`;
        ctx.fillText(label, x(a.idx), y(a.score) - 9);
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '500 7px var(--font-geist-mono), ui-monospace, monospace';
        ctx.fillText(`best #${a.idx}`, x(a.idx), h - 1);
      }
    }
  }, [job, w]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div ref={wrap} className="w-full">
      <canvas ref={canvas} />
    </div>
  );
}

// ── best-variant equity: solid in-sample + dashed out-of-sample ─────────────

function BestEquity({ job }: { job: LoopJobPublic }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(340);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setW(Math.max(240, e[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const c = canvas.current;
    const best = job.best;
    if (!c || !best) return;
    const eqIn = best.equityIn;
    const eqOut = best.equityOut;
    const all = [...eqIn, ...eqOut];
    if (all.length < 2) return;
    const h = 96;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const initial = best.initialCapital;
    const lo = Math.min(...all, initial);
    const hi = Math.max(...all, initial);
    const pad = (hi - lo) * 0.08 || hi * 0.01;
    const dLo = lo - pad;
    const dHi = hi + pad;
    const total = eqIn.length + Math.max(0, eqOut.length - 1);
    const x = (i: number) => (w * i) / Math.max(1, total);
    const y = (v: number) => ((dHi - v) / (dHi - dLo || 1)) * h;

    // initial capital baseline
    ctx.strokeStyle = 'rgba(113, 113, 122, 0.45)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y(initial));
    ctx.lineTo(w, y(initial));
    ctx.stroke();
    ctx.setLineDash([]);

    // out-of-sample (dashed, continues from the split)
    if (eqOut.length > 1) {
      ctx.strokeStyle = best.outStats.netProfitPct >= 0 ? '#2dd4bf' : '#fb7185';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      const off = eqIn.length - 1;
      for (let i = 0; i < eqOut.length; i++) {
        const px = x(off + i);
        if (i === 0) ctx.moveTo(px, y(eqOut[i]));
        else ctx.lineTo(px, y(eqOut[i]));
      }
      ctx.stroke();
      ctx.setLineDash([]);
      // split marker
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
      ctx.beginPath();
      ctx.moveTo(x(off), 4);
      ctx.lineTo(x(off), h - 4);
      ctx.stroke();
    }

    // in-sample (solid)
    if (eqIn.length > 1) {
      ctx.strokeStyle = best.inStats.netProfitPct >= 0 ? '#2dd4bf' : '#fb7185';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < eqIn.length; i++) {
        if (i === 0) ctx.moveTo(x(i), y(eqIn[i]));
        else ctx.lineTo(x(i), y(eqIn[i]));
      }
      ctx.stroke();
    }

    ctx.font = '500 8px var(--font-geist-mono), ui-monospace, monospace';
    ctx.fillStyle = '#71717a';
    ctx.textBaseline = 'top';
    ctx.fillText(`in ${pct(best.inStats.netProfitPct)}`, 4, 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`out ${pct(best.outStats.netProfitPct)}`, w - 4, h - 2);
    ctx.textAlign = 'left';
    ctx.fillText(`final ${fmtMoney(best.initialCapital + best.inStats.netProfit + best.outStats.netProfit)}`, 4, h - 2);
  }, [job, w]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div ref={wrap} className="w-full">
      <canvas ref={canvas} />
    </div>
  );
}

// ── tiny numeric criteria input ──────────────────────────────────────────────

function CriteriaNum({
  label, value, onChange, step = 0.05, min = 0, max = 1000, suffix, title,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  title?: string;
}) {
  return (
    <label
      className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1"
      title={title}
    >
      <span className="whitespace-nowrap text-[8px] font-bold uppercase tracking-wider text-zinc-500">{label}</span>
      <span className="flex items-center">
        <input
          type="number"
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(v);
          }}
          className="w-[52px] bg-transparent text-right font-mono text-[10px] font-semibold text-zinc-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        {suffix && <span className="font-mono text-[8px] text-zinc-600">{suffix}</span>}
      </span>
    </label>
  );
}

function passTone(pass: boolean): string {
  return pass ? 'text-emerald-400' : 'text-rose-400';
}

// ── the panel ────────────────────────────────────────────────────────────────

export function LoopPanel() {
  const {
    result, scriptName, scriptCode, symbol, tf, limit,
    loopCriteria, loopTrainPct, loopMaxAttempts, loopGoal,
    loopJob, loopStarting,
    setLoopConfig, startLoop, stopLoop, applyLoopBest, setBottomTab,
  } = useScriptLab();

  const job = loopJob;
  const running = job?.status === 'running';
  const isStrategy = result?.ok && result.kind === 'strategy';
  const pineApplied = isPineScript(scriptCode);
  const [elapsedTick, setElapsedTick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsedTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const elapsed = job ? job.elapsedMs + (running ? (elapsedTick % 2 === 0 ? 0 : 1000) : 0) : 0;

  const best = job?.best ?? null;

  const verdictBadge = useMemo(() => {
    if (!job || !best) return null;
    if (best.heldUp) {
      return {
        icon: <Trophy className="h-3 w-3" />,
        text: 'Held up out of sample',
        cls: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300',
      };
    }
    if (best.overfit) {
      return {
        icon: <AlertTriangle className="h-3 w-3" />,
        text: 'Meets every criterion, not out of sample',
        cls: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
      };
    }
    const missed = best.checks.filter((c) => !c.inPass).length;
    return {
      icon: <AlertTriangle className="h-3 w-3" />,
      text: missed
        ? `Misses criteria — ${missed} in-sample check${missed > 1 ? 's' : ''} short`
        : 'Best available — did not hold up out of sample',
      cls: 'border-rose-500/40 bg-rose-950/50 text-rose-300',
    };
  }, [job, best]);

  const attemptRow = (a: LoopAttemptPublic) => {
    const isBest = best?.idx === a.idx;
    return (
      <tr
        key={a.idx}
        className={`border-t border-zinc-800/60 ${isBest ? 'bg-amber-950/15' : 'hover:bg-zinc-900/40'}`}
      >
        <td className="px-1.5 py-1 font-mono text-[9px] text-zinc-500">#{a.idx}</td>
        <td className="max-w-[180px] truncate px-1.5 py-1 font-mono text-[9px] text-zinc-200" title={`${a.family}${a.aiNote ? ` — ${a.aiNote}` : ''}`}>
          <span className="text-zinc-600">{a.family.slice(0, 14)}</span> {a.label}
        </td>
        <td className="px-1.5 py-1">
          <span
            className={`rounded px-1 py-px text-[7px] font-bold uppercase ${
              a.kind === 'baseline'
                ? 'bg-zinc-800 text-zinc-400'
                : a.kind === 'ai'
                  ? 'bg-violet-950/70 text-violet-300'
                  : 'bg-teal-950/70 text-teal-300'
            }`}
          >
            {a.kind}
          </span>
        </td>
        <td className="px-1.5 py-1 text-right font-mono text-[10px] font-bold text-zinc-100">
          {a.compileOk ? a.score : '—'}
        </td>
        <td className="px-1 py-1 text-center">
          {a.compileOk ? (
            <span className="flex items-center justify-center gap-0.5">
              {a.checks.map((c) => (
                <span key={c.id} className={passTone(c.inPass)}>
                  {c.inPass ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-[8px] text-rose-400" title={a.errorMessage}>
              compile
            </span>
          )}
        </td>
        <td className="px-1 py-1 text-center">
          {a.compileOk ? (
            <span className="flex items-center justify-center gap-0.5">
              {a.checks.map((c) => (
                <span key={c.id} className={passTone(c.outPass)}>
                  {c.outPass ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-[8px] text-zinc-600">—</span>
          )}
        </td>
        <td className="px-1.5 py-1 text-right">
          {a.compileOk ? (
            <span
              className={`inline-flex items-center gap-0.5 rounded px-1 py-px font-mono text-[8.5px] font-bold ${
                a.outcome === 'passed'
                  ? 'bg-emerald-950/70 text-emerald-300'
                  : a.outcome === 'heldOut'
                    ? 'bg-amber-950/70 text-amber-300'
                    : a.outcome === 'duplicate'
                      ? 'bg-zinc-800 text-zinc-500'
                      : 'bg-zinc-800/80 text-zinc-400'
              }`}
              title={a.outcome === 'duplicate' ? 'repeat of an earlier attempt — the loop does not score repeats' : a.outcome === 'heldOut' ? 'meets every criterion in-sample, not out of sample (curve fit)' : a.missedCount ? `missed ${a.missedCount} of ${a.checks.length} criteria in-sample` : undefined}
            >
              {a.outcome === 'passed'
                ? 'passed'
                : a.outcome === 'heldOut'
                  ? 'overfit'
                  : a.outcome === 'duplicate'
                    ? 'repeat'
                    : a.missedCount
                      ? `miss ${a.missedCount}/${a.checks.length}`
                      : 'partial'}
            </span>
          ) : (
            <span className="text-[8px] text-rose-400" title={a.errorMessage}>
              compile
            </span>
          )}
        </td>
        <td className={`px-1.5 py-1 text-right font-mono text-[9px] ${a.inStats.netProfitPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
          {a.compileOk ? pct(a.inStats.netProfitPct) : '—'}
        </td>
        <td className={`px-1.5 py-1 text-right font-mono text-[9px] ${a.outStats.netProfitPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
          {a.compileOk ? pct(a.outStats.netProfitPct) : '—'}
        </td>
      </tr>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden p-2">
      {/* ── config row ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1 rounded-md border border-violet-800/50 bg-violet-950/30 px-1.5 py-1 text-[8.5px] font-bold uppercase tracking-wider text-violet-300">
          <Repeat className="h-3 w-3" /> backtest loop
        </span>
        <CriteriaNum
          label="PF ≥"
          value={loopCriteria.minProfitFactor}
          step={0.05}
          min={0.5}
          max={10}
          onChange={(v) => setLoopConfig({ criteria: { minProfitFactor: v } })}
          title="Profit factor must reach this in BOTH windows"
        />
        <CriteriaNum
          label="WR ≥"
          value={loopCriteria.minWinRatePct}
          step={1}
          min={5}
          max={95}
          suffix="%"
          onChange={(v) => setLoopConfig({ criteria: { minWinRatePct: v } })}
          title="Win rate % must reach this in BOTH windows"
        />
        <CriteriaNum
          label="DD ≤"
          value={loopCriteria.maxDrawdownPct}
          step={0.5}
          min={1}
          max={80}
          suffix="%"
          onChange={(v) => setLoopConfig({ criteria: { maxDrawdownPct: v } })}
          title="Max drawdown % must stay under this in BOTH windows"
        />
        <CriteriaNum
          label="trades ≥"
          value={loopCriteria.minTrades}
          step={1}
          min={3}
          max={500}
          onChange={(v) => setLoopConfig({ criteria: { minTrades: v } })}
          title="Closed trades must reach this (in-sample)"
        />
        <CriteriaNum
          label="in-sample"
          value={Math.round(loopTrainPct * 100)}
          step={5}
          min={50}
          max={80}
          suffix="%"
          onChange={(v) => setLoopConfig({ trainPct: v / 100 })}
          title="Share of the bar window used as in-sample (rest is out-of-sample)"
        />
        <CriteriaNum
          label="attempts"
          value={loopMaxAttempts}
          step={1}
          min={2}
          max={24}
          onChange={(v) => setLoopConfig({ maxAttempts: v })}
          title="Improvement attempts after the baseline (AI variants alternate with input tuning)"
        />
        <Input
          value={loopGoal}
          onChange={(e) => setLoopConfig({ goal: e.target.value })}
          placeholder="goal for the desk (optional) — e.g. higher net profit, keep DD tight"
          className="h-7 min-w-[160px] flex-1 border-zinc-800 bg-zinc-950 font-mono text-[9.5px]"
        />
        {running ? (
          <Button
            size="sm"
            className="h-7 gap-1 border border-rose-800 bg-rose-950/60 px-2.5 text-[9.5px] font-bold text-rose-300 hover:bg-rose-900/60"
            onClick={() => void stopLoop()}
          >
            <Square className="h-2.5 w-2.5" /> stop
          </Button>
        ) : (
          <Button
            size="sm"
            className="h-7 gap-1 bg-violet-600 px-2.5 text-[9.5px] font-bold text-white hover:bg-violet-500"
            disabled={loopStarting || !isStrategy || pineApplied}
            onClick={() => void startLoop()}
            title={pineApplied ? 'The AI Loop writes VolScript — for Pine strategies use the Settings Lab (deterministic settings sweeps)' : isStrategy ? `Improve "${scriptName}" on ${symbol} ${tf} (${limit} bars)` : 'apply a strategy to the chart first'}
          >
            {loopStarting ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Play className="h-2.5 w-2.5" />}
            {job ? 're-run loop' : 'run loop'}
          </Button>
        )}
        {job && !running && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 border-zinc-800 bg-zinc-950 px-2 text-[9px] text-zinc-400"
            onClick={() => useScriptLab.setState({ loopJob: null })}
            title="Clear this result"
          >
            <RotateCcw className="h-2.5 w-2.5" />
          </Button>
        )}
      </div>

      {!job && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-zinc-600">
          <SlidersHorizontal className="h-5 w-5 opacity-60" />
          {isStrategy ? (
            <>
              <p className="text-[11px]">
                ready to optimize <span className="text-zinc-300">“{scriptName}”</span> on {symbol} {tf}
              </p>
              <p className="max-w-[340px] text-center text-[9px] leading-relaxed text-zinc-700">
                hit <span className="text-violet-300">run loop</span> — the desk writes up to {loopMaxAttempts}{' '}
                improvement attempts (AI variants alternating with input tuning), each scored{' '}
                <span className="text-zinc-400">in-sample AND out-of-sample</span> against the criteria above; curve-fit
                variants get flagged and the best one comes back with its equity curve.
              </p>
            </>
          ) : (
            <>
              <p className="text-[11px]">the backtest loop improves the APPLIED strategy</p>
              <p className="max-w-[300px] text-center text-[9px] leading-relaxed text-zinc-700">
                run a <span className="text-violet-300">strategy()</span> script on the chart above, set the acceptance
                criteria and the in/out-of-sample split, then hit run — the desk writes improved variants, every attempt
                is scored in-sample AND out-of-sample, and curve-fit variants get flagged.
              </p>
            </>
          )}
        </div>
      )}

      {job && (
        <>
          {/* ── progress strip ─────────────────────────────────────────── */}
          <div className="flex shrink-0 items-center gap-2 rounded-md border border-zinc-800/70 bg-zinc-950/50 px-2 py-1">
            <span
              className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ring-1 ${
                running
                  ? 'bg-violet-950/60 text-violet-300 ring-violet-500/40'
                  : job.status === 'done'
                    ? 'bg-emerald-950/60 text-emerald-300 ring-emerald-500/30'
                    : job.status === 'stopped' || job.status === 'stuck'
                      ? 'bg-amber-950/60 text-amber-300 ring-amber-500/30'
                      : 'bg-rose-950/60 text-rose-300 ring-rose-500/30'
              }`}
            >
              {running ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : job.status === 'done' ? <Check className="h-2.5 w-2.5" /> : <Square className="h-2.5 w-2.5" />}
              {running ? `running · ${job.phase}` : job.status === 'stuck' ? 'stopped: no more progress' : job.status}
            </span>
            <span className="font-mono text-[9px] text-zinc-500">
              {job.attempts.length}/{job.maxAttempts + 1} attempts · {job.foundCount} held up
            </span>
            <span className="flex items-center gap-0.5 font-mono text-[9px] text-zinc-600">
              <Clock className="h-2.5 w-2.5" /> {fmtDur(elapsed)}
            </span>
            <span className="font-mono text-[9px] text-zinc-500">
              {job.symbol} {job.tf} · {job.bars} bars · in {Math.round(job.trainPct * 100)}% / out {100 - Math.round(job.trainPct * 100)}% · {job.barsSource}
            </span>
            {job.note && <span className="ml-auto hidden max-w-[420px] truncate font-mono text-[8.5px] text-zinc-600 lg:block">{job.note}</span>}
            {/* attempts progress bar */}
            <span className="ml-auto h-1 w-24 overflow-hidden rounded bg-zinc-800">
              <span
                className={`block h-full ${running ? 'bg-violet-500' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(100, (job.attempts.length / (job.maxAttempts + 1)) * 100)}%` }}
              />
            </span>
          </div>

          {/* ── body: score chart + attempts | best card ────────────────── */}
          <div className="flex min-h-0 flex-1 gap-1.5 overflow-hidden">
            {/* left: score by attempt + log */}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 overflow-hidden">
              <div className="shrink-0 rounded-md border border-zinc-800/80 bg-[#07090d] p-1">
                <p className="px-1 pb-0.5 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">
                  score by attempt <span className="ml-1 font-normal normal-case text-zinc-700">· ai ● tuning ● baseline ● failed ● ◯ held up</span>
                </p>
                <ScoreByAttempt job={job} />
              </div>
              <ScrollArea className="min-h-0 flex-1 rounded-md border border-zinc-800/80">
                <table className="w-full border-collapse text-left font-mono text-[9px]">
                  <thead className="sticky top-0 bg-zinc-950/95 text-[7.5px] uppercase tracking-wider text-zinc-600">
                    <tr>
                      <th className="px-1.5 py-1.5">#</th>
                      <th className="px-1.5 py-1.5">variant</th>
                      <th className="px-1.5 py-1.5">kind</th>
                      <th className="px-1.5 py-1.5 text-right">score</th>
                      <th className="px-1 py-1.5 text-center" title="criteria passed in-sample">in</th>
                      <th className="px-1 py-1.5 text-center" title="criteria passed out-of-sample">out</th>
                      <th className="px-1.5 py-1.5 text-right">verdict</th>
                      <th className="px-1.5 py-1.5 text-right">net in</th>
                      <th className="px-1.5 py-1.5 text-right">net out</th>
                    </tr>
                  </thead>
                  <tbody>
                    {job.attempts.map(attemptRow)}
                    {job.status === 'running' && (
                      <tr>
                        <td colSpan={9} className="px-2 py-1.5">
                          <span className="flex items-center gap-1.5 text-[9px] text-zinc-500">
                            <Loader2 className="h-2.5 w-2.5 animate-spin text-violet-400" />
                            {job.phase === 'writing'
                              ? 'writing the next variant…'
                              : job.phase === 'tuning'
                                ? 'tuning inputs on the best variant…'
                                : job.phase === 'backtesting'
                                  ? 'backtesting the attempt…'
                                  : job.phase === 'scoring'
                                    ? 'scoring against the criteria…'
                                    : 'preparing the next attempt…'}
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </div>

            {/* right: best-so-far card */}
            {best && (
              <div className="flex w-[46%] min-w-[300px] max-w-[520px] shrink-0 flex-col gap-1.5 overflow-y-auto rounded-md border border-zinc-800/80 bg-zinc-950/60 p-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-zinc-400">
                    best so far · #{best.idx}
                  </span>
                  <span className="truncate font-mono text-[10px] font-semibold text-zinc-100" title={best.label}>
                    {best.label}
                  </span>
                  <span className="ml-auto rounded-md bg-amber-950/40 px-1.5 py-0.5 font-mono text-[13px] font-bold text-amber-300 ring-1 ring-amber-500/30">
                    {best.score}
                  </span>
                </div>
                {verdictBadge && (
                  <span className={`flex items-center gap-1 self-start rounded px-1.5 py-0.5 text-[8.5px] font-bold ring-1 ${verdictBadge.cls}`}>
                    {verdictBadge.icon} {verdictBadge.text}
                  </span>
                )}

                {/* actions — kept above the fold (the reference card's Add to chart) */}
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    className="h-7 gap-1 bg-teal-600 px-2.5 text-[9.5px] font-bold text-zinc-950 hover:bg-teal-500"
                    onClick={() => {
                      applyLoopBest();
                      setBottomTab('backtest');
                    }}
                    title="Load this variant into the editor and apply it to the chart above"
                  >
                    {best.inStats.netProfitPct + best.outStats.netProfitPct >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                    apply to chart
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 border-zinc-800 bg-zinc-950 px-2 text-[9px] text-zinc-300"
                    onClick={() => setBottomTab('editor')}
                    title="Open the editor tab — the applied script is this variant"
                  >
                    <FileCode2 className="h-2.5 w-2.5" /> open in editor
                  </Button>
                </div>
                {best.aiNote && (
                  <p className="line-clamp-2 font-mono text-[8.5px] leading-relaxed text-zinc-500" title={best.aiNote}>
                    <Sparkles className="mr-1 inline h-2.5 w-2.5 text-violet-400" />
                    {best.aiNote}
                  </p>
                )}

                {/* criteria table: in/out */}
                <table className="w-full border-collapse font-mono text-[9px]">
                  <thead>
                    <tr className="text-[7.5px] uppercase tracking-wider text-zinc-600">
                      <th className="px-1.5 py-1 text-left">criterion</th>
                      <th className="px-1.5 py-1 text-right">in-sample</th>
                      <th className="px-1.5 py-1 text-right">out-sample</th>
                    </tr>
                  </thead>
                  <tbody>
                    {best.checks.map((c) => (
                      <tr key={c.id} className="border-t border-zinc-800/60">
                        <td className="px-1.5 py-1 text-zinc-400">
                          {c.label} <span className="text-zinc-600">{c.want}</span>
                        </td>
                        <td className={`px-1.5 py-1 text-right ${passTone(c.inPass)}`}>
                          {c.id === 'trades' ? c.inValue.toFixed(0) : c.inValue.toFixed(2)} {c.inPass ? <Check className="inline h-2.5 w-2.5" /> : <X className="inline h-2.5 w-2.5" />}
                        </td>
                        <td className={`px-1.5 py-1 text-right ${passTone(c.outPass)}`}>
                          {c.id === 'trades' ? c.outValue.toFixed(0) : c.outValue.toFixed(2)} {c.outPass ? <Check className="inline h-2.5 w-2.5" /> : <X className="inline h-2.5 w-2.5" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* headline metrics */}
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { l: 'net in', v: pct(best.inStats.netProfitPct), up: best.inStats.netProfitPct >= 0 },
                    { l: 'net out', v: pct(best.outStats.netProfitPct), up: best.outStats.netProfitPct >= 0 },
                    { l: 'PF in/out', v: `${best.inStats.profitFactor.toFixed(2)}/${best.outStats.profitFactor.toFixed(2)}`, up: best.outStats.profitFactor >= 1 },
                    { l: 'trades', v: `${best.inStats.trades + best.outStats.trades}`, up: true },
                  ].map((m) => (
                    <div key={m.l} className="rounded border border-zinc-800/80 bg-zinc-950/70 px-1.5 py-1">
                      <p className="text-[7px] font-bold uppercase tracking-[0.12em] text-zinc-600">{m.l}</p>
                      <p className={`font-mono text-[10.5px] font-bold ${m.up ? 'text-emerald-400' : 'text-rose-400'}`}>{m.v}</p>
                    </div>
                  ))}
                </div>

                {/* equity: solid in / dashed out */}
                <div className="shrink-0 rounded-md border border-zinc-800/80 bg-[#07090d] p-1">
                  <p className="px-1 pb-0.5 text-[7.5px] font-bold uppercase tracking-[0.14em] text-zinc-600">
                    equity · solid = in-sample · dashed = out-of-sample
                  </p>
                  <BestEquity job={job} />
                </div>


              </div>
            )}
          </div>

          {job.error && (
            <p className="shrink-0 rounded border border-rose-800/50 bg-rose-950/30 px-2 py-1 font-mono text-[9px] text-rose-300">
              {job.error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
