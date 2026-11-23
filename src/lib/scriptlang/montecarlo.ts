// ─────────────────────────────────────────────────────────────────────────────
// VolScript — Monte Carlo simulation over a strategy's trade list (the
// "Simulation" tab of the video: resample / shuffle the backtest's trades and
// measure what the strategy's edge COULD have produced — probability of
// profit, median outcome, P95-P99 drawdown, risk of ruin, equity-path fan
// chart with 5-95 / 25-75 percentile bands, net-profit and max-drawdown
// distributions, and the streaks & recovery table actual-vs-simulated).
//
// Pure + deterministic (seeded mulberry32): the same trades + seed always
// produce the same simulation, which keeps the panel stable across re-renders
// and makes the module unit-testable.
// ─────────────────────────────────────────────────────────────────────────────

import type { TradeEvent } from './types';
import { mulberry32 } from './walkforward';

export type McMethod = 'resample' | 'shuffle';

export interface MonteCarloOpts {
  initialCapital: number;
  /** number of simulated equity paths (default 1000) */
  runs: number;
  method: McMethod;
  /** deterministic seed (default 7) */
  seed: number;
  /** a path whose max drawdown exceeds this % counts as "ruin" (default 30) */
  ruinDdPct: number;
}

export interface MonteCarloResult {
  runs: number;
  method: McMethod;
  /** probability the final equity beats the initial capital, % */
  pProfit: number;
  /** median final net profit (currency) */
  medianNet: number;
  /** 5th percentile final net profit (the bad tail) */
  p5Net: number;
  /** 95th percentile final net profit (the good tail) */
  p95Net: number;
  /** P95 / P99 of max drawdown, % */
  p95DdPct: number;
  p99DdPct: number;
  /** share of paths hitting the ruin drawdown, % */
  riskOfRuinPct: number;
  /** probability the max drawdown exceeds the actual backtest's max DD, % */
  pWorseThanActualDd: number;
  /** trade-indexed percentile bands (all start at initialCapital) */
  bands: { p5: number[]; p25: number[]; median: number[]; p75: number[]; p95: number[] };
  /** actual (backtest) equity at every trade index — drawn over the fan */
  actual: number[];
  /** final net profit per run — for the outcome histogram */
  finals: number[];
  /** max drawdown % per run — for the drawdown histogram */
  maxDds: number[];
  /** streaks & recovery: actual backtest vs simulated median / P95 */
  streaks: {
    actualLosingStreak: number;
    medianLosingStreak: number;
    p95LosingStreak: number;
    /** trades from the deepest trough back to a new equity high */
    actualRecovery: number;
    medianRecovery: number;
    p95Recovery: number;
  };
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** longest run of consecutive losses in a trade list */
function longestLosingStreak(trades: number[]): number {
  let best = 0;
  let cur = 0;
  for (const pnl of trades) {
    if (pnl <= 0) {
      cur += 1;
      if (cur > best) best = cur;
    } else cur = 0;
  }
  return best;
}

/** trades from the deepest drawdown trough to the next new equity high (0 = never recovered) */
function recoveryTrades(pnls: number[], initial: number): number {
  let equity = initial;
  let peak = initial;
  let troughIdx = -1;
  let troughVal = Infinity;
  let recovered = false;
  for (let i = 0; i < pnls.length; i++) {
    equity += pnls[i];
    if (equity > peak) {
      if (troughIdx >= 0 && !recovered) {
        return i - troughIdx;
      }
      peak = equity;
    } else if (equity < troughVal) {
      troughVal = equity;
      troughIdx = i;
    }
  }
  return recovered ? -1 : troughIdx >= 0 ? -1 : 0;
}

/** max drawdown % over a per-trade equity path */
function maxDrawdownPct(path: number[]): number {
  let peak = -Infinity;
  let dd = 0;
  for (const e of path) {
    if (e > peak) peak = e;
    if (peak > 0) dd = Math.max(dd, (peak - e) / peak);
  }
  return dd * 100;
}

/** Simulate one path: an order of trade P&Ls (resampled or shuffled). */
export function runMonteCarlo(trades: TradeEvent[], opts: MonteCarloOpts): MonteCarloResult {
  const { initialCapital, runs, method, seed, ruinDdPct } = opts;
  const pnls = trades.map((t) => t.pnl);
  const n = pnls.length;
  const rng = mulberry32(seed);

  const finals: number[] = [];
  const maxDds: number[] = [];
  const loseStreaks: number[] = [];
  const recoveries: number[] = [];
  // paths by trade index (for percentile bands): run → equity array
  const paths: number[][] = [];

  if (n > 0) {
    for (let r = 0; r < runs; r++) {
      const order: number[] = new Array(n);
      if (method === 'resample') {
        for (let i = 0; i < n; i++) order[i] = pnls[Math.floor(rng() * n)];
      } else {
        // shuffle: Fisher-Yates with the seeded rng
        for (let i = 0; i < n; i++) order[i] = pnls[i];
        for (let i = n - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = order[i];
          order[i] = order[j];
          order[j] = tmp;
        }
      }
      const path: number[] = new Array(n + 1);
      path[0] = initialCapital;
      for (let i = 0; i < n; i++) path[i + 1] = path[i] + order[i];
      paths.push(path);
      finals.push(path[n] - initialCapital);
      maxDds.push(maxDrawdownPct(path));
      loseStreaks.push(longestLosingStreak(order));
      recoveries.push(recoveryTrades(order, initialCapital));
    }
  }

  const sortedFinals = [...finals].sort((a, b) => a - b);
  const sortedDds = [...maxDds].sort((a, b) => a - b);
  const sortedStreaks = [...loseStreaks].sort((a, b) => a - b);
  const sortedRecovery = [...recoveries].sort((a, b) => a - b);

  // percentile bands per trade index
  const bands: MonteCarloResult['bands'] = { p5: [], p25: [], median: [], p75: [], p95: [] };
  const actual: number[] = [];
  if (n > 0) {
    for (let i = 0; i <= n; i++) {
      const col = paths.map((p) => p[i]).sort((a, b) => a - b);
      bands.p5.push(percentile(col, 0.05));
      bands.p25.push(percentile(col, 0.25));
      bands.median.push(percentile(col, 0.5));
      bands.p75.push(percentile(col, 0.75));
      bands.p95.push(percentile(col, 0.95));
    }
    // actual cumulative equity at every trade close
    let eq = initialCapital;
    actual.push(initialCapital);
    for (const t of trades) {
      eq += t.pnl;
      actual.push(eq);
    }
  }

  // actual backtest streaks
  const actualLosing = longestLosingStreak(pnls);
  const actualRecovery = recoveryTrades(pnls, initialCapital);

  // the ACTUAL max drawdown of the backtest (per-trade path)
  const actualPath: number[] = [initialCapital];
  let eq = initialCapital;
  for (const t of trades) {
    eq += t.pnl;
    actualPath.push(eq);
  }
  const actualDd = maxDrawdownPct(actualPath);
  const pWorse = maxDds.length ? (maxDds.filter((d) => d > actualDd).length / maxDds.length) * 100 : 0;

  return {
    runs,
    method,
    pProfit: finals.length ? (finals.filter((f) => f > 0).length / finals.length) * 100 : 0,
    medianNet: percentile(sortedFinals, 0.5),
    p5Net: percentile(sortedFinals, 0.05),
    p95Net: percentile(sortedFinals, 0.95),
    p95DdPct: percentile(sortedDds, 0.95),
    p99DdPct: percentile(sortedDds, 0.99),
    riskOfRuinPct: maxDds.length ? (maxDds.filter((d) => d >= ruinDdPct).length / maxDds.length) * 100 : 0,
    pWorseThanActualDd: pWorse,
    bands,
    actual,
    finals,
    maxDds,
    streaks: {
      actualLosingStreak: actualLosing,
      medianLosingStreak: percentile(sortedStreaks, 0.5),
      p95LosingStreak: percentile(sortedStreaks, 0.95),
      actualRecovery,
      medianRecovery: percentile(sortedRecovery, 0.5),
      p95Recovery: percentile(sortedRecovery, 0.95),
    },
  };
}

/** Build a histogram of a sample (used by the outcome / drawdown charts). */
export function histogram(values: number[], bins = 24): { lo: number; hi: number; counts: number[] } {
  if (!values.length) return { lo: 0, hi: 1, counts: [] };
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.abs(hi) || 1;
  const counts = new Array(bins).fill(0);
  for (const v of values) {
    const b = Math.min(bins - 1, Math.floor(((v - lo) / span) * bins));
    counts[b] += 1;
  }
  return { lo, hi, counts };
}
