// montecarlo — unit tests: determinism, band ordering, probability bounds,
// streaks, ruin accounting, histogram binning.

import { describe, it, expect } from 'vitest';
import { runMonteCarlo, histogram } from './montecarlo';
import type { TradeEvent } from './types';

function trade(i: number, pnl: number): TradeEvent {
  return {
    id: `T${i}`,
    side: i % 2 === 0 ? 'long' : 'short',
    entryIdx: i * 2,
    entryPrice: 100,
    exitIdx: i * 2 + 2,
    exitPrice: 100,
    pnl,
    pnlPct: pnl / 10,
    reason: 'signal',
    bars: 2,
  };
}

const TRADES: TradeEvent[] = [
  trade(0, 100), trade(1, -60), trade(2, 120), trade(3, -40),
  trade(4, 80), trade(5, -90), trade(6, 110), trade(7, -30),
  trade(8, 70), trade(9, -50), trade(10, 130), trade(11, -20),
];

const OPTS = { initialCapital: 10_000, runs: 400, method: 'resample' as const, seed: 7, ruinDdPct: 30 };

describe('runMonteCarlo', () => {
  it('is fully deterministic for a fixed seed', () => {
    const a = runMonteCarlo(TRADES, OPTS);
    const b = runMonteCarlo(TRADES, OPTS);
    expect(a).toEqual(b);
  });

  it('different seeds or methods produce different paths', () => {
    const a = runMonteCarlo(TRADES, OPTS);
    const b = runMonteCarlo(TRADES, { ...OPTS, seed: 11 });
    const c = runMonteCarlo(TRADES, { ...OPTS, method: 'shuffle' });
    expect(a.bands.median).not.toEqual(b.bands.median);
    expect(a.bands.median).not.toEqual(c.bands.median);
  });

  it('keeps percentile bands ordered at every trade index', () => {
    const mc = runMonteCarlo(TRADES, OPTS);
    const n = mc.bands.median.length;
    expect(n).toBe(TRADES.length + 1);
    for (let i = 0; i < n; i++) {
      expect(mc.bands.p5[i]).toBeLessThanOrEqual(mc.bands.p25[i]);
      expect(mc.bands.p25[i]).toBeLessThanOrEqual(mc.bands.median[i]);
      expect(mc.bands.median[i]).toBeLessThanOrEqual(mc.bands.p75[i]);
      expect(mc.bands.p75[i]).toBeLessThanOrEqual(mc.bands.p95[i]);
    }
  });

  it('actual path matches the cumulative trade P&L', () => {
    const mc = runMonteCarlo(TRADES, OPTS);
    expect(mc.actual[0]).toBe(10_000);
    expect(mc.actual[mc.actual.length - 1]).toBeCloseTo(10_000 + TRADES.reduce((s, t) => s + t.pnl, 0), 6);
  });

  it('P(profit) is 0-100 and the sample stats agree with the finals array', () => {
    const mc = runMonteCarlo(TRADES, OPTS);
    expect(mc.pProfit).toBeGreaterThanOrEqual(0);
    expect(mc.pProfit).toBeLessThanOrEqual(100);
    const expected = (mc.finals.filter((f) => f > 0).length / mc.finals.length) * 100;
    expect(mc.pProfit).toBeCloseTo(expected, 6);
    expect(mc.runs).toBe(mc.finals.length);
    expect(mc.maxDds.length).toBe(mc.finals.length);
  });

  it('resample preserves the mean trade edge (within sampling noise)', () => {
    const mc = runMonteCarlo(TRADES, { ...OPTS, runs: 2000 });
    const edge = TRADES.reduce((s, t) => s + t.pnl, 0) / TRADES.length;
    // median net over many runs should be in the neighborhood of edge × trades
    expect(Math.abs(mc.medianNet - edge * TRADES.length)).toBeLessThan(Math.abs(edge) * TRADES.length * 0.35);
  });

  it('shuffle keeps the exact same set of trades (same final net profit, different drawdowns)', () => {
    const mc = runMonteCarlo(TRADES, { ...OPTS, method: 'shuffle', runs: 300 });
    const total = 10_000 + TRADES.reduce((s, t) => s + t.pnl, 0);
    for (const f of mc.finals) expect(f).toBeCloseTo(total - 10_000, 6);
  });

  it('counts streaks on the actual trade list correctly', () => {
    // TRADES alternate win/loss except a 0? none — actual losing streak = 1
    const mc = runMonteCarlo(TRADES, OPTS);
    expect(mc.streaks.actualLosingStreak).toBe(1);
    expect(mc.streaks.p95LosingStreak).toBeGreaterThanOrEqual(mc.streaks.medianLosingStreak);
  });

  it('handles a degenerate empty trade list', () => {
    const mc = runMonteCarlo([], OPTS);
    expect(mc.bands.median).toEqual([]);
    expect(mc.pProfit).toBe(0);
    expect(mc.streaks.actualLosingStreak).toBe(0);
  });

  it('risk of ruin is between 0 and 100', () => {
    const mc = runMonteCarlo(TRADES, OPTS);
    expect(mc.riskOfRuinPct).toBeGreaterThanOrEqual(0);
    expect(mc.riskOfRuinPct).toBeLessThanOrEqual(100);
    const expected = (mc.maxDds.filter((d) => d >= 30).length / mc.maxDds.length) * 100;
    expect(mc.riskOfRuinPct).toBeCloseTo(expected, 6);
  });
});

describe('histogram', () => {
  it('bins every value exactly once', () => {
    const { counts } = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
    expect(counts.reduce((s, c) => s + c, 0)).toBe(11);
  });

  it('is degenerate-safe', () => {
    const { counts, lo, hi } = histogram([], 8);
    expect(counts).toEqual([]);
    expect(hi).toBeGreaterThanOrEqual(lo);
  });
});
