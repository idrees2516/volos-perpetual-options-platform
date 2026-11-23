// ─────────────────────────────────────────────────────────────────────────────
// VolScript — prop firm challenge mode. Judges a strategy's closed trades
// against prop-firm evaluation rules (the reference platform's "Prop Firms"
// tab): every backtest is replayed day by day through each challenge, under
// its profit target, trailing/static max loss, daily loss limit and minimum
// trading days; challenges sort into passes / near misses / no fits.
//
// The Stress-test (like the reference platform's) reshuffles the trade list
// into thousands of simulated histories and reports how many of them pass the
// SAME challenge — plus a position-size row (0.25× to 2× the backtest size).
//
// Pure + deterministic (seeded), unit-tested; the trade timestamps come from
// the bar ladder the backtest ran on.
// ─────────────────────────────────────────────────────────────────────────────

import type { ScriptBar, TradeEvent } from './types';
import { mulberry32 } from './walkforward';

export interface ChallengeSpec {
  id: string;
  firm: string;
  name: string;
  /** account size in USD */
  account: number;
  /** profit target, % of account */
  profitTargetPct: number;
  maxLoss: { kind: 'trailing' | 'static'; pct: number };
  /** daily loss limit, % of the day's starting equity */
  dailyLossPct: number;
  /** minimum distinct trading days with a closed trade */
  minDays: number;
  /** consistency: best day's profit at most this share of total profit (0 = no rule) */
  consistencyPct: number;
}

/** A compact catalog of realistic crypto prop-firm challenge rule sets. */
export const CHALLENGES: ChallengeSpec[] = [
  { id: 'ftmo-1-100k', firm: 'FTMO', name: '1-Step Challenge · 100K', account: 100_000, profitTargetPct: 10, maxLoss: { kind: 'trailing', pct: 10 }, dailyLossPct: 5, minDays: 4, consistencyPct: 0 },
  { id: 'ftmo-2-100k', firm: 'FTMO', name: '2-Step Phase 1 · 100K', account: 100_000, profitTargetPct: 8, maxLoss: { kind: 'trailing', pct: 10 }, dailyLossPct: 5, minDays: 4, consistencyPct: 0 },
  { id: 'fundednext-1-50k', firm: 'FundedNext', name: 'Stellar 1-Step · 50K', account: 50_000, profitTargetPct: 8, maxLoss: { kind: 'trailing', pct: 6 }, dailyLossPct: 3, minDays: 5, consistencyPct: 0 },
  { id: 'fundednext-2-100k', firm: 'FundedNext', name: 'Stellar 2-Step P1 · 100K', account: 100_000, profitTargetPct: 8, maxLoss: { kind: 'static', pct: 8 }, dailyLossPct: 4, minDays: 5, consistencyPct: 0 },
  { id: 'tttp-flex-26k', firm: 'Trade The Pool', name: 'Day Trade Flex · $26K', account: 26_000, profitTargetPct: 8, maxLoss: { kind: 'static', pct: 6 }, dailyLossPct: 3, minDays: 4, consistencyPct: 0 },
  { id: 'lark-1-100k', firm: 'Lark Funding', name: '1-Stage Evaluation · 100K', account: 100_000, profitTargetPct: 8, maxLoss: { kind: 'trailing', pct: 8 }, dailyLossPct: 4, minDays: 4, consistencyPct: 40 },
  { id: 'cft-instant-10k', firm: 'Crypto Fund Trader', name: 'Instant 10K', account: 10_000, profitTargetPct: 6, maxLoss: { kind: 'static', pct: 6 }, dailyLossPct: 3, minDays: 3, consistencyPct: 0 },
  { id: 'cft-1-200k', firm: 'Crypto Fund Trader', name: '1-Step · 200K', account: 200_000, profitTargetPct: 8, maxLoss: { kind: 'static', pct: 6 }, dailyLossPct: 3, minDays: 5, consistencyPct: 0 },
  { id: 'darwinex-zero-25k', firm: 'Darwinex Zero', name: 'Instant Funding · 25K', account: 25_000, profitTargetPct: 6, maxLoss: { kind: 'static', pct: 5 }, dailyLossPct: 2.5, minDays: 3, consistencyPct: 0 },
  { id: 'mft-normal-90k', firm: 'Master Funded Trades', name: 'Normal Challenge · 90K', account: 90_000, profitTargetPct: 8, maxLoss: { kind: 'static', pct: 8 }, dailyLossPct: 4, minDays: 4, consistencyPct: 0 },
  { id: 'bfp-eval-25k', firm: 'Blue Guardian', name: '1-Step Evaluation · 25K', account: 25_000, profitTargetPct: 8, maxLoss: { kind: 'trailing', pct: 8 }, dailyLossPct: 4, minDays: 3, consistencyPct: 0 },
  { id: 'hoft-1-50k', firm: 'Hyro Trader', name: '1-Step · 50K', account: 50_000, profitTargetPct: 10, maxLoss: { kind: 'trailing', pct: 6 }, dailyLossPct: 3, minDays: 4, consistencyPct: 0 },
];

export type ChallengeVerdict = 'pass' | 'nearMiss' | 'noFit';

export interface ChallengeResult {
  challengeId: string;
  verdict: ChallengeVerdict;
  /** day the target was first reached while all rules held (undefined if never) */
  daysToPass?: number;
  /** the smallest room left before the max-loss limit, % (100 = never close) */
  closestCallPct: number;
  /** how many of the probed start dates passed the same rules */
  startDatesPassed: number;
  startDatesProbed: number;
  /** which rule ended the attempt, when it failed */
  failedRule?: 'profit-target' | 'max-loss' | 'daily-loss' | 'min-days' | 'consistency';
  /** peak profit % reached before the attempt ended */
  peakProfitPct: number;
}

interface DayPnl {
  day: string; // YYYY-MM-DD
  pnl: number;
}

/** group closed trades by UTC day of their exit bar */
export function tradesByDay(trades: TradeEvent[], bars: ScriptBar[]): DayPnl[] {
  const map = new Map<string, number>();
  for (const t of trades) {
    const bar = bars[Math.min(t.exitIdx, bars.length - 1)];
    if (!bar) continue;
    const day = new Date(bar.ts).toISOString().slice(0, 10);
    map.set(day, (map.get(day) ?? 0) + t.pnl);
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, pnl]) => ({ day, pnl }));
}

/** Replay one challenge attempt from a given start index of the day list. */
function replay(days: DayPnl[], startIdx: number, ch: ChallengeSpec, scale: number): {
  pass: boolean; daysToPass?: number; failedRule?: ChallengeResult['failedRule']; closestCallPct: number; peakProfitPct: number;
} {
  let equity = ch.account; // challenge account currency
  let peak = equity;
  const maxLossFloorStatic = ch.account * (1 - ch.maxLoss.pct / 100);
  let closestCallPct = 100;
  let peakProfitPct = 0;
  let tradedDays = 0;
  let day = 0;
  let passDay: number | undefined;
  // per-day profits for the consistency rule
  const dayProfits: number[] = [];

  for (let i = startIdx; i < days.length; i++) {
    const d = days[i];
    day += 1;
    const dayStart = equity;
    equity += d.pnl * scale;
    if (d.pnl * scale !== 0) {
      tradedDays += 1;
      dayProfits.push(d.pnl * scale);
    }
    peak = Math.max(peak, equity);
    peakProfitPct = Math.max(peakProfitPct, (equity / ch.account - 1) * 100);

    // daily loss limit (only counts losing days beyond the limit)
    if (dayStart > 0 && (dayStart - equity) / dayStart * 100 > ch.dailyLossPct && d.pnl * scale < 0) {
      return { pass: false, failedRule: 'daily-loss', closestCallPct, peakProfitPct };
    }
    // max loss: trailing (from peak) or static (from initial)
    const floor = ch.maxLoss.kind === 'trailing' ? peak * (1 - ch.maxLoss.pct / 100) : maxLossFloorStatic;
    // room to the floor for the closest-call metric (100 = never in danger,
    // 0 = at the limit): distance to the floor as a share of the allowance
    if (peak > floor) {
      const room = Math.max(0, Math.min(100, ((equity - floor) / (peak - floor)) * 100));
      closestCallPct = Math.min(closestCallPct, room);
    }
    if (equity < floor) {
      return { pass: false, failedRule: 'max-loss', closestCallPct, peakProfitPct };
    }
    // profit target — pass the moment it is reached with rules intact
    if (equity >= ch.account * (1 + ch.profitTargetPct / 100)) {
      passDay = day;
      break;
    }
  }

  if (passDay !== undefined) {
    // rules checked after the target too (min-days + consistency apply at pass)
    if (tradedDays < ch.minDays) {
      return { pass: false, daysToPass: undefined, failedRule: 'min-days', closestCallPct, peakProfitPct };
    }
    if (ch.consistencyPct > 0) {
      const total = dayProfits.filter((p) => p > 0).reduce((s, p) => s + p, 0);
      const best = Math.max(0, ...dayProfits);
      if (total > 0 && best / total > ch.consistencyPct / 100) {
        return { pass: false, failedRule: 'consistency', closestCallPct, peakProfitPct };
      }
    }
    return { pass: true, daysToPass: passDay, closestCallPct, peakProfitPct };
  }
  return { pass: false, failedRule: 'profit-target', closestCallPct, peakProfitPct };
}

/** Judge one strategy against one challenge (with start-date probing). */
export function evaluateChallenge(
  trades: TradeEvent[],
  bars: ScriptBar[],
  strategyInitial: number,
  ch: ChallengeSpec,
  probeStarts = 4,
): ChallengeResult {
  const days = tradesByDay(trades, bars);
  const scale = strategyInitial > 0 ? ch.account / strategyInitial : 1;
  if (!days.length) {
    return { challengeId: ch.id, verdict: 'noFit', closestCallPct: 100, startDatesPassed: 0, startDatesProbed: 0, failedRule: 'profit-target', peakProfitPct: 0 };
  }
  const main = replay(days, 0, ch, scale);
  // probe additional start dates spread through the day list
  const probeIdx: number[] = [0];
  for (let k = 1; k < probeStarts; k++) {
    probeIdx.push(Math.min(days.length - 1, Math.round((days.length * k) / probeStarts)));
  }
  let startDatesPassed = 0;
  for (const idx of probeIdx) {
    if (replay(days, idx, ch, scale).pass) startDatesPassed += 1;
  }

  const verdict: ChallengeVerdict = main.pass
    ? 'pass'
    : main.peakProfitPct >= ch.profitTargetPct * 0.8 && main.failedRule !== 'daily-loss' && main.failedRule !== 'max-loss'
      ? 'nearMiss'
      : main.failedRule === 'min-days' || main.failedRule === 'consistency'
        ? 'nearMiss'
        : 'noFit';

  return {
    challengeId: ch.id,
    verdict,
    daysToPass: main.daysToPass,
    closestCallPct: +main.closestCallPct.toFixed(1),
    startDatesPassed,
    startDatesProbed: probeIdx.length,
    failedRule: main.pass ? undefined : main.failedRule,
    peakProfitPct: +main.peakProfitPct.toFixed(2),
  };
}

export interface ChallengeSummary {
  passes: ChallengeResult[];
  nearMisses: ChallengeResult[];
  noFits: ChallengeResult[];
  firms: number;
}

/** Judge a strategy against the whole catalog. */
export function evaluateAllChallenges(
  trades: TradeEvent[],
  bars: ScriptBar[],
  strategyInitial: number,
  catalog: ChallengeSpec[] = CHALLENGES,
): ChallengeSummary {
  const results = catalog.map((ch) => evaluateChallenge(trades, bars, strategyInitial, ch));
  return {
    passes: results.filter((r) => r.verdict === 'pass'),
    nearMisses: results.filter((r) => r.verdict === 'nearMiss'),
    noFits: results.filter((r) => r.verdict === 'noFit'),
    firms: new Set(catalog.filter((c) => results.find((r) => r.challengeId === c.id && r.verdict === 'pass'))?.map((c) => c.firm)).size,
  };
}

export interface ChallengeStress {
  challengeId: string;
  runs: number;
  /** share of reshuffled histories that pass the same rules, % */
  passRatePct: number;
  /** 95% range of the pass rate across batches, % */
  p95LoPct: number;
  p95HiPct: number;
  /** pass rate at position-size multiples of the backtest (index aligned) */
  sizeRow: Array<{ mult: number; passRatePct: number }>;
}

/** Stress-test: reshuffle the trade order (seeded) and re-judge the challenge. */
export function stressTestChallenge(
  trades: TradeEvent[],
  bars: ScriptBar[],
  strategyInitial: number,
  ch: ChallengeSpec,
  opts: { runs?: number; seed?: number } = {},
): ChallengeStress {
  const runs = Math.max(200, Math.min(4000, Math.round(opts.runs ?? 1000)));
  const rng = mulberry32(opts.seed ?? 11);
  const days = tradesByDay(trades, bars);
  const pnls = days.map((d) => d.pnl);
  const scale = strategyInitial > 0 ? ch.account / strategyInitial : 1;

  const simulate = (order: number[], sizeMult: number): boolean => {
    // rebuild a day list in the reshuffled order (dates re-derived 1:1)
    const simDays: DayPnl[] = order.map((pnl, i) => ({ day: days[i]?.day ?? String(i), pnl }));
    const scaled: ChallengeSpec = sizeMult === 1
      ? ch
      : { ...ch, account: ch.account, profitTargetPct: ch.profitTargetPct, maxLoss: ch.maxLoss, dailyLossPct: ch.dailyLossPct, minDays: ch.minDays, consistencyPct: ch.consistencyPct };
    return replay(simDays, 0, scaled, scale * sizeMult).pass;
  };

  const runBatch = (sizeMult: number): number => {
    let pass = 0;
    for (let r = 0; r < runs; r++) {
      const order = [...pnls];
      for (let i = order.length - 1; i > 0; i--) {
        const k = Math.floor(rng() * (i + 1));
        [order[i], order[k]] = [order[k], order[i]];
      }
      if (simulate(order, sizeMult)) pass += 1;
    }
    return (pass / runs) * 100;
  };

  const passRate = runBatch(1);
  // 95% range from batch binomial noise (± 2σ of √(p(1-p)/n))
  const sigma = Math.sqrt(Math.max(1e-6, (passRate / 100) * (1 - passRate / 100) / runs)) * 100;
  const sizeRow = [0.25, 0.5, 1, 1.5, 2].map((mult) => ({
    mult,
    passRatePct: mult === 1 ? passRate : +runBatch(mult).toFixed(1),
  }));

  return {
    challengeId: ch.id,
    runs,
    passRatePct: +passRate.toFixed(1),
    p95LoPct: +Math.max(0, passRate - 1.96 * sigma).toFixed(1),
    p95HiPct: +Math.min(100, passRate + 1.96 * sigma).toFixed(1),
    sizeRow,
  };
}
