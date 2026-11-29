// walkforward — unit tests: window split, criteria pass/fail in both windows,
// overfit detection, score direction, mutation clamps, rng determinism.

import { describe, it, expect } from 'vitest';
import { scoreWindows, scoreStats, splitWindows, clampMutation, mulberry32, DEFAULT_LOOP_CRITERIA, type LoopCriteria } from './walkforward';
import type { BacktestResult, TradeEvent } from './types';

function trade(i: number, pnl: number, exitIdx = i + 3): TradeEvent {
  return {
    id: `T${i}`,
    side: 'long',
    entryIdx: i,
    entryPrice: 100,
    exitIdx,
    exitPrice: 100 + pnl / 10,
    pnl,
    pnlPct: pnl / 100,
    reason: 'signal',
    bars: exitIdx - i,
  };
}

function bt(trades: TradeEvent[], equity: number[]): BacktestResult {
  return {
    stats: {
      initialCapital: 10000,
      finalEquity: equity[equity.length - 1] ?? 10000,
      netProfit: 0,
      netProfitPct: 0,
      trades: trades.length,
      wins: 0,
      losses: 0,
      winRate: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      sharpe: 0,
      avgHoldBars: 0,
      bestTradePct: 0,
      worstTradePct: 0,
      expectancyPct: 0,
      exposurePct: 0,
    },
    equity,
    trades,
    markers: [],
  };
}

describe('splitWindows', () => {
  it('assigns every trade to exactly one window by its exit bar', () => {
    const trades = [trade(0, 10, 5), trade(10, -5, 50), trade(100, 20, 150), trade(160, -2, 199)];
    const r = bt(trades, new Array(200).fill(10000));
    const { inTrades, outTrades } = splitWindows(r, 120);
    expect(inTrades.length + outTrades.length).toBe(4);
    // a trade closing at bar 50 < 120 → in-sample; closing at 150/199 → out
    expect(inTrades.map((t) => t.id)).toEqual(['T0', 'T10']);
    expect(outTrades.map((t) => t.id)).toEqual(['T100', 'T160']);
  });

  it('clamps an out-of-range split index', () => {
    const r = bt([trade(0, 5, 10)], new Array(20).fill(10000));
    const { inEquity, outEquity } = splitWindows(r, 9999);
    expect(inEquity.length).toBe(20);
    expect(outEquity.length).toBeGreaterThanOrEqual(1);
  });
});

describe('scoreWindows', () => {
  const crit: LoopCriteria = { minProfitFactor: 1.4, minWinRatePct: 55, maxDrawdownPct: 10, minTrades: 4 };

  it('flags HELD UP when all criteria pass in both windows', () => {
    // 10 wins of +10 in each window, 2 losses of -5 → WR ~83%, PF ~8.3
    const trades: TradeEvent[] = [];
    for (let i = 0; i < 12; i++) trades.push(trade(i * 10, i === 0 || i === 6 ? -5 : 10, i * 10 + 3));
    const eq: number[] = [];
    let e = 10000;
    for (const t of trades) {
      e += t.pnl;
      for (let k = 0; k < 10; k++) eq.push(e);
    }
    const sc = scoreWindows(bt(trades, eq), crit, eq.length * 0.6);
    expect(sc.heldUp).toBe(true);
    expect(sc.overfit).toBe(false);
    expect(sc.checks.every((c) => c.inPass && c.outPass)).toBe(true);
    expect(sc.score).toBeGreaterThan(80);
  });

  it('flags OVERFIT when everything passes in-sample but fails out-of-sample', () => {
    // in-sample: 8 nice trades; out-of-sample: 6 losers
    const trades: TradeEvent[] = [];
    for (let i = 0; i < 8; i++) trades.push(trade(i * 5, 10, i * 5 + 3)); // in window (exits < 60)
    for (let i = 0; i < 6; i++) trades.push(trade(100 + i * 5, -8, 100 + i * 5 + 3)); // out window
    const eq: number[] = [];
    let e = 10000;
    for (const t of trades) {
      e += t.pnl;
      for (let k = 0; k < 10; k++) eq.push(e);
    }
    const sc = scoreWindows(bt(trades, eq), crit, 80);
    expect(sc.inStats.trades).toBe(8);
    expect(sc.outStats.trades).toBe(6);
    expect(sc.checks.every((c) => c.inPass)).toBe(true);
    expect(sc.checks.some((c) => !c.outPass)).toBe(true);
    expect(sc.overfit).toBe(true);
    expect(sc.heldUp).toBe(false);
  });

  it('WEAK when nothing passes out of sample', () => {
    // 3 losers (total < minTrades so even the sample-size check fails), all
    // closing in the in-window, and the equity bleeds (drawdown fails too)
    const trades: TradeEvent[] = [];
    for (let i = 0; i < 3; i++) trades.push(trade(i * 10, -10, i * 10 + 3));
    const eq = Array.from({ length: 100 }, (_, i) => 10000 - i * 25); // 25% DD
    const sc = scoreWindows(bt(trades, eq), crit, 60);
    expect(sc.weak).toBe(true);
    expect(sc.overfit).toBe(false);
    // partial credit: DD in-window is ~15% (10/15 credit) and 3/4 trades → 35
    expect(sc.score).toBe(35);
  });

  it('the trades criterion uses the TOTAL (in+out) sample size', () => {
    // 3 trades in-window + 3 out = 6 ≥ 4 → the trades check passes BOTH
    const trades: TradeEvent[] = [];
    for (let i = 0; i < 3; i++) trades.push(trade(i * 10, 10, i * 10 + 3));
    for (let i = 0; i < 3; i++) trades.push(trade(100 + i * 10, 10, 100 + i * 10 + 3));
    const eq: number[] = [];
    let e = 10000;
    for (const t of trades) {
      e += t.pnl;
      for (let k = 0; k < 20; k++) eq.push(e);
    }
    const sc = scoreWindows(bt(trades, eq), crit, 60);
    const tradesCheck = sc.checks.find((c) => c.id === 'trades');
    expect(tradesCheck?.inValue).toBe(3);
    expect(tradesCheck?.outValue).toBe(3);
    expect(tradesCheck?.inPass).toBe(true); // 3+3 = 6 ≥ 4
    expect(tradesCheck?.outPass).toBe(true);
  });

  it('NEAR MISSES EARN PARTIAL CREDIT (score is in-sample closeness)', () => {
    // PF 1.45 against a 1.4 target scores ~1.0 credit on that criterion;
    // PF 0.9 scores ~0.64 — the same pass/fail but different scores
    const mk = (pf: number) =>
      scoreStats(
        { netProfitPct: 5, netProfit: 500, trades: 50, winRate: 60, profitFactor: pf, maxDrawdownPct: 5 },
        { netProfitPct: 4, netProfit: 400, trades: 42, winRate: 58, profitFactor: pf, maxDrawdownPct: 6 },
        { ...DEFAULT_LOOP_CRITERIA, minProfitFactor: 1.4 },
      );
    const near = mk(1.45);
    const far = mk(0.9);
    // every other criterion is comfortably met, so the score gap is the PF credit
    // near: (1 + 1 + 1 + 1)/4 = 100 (1.45 ≥ 1.4 already passes)
    expect(near.score).toBe(100);
    // far: PF fails (0.9/1.4 = 0.64) → (0.64 + 1 + 1 + 1)/4 ≈ 91
    expect(far.score).toBe(91);
    expect(far.metInSample).toBe(false);
  });

  it('score is IN-SAMPLE only; heldUp is the separate out-of-sample verdict', () => {
    // curve-fit case: in-sample everything passes (score 100) but out fails
    const win = (from: number) => {
      const ts: TradeEvent[] = [];
      for (let i = 0; i < 8; i++) ts.push(trade(from + i * 5, 10, from + i * 5 + 3));
      return ts;
    };
    const losers = (from: number) => {
      const ts: TradeEvent[] = [];
      for (let i = 0; i < 8; i++) ts.push(trade(from + i * 5, -10, from + i * 5 + 3));
      return ts;
    };
    const eqOf = (ts: TradeEvent[]) => {
      const eq: number[] = [];
      let e = 10000;
      for (const t of ts) {
        e += t.pnl;
        for (let k = 0; k < 5; k++) eq.push(e);
      }
      return eq;
    };
    const overfitBt = bt([...win(0), ...losers(100)], [...eqOf(win(0)), ...eqOf(losers(100)).slice(1)]);
    const sc = scoreWindows(overfitBt, crit, 40);
    expect(sc.metInSample).toBe(true);
    expect(sc.score).toBe(100); // in-sample closeness is perfect
    expect(sc.heldUp).toBe(false); // but the held-out verdict fails
    expect(sc.overfit).toBe(true);
  });
});

describe('scoreStats', () => {
  it('matches scoreWindows verdicts on the same numbers (equity-free path)', () => {
    const s = scoreStats(
      { netProfitPct: 5, netProfit: 500, trades: 50, winRate: 60, profitFactor: 1.6, maxDrawdownPct: 5 },
      { netProfitPct: 4, netProfit: 400, trades: 42, winRate: 58, profitFactor: 1.5, maxDrawdownPct: 6 },
      DEFAULT_LOOP_CRITERIA,
    );
    expect(s.heldUp).toBe(true);
    expect(s.checks.length).toBe(4);
    // every criterion comfortably met in-sample → 100
    expect(s.score).toBe(100);
  });
});

describe('clampMutation', () => {
  it('respects minval/maxval and int-snaps', () => {
    expect(clampMutation(33.5, true, 1, 200)).toBe(34);
    expect(clampMutation(-5, true, 1)).toBe(1);
    expect(clampMutation(999, false, 0, 100)).toBe(100);
    expect(clampMutation(NaN, true, 2, 10)).toBe(2);
  });
});

describe('mulberry32', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a1 = mulberry32(42);
    const a2 = mulberry32(42);
    const b = mulberry32(43);
    const s1 = [a1(), a1(), a1()];
    const s2 = [a2(), a2(), a2()];
    expect(s1).toEqual(s2);
    expect(s1).not.toEqual([b(), b(), b()]);
    for (const v of s1) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
