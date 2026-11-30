// Unit tests — the Quant copilot's compute plane: clamps (LLM garbage never
// reaches the engines), the NL brief → plan parser (the video's briefs),
// the honest backtest router (Pine vs VolScript vs error), the headless
// settings sweep and Monte Carlo — all against synthetic bars.

import { describe, expect, it } from 'vitest';
import {
  clampCriteria,
  clampDataset,
  clampTrainPct,
  planFromBrief,
  routeEngine,
  studioBacktest,
  studioMonteCarlo,
  studioSweep,
} from './quant-studio';
import type { ScriptBar } from '@/lib/scriptlang/types';
import { strategyById } from '@/lib/pinewasm/catalog';
import { latestJob } from './backtest-loop';

// deterministic synthetic bars: a slow up-trend with a sine wiggle
function makeBars(n: number): ScriptBar[] {
  const out: ScriptBar[] = [];
  for (let i = 0; i < n; i++) {
    const base = 100 + i * 0.4 + Math.sin(i / 7) * 3;
    out.push({ ts: 1_700_000_000_000 + i * 3_600_000, o: base, h: base + 2, l: base - 2, c: base + 0.3, v: 10, tb: 5 });
  }
  return out;
}

const BARS = makeBars(300);

// ── clamps ──────────────────────────────────────────────────────────────────

describe('clamps', () => {
  it('clamps the dataset to the studio surfaces', () => {
    expect(clampDataset({ symbol: 'eth', tf: '15m', limit: 50 })).toEqual({ symbol: 'ETH', tf: '15m', limit: 120 });
    expect(clampDataset({ symbol: 'DOGE', tf: '2h', limit: 9999 })).toEqual({ symbol: 'BTC', tf: '1h', limit: 1000 });
    expect(clampDataset({})).toEqual({ symbol: 'BTC', tf: '1h', limit: 600 });
  });

  it('clamps criteria from garbage LLM input', () => {
    const c = clampCriteria({ minProfitFactor: 99, minWinRatePct: 'x', maxDrawdownPct: -3, minTrades: 1e6 });
    expect(c.minProfitFactor).toBe(10);
    expect(c.minWinRatePct).toBe(55); // default
    expect(c.maxDrawdownPct).toBe(1);
    expect(c.minTrades).toBe(500);
  });

  it('clamps the train share into 0.5-0.8', () => {
    expect(clampTrainPct(0.1)).toBe(0.5);
    expect(clampTrainPct(0.95)).toBe(0.8);
    expect(clampTrainPct('oops')).toBe(0.6);
  });
});

// ── brief → plan ────────────────────────────────────────────────────────────

describe('planFromBrief', () => {
  it('parses the video-style ORB brief end to end', () => {
    const p = planFromBrief(
      'Backtest opening range breakout on bitcoin 15-minute bars with profit factor at least 1.3, win rate at least 40%, max drawdown 12%, at least 30 trades, $25,000 capital, risk 100% of equity, up to 6 attempts',
    );
    expect(p.symbol).toBe('BTC');
    expect(p.tf).toBe('15m');
    expect(p.criteria.minProfitFactor).toBeCloseTo(1.3);
    expect(p.criteria.minWinRatePct).toBe(40);
    expect(p.criteria.maxDrawdownPct).toBe(12);
    expect(p.criteria.minTrades).toBe(30);
    expect(p.capital).toBe(25_000);
    expect(p.equityPct).toBe(100);
    expect(p.attempts).toBe(6);
  });

  it('parses explicit parameters in other word orders', () => {
    const p = planFromBrief('test the ADX regime switch on ethereum 4h, $10,000 capital, 50% of equity, max 3 entries');
    expect(p.symbol).toBe('ETH');
    expect(p.tf).toBe('4h');
    expect(p.capital).toBe(10_000);
    expect(p.equityPct).toBe(50);
    expect(p.maxEntries).toBe(3);
  });

  it('resolves strategy families from the brief', () => {
    const orb = planFromBrief('opening range breakout on btc 1h');
    expect(orb.strategy).not.toBe('custom');
    const custom = planFromBrief('test my own thing');
    expect(custom.strategy).toBe('custom');
  });

  it('defaults sensibly when the brief is bare', () => {
    const p = planFromBrief('run something');
    expect(p.symbol).toBe('BTC');
    expect(p.tf).toBe('1h');
    expect(p.capital).toBe(10_000);
    expect(p.trainPct).toBe(0.6);
  });
});

// ── the honest backtest ─────────────────────────────────────────────────────

describe('studioBacktest', () => {
  it('backtests a catalog strategy with walk-forward truth', async () => {
    const strat = strategyById('adx-regime-switch')!;
    const r = await studioBacktest(strat.id, BARS, { trainPct: 0.6 });
    expect(r.ok).toBe(true);
    expect(r.engine).toBe('pine');
    expect(r.bars).toBe(300);
    expect(r.walkForward).toBeDefined();
    expect(typeof r.walkForward!.score).toBe('number');
    expect(Array.isArray(r.walkForward!.checks)).toBe(true);
  });

  it('routes bare code by engine detection and reports compile errors', async () => {
    const r = await studioBacktest('this is not code at all %%', BARS);
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
  });

  it('handles VolScript code through the in-page engine', async () => {
    const code = [
      '//@version=1',
      'strategy("sma cross", overlay=true)',
      'fast = ta.sma(close, 10)',
      'slow = ta.sma(close, 20)',
      'longSig = ta.crossover(fast, slow)',
      'if longSig',
      '    strategy.entry("L", strategy.long)',
      'if not longSig',
      '    strategy.close("L")',
    ].join('\n');
    const r = await studioBacktest(code, BARS);
    expect(r.engine).toBe('volscript');
    expect(r.ok).toBe(true);
  });
});

// ── the headless sweep ──────────────────────────────────────────────────────

describe('studioSweep', () => {
  it('sweeps a catalog strategy and ranks variants against the baseline', async () => {
    const strat = strategyById('adx-regime-switch')!;
    const r = await studioSweep(strat.code, BARS, { maxAxes: 1, trainPct: 0.7 });
    expect(r.ok).toBe(true);
    expect(r.axes.length).toBeGreaterThanOrEqual(1);
    expect(r.variants.length).toBeGreaterThan(0);
    if (r.baseline) expect(r.baseline.id).toContain('baseline');
  });

  it('refuses to sweep non-Pine code', async () => {
    const r = await studioSweep('strategy("x")', BARS);
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
  });
});

// ── Monte Carlo ─────────────────────────────────────────────────────────────

describe('studioMonteCarlo', () => {
  it('needs at least 5 trades', () => {
    const r = studioMonteCarlo([]);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('5');
  });

  it('computes the risk panel numbers deterministically', () => {
    const trades = Array.from({ length: 20 }, (_, i) => ({
      side: 'long' as const,
      entryIdx: i * 5,
      exitIdx: i * 5 + 4,
      pnl: i % 3 === 0 ? -40 : 60,
      pnlPct: i % 3 === 0 ? -2 : 3,
    }));
    const a = studioMonteCarlo(trades, { initialCapital: 10_000, runs: 500, seed: 7 });
    const b = studioMonteCarlo(trades, { initialCapital: 10_000, runs: 500, seed: 7 });
    expect(a.ok).toBe(true);
    expect(a.result!.runs).toBe(500);
    expect(a.result!.pProfit).toBeGreaterThanOrEqual(0);
    expect(a.result!.pProfit).toBeLessThanOrEqual(100);
    expect(a.profitHistogram).not.toBeNull();
    expect(a.result!.medianNet).toBe(b.result!.medianNet);
    expect(a.profitHistogram!.counts).toEqual(b.profitHistogram!.counts);
  });
});

// ── loop status side-channel ────────────────────────────────────────────────

describe('latestJob', () => {
  it('returns null when no loop has run', () => {
    expect(latestJob()).toBeNull();
  });
});
