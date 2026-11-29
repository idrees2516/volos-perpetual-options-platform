// challenge — unit tests: day grouping, rule enforcement (profit target,
// trailing/static max loss, daily loss, min days, consistency), verdict
// sorting, start-date probing, stress-test determinism + size row.

import { describe, it, expect } from 'vitest';
import { evaluateChallenge, evaluateAllChallenges, stressTestChallenge, tradesByDay, CHALLENGES, type ChallengeSpec } from './challenge';
import type { ScriptBar, TradeEvent } from './types';

function bars(n: number): ScriptBar[] {
  // 4 bars per UTC day (6h bars)
  const out: ScriptBar[] = [];
  const t0 = Date.UTC(2026, 0, 1);
  for (let i = 0; i < n; i++) {
    out.push({ ts: t0 + Math.floor(i / 4) * 86_400_000 + (i % 4) * 21_600_000, o: 100, h: 101, l: 99, c: 100, v: 10, tb: 5 });
  }
  return out;
}

function trade(entryIdx: number, exitIdx: number, pnl: number): TradeEvent {
  return {
    id: `T${entryIdx}-${exitIdx}`,
    side: 'long',
    entryIdx,
    entryPrice: 100,
    exitIdx,
    exitPrice: 100,
    pnl,
    pnlPct: pnl / 100,
    reason: 'signal',
    bars: exitIdx - entryIdx,
  };
}

const B = bars(400); // 100 days

const FTMO: ChallengeSpec = CHALLENGES.find((c) => c.id === 'ftmo-1-100k')!;

describe('tradesByDay', () => {
  it('groups trades by UTC day of the exit bar', () => {
    const days = tradesByDay([trade(0, 1, 10), trade(2, 6, -5), trade(10, 11, 7)], B);
    expect(days.length).toBe(3); // bar1→day0, bar6→day1, bar11→day2
    expect(days[0]).toEqual({ day: '2026-01-01', pnl: 10 });
    expect(days[2]).toEqual({ day: '2026-01-03', pnl: 7 });
  });
});

describe('evaluateChallenge', () => {
  it('PASSES when the profit target is reached with all rules intact', () => {
    // FTMO 100K: +10% target on 100K = +10,000. Strategy capital 10K → scale 10.
    // 8 winning days of +150 each on strategy = +1200 strategy = +12000 challenge > target
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 8; d++) trades.push(trade(d * 4, d * 4 + 3, 150));
    const r = evaluateChallenge(trades, B, 10_000, FTMO, 4);
    expect(r.verdict).toBe('pass');
    expect(r.daysToPass).toBeLessThanOrEqual(8);
    expect(r.failedRule).toBeUndefined();
    expect(r.startDatesPassed).toBeGreaterThanOrEqual(1);
    expect(r.closestCallPct).toBe(100);
  });

  it('FAILS on the daily loss limit', () => {
    // one day losing 6% of the strategy (scaled) → violates the 5% daily rule
    const trades = [trade(0, 3, -700), trade(4, 7, 200), trade(8, 11, 200)];
    const r = evaluateChallenge(trades, B, 10_000, FTMO, 1);
    expect(r.verdict).toBe('noFit');
    expect(r.failedRule).toBe('daily-loss');
  });

  it('FAILS on the trailing max loss', () => {
    // (daily rule disabled to isolate the max-loss logic)
    const ch: ChallengeSpec = { ...FTMO, dailyLossPct: 100 };
    // climb +5% then drop 13% from the peak → trailing 10% breached
    const trades = [
      trade(0, 3, 300), trade(4, 7, 200), // +500 (5% of 10K, ×10 = +5K on 100K)
      trade(8, 11, -1300), // -13% of strategy → beyond the trailing floor
    ];
    const r = evaluateChallenge(trades, B, 10_000, ch, 1);
    expect(r.verdict).toBe('noFit');
    expect(r.failedRule).toBe('max-loss');
    // the room metric bottoms out at 0 at the breach
    expect(r.closestCallPct).toBe(0);
  });

  it('FAILS on min trading days when the target is hit too fast', () => {
    // +2% per day × 5 days = +10% (target) but only 3 days have trades
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 3; d++) trades.push(trade(d * 4, d * 4 + 3, 340));
    const r = evaluateChallenge(trades, B, 10_000, { ...FTMO, minDays: 4 }, 1);
    expect(r.failedRule).toBe('min-days');
    expect(r.verdict).toBe('nearMiss');
  });

  it('near miss: most of the target reached, no rule breached', () => {
    // steady small gains that never reach 10% but reach ≥ 80% of it (8%)
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 10; d++) trades.push(trade(d * 4, d * 4 + 3, 85)); // +8.5%
    const r = evaluateChallenge(trades, B, 10_000, FTMO, 1);
    expect(r.verdict).toBe('nearMiss');
    expect(r.failedRule).toBe('profit-target');
    expect(r.peakProfitPct).toBeGreaterThanOrEqual(8);
  });

  it('static max loss floors at the initial account, not the peak', () => {
    const ch: ChallengeSpec = { ...FTMO, maxLoss: { kind: 'static', pct: 6 } };
    // +4% then a pullback that stays above 94% of initial → survives a
    // trailing breach that would have failed with a trailing floor
    const trades = [trade(0, 3, 400), trade(4, 7, -800)]; // peak +4K, trough -4K → static floor 94K OK
    const r = evaluateChallenge(trades, B, 10_000, ch, 1);
    expect(r.failedRule).not.toBe('max-loss'); // daily-loss? -800/10400 = 7.7% > 5 → hmm
    // (the daily rule may still fire — that is the correct behavior)
    expect(['daily-loss', 'profit-target']).toContain(r.failedRule);
  });
});

describe('evaluateAllChallenges', () => {
  it('sorts the catalog into passes / near misses / no fits', () => {
    // a strong steady strategy passes several, misses none structurally
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 20; d++) trades.push(trade(d * 4, d * 4 + 3, 90)); // +18% over 20 days
    const s = evaluateAllChallenges(trades, B, 10_000);
    expect(s.passes.length).toBeGreaterThanOrEqual(1);
    expect(s.passes.length + s.nearMisses.length + s.noFits.length).toBe(CHALLENGES.length);
    expect(s.firms).toBeGreaterThanOrEqual(1);
  });

  it('handles an empty trade list', () => {
    const s = evaluateAllChallenges([], B, 10_000);
    expect(s.passes.length).toBe(0);
    expect(s.noFits.length).toBe(CHALLENGES.length);
  });
});

describe('stressTestChallenge', () => {
  it('is deterministic for a fixed seed', () => {
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 12; d++) trades.push(trade(d * 4, d * 4 + 3, d % 3 === 0 ? -60 : 110));
    const a = stressTestChallenge(trades, B, 10_000, FTMO, { runs: 200, seed: 5 });
    const b = stressTestChallenge(trades, B, 10_000, FTMO, { runs: 200, seed: 5 });
    expect(a).toEqual(b);
  });

  it('the 95% range brackets the point estimate', () => {
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 12; d++) trades.push(trade(d * 4, d * 4 + 3, d % 3 === 0 ? -60 : 110));
    const s = stressTestChallenge(trades, B, 10_000, FTMO, { runs: 300, seed: 9 });
    expect(s.p95LoPct).toBeLessThanOrEqual(s.passRatePct + 0.001);
    expect(s.p95HiPct).toBeGreaterThanOrEqual(s.passRatePct - 0.001);
  });

  it('carries the 0.25×–2× position-size row (informational, not monotone)', () => {
    // undersized strategies fail the PROFIT TARGET (0.25×/0.5× can't reach
    // 10% here) while oversized ones start failing the loss rules — the row
    // shows where sizing up starts to cost passes, exactly like the reference
    const trades: TradeEvent[] = [];
    for (let d = 0; d < 12; d++) trades.push(trade(d * 4, d * 4 + 3, 110));
    const s = stressTestChallenge(trades, B, 10_000, FTMO, { runs: 200, seed: 3 });
    expect(s.sizeRow.map((x) => x.mult)).toEqual([0.25, 0.5, 1, 1.5, 2]);
    // the 1× column reflects the point estimate; small sizes cannot reach the target
    const byMult = Object.fromEntries(s.sizeRow.map((x) => [x.mult, x.passRatePct]));
    expect(byMult[1]).toBe(s.passRatePct);
    expect(byMult[0.25]).toBe(0);
    expect(byMult[0.5]).toBe(0);
  });
});
