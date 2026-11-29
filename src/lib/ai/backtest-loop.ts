// ---------------------------------------------------------------------------
// backtest-loop — the autonomous AI optimization loop (the video's
// "Backtest Loop" / Quant 2.0 workflow), server-side.
//
// One job = one strategy improvement campaign on a fixed dataset:
//   • attempt 0 evaluates the BASELINE (the trader's current script)
//   • then up to `maxAttempts` improvement attempts alternate between
//       AI VARIANTS  — the desk model rewrites the strategy (grounded in the
//                      VolScript reference, the dataset profile, the criteria
//                      and every previous attempt's score — so it stops
//                      repeating failed ideas), compile-checked with ONE
//                      repair round before it can score
//       INPUT TUNING — deterministic grid mutations of the best variant's
//                      numeric inputs (guaranteed progress, no AI needed)
//   • every attempt is scored 0-100 by the walk-forward module (in-sample vs
//     out-of-sample criteria; curve-fit strategies are flagged and score less)
//   • the loop STOPS when a variant HOLDS UP out of sample (or attempts run
//     out) and the best variant ships back with its code + equity curve.
//
// Jobs live in an in-process map (single-node deployment), run in the
// background with `await` gaps so HTTP polls interleave, and are injectable
// with the AI function — the vitest suite drives the whole engine with a
// deterministic fake model and no network.
// ---------------------------------------------------------------------------

import { runUnified, isPineScript } from '@/lib/scriptlang/unified';
import type { RunResult, ScriptBar, InputSpec } from '@/lib/scriptlang/types';
import { VOLSCRIPT_REFERENCE } from '@/lib/scriptlang/ai-reference';
import {
  scoreWindows, splitWindows, clampMutation, mulberry32,
  DEFAULT_LOOP_CRITERIA, type LoopCriteria, type CriteriaCheck, type WindowStats,
} from '@/lib/scriptlang/walkforward';
import { loadBars, TF_KEYS, type TfKey } from '@/lib/quant/indicator-service';

export type { LoopCriteria, CriteriaCheck };
export type { WindowStats };

export type AiFn = (prompt: string) => Promise<string>;
export type LoopAttemptKind = 'baseline' | 'ai' | 'tuning';

/** attempt outcome taxonomy (mirrors the reference platform's loop report) */
export type LoopOutcome = 'passed' | 'heldOut' | 'missed' | 'compileError' | 'duplicate' | 'noBacktest';

/** what the desk is doing right now (the loop progress phases) */
export type LoopPhase = 'preparing' | 'writing' | 'tuning' | 'backtesting' | 'scoring';

export interface LoopStartOpts {
  code: string;
  symbol: string;
  tf: string;
  limit: number;
  criteria: LoopCriteria;
  /** in-sample share of the window, 0.5-0.8 (default 0.6) */
  trainPct: number;
  /** total improvement attempts after the baseline (default 8, max 24) */
  maxAttempts: number;
  /** free-form goal, e.g. "higher net profit, keep drawdown tight" */
  goal?: string;
  /** the CHART's own bars — when provided the loop optimizes exactly what
   *  the chart shows (the reference platform's semantics); the server ladder
   *  is only a fallback for headless calls */
  bars?: ScriptBar[];
}

export interface LoopAttemptPublic {
  idx: number;
  label: string;
  kind: LoopAttemptKind;
  /** strategy family the desk declared for this attempt ("Trend-aligned breaks" …) */
  family: string;
  outcome: LoopOutcome;
  /** how many criteria missed in-sample (for 'missed') */
  missedCount: number;
  compileOk: boolean;
  errorLine?: number;
  errorMessage?: string;
  score: number;
  heldUp: boolean;
  overfit: boolean;
  weak: boolean;
  checks: CriteriaCheck[];
  inStats: CompactWindow;
  outStats: CompactWindow;
  aiNote?: string;
  repairRounds?: number;
}

export interface CompactWindow {
  netProfit: number;
  netProfitPct: number;
  trades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdownPct: number;
}

export interface LoopBestPublic {
  idx: number;
  label: string;
  kind: LoopAttemptKind;
  score: number;
  heldUp: boolean;
  overfit: boolean;
  checks: CriteriaCheck[];
  inStats: CompactWindow;
  outStats: CompactWindow;
  aiNote?: string;
  code: string;
  /** input overrides the variant runs with (tuning attempts live here) */
  inputs: Record<string, number | boolean | string>;
  /** in-sample equity (solid) + out-of-sample equity (dashed), video-style */
  equityIn: number[];
  equityOut: number[];
  initialCapital: number;
}

export interface LoopJobPublic {
  id: string;
  status: 'running' | 'done' | 'stopped' | 'stuck' | 'error';
  /** live phase while running (writing / backtesting / scoring …) */
  phase: LoopPhase;
  startedAt: number;
  updatedAt: number;
  elapsedMs: number;
  symbol: string;
  tf: string;
  bars: number;
  barsSource: string;
  splitIdx: number;
  trainPct: number;
  criteria: LoopCriteria;
  maxAttempts: number;
  attempts: LoopAttemptPublic[];
  baselineScore: number;
  best: LoopBestPublic | null;
  foundCount: number;
  note?: string;
  error?: string;
}

// ── internal job record ─────────────────────────────────────────────────────

interface InternalAttempt {
  idx: number;
  label: string;
  kind: LoopAttemptKind;
  family: string;
  outcome: LoopOutcome;
  missedCount: number;
  compileOk: boolean;
  errorLine?: number;
  errorMessage?: string;
  code?: string;
  inputs?: Record<string, number | boolean | string>;
  run?: RunResult;
  score: number;
  checks: CriteriaCheck[];
  inStats: WindowStats;
  outStats: WindowStats;
  heldUp: boolean;
  metInSample: boolean;
  overfit: boolean;
  weak: boolean;
  aiNote?: string;
  repairRounds?: number;
}

interface InternalJob {
  id: string;
  status: LoopJobPublic['status'];
  phase: LoopPhase;
  startedAt: number;
  updatedAt: number;
  symbol: string;
  tf: string;
  bars: ScriptBar[];
  barsSource: string;
  splitIdx: number;
  trainPct: number;
  criteria: LoopCriteria;
  maxAttempts: number;
  goal?: string;
  attempts: InternalAttempt[];
  bestIdx: number; // -1 = none
  /** consecutive attempts without a new best — the stuck detector */
  noProgressRun: number;
  stopRequested: boolean;
  error?: string;
  note?: string;
  promise?: Promise<void>;
  /** normalized codes the AI already returned — dedupe guard */
  aiCodes: Set<string>;
  /** input signatures already tuned — never re-test the same grid cell */
  tunedSigs: Set<string>;
}

const JOBS = new Map<string, InternalJob>();
const MAX_JOBS_KEPT = 6;
let jobSeq = 0;

function pruneJobs(): void {
  if (JOBS.size <= MAX_JOBS_KEPT) return;
  const arr = [...JOBS.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt);
  for (const [id, j] of arr) {
    if (JOBS.size <= MAX_JOBS_KEPT) break;
    if (j.status !== 'running') JOBS.delete(id);
  }
  if (JOBS.size > MAX_JOBS_KEPT) {
    for (const [id] of arr) {
      if (JOBS.size <= MAX_JOBS_KEPT) break;
      JOBS.delete(id);
    }
  }
}

export function getJob(id: string): LoopJobPublic | null {
  const j = JOBS.get(id);
  return j ? toPublic(j) : null;
}

function compact(w: WindowStats): CompactWindow {
  return {
    netProfit: +w.netProfit.toFixed(2),
    netProfitPct: +w.netProfitPct.toFixed(3),
    trades: w.trades,
    winRate: +w.winRate.toFixed(2),
    profitFactor: +w.profitFactor.toFixed(3),
    maxDrawdownPct: +w.maxDrawdownPct.toFixed(2),
  };
}

function verdictOf(a: InternalAttempt, _j: InternalJob): { heldUp: boolean; overfit: boolean; weak: boolean } {
  return { heldUp: a.heldUp, overfit: a.overfit, weak: a.weak };
}

function bestPublicOf(j: InternalJob): LoopBestPublic | null {
  if (j.bestIdx < 0) return null;
  const a = j.attempts[j.bestIdx];
  if (!a.run?.backtest) return null;
  const bt = a.run.backtest;
  const { inEquity, outEquity } = splitWindows(bt, j.splitIdx);
  return {
    idx: a.idx,
    label: a.label,
    kind: a.kind,
    score: a.score,
    heldUp: a.heldUp,
    overfit: a.overfit,
    checks: a.checks,
    inStats: compact(a.inStats),
    outStats: compact(a.outStats),
    aiNote: a.aiNote,
    code: a.code ?? '',
    inputs: a.inputs ?? {},
    equityIn: inEquity.map((x) => +x.toFixed(2)),
    equityOut: outEquity.map((x) => +x.toFixed(2)),
    initialCapital: bt.stats.initialCapital,
  };
}

function toPublic(j: InternalJob): LoopJobPublic {
  return {
    id: j.id,
    status: j.status,
    phase: j.phase,
    startedAt: j.startedAt,
    updatedAt: j.updatedAt,
    elapsedMs: j.updatedAt - j.startedAt,
    symbol: j.symbol,
    tf: j.tf,
    bars: j.bars.length,
    barsSource: j.barsSource,
    splitIdx: j.splitIdx,
    trainPct: j.trainPct,
    criteria: j.criteria,
    maxAttempts: j.maxAttempts,
    attempts: j.attempts.map((a) => ({
      idx: a.idx,
      label: a.label,
      kind: a.kind,
      family: a.family,
      outcome: a.outcome,
      missedCount: a.missedCount,
      compileOk: a.compileOk,
      errorLine: a.errorLine,
      errorMessage: a.errorMessage,
      score: a.score,
      heldUp: a.heldUp,
      overfit: a.overfit,
      weak: a.weak,
      checks: a.checks,
      inStats: compact(a.inStats),
      outStats: compact(a.outStats),
      aiNote: a.aiNote,
      repairRounds: a.repairRounds,
    })),
    baselineScore: j.attempts.length ? j.attempts[0].score : 0,
    best: bestPublicOf(j),
    foundCount: j.attempts.filter((a) => a.heldUp).length,
    note: j.note,
    error: j.error,
  };
}

// ── helpers ─────────────────────────────────────────────────────────────────

function extractCode(reply: string): string | undefined {
  const fence = reply.match(/```(?:volscript|pine|v5|v6|javascript)?\s*\n([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  if (/^\/\/@version|^(indicator|strategy)\(/m.test(reply.trim()) && reply.includes('strategy.entry')) {
    return reply.trim();
  }
  return undefined;
}

function scriptTitle(code: string, fallback: string): string {
  return code.match(/(?:indicator|strategy)\("([^"]+)"/)?.[1] ?? fallback;
}

function datasetProfile(bars: ScriptBar[]): string {
  if (!bars.length) return 'no bars';
  const first = bars[0];
  const last = bars[bars.length - 1];
  const lo = Math.min(...bars.map((b) => b.l));
  const hi = Math.max(...bars.map((b) => b.h));
  const ret = (last.c / first.c - 1) * 100;
  const avgVol = bars.reduce((s, b) => s + b.v, 0) / bars.length;
  return `${bars.length} bars, ${new Date(first.ts).toISOString().slice(0, 10)} → ${new Date(last.ts).toISOString().slice(0, 10)}, price ${lo.toFixed(1)}-${hi.toFixed(1)} (${last.c.toFixed(1)} last), window move ${ret >= 0 ? '+' : ''}${ret.toFixed(1)}%, avg bar volume ${avgVol.toFixed(0)}`;
}

function emptyWindow(): WindowStats {
  return {
    netProfit: 0, capitalAtStart: 0, netProfitPct: 0, trades: 0, wins: 0,
    winRate: 0, profitFactor: 0, maxDrawdownPct: 0, equity: [],
  };
}

/** Evaluate code+inputs on the job's bars → internal attempt (or failed compile). */
/** family declared by the desk in the top comment: `// family: Short Name` */
function familyOf(code: string, kind: LoopAttemptKind): string {
  if (kind === 'baseline') return 'Baseline';
  if (kind === 'tuning') return 'Tuning';
  const m = code.match(/^\/\/\s*family:\s*(.+)$/mi);
  if (m) return m[1].trim().slice(0, 40);
  return 'General';
}

async function evaluate(
  j: InternalJob,
  label: string,
  kind: LoopAttemptKind,
  code: string,
  inputs?: Record<string, number | boolean | string>,
  aiNote?: string,
): Promise<InternalAttempt> {
  j.phase = 'backtesting';
  // engine-agnostic: pine baselines (the TradeIQ catalog) run on PineWASM,
  // VolScript on the in-page interpreter — same RunResult contract
  const run = await runUnified(code, j.bars, { inputs });
  const base: InternalAttempt = {
    idx: j.attempts.length,
    label,
    kind,
    family: familyOf(code, kind),
    outcome: 'noBacktest',
    missedCount: 0,
    compileOk: false,
    code,
    inputs,
    score: 0,
    checks: [],
    inStats: emptyWindow(),
    outStats: emptyWindow(),
    heldUp: false,
    metInSample: false,
    overfit: false,
    weak: false,
    aiNote,
  };
  if (!run.ok || run.kind !== 'strategy' || !run.backtest) {
    return {
      ...base,
      outcome: 'compileError',
      compileOk: false,
      errorLine: run.error?.line,
      errorMessage: run.ok ? 'strategy declared but no orders produced' : run.error?.message,
    };
  }
  j.phase = 'scoring';
  const sc = scoreWindows(run.backtest, j.criteria, j.splitIdx);
  const missed = sc.checks.filter((c) => !c.inPass).length;
  const outcome: LoopOutcome = sc.heldUp ? 'passed' : sc.metInSample ? 'heldOut' : 'missed';
  return {
    ...base,
    outcome,
    missedCount: missed,
    compileOk: true,
    run,
    score: sc.score,
    checks: sc.checks,
    inStats: sc.inStats,
    outStats: sc.outStats,
    heldUp: sc.heldUp,
    metInSample: sc.metInSample,
    overfit: sc.overfit,
    weak: sc.weak,
  };
}

// ── the AI prompt ───────────────────────────────────────────────────────────

// ── the Pine v6 loop reference — a compact, engine-proven strategy shape ────
const PINE_LOOP_REFERENCE = `//@version=6
strategy("Z Band Reversion", overlay=true,
     commission_type=strategy.commission.percent, commission_value=0.05)
len  = input.int(20, "Band Length", minval=5)
mult = input.float(2.0, "Band Width", step=0.1)
basis = ta.sma(close, len)
dev   = mult * ta.stdev(close, len)
upper = basis + dev
lower = basis - dev

// long when price closes back inside the lower band; reverse entries flip sides
longSig  = ta.crossover(close, lower)
shortSig = ta.crossunder(close, upper)

var float stopPx = na
var float tgtPx  = na
atr = ta.atr(14)
if longSig and strategy.position_size <= 0
    strategy.entry("long", strategy.long)
    stopPx := close - 1.5 * atr
    tgtPx  := close + 2.0 * atr
if shortSig and strategy.position_size >= 0
    strategy.entry("short", strategy.short)
    stopPx := close + 1.5 * atr
    tgtPx  := close - 2.0 * atr
// re-declare the exit while in position — the engine persists it from entry
if strategy.position_size > 0
    strategy.exit("lx", from_entry="long", stop=stopPx, limit=tgtPx)
if strategy.position_size < 0
    strategy.exit("sx", from_entry="short", stop=stopPx, limit=tgtPx)

plot(basis, "Basis", color=color.new(color.orange, 0))
p1 = plot(upper, "Upper", color=color.new(color.teal, 0))
p2 = plot(lower, "Lower", color=color.new(color.teal, 0))
fill(p1, p2, color=color.new(color.teal, 92))`;

function buildVariantPrompt(j: InternalJob, best: InternalAttempt | null): string {
  const c = j.criteria;
  // pine baselines (the TradeIQ pine v6 catalog) keep the loop in Pine
  const isPine = isPineScript(best?.code ?? j.attempts[0]?.code ?? '');
  const aiAttempts = j.attempts.filter((a) => a.kind === 'ai');
  const recent = j.attempts.slice(-8).map((a) => {
    const v = a.compileOk
      ? a.heldUp
        ? 'HELD UP out of sample'
        : a.overfit
          ? 'meets every criterion in-sample, FAILS out of sample (curve fit)'
          : 'weak'
      : `did not compile: line ${a.errorLine ?? '?'} — ${a.errorMessage ?? ''}`;
    const inS = `in: PF ${a.inStats.profitFactor.toFixed(2)}, WR ${a.inStats.winRate.toFixed(0)}%, DD ${a.inStats.maxDrawdownPct.toFixed(1)}%, ${a.inStats.trades} trades, net ${a.inStats.netProfitPct >= 0 ? '+' : ''}${a.inStats.netProfitPct.toFixed(1)}%`;
    const outS = `out: PF ${a.outStats.profitFactor.toFixed(2)}, WR ${a.outStats.winRate.toFixed(0)}%, DD ${a.outStats.maxDrawdownPct.toFixed(1)}%, ${a.outStats.trades} trades, net ${a.outStats.netProfitPct >= 0 ? '+' : ''}${a.outStats.netProfitPct.toFixed(1)}%`;
    return `- #${a.idx} "${a.label}" (${a.kind}, score ${a.score}/100): ${inS} · ${outS} — ${v}`;
  }).join('\n');

  const bestBlock = best
    ? [
        `CURRENT BEST: "${best.label}" [family: ${best.family}] (in-sample score ${best.score}/100)`,
        `  in-sample:  PF ${best.inStats.profitFactor.toFixed(2)} · WR ${best.inStats.winRate.toFixed(0)}% · DD ${best.inStats.maxDrawdownPct.toFixed(1)}% · ${best.inStats.trades} trades · net ${best.inStats.netProfitPct >= 0 ? '+' : ''}${best.inStats.netProfitPct.toFixed(1)}%`,
        `  out-of-sample (pass/fail only, numbers held back): ${best.checks.map((k) => `${k.label} ${k.outPass ? 'PASS' : 'FAIL'}`).join(', ')}`,
        `  failing in-sample criteria: ${best.checks.filter((k) => !k.inPass).map((k) => `${k.label} ${k.want} (has ${k.inValue.toFixed(2)})`).join('; ') || 'none — push the profit higher'}`,
        '',
        'BEST SCRIPT (improve THIS):',
        `\`\`\`${isPineScript(best.code ?? '') ? 'pine' : 'volscript'}`,
        best.code ?? j.attempts[0]?.code ?? '',
        '```',
      ].join('\n')
    : '';

  // trade-frequency gap: the #1 reason strategies fail the criteria here
  const bestTrades = best ? best.inStats.trades + best.outStats.trades : 0;
  const freqDirective =
    best && bestTrades < c.minTrades
      ? [
          `CRITICAL — TRADE FREQUENCY: the current best only produces ${bestTrades} closed trades on this window but the criteria need ≥ ${c.minTrades}. Filtering the entries further CANNOT close that gap. You MUST redesign the entry so it trades far more often: shorter windows (e.g. RSI(7-14) swings, Bollinger/z-score band reversion, 5-20 bar breakouts, Donchian flips), and allow BOTH long and short entries. Do not keep a slow crossover as the core entry.`,
        ].join('\n')
      : '';

  const antiRepeat = aiAttempts.length
    ? [
        `NEVER return a script you (or a previous attempt) have returned before — the attempt list above is your OWN history; repeating any entry logic wastes an attempt. This attempt MUST use a materially different entry/exit idea.`,
      ].join('\n')
    : '';

  return [
    `You are the strategy-improvement engine of a trading terminal. Write ONE improved variant of the ${isPine ? 'Pine Script v6' : 'VolScript'} strategy below so it scores HIGHER on the acceptance criteria, IN-SAMPLE AND OUT-OF-SAMPLE.`,
    '',
    `# Dataset: ${j.symbol} perp, ${j.tf} timeframe. ${datasetProfile(j.bars)}. Orderflow natives available: buyvol, sellvol, delta, cvd.`,
    `# Walk-forward: the first ${Math.round(j.trainPct * 100)}% of bars are IN-SAMPLE, the remaining ${Math.round((1 - j.trainPct) * 100)}% are OUT-OF-SAMPLE. Both must pass — strategies that only pass in-sample are REJECTED as curve fit.`,
    `# Acceptance criteria (both windows): profit factor ≥ ${c.minProfitFactor}, win rate ≥ ${c.minWinRatePct}%, max drawdown ≤ ${c.maxDrawdownPct}%, ≥ ${c.minTrades} closed trades.`,
    j.goal ? `# Trader goal: ${j.goal}` : '',
    freqDirective,
    antiRepeat,
    '',
    '# Previous attempts (each failed for the stated reason — do not repeat their ideas):',
    recent || '(none yet — you are the first improvement attempt)',
    '',
    bestBlock,
    '',
    '# How to score high:',
    '- Change ONE coherent thing: a better ENTRY (regime/trend/volatility/flow), a better EXIT (trailing stop, take-profit at an R multiple), or smarter stop sizing — not everything at once.',
    '- ROBUSTNESS over curve fitting: standard parameter ranges (EMA 10-60, RSI 7-21, ATR 12-20, z-score window 20-100). No magic constants tuned to this exact window.',
    '- Trade enough: aim for at least the minimum trade count — a strategy with 5 perfect trades fails. If the baseline is too slow, switch strategy FAMILY (mean reversion / breakout / momentum), not parameters.',
    `- Keep it a strategy(): strategy("Short Descriptive Name", overlay=true, ...) with strategy.entry + strategy.exit stops; commission as in the baseline.${isPine ? ' Pine v6 syntax: declare inputs with input.int()/input.float(), plots with plot(), and ALWAYS set stops/targets at entry (var float stopPx = na updated on entry, strategy.exit re-declared while in position).' : ''}`,
    '- Optional edge: confirm entries with orderflow (delta/cvd rising for longs, falling for shorts) or a volatility filter (only trade when ta.atr(14) is above its own 100-bar average).',
    '- Engine note: strategy.close(id) closes whatever position is open — guard exits by direction (close longs only on long-exit conditions) or exit by reversing entries.',
    '',
    isPine
      ? [
          '# Pine Script v6 reference (the baseline is REAL Pine — keep attempts in Pine v6)',
          PINE_LOOP_REFERENCE,
          '',
          'Output ONLY one complete Pine Script v6 strategy in a single code fence, starting with `//@version=6`. The first comment after it must be exactly `// family: <2-3 word family name for your idea>` and then `// <one short line naming your idea>`. No prose.',
        ]
      : [
          '# VolScript reference',
          VOLSCRIPT_REFERENCE,
          '',
          'Output ONLY one complete VolScript script in a single code fence. The first two comment lines must be exactly: `// family: <2-3 word family name for your idea>` and `// <one short line naming your idea>`. No prose.',
        ],
  ].filter(Boolean).join('\n');
}

// ── tuning (deterministic input-grid mutations) ─────────────────────────────

// successive tuning attempts cycle through progressively wider grids so
// repeat tuning on an unchanged best always explores NEW cells
const TUNE_GRIDS: number[][] = [
  [0.75, 1, 1.3],
  [0.6, 1, 1.5],
  [0.85, 1, 1.18],
  [0.7, 1, 1.45],
];

function inputSig(inputs: Record<string, number | boolean | string>): string {
  return JSON.stringify(Object.keys(inputs).sort().map((k) => `${k}=${inputs[k]}`));
}

async function tuneAttempt(j: InternalJob, best: InternalAttempt, seed: number): Promise<InternalAttempt> {
  const code = best.code ?? j.attempts[0]?.code ?? '';
  const label = `Tune ${scriptTitle(code, best.label)}`;
  const probe = await runUnified(code, j.bars, { inputs: best.inputs ?? {} });
  const specs: InputSpec[] = probe.ok ? probe.inputs : [];
  if (!specs.length) {
    return await evaluate(j, label, 'tuning', code, best.inputs ?? {});
  }
  // pick the two most tunable numeric inputs (lengths/factors first)
  const numeric = specs.filter((s) => s.type === 'int' || s.type === 'float');
  const ranked = [...numeric].sort((a, b) => {
    const rank = (s: InputSpec) => (/len|period|factor|mult|length|window/i.test(s.title) ? 0 : 1);
    return rank(a) - rank(b);
  });
  const chosen = ranked.slice(0, 2);
  if (!chosen.length) return await evaluate(j, label, 'tuning', code, best.inputs ?? {});

  const mults = TUNE_GRIDS[j.tunedSigs.size % TUNE_GRIDS.length];
  const combos: Array<Record<string, number | boolean | string>> = [];
  const baseInputs = best.inputs ?? {};
  for (const mA of mults) {
    for (const mB of chosen.length > 1 ? mults : [1]) {
      const inputs: Record<string, number | boolean | string> = { ...baseInputs };
      const a = chosen[0];
      const curA = typeof baseInputs[a.key] === 'number' ? (baseInputs[a.key] as number) : (a.def as number);
      inputs[a.key] = clampMutation((curA as number) * mA, a.type === 'int', a.minval, a.maxval);
      if (chosen.length > 1) {
        const b = chosen[1];
        const curB = typeof baseInputs[b.key] === 'number' ? (baseInputs[b.key] as number) : (b.def as number);
        inputs[b.key] = clampMutation((curB as number) * mB, b.type === 'int', b.minval, b.maxval);
      }
      // never re-test a grid cell this job already tried
      const sig = inputSig(inputs);
      if (!j.tunedSigs.has(sig)) {
        j.tunedSigs.add(sig);
        combos.push(inputs);
      }
    }
  }
  if (!combos.length) {
    // every nearby cell is exhausted — widen: try single-input extremes
    for (const s of chosen) {
      for (const m of [0.5, 2.0]) {
        const inputs: Record<string, number | boolean | string> = { ...baseInputs };
        const cur = typeof baseInputs[s.key] === 'number' ? (baseInputs[s.key] as number) : (s.def as number);
        inputs[s.key] = clampMutation((cur as number) * m, s.type === 'int', s.minval, s.maxval);
        const sig = inputSig(inputs);
        if (!j.tunedSigs.has(sig)) {
          j.tunedSigs.add(sig);
          combos.push(inputs);
        }
      }
    }
  }
  if (!combos.length) return await evaluate(j, label, 'tuning', code, best.inputs ?? {});
  // deterministic evaluation order (seeded shuffle → stable across reruns)
  const rng = mulberry32(seed);
  for (let i = combos.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [combos[i], combos[k]] = [combos[k], combos[i]];
  }

  let bestEval: InternalAttempt | null = null;
  for (const inputs of combos) {
    const ev = await evaluate(j, label, 'tuning', code, inputs);
    if (
      !bestEval ||
      ev.score > bestEval.score ||
      (ev.score === bestEval.score && ev.inStats.netProfit + ev.outStats.netProfit > bestEval.inStats.netProfit + bestEval.outStats.netProfit)
    ) {
      bestEval = ev;
    }
  }
  const out = bestEval ?? (await evaluate(j, label, 'tuning', code, best.inputs ?? {}));
  const tuned = Object.entries(out.inputs ?? {})
    .filter(([k]) => chosen.some((c) => c.key === k))
    .map(([, v]) => String(v))
    .join('/');
  out.label = `${label} (${tuned})`;
  return out;
}

// ── the loop runner ─────────────────────────────────────────────────────────

const DEFAULT_AI_FN: AiFn = async (prompt) => {
  const { generateText } = await import('ai');
  const { createZaiModel } = await import('./zai-provider');
  const res = await generateText({ model: createZaiModel(), prompt });
  return res.text;
};

export function requestStop(id: string): boolean {
  const j = JOBS.get(id);
  if (!j) return false;
  j.stopRequested = true;
  return true;
}

export async function startLoop(opts: LoopStartOpts, aiFn: AiFn = DEFAULT_AI_FN): Promise<LoopJobPublic> {
  if (opts.bars && opts.bars.length >= 60) {
    return startLoopOnBars(opts.bars, 'chart', opts, aiFn);
  }
  const { bars, source } = await loadLoopBars(opts);
  return startLoopOnBars(bars, source, opts, aiFn);
}

/** bar loading for a loop — isolated so tests can inject synthetic bars. */
export async function loadLoopBars(
  opts: Pick<LoopStartOpts, 'symbol' | 'tf' | 'limit'>,
): Promise<{ bars: ScriptBar[]; source: string }> {
  const symbol = (opts.symbol || 'BTC').toUpperCase();
  const tf = (TF_KEYS.includes(opts.tf as TfKey) ? opts.tf : '1h') as TfKey;
  const limit = Math.max(120, Math.min(1000, Math.round(opts.limit || 600)));
  const loaded = await loadBars(symbol, tf, limit);
  const bars: ScriptBar[] = loaded.bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb }));
  if (bars.length < 60) throw new Error(`not enough bars for a loop (${bars.length} loaded — need ≥ 60)`);
  return { bars, source: loaded.source };
}

/** the loop on an explicit bar ladder — the test entry point (no network). */
export async function startLoopOnBars(
  bars: ScriptBar[],
  barsSource: string,
  opts: LoopStartOpts,
  aiFn: AiFn = DEFAULT_AI_FN,
): Promise<LoopJobPublic> {
  if (bars.length < 60) throw new Error(`not enough bars for a loop (${bars.length} — need ≥ 60)`);
  const symbol = (opts.symbol || 'BTC').toUpperCase();
  const tf = (TF_KEYS.includes(opts.tf as TfKey) ? opts.tf : '1h') as TfKey;
  const criteria: LoopCriteria = {
    minProfitFactor: clampNum(opts.criteria?.minProfitFactor, 0.5, 10, DEFAULT_LOOP_CRITERIA.minProfitFactor),
    minWinRatePct: clampNum(opts.criteria?.minWinRatePct, 5, 95, DEFAULT_LOOP_CRITERIA.minWinRatePct),
    maxDrawdownPct: clampNum(opts.criteria?.maxDrawdownPct, 1, 80, DEFAULT_LOOP_CRITERIA.maxDrawdownPct),
    minTrades: Math.round(clampNum(opts.criteria?.minTrades, 3, 500, DEFAULT_LOOP_CRITERIA.minTrades)),
  };
  const trainPct = clampNum(opts.trainPct, 0.5, 0.8, 0.6);
  const maxAttempts = Math.max(2, Math.min(24, Math.round(opts.maxAttempts || 8)));
  const splitIdx = Math.floor(bars.length * trainPct);

  jobSeq += 1;
  const id = `loop-${Date.now().toString(36)}-${jobSeq}`;
  const job: InternalJob = {
    id,
    status: 'running',
    startedAt: Date.now(),
    updatedAt: Date.now(),
    symbol,
    tf,
    bars,
    barsSource,
    splitIdx,
    trainPct,
    criteria,
    maxAttempts,
    goal: opts.goal?.slice(0, 400),
    attempts: [],
    bestIdx: -1,
    noProgressRun: 0,
    phase: 'preparing',
    stopRequested: false,
    aiCodes: new Set(),
    tunedSigs: new Set(),
  };
  JOBS.set(id, job);
  pruneJobs();

  const baselineCode = opts.code.slice(0, 24_000);
  job.promise = runJob(job, baselineCode, aiFn).catch((e) => {
    job.status = 'error';
    job.error = e instanceof Error ? e.message : String(e);
    job.updatedAt = Date.now();
  });
  // let the baseline evaluate before returning so the caller sees attempt 0
  await firstTick(job);
  return toPublic(job);
}

function firstTick(job: InternalJob): Promise<void> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const check = () => {
      if (job.attempts.length >= 1 || job.status !== 'running' || Date.now() - t0 > 10_000) resolve();
      else setTimeout(check, 40);
    };
    check();
  });
}

async function runJob(job: InternalJob, baselineCode: string, aiFn: AiFn): Promise<void> {
  // ── attempt 0: the baseline ────────────────────────────────────────────
  const baseline = await evaluate(job, scriptTitle(baselineCode, 'Baseline'), 'baseline', baselineCode, {});
  job.attempts.push(baseline);
  if (baseline.compileOk) job.bestIdx = 0;
  job.phase = 'preparing';
  job.updatedAt = Date.now();

  for (let i = 1; i <= job.maxAttempts; i++) {
    if (job.stopRequested) {
      job.status = 'stopped';
      job.note = 'stopped by the trader';
      job.updatedAt = Date.now();
      return;
    }
    const best = job.bestIdx >= 0 ? job.attempts[job.bestIdx] : null;
    if (best?.heldUp && job.attempts.length >= 3) {
      job.status = 'done';
      job.note = `found a strategy that holds up out of sample (attempt #${best.idx} "${best.label}")`;
      job.updatedAt = Date.now();
      return;
    }
    // stuck detection (the reference platform's "Stopped: no more progress"):
    // burn the budget only while attempts keep improving the best score
    if (job.noProgressRun >= 6 && job.attempts.length >= 5) {
      job.status = 'stuck';
      job.note = best
        ? `stopped: no more progress after ${job.noProgressRun} attempts — best is #${best.idx} "${best.label}" (score ${best.score}/100). Easing a criterion or a longer range gives the next run more room.`
        : 'stopped: no more progress';
      job.updatedAt = Date.now();
      return;
    }

    const wantAi = i % 2 === 1;
    let attempt: InternalAttempt;
    if (wantAi && best) {
      job.phase = 'writing';
      attempt = await aiAttempt(job, best, aiFn);
    } else if (best) {
      job.phase = 'tuning';
      attempt = await tuneAttempt(job, best, job.startedAt + i);
    } else {
      // no compiling best so far — deterministic tuning from the baseline
      job.phase = 'tuning';
      attempt = await tuneAttempt(job, { ...baseline, code: baselineCode }, job.startedAt + i);
    }
    job.attempts.push(attempt);
    job.updatedAt = Date.now();

    if (attempt.compileOk && (job.bestIdx < 0 || attempt.score > job.attempts[job.bestIdx].score)) {
      job.bestIdx = attempt.idx;
      job.noProgressRun = 0;
    } else {
      job.noProgressRun += 1;
    }
    job.phase = 'preparing';
    // yield so polls interleave
    await new Promise((r) => setTimeout(r, 5));
  }

  const best = job.bestIdx >= 0 ? job.attempts[job.bestIdx] : null;
  job.status = 'done';
  job.note = best
    ? `exhausted the attempt budget — best is #${best.idx} "${best.label}" (score ${best.score}/100)`
    : 'no compiling variant produced';
  job.updatedAt = Date.now();
}

async function aiAttempt(job: InternalJob, _best: InternalAttempt, aiFn: AiFn): Promise<InternalAttempt> {
  const prompt = buildVariantPrompt(job, job.bestIdx >= 0 ? job.attempts[job.bestIdx] : null);
  let reply = '';
  try {
    reply = await aiFn(prompt);
  } catch (e) {
    return {
      ...failedRecord(job, 'AI unavailable', e instanceof Error ? e.message : String(e)),
      aiNote: 'the desk model could not be reached',
    };
  }
  let code = extractCode(reply);
  let repairRounds = 0;
  // one compile-repair round, exactly like the verified resolver
  let run = code ? await runUnified(code, job.bars, {}) : null;
  if (!code || !run?.ok) {
    const errLine = run?.error?.line ?? '?';
    const errMsg = run?.error?.message ?? 'no code fence in the reply';
    repairRounds = 1;
    const repair = [
      `Your ${isPineScript(code ?? '') ? 'Pine v6' : 'VolScript'} attempt FAILED to compile.`,
      `Error at line ${errLine}: "${errMsg}".`,
      'Repair that exact construct (and only that construct), keep everything else, and output the FULL corrected script in one code fence.',
      '',
      'CURRENT (BROKEN) SCRIPT:',
      `\`\`\`${isPineScript(code ?? '') ? 'pine' : 'volscript'}`,
      code ?? '(no script found in your last reply — write the complete strategy now)',
      '```',
    ].join('\n');
    try {
      const reply2 = await aiFn(repair);
      const code2 = extractCode(reply2);
      if (code2) {
        code = code2;
        run = await runUnified(code, job.bars, {});
      }
    } catch {
      /* keep the first failure */
    }
  }

  // dedupe guard: an exact repeat of a script this job already returned gets
  // ONE forced differentiate round — repeating ideas wastes attempts
  const norm = (c: string) => c.replace(/\s+/g, ' ').trim();
  if (code && job.aiCodes.has(norm(code))) {
    repairRounds += 1;
    const seen = [...job.aiCodes].map((c) => scriptTitle(c, 'variant')).slice(-4).join('", "');
    try {
      const reply2 = await aiFn(
        [
          `DUPLICATE STRATEGY DETECTED — you have already returned this exact script before (earlier titles: "${seen}"). The loop does not score repeats.`,
          'Write a MATERIALLY DIFFERENT variant now: a different entry family (mean reversion bands / RSI swings / Donchian breakout / momentum), different exit logic, or a different direction set — not the same signals with new numbers.',
          'Output ONLY the complete VolScript in one code fence.',
        ].join('\n'),
      );
      const code2 = extractCode(reply2);
      if (code2) {
        code = code2;
        run = await runUnified(code, job.bars, {});
      }
    } catch {
      /* keep the repeat — it will simply score the same */
    }
  }
  const isRepeat = !!code && job.aiCodes.has(norm(code));
  if (code) job.aiCodes.add(norm(code));

  const label = code ? scriptTitle(code, `AI variant #${job.attempts.length}`) : `AI variant #${job.attempts.length}`;
  // the idea note = first comment line that is NOT a //@version-style directive
  const aiNote = code
    ?.split('\n')
    .map((l) => l.match(/^\/\/\s*(.+)$/)?.[1])
    .find((c) => c && !/^@/.test(c))
    ?.slice(0, 160);
  const ev = await evaluate(job, label, 'ai', code ?? '', {});
  ev.aiNote = aiNote;
  ev.repairRounds = repairRounds;
  if (isRepeat) {
    ev.outcome = 'duplicate';
    ev.aiNote = (ev.aiNote ? `${ev.aiNote} · ` : '') + 'repeat of an earlier attempt';
  }
  return ev;
}

function failedRecord(job: InternalJob, label: string, message: string): InternalAttempt {
  return {
    idx: job.attempts.length,
    label,
    kind: 'ai',
    family: 'General',
    outcome: 'compileError',
    missedCount: 0,
    compileOk: false,
    errorMessage: message,
    code: '',
    score: 0,
    checks: [],
    inStats: emptyWindow(),
    outStats: emptyWindow(),
    heldUp: false,
    metInSample: false,
    overfit: false,
    weak: false,
  };
}

function clampNum(v: unknown, min: number, max: number, dflt: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}
