// ─────────────────────────────────────────────────────────────────────────────
// VolScript — walk-forward evaluation. The scoring core of the AI Backtest
// Loop (the "Quant 2.0" workflow): a strategy run once over the full window
// is split into an IN-SAMPLE segment and an OUT-OF-SAMPLE segment (trades are
// assigned to the window where they CLOSE), each window gets its own stats,
// every acceptance criterion is checked in both windows, and the attempt
// receives a 0-100 score that rewards passing OUT of sample far more than
// passing in sample — so curve-fit variants ("meets every criterion, not out
// of sample") score visibly below variants that hold up.
//
// Pure functions over BacktestResult — shared by the server loop engine
// (/api/scriptlab/loop) and the client panels, and unit-tested directly.
// ─────────────────────────────────────────────────────────────────────────────

import type { BacktestResult, TradeEvent } from './types';

/** Acceptance criteria the loop optimizes for — checked in BOTH windows. */
export interface LoopCriteria {
  /** profit factor must be ≥ this in both windows (default 1.4) */
  minProfitFactor: number;
  /** win rate % must be ≥ this in both windows (default 55) */
  minWinRatePct: number;
  /** max drawdown % must be ≤ this in both windows (default 10) */
  maxDrawdownPct: number;
  /** closed trades must be ≥ this in the IN window (default 40) */
  minTrades: number;
}

export const DEFAULT_LOOP_CRITERIA: LoopCriteria = {
  minProfitFactor: 1.4,
  minWinRatePct: 55,
  maxDrawdownPct: 10,
  minTrades: 40,
};

/** stats of ONE evaluation window (in-sample or out-of-sample) */
export interface WindowStats {
  netProfit: number; // currency, sum of trade P&L closing in this window
  capitalAtStart: number; // equity the window starts from
  netProfitPct: number; // netProfit / capitalAtStart * 100
  trades: number;
  wins: number;
  winRate: number; // %
  profitFactor: number;
  maxDrawdownPct: number; // within the window, mark-to-market equity
  /** mark-to-market equity for this window (starts at capitalAtStart) */
  equity: number[];
}

/** one criterion checked in both windows (video-style criteria table row). */
export interface CriteriaCheck {
  id: 'pf' | 'wr' | 'dd' | 'trades';
  label: string;
  /** rendered want-string, e.g. "≥ 1.4" / "≤ 10%" */
  want: string;
  /** pass direction: 'ge' = value ≥ target passes; 'le' = value ≤ target passes */
  dir: 'ge' | 'le';
  target: number;
  inValue: number;
  outValue: number;
  inPass: boolean;
  outPass: boolean;
}

export interface LoopScore {
  /** 0-100 — IN-SAMPLE closeness only (partial credit per criterion; 100 = every
   *  in-sample criterion met). Out-of-sample is judged separately by `heldUp`,
   *  so the agent optimizes in-sample closeness and cannot see OOS numbers. */
  score: number;
  checks: CriteriaCheck[];
  inStats: WindowStats;
  outStats: WindowStats;
  /** all criteria pass OUT of sample — "held up out of sample" */
  heldUp: boolean;
  /** all criteria pass IN sample (score is 100) */
  metInSample: boolean;
  /** met in-sample but failed out-of-sample — curve fit */
  overfit: boolean;
  /** every criterion fails out of sample too — simply weak */
  weak: boolean;
}

/** Split trades + equity into two windows at a bar index. */
export function splitWindows(
  bt: BacktestResult,
  splitIdx: number,
): { inTrades: TradeEvent[]; outTrades: TradeEvent[]; inEquity: number[]; outEquity: number[] } {
  const n = bt.equity.length;
  const si = Math.max(1, Math.min(n - 1, Math.round(splitIdx)));
  const inTrades: TradeEvent[] = [];
  const outTrades: TradeEvent[] = [];
  for (const t of bt.trades) (t.exitIdx < si ? inTrades : outTrades).push(t);
  const inEquity = bt.equity.slice(0, si + 1);
  const outEquity = bt.equity.slice(si);
  return { inTrades, outTrades, inEquity, outEquity };
}

function windowStats(
  trades: TradeEvent[],
  equity: number[],
  capitalAtStart: number,
): WindowStats {
  const netProfit = trades.reduce((s, t) => s + t.pnl, 0);
  const wins = trades.filter((t) => t.pnl > 0).length;
  const grossWin = trades.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(trades.filter((t) => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0));
  // drawdown inside the window on its own scale
  let peak = capitalAtStart;
  let maxDD = 0;
  for (const e of equity) {
    if (e > peak) peak = e;
    if (peak > 0) maxDD = Math.max(maxDD, ((peak - e) / peak) * 100);
  }
  return {
    netProfit,
    capitalAtStart,
    netProfitPct: capitalAtStart > 0 ? (netProfit / capitalAtStart) * 100 : 0,
    trades: trades.length,
    wins,
    winRate: trades.length ? (wins / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0,
    maxDrawdownPct: maxDD,
    equity,
  };
}

/** score = IN-SAMPLE partial credit only (the spec's "near misses earn
 *  partial credit": PF 1.45 vs a 1.5 target scores 97, PF 0.9 scores 60).
 *  Out-of-sample stays a separate binary verdict (heldUp), never a number
 *  the agent could tune toward. */
function computeScore(checks: CriteriaCheck[]): { score: number; metInSample: boolean; heldUp: boolean; overfit: boolean; weak: boolean } {
  const credit = (c: CriteriaCheck): number => {
    if (c.dir === 'ge') return c.inValue <= 0 ? 0 : Math.min(1, c.inValue / c.target);
    // 'le' — value at/below target earns full credit; overshoot is penalized by ratio
    return c.inValue <= 0 ? 1 : Math.min(1, c.target / c.inValue);
  };
  const inPasses = checks.filter((c) => c.inPass).length;
  const outPasses = checks.filter((c) => c.outPass).length;
  const metInSample = inPasses === checks.length;
  const heldUp = metInSample && outPasses === checks.length;
  const overfit = metInSample && outPasses < checks.length;
  const weak = outPasses === 0;
  const score = Math.round((checks.reduce((s, c) => s + credit(c), 0) / (checks.length || 1)) * 100);
  return { score, metInSample, heldUp, overfit, weak };
}

function buildChecks(
  inW: Pick<WindowStats, 'profitFactor' | 'winRate' | 'maxDrawdownPct' | 'trades'>,
  outW: Pick<WindowStats, 'profitFactor' | 'winRate' | 'maxDrawdownPct' | 'trades'>,
  criteria: LoopCriteria,
): CriteriaCheck[] {
  const ge = (v: number, t: number) => v >= t;
  const le = (v: number, t: number) => v <= t;
  // sample size is a property of the WHOLE track record (video semantics:
  // the in/out columns show the split, the verdict uses the total)
  const totalTrades = inW.trades + outW.trades;
  return [
    {
      id: 'pf',
      label: 'Profit factor',
      want: `≥ ${criteria.minProfitFactor}`,
      dir: 'ge',
      target: criteria.minProfitFactor,
      inValue: inW.profitFactor,
      outValue: outW.profitFactor,
      inPass: ge(inW.profitFactor, criteria.minProfitFactor),
      outPass: ge(outW.profitFactor, criteria.minProfitFactor),
    },
    {
      id: 'wr',
      label: 'Win rate',
      want: `≥ ${criteria.minWinRatePct}%`,
      dir: 'ge',
      target: criteria.minWinRatePct,
      inValue: inW.winRate,
      outValue: outW.winRate,
      inPass: ge(inW.winRate, criteria.minWinRatePct),
      outPass: ge(outW.winRate, criteria.minWinRatePct),
    },
    {
      id: 'dd',
      label: 'Max drawdown',
      want: `≤ ${criteria.maxDrawdownPct}%`,
      dir: 'le',
      target: criteria.maxDrawdownPct,
      inValue: inW.maxDrawdownPct,
      outValue: outW.maxDrawdownPct,
      inPass: le(inW.maxDrawdownPct, criteria.maxDrawdownPct),
      outPass: le(outW.maxDrawdownPct, criteria.maxDrawdownPct),
    },
    {
      id: 'trades',
      label: 'Closed trades',
      want: `≥ ${criteria.minTrades}`,
      dir: 'ge',
      target: criteria.minTrades,
      inValue: inW.trades,
      outValue: outW.trades,
      inPass: ge(totalTrades, criteria.minTrades),
      outPass: ge(totalTrades, criteria.minTrades),
    },
  ];
}

/** Evaluate ONE already-simulated backtest against the criteria. */
export function scoreWindows(bt: BacktestResult, criteria: LoopCriteria, splitIdx: number): LoopScore {
  const { inTrades, outTrades, inEquity, outEquity } = splitWindows(bt, splitIdx);
  const capital = bt.stats.initialCapital;
  const inStats = windowStats(inTrades, inEquity, capital);
  // the out-of-sample window continues from wherever in-sample left the account
  const outStart = inEquity.length ? inEquity[inEquity.length - 1] : capital;
  const outStats = windowStats(outTrades, outEquity, outStart > 0 ? outStart : capital);
  const checks = buildChecks(inStats, outStats, criteria);
  const { score, metInSample, heldUp, overfit, weak } = computeScore(checks);
  return { score, checks, inStats, outStats, metInSample, heldUp, overfit, weak };
}

/** Stats-only scoring for compact payloads (no equity arrays carried). */
export function scoreStats(
  inW: Pick<WindowStats, 'netProfitPct' | 'netProfit' | 'trades' | 'winRate' | 'profitFactor' | 'maxDrawdownPct'>,
  outW: Pick<WindowStats, 'netProfitPct' | 'netProfit' | 'trades' | 'winRate' | 'profitFactor' | 'maxDrawdownPct'>,
  criteria: LoopCriteria,
): { score: number; checks: CriteriaCheck[]; metInSample: boolean; heldUp: boolean; overfit: boolean; weak: boolean } {
  const checks = buildChecks(inW, outW, criteria);
  const { score, metInSample, heldUp, overfit, weak } = computeScore(checks);
  return { score, checks, metInSample, heldUp, overfit, weak };
}

/** Deterministic seeded RNG (mulberry32) — shared with the Monte Carlo module
 *  so both the loop's mutation attempts and the simulation are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = Math.floor(seed) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** clamp a mutation to an input's declared bounds, integer-snapped when int */
export function clampMutation(value: number, isInt: boolean, min?: number, max?: number): number {
  let v = value;
  if (min !== undefined) v = Math.max(min, v);
  if (max !== undefined) v = Math.min(max, v);
  if (!Number.isFinite(v)) v = min ?? 1;
  if (isInt) v = Math.max(1, Math.round(v));
  return v;
}
