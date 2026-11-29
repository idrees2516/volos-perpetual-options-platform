// backtest-loop — unit tests with a DETERMINISTIC FAKE desk model and a
// synthetic fast-sine market (no network, no AI): the baseline (EMA cross on
// chop) fails the criteria, the fake AI "improves" it into a long-only
// z-score mean-reversion strategy that holds up out of sample, and
// deterministic input tuning must produce compiling attempts with varied
// inputs. Also: stop flag, AI failure fallback, repair round.

import { describe, it, expect } from 'vitest';
import { startLoopOnBars, getJob, requestStop, type AiFn, type LoopStartOpts } from './backtest-loop';
import type { ScriptBar } from '@/lib/scriptlang/types';
import { runScript } from '@/lib/scriptlang/internal';

// ── synthetic market: a fast clean oscillation where long-only z-score mean
//    reversion wins every round trip and trend-following (EMA cross) whipsaws
function sineBars(n: number): ScriptBar[] {
  const bars: ScriptBar[] = [];
  for (let i = 0; i < n; i++) {
    const c = 100 + 10 * Math.sin(i / 3);
    const o = 100 + 10 * Math.sin((i - 0.35) / 3);
    bars.push({
      ts: 1_700_000_000_000 + i * 3_600_000,
      o,
      h: Math.max(o, c) + 0.4,
      l: Math.min(o, c) - 0.4,
      c,
      v: 100 + (i % 7),
      tb: 50 + (i % 5),
    });
  }
  return bars;
}

const BARS = sineBars(300);

const BASELINE = `//@version=1
strategy("EMA Cross Chop", overlay=true, initial_capital=10000, commission=0.02)
fastLen = input.int(12, "Fast EMA")
slowLen = input.int(36, "Slow EMA")
fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
if ta.crossover(fast, slow)
    strategy.entry("L", strategy.long)
if ta.crossunder(fast, slow)
    strategy.entry("S", strategy.short)
`;

// the fake desk model's improvement: long-only z-score mean reversion (wins
// on the sine — the engine's strategy.close() is position-agnostic, so a
// robust improvement keeps one direction per signal pair)
const MR_CODE = `//@version=1
// z-score mean reversion, long only
strategy("Z-Mean Reversion", overlay=true, initial_capital=10000, commission=0.02)
len = input.int(20, "Length")
zc = (close - ta.sma(close, len)) / ta.stdev(close, len)
if zc < -1.2
    strategy.entry("L", strategy.long)
if zc > 0.1
    strategy.close("L")
`;

const BROKEN_CODE = `//@version=1
strategy("Broken", overlay=true)
x = ta.thisDoesNotExist(close, 14)
if x
    strategy.entry("L", strategy.long)
`;

const FIXED_CODE = `//@version=1
strategy("Fixed Z", overlay=true, initial_capital=10000, commission=0.02)
x = ta.rsi(close, 14)
if ta.crossover(x, 30)
    strategy.entry("L", strategy.long)
if ta.crossunder(x, 70)
    strategy.close("L")
`;

const CRIT = { minProfitFactor: 1.3, minWinRatePct: 50, maxDrawdownPct: 12, minTrades: 8 };

function opts(maxAttempts = 4): LoopStartOpts {
  return {
    code: BASELINE,
    symbol: 'BTC',
    tf: '1h',
    limit: 300,
    criteria: CRIT,
    trainPct: 0.6,
    maxAttempts,
    goal: 'higher profit',
  };
}

async function waitForTerminal(id: string, maxMs = 15_000): Promise<ReturnType<typeof getJob>> {
  const t0 = Date.now();
  for (;;) {
    const job = getJob(id);
    if (job && job.status !== 'running') return job;
    if (Date.now() - t0 > maxMs) throw new Error('loop did not finish in time');
    await new Promise((r) => setTimeout(r, 25));
  }
}

describe('startLoopOnBars', () => {
  it('baseline is attempt 0 and is scored honestly', async () => {
    const fakeAi: AiFn = async () => '```volscript\n' + MR_CODE + '\n```';
    const job = await startLoopOnBars(BARS, 'synthetic', opts(2), fakeAi);
    // engine-agnostic evaluation is async — a short deterministic job with an
    // instant fake model may complete entirely within the first tick
    expect(['running', 'done']).toContain(job.status);
    expect(job.attempts.length).toBeGreaterThanOrEqual(1);
    const baseline = job.attempts[0];
    expect(baseline.kind).toBe('baseline');
    expect(baseline.compileOk).toBe(true);
    // the EMA-cross whipsaw must NOT hold up on the sine market
    expect(baseline.heldUp).toBe(false);
    expect(baseline.inStats.winRate).toBeLessThan(CRIT.minWinRatePct);
    const done = await waitForTerminal(job.id);
    expect(done?.status).toBe('done');
  });

  it('the AI improvement is evaluated, beats the baseline and can hold up out of sample', async () => {
    const fakeAi: AiFn = async (prompt) => {
      expect(prompt).toContain('VolScript');
      expect(prompt).toContain('OUT-OF-SAMPLE');
      return '```volscript\n' + MR_CODE + '\n```';
    };
    const job = await startLoopOnBars(BARS, 'synthetic', opts(6), fakeAi);
    const done = await waitForTerminal(job.id);
    expect(done).not.toBeNull();
    const aiAttempt = done?.attempts.find((a) => a.kind === 'ai');
    expect(aiAttempt).toBeDefined();
    expect(aiAttempt?.compileOk).toBe(true);
    expect(aiAttempt?.label).toBe('Z-Mean Reversion');
    expect(aiAttempt?.aiNote).toBe('z-score mean reversion, long only');
    expect(aiAttempt?.heldUp).toBe(true);
    // the best variant must carry code + equity for the Apply-to-chart card
    expect(done?.best).not.toBeNull();
    expect(done?.best?.code).toContain('strategy(');
    expect((done?.best?.equityIn.length ?? 0)).toBeGreaterThan(10);
    expect((done?.best?.equityOut.length ?? 0)).toBeGreaterThan(5);
    expect((done?.best?.score ?? 0)).toBeGreaterThan(done?.baselineScore ?? 0);
    expect((done?.best?.inStats.netProfitPct ?? -1)).toBeGreaterThan(0);
    expect((done?.best?.outStats.netProfitPct ?? -1)).toBeGreaterThan(0);
    expect(done?.foundCount).toBeGreaterThanOrEqual(1);
    // the loop stops early once a variant holds up
    expect(done?.note).toContain('holds up');
    expect((done?.attempts.length ?? 0)).toBeLessThanOrEqual(7);
  });

  it('a broken AI script triggers ONE repair round, and the repaired script scores', async () => {
    let calls = 0;
    const fakeAi: AiFn = async (prompt) => {
      calls += 1;
      if (calls === 1) return '```volscript\n' + BROKEN_CODE + '\n```';
      expect(prompt).toContain('FAILED to compile');
      return '```volscript\n' + FIXED_CODE + '\n```';
    };
    const job = await startLoopOnBars(BARS, 'synthetic', opts(2), fakeAi);
    const done = await waitForTerminal(job.id);
    const aiAttempt = done?.attempts.find((a) => a.kind === 'ai');
    expect(aiAttempt?.compileOk).toBe(true);
    expect(aiAttempt?.repairRounds).toBe(1);
    expect(calls).toBe(2);
  });

  it('deterministic input tuning produces a compiling attempt with varied inputs', async () => {
    const fakeAi: AiFn = async () => {
      throw new Error('desk model unreachable');
    };
    const job = await startLoopOnBars(BARS, 'synthetic', opts(4), fakeAi);
    const done = await waitForTerminal(job.id);
    // AI failed → attempts must still exist beyond the baseline (tuning)
    expect((done?.attempts.length ?? 0)).toBeGreaterThanOrEqual(3);
    const tuning = done?.attempts.filter((a) => a.kind === 'tuning');
    expect(tuning?.length).toBeGreaterThanOrEqual(1);
    expect(tuning?.every((a) => a.compileOk)).toBe(true);
    // the tuning label reports the varied input values
    expect(tuning?.[0].label).toMatch(/Tune .+\(/);
    // failed AI attempts are recorded, not thrown
    const failed = done?.attempts.find((a) => a.kind === 'ai' && !a.compileOk);
    expect(failed?.errorMessage).toContain('unreachable');
  });

  it('stop flag halts the loop and reports stopped', async () => {
    let calls = 0;
    const slowAi: AiFn = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 60));
      return '```volscript\n' + MR_CODE + '\n```';
    };
    const job = await startLoopOnBars(BARS, 'synthetic', opts(20), slowAi);
    requestStop(job.id);
    const done = await waitForTerminal(job.id);
    expect(done?.status).toBe('stopped');
    expect(calls).toBeLessThanOrEqual(2);
  });

  it('a repeated AI script triggers the dedupe round and the different script wins', async () => {
    const otherCode = `//@version=1
// rsi swing strategy, different family
strategy("RSI Swing", overlay=true, initial_capital=10000, commission=0.02)
r = ta.rsi(close, 10)
if ta.crossover(r, 32)
    strategy.entry("L", strategy.long)
if ta.crossunder(r, 68)
    strategy.close("L")
`;
    let dedupeCalls = 0;
    let variantCalls = 0;
    // a "model" that keeps repeating itself — the engine must force it to differ
    const fakeAi: AiFn = async (prompt) => {
      if (prompt.includes('DUPLICATE STRATEGY DETECTED')) {
        dedupeCalls += 1;
        return '```volscript\n' + otherCode + '\n```';
      }
      variantCalls += 1;
      return '```volscript\n' + MR_CODE + '\n```';
    };
    // strict trade-count so MR (15 trades) does NOT hold up and the loop
    // keeps attempting past the first AI variant
    const strict = { ...opts(4), criteria: { ...CRIT, minTrades: 30 } };
    const job = await startLoopOnBars(BARS, 'synthetic', strict, fakeAi);
    const done = await waitForTerminal(job.id);
    const aiAttempts = done?.attempts.filter((a) => a.kind === 'ai') ?? [];
    expect(aiAttempts.length).toBeGreaterThanOrEqual(2);
    // the first AI attempt is the mean reversion
    expect(aiAttempts[0]?.label).toBe('Z-Mean Reversion');
    // the second AI attempt was forced to differ by the dedupe guard
    expect(aiAttempts[1]?.label).toBe('RSI Swing');
    expect(variantCalls).toBeGreaterThanOrEqual(2);
    expect(dedupeCalls).toBeGreaterThanOrEqual(1);
  });

  it('too few bars is rejected', async () => {
    await expect(startLoopOnBars(BARS.slice(0, 30), 'synthetic', opts(2))).rejects.toThrow(/not enough bars/);
  });
});

describe('job store', () => {
  it('getJob returns null for unknown ids', () => {
    expect(getJob('nope')).toBeNull();
  });
  it('requestStop returns false for unknown ids', () => {
    expect(requestStop('nope')).toBe(false);
  });
});

describe('the fake market sanity (engine contract)', () => {
  it('the sine market behaves as the tests assume', () => {
    const baselineRun = runScript(BASELINE, BARS, {});
    expect(baselineRun.ok && baselineRun.backtest).toBeTruthy();
    if (baselineRun.ok && baselineRun.backtest) {
      expect(baselineRun.backtest.stats.winRate).toBeLessThan(CRIT.minWinRatePct);
      expect(baselineRun.backtest.stats.netProfitPct).toBeLessThan(0);
    }
    const mrRun = runScript(MR_CODE, BARS, {});
    expect(mrRun.ok && mrRun.backtest).toBeTruthy();
    if (mrRun.ok && mrRun.backtest) {
      expect(mrRun.backtest.stats.trades).toBeGreaterThanOrEqual(10);
      expect(mrRun.backtest.stats.winRate).toBeGreaterThan(70);
      expect(mrRun.backtest.stats.netProfitPct).toBeGreaterThan(0);
    }
  });
});

// ── pine baselines: the loop is engine-agnostic ─────────────────────────────
// a REAL Pine v6 baseline (the TradeIQ catalog runs through here) compiles on
// the PineWASM engine, deterministic input tuning varies ITS inputs, and AI
// attempts may improve in either language — one loop, two engines.
describe('pine baselines (engine-agnostic loop)', () => {
  const PINE_BASELINE = `//@version=6
strategy("Pine EMA Cross Chop", overlay=true,
     commission_type=strategy.commission.percent, commission_value=0.02)
fastLen = input.int(12, "Fast EMA", minval=2)
slowLen = input.int(36, "Slow EMA", minval=3)
fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
if ta.crossover(fast, slow)
    strategy.entry("L", strategy.long)
if ta.crossunder(fast, slow)
    strategy.entry("S", strategy.short)
plot(fast)
plot(slow)
`;

  it('a pine v6 baseline compiles, trades and fails the chop criteria like its volscript twin', async () => {
    const job = await startLoopOnBars(BARS, 'synthetic', { ...opts(2), code: PINE_BASELINE }, async () => '');
    const j = await waitForTerminal(job.id);
    const baseline = j!.attempts[0];
    expect(baseline.compileOk).toBe(true);
    expect(baseline.label).toContain('Pine EMA Cross Chop');
    // the chop whipsaws both engines — the baseline cannot hold up
    expect(baseline.heldUp).toBe(false);
    expect(baseline.score).toBeLessThan(100);
  });

  it('deterministic tuning varies the pine inputs through the pine engine', async () => {
    const job = await startLoopOnBars(BARS, 'synthetic', { ...opts(2), code: PINE_BASELINE }, async () => '');
    const j = await waitForTerminal(job.id);
    const tuning = j!.attempts.filter((a) => a.kind === 'tuning');
    expect(tuning.length).toBeGreaterThan(0);
    for (const t of tuning) {
      // tuning probes the pine script's declared inputs through the pine
      // engine — a compile-ok attempt proves the varied input set ran
      expect(t.compileOk).toBe(true);
      expect(t.outcome).not.toBe('compileError');
    }
  });

  it('the pine-aware prompt carries the Pine v6 reference (not the volscript one)', async () => {
    const prompts: string[] = [];
    const fakeAi: AiFn = async (p) => {
      prompts.push(p);
      return '```volscript\n' + MR_CODE + '\n```';
    };
    const job = await startLoopOnBars(BARS, 'synthetic', { ...opts(3), code: PINE_BASELINE }, fakeAi);
    const j = await waitForTerminal(job.id);
    expect(prompts.length).toBeGreaterThan(0);
    expect(prompts[0]).toContain('Pine Script v6 reference');
    expect(prompts[0]).toContain('//@version=6');
    expect(prompts[0]).not.toContain('# VolScript reference');
    // the volscript AI improvement still compiles + scores in the same loop
    const ai = j!.attempts.find((a) => a.kind === 'ai');
    expect(ai?.compileOk).toBe(true);
  });
});
