import { describe, it, expect } from 'vitest';
import { runScript } from './internal';
import { BUILTIN_SCRIPTS } from './library';
import { splitWindows, scoreWindows, DEFAULT_LOOP_CRITERIA } from './walkforward';
import { runMonteCarlo } from './montecarlo';
import type { ScriptBar } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// The AIO Toolkit × Quant 2.0 regression: the user's Pine v6 "All-in-One
// Toolkit" (pinned library port) run through the NEW evaluation stack the
// Vela-style round added — walk-forward in/out-of-sample scoring, Monte Carlo
// simulation, deterministic input-variation sweep and the autonomous backtest
// loop with the strategy as its BASELINE. Proves the Quant 2.0 features work
// on a real-world third-party strategy, not just on toy fixtures.
// ─────────────────────────────────────────────────────────────────────────────

const AIO = BUILTIN_SCRIPTS.find((s) => s.name === 'AIO Toolkit: Graded Signals')!.code;

/** deterministic chop: swings deep enough to flip the 3×ATR trail (aio-port fixture) */
function chopBars(n: number): ScriptBar[] {
  const bars: ScriptBar[] = [];
  let price = 100;
  for (let i = 0; i < n; i++) {
    const phase = Math.sin(i / 9) * 15 + Math.sin(i / 23) * 10 + Math.sin(i / 5) * 2;
    const o = price;
    const c = 100 + phase + i * 0.03;
    const h = Math.max(o, c) + 0.8 + Math.abs(Math.sin(i / 3)) * 1.2;
    const l = Math.min(o, c) - 0.8 - Math.abs(Math.cos(i / 4)) * 1.2;
    bars.push({ ts: i * 14_400_000, o, h, l, c, v: 500 + Math.abs(Math.sin(i / 7)) * 900, tb: 250 + Math.abs(Math.sin(i / 7)) * 400 });
    price = c;
  }
  return bars;
}

/** clean fast sine where long-only z-score mean reversion wins (loop fixture) */
function sineBars(n: number): ScriptBar[] {
  const bars: ScriptBar[] = [];
  for (let i = 0; i < n; i++) {
    const c = 100 + 10 * Math.sin(i / 3);
    const o = 100 + 10 * Math.sin((i - 0.35) / 3);
    bars.push({ ts: 1_700_000_000_000 + i * 3_600_000, o, h: Math.max(o, c) + 0.4, l: Math.min(o, c) - 0.4, c, v: 100 + (i % 7), tb: 50 + (i % 5) });
  }
  return bars;
}

const CHOP = chopBars(300);
const SINE = sineBars(300);

// "All (incl. weak)" mode: 10 trades, 100% win rate on the chop market — the
// richest deterministic trade list the AIO port produces here
function runAio(bars: ScriptBar[], inputs: Record<string, number | boolean | string> = {}) {
  return runScript(AIO, bars, { inputs });
}

function aioBacktest(bars: ScriptBar[], inputs: Record<string, number | boolean | string> = {}) {
  const r = runAio(bars, inputs);
  expect(r.ok).toBe(true);
  expect(r.kind).toBe('strategy');
  expect(r.backtest).toBeDefined();
  return r.backtest!;
}

// ── walk-forward evaluation ─────────────────────────────────────────────────

describe('AIO Toolkit × walk-forward (in/out-of-sample scoring)', () => {
  it('splits the AIO trade list into both windows and checks every criterion in each', () => {
    const bt = aioBacktest(CHOP, { 'Signals to show': 'All (incl. weak)' });
    expect(bt.trades.length).toBeGreaterThanOrEqual(8);
    const splitIdx = Math.floor(CHOP.length * 0.6);
    const { inTrades, outTrades, inEquity, outEquity } = splitWindows(bt, splitIdx);
    // every closed trade lands in exactly one window
    expect(inTrades.length + outTrades.length).toBe(bt.trades.length);
    // the two equity ladders cover the whole ladder and overlap by one point
    expect(inEquity.length + outEquity.length).toBe(bt.equity.length + 1);
    expect(outEquity[0]).toBeCloseTo(inEquity[inEquity.length - 1]);

    const score = scoreWindows(bt, DEFAULT_LOOP_CRITERIA, splitIdx);
    expect(score.score).toBeGreaterThanOrEqual(0);
    expect(score.score).toBeLessThanOrEqual(100);
    expect(score.checks.map((c) => c.id).sort()).toEqual(['dd', 'pf', 'trades', 'wr']);
    for (const c of score.checks) {
      expect(Number.isFinite(c.inValue)).toBe(true);
      expect(Number.isFinite(c.outValue)).toBe(true);
      expect(typeof c.inPass).toBe('boolean');
      expect(typeof c.outPass).toBe('boolean');
    }
    expect(score.inStats.trades + score.outStats.trades).toBe(bt.trades.length);
  });

  it('a 100%-win-rate variation passes the profit criteria in BOTH windows', () => {
    const bt = aioBacktest(CHOP, { 'Signals to show': 'All (incl. weak)' });
    const splitIdx = Math.floor(CHOP.length * 0.6);
    const score = scoreWindows(bt, DEFAULT_LOOP_CRITERIA, splitIdx);
    // 10/10 winners on this market: PF and WR criteria pass wherever there are trades
    const pf = score.checks.find((c) => c.id === 'pf')!;
    const wr = score.checks.find((c) => c.id === 'wr')!;
    if (score.inStats.trades > 0) expect(pf.inPass && wr.inPass).toBe(true);
    if (score.outStats.trades > 0) expect(pf.outPass && wr.outPass).toBe(true);
  });

  it('the default (graded) config still evaluates honestly with very few trades', () => {
    const bt = aioBacktest(CHOP); // 2 trades on the chop market
    const splitIdx = Math.floor(CHOP.length * 0.6);
    const score = scoreWindows(bt, DEFAULT_LOOP_CRITERIA, splitIdx);
    const trades = score.checks.find((c) => c.id === 'trades')!;
    expect(trades.inPass).toBe(false); // 2 trades < 40 — the frequency verdict is honest
    expect(score.heldUp).toBe(false);
    expect(score.score).toBeLessThan(100);
  });
});

// ── Monte Carlo simulation ──────────────────────────────────────────────────

describe('AIO Toolkit × Monte Carlo (resample + shuffle)', () => {
  const bt = aioBacktest(CHOP, { 'Signals to show': 'All (incl. weak)' });
  const opts = { initialCapital: bt.stats.initialCapital, runs: 200, method: 'resample' as const, seed: 11, ruinDdPct: 30 };

  it('is deterministic and statistically sane on the AIO trade list', () => {
    const a = runMonteCarlo(bt.trades, opts);
    const b = runMonteCarlo(bt.trades, opts);
    expect(a.pProfit).toBeCloseTo(b.pProfit);
    expect(a.medianNet).toBeCloseTo(b.medianNet);
    expect(a.p95DdPct).toBeCloseTo(b.p95DdPct);
    expect(a.pProfit).toBeGreaterThanOrEqual(0);
    expect(a.pProfit).toBeLessThanOrEqual(100);
    expect(a.p95Net).toBeGreaterThanOrEqual(a.p5Net);
    expect(a.maxDds.length).toBe(opts.runs);
    expect(a.finals.length).toBe(opts.runs);
    expect(a.maxDds.every((d) => Number.isFinite(d) && d >= 0 && d <= 100)).toBe(true);
    // trade-indexed fan bands span the whole trade ladder
    const n = bt.trades.length;
    for (const key of ['p5', 'p25', 'median', 'p75', 'p95'] as const) {
      expect(a.bands[key].length).toBe(n + 1);
      expect(a.bands[key][0]).toBeCloseTo(opts.initialCapital);
    }
    expect(a.actual.length).toBe(n + 1);
  });

  it('a 10/10 winning trade list simulates a high probability of profit', () => {
    const mc = runMonteCarlo(bt.trades, opts);
    // resampling winners can only produce winners → P(profit) ≈ 100%
    expect(mc.pProfit).toBeGreaterThan(80);
    expect(mc.medianNet).toBeGreaterThan(0);
  });

  it('shuffle (sequencing risk) keeps every run\'s total P&L identical — only the order changes', () => {
    const sh = runMonteCarlo(bt.trades, { ...opts, method: 'shuffle' });
    // shuffle permutes the trade ORDER, never the multiset → every run sums to
    // exactly the same total P&L; only the path (drawdowns, streaks) changes
    const totalPnl = bt.trades.reduce((s, t) => s + t.pnl, 0);
    expect(sh.finals.every((f) => Math.abs(f - totalPnl) < 0.01)).toBe(true);
    expect(sh.medianNet).toBeCloseTo(totalPnl, 2);
    // all winners either way — sequencing cannot create a losing total here
    expect(sh.pProfit).toBeCloseTo(100);
    expect(sh.pProfit).toBeGreaterThan(80);
    expect(sh.bands.p5.length).toBe(bt.trades.length + 1);
  });
});

// ── the variation sweep: the strategy's own inputs ──────────────────────────

describe('AIO Toolkit × input variations (deterministic sweep)', () => {
  const VARIATIONS: Array<[string, Record<string, number | boolean | string>]> = [
    ['default (Normal + Strong, Ribbon filter)', {}],
    ['sensitivity keyValue=4 (fewer, bigger signals)', { 'Sensitivity (key value)': 4 }],
    ['trend filter Off (weak signals admitted)', { 'Trend filter': 'Off' }],
    ['Strong only (grade-2 HTF-confirmed)', { 'Signals to show': 'Strong only' }],
    ['All incl. weak (no grading gate)', { 'Signals to show': 'All (incl. weak)' }],
    ['faster ribbon 8/21', { 'Ribbon fast EMA': 8, 'Ribbon slow EMA': 21 }],
  ];

  it('every variation compiles and backtests with finite stats', () => {
    for (const [label, inputs] of VARIATIONS) {
      const r = runAio(CHOP, inputs);
      expect(r.ok, `${label} must compile`).toBe(true);
      expect(r.backtest, `${label} must backtest`).toBeDefined();
      const s = r.backtest!.stats;
      expect(Number.isFinite(s.netProfitPct), `${label} net`).toBe(true);
      expect(Number.isFinite(s.winRate), `${label} wr`).toBe(true);
      expect(Number.isFinite(s.maxDrawdownPct), `${label} dd`).toBe(true);
      expect(s.trades).toBeGreaterThanOrEqual(0);
    }
  });

  it('the variations genuinely change the strategy behavior (trade counts differ)', () => {
    const counts = VARIATIONS.map(([, inputs]) => runAio(CHOP, inputs).backtest!.stats.trades);
    expect(new Set(counts).size).toBeGreaterThanOrEqual(3);
    // the grading gate is the biggest lever: All ≥ Strong only
    const all = runAio(CHOP, { 'Signals to show': 'All (incl. weak)' }).backtest!.stats;
    const strong = runAio(CHOP, { 'Signals to show': 'Strong only' }).backtest!.stats;
    expect(all.trades).toBeGreaterThan(strong.trades);
  });

  it('each variation can be walk-forward scored (loop-ready)', () => {
    const splitIdx = Math.floor(CHOP.length * 0.6);
    for (const [label, inputs] of VARIATIONS) {
      const bt = runAio(CHOP, inputs).backtest!;
      const score = scoreWindows(bt, DEFAULT_LOOP_CRITERIA, splitIdx);
      expect(score.score, `${label} score`).toBeGreaterThanOrEqual(0);
      expect(score.inStats.trades + score.outStats.trades).toBe(bt.trades.length);
    }
  });
});

// ── the autonomous loop with the AIO strategy as baseline ───────────────────

describe('AIO Toolkit × the AI backtest loop (baseline = the user\'s strategy)', () => {
  const MR_CODE = `//@version=1
// z-score mean reversion, long only — the deterministic "improvement"
strategy("Z-Mean Reversion", overlay=true, initial_capital=10000, commission=0.02)
len = input.int(20, "Length")
zc = (close - ta.sma(close, len)) / ta.stdev(close, len)
if zc < -1.2
    strategy.entry("L", strategy.long)
if zc > 0.1
    strategy.close("L")
`;
  const CRIT = { minProfitFactor: 1.3, minWinRatePct: 50, maxDrawdownPct: 12, minTrades: 8 };

  it('the loop scores the AIO baseline honestly, then an AI variant can beat it', async () => {
    const { startLoopOnBars, getJob } = await import('@/lib/ai/backtest-loop');
    const fakeAi = async (prompt: string) => {
      expect(prompt).toContain('VolScript');
      return '```volscript\n' + MR_CODE + '\n```';
    };
    const job = await startLoopOnBars(
      SINE,
      'synthetic',
      { code: AIO, symbol: 'BTC', tf: '1h', limit: 300, criteria: CRIT, trainPct: 0.6, maxAttempts: 4, goal: 'more trades and higher profit' },
      fakeAi,
    );
    // attempt 0 IS the AIO toolkit (the trader's applied script), scored honestly
    const baseline = job.attempts[0];
    expect(baseline.kind).toBe('baseline');
    expect(baseline.compileOk).toBe(true);
    expect(baseline.label).toContain('All-in-One Toolkit');
    expect(baseline.heldUp).toBe(false); // 1 trade on the sine market — weak

    // wait for the campaign to finish
    const t0 = Date.now();
    let done = job;
    while (done.status === 'running') {
      if (Date.now() - t0 > 15_000) throw new Error('loop did not finish in time');
      await new Promise((r) => setTimeout(r, 25));
      done = getJob(job.id)!;
    }
    expect(done.status).toBe('done');
    // the AI variant beats the AIO baseline out of sample
    const ai = done.attempts.find((a) => a.kind === 'ai');
    expect(ai).toBeDefined();
    expect(ai?.heldUp).toBe(true);
    expect(done.best).not.toBeNull();
    expect(done.best!.score).toBeGreaterThan(done.baselineScore);
    expect(done.best!.code).toContain('strategy(');
    expect(done.best!.equityIn.length).toBeGreaterThan(10);
    expect(done.best!.equityOut.length).toBeGreaterThan(5);
    expect(done.note).toContain('holds up');
  });

  it('deterministic input tuning mutates the AIO inputs when the AI is unreachable', async () => {
    const { startLoopOnBars, getJob } = await import('@/lib/ai/backtest-loop');
    const job = await startLoopOnBars(
      SINE,
      'synthetic',
      { code: AIO, symbol: 'BTC', tf: '1h', limit: 300, criteria: { ...CRIT, minTrades: 30 }, trainPct: 0.6, maxAttempts: 4, goal: 'more trades' },
      async () => { throw new Error('desk model unreachable'); },
    );
    const t0 = Date.now();
    let done = job;
    while (done.status === 'running') {
      if (Date.now() - t0 > 15_000) throw new Error('loop did not finish in time');
      await new Promise((r) => setTimeout(r, 25));
      done = getJob(job.id)!;
    }
    const tuning = done.attempts.filter((a) => a.kind === 'tuning');
    expect(tuning.length).toBeGreaterThanOrEqual(1);
    expect(tuning.every((a) => a.compileOk)).toBe(true);
    // the tuning attempts report the mutated values in their label
    expect(tuning[0].label).toMatch(/Tune .+\(\d/);
    // the failed AI attempt is recorded, not thrown
    expect(done.attempts.find((a) => a.kind === 'ai' && !a.compileOk)?.errorMessage).toContain('unreachable');
  });
});
