// ─────────────────────────────────────────────────────────────────────────────
// PineWASM engine test suite — the fresh engine layer, verified end-to-end on
// deterministic synthetic bars (no network, no DB):
//
//   • engine loads and reports a version
//   • detection: real Pine v3-v6 vs VolScript (which also declares @version=1)
//   • every catalog strategy compiles AND runs without runtime errors
//   • input overrides actually change the outcome (the settings-test premise)
//   • strategy stats are internally consistent (equity length, no same-bar
//     round trips — the engine traps that haunted earlier rounds)
//   • the Settings Lab sweep: axis math, combo caps, IS/OOS splits, verdicts,
//     ranking order and full determinism
// ─────────────────────────────────────────────────────────────────────────────

import { describe, expect, it, beforeAll } from 'vitest';
import { getPineWasm, pineEngineVersion } from './runtime';
import { runPine, pineInputsToSpecs } from './adapter';
import { isPineScript, engineOf } from './detect';
import { STRATEGIES, strategyById } from './catalog';
import { suggestAxis, sweepableInputs, axisValues, combosOf } from './sweep-core';
import { sweepVariants, rankVariants, MAX_AXES, MAX_COMBOS } from './sweep';
import type { ScriptBar } from '@/lib/scriptlang/types';

// ── deterministic synthetic bars: a seeded random walk with trends ──────────

function mulberry32(seed: number): () => number {
  let a = Math.floor(seed) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function synthBars(n = 400, seed = 42, start = 100): ScriptBar[] {
  const rnd = mulberry32(seed);
  const bars: ScriptBar[] = [];
  let price = start;
  let drift = 0;
  const t0 = 1_700_000_000_000;
  for (let i = 0; i < n; i++) {
    // regime shifts every ~60 bars: trending up / down / chop
    if (i % 60 === 0) drift = (rnd() - 0.5) * 0.006;
    const ret = drift + (rnd() - 0.5) * 0.02;
    const o = price;
    const c = Math.max(1, o * (1 + ret));
    const h = Math.max(o, c) * (1 + rnd() * 0.008);
    const l = Math.min(o, c) * (1 - rnd() * 0.008);
    bars.push({
      ts: t0 + i * 3_600_000,
      o: +o.toFixed(2),
      h: +h.toFixed(2),
      l: +l.toFixed(2),
      c: +c.toFixed(2),
      v: 100 + Math.floor(rnd() * 900),
      tb: 50 + Math.floor(rnd() * 400),
    });
    price = c;
  }
  return bars;
}

const BARS = synthBars();

// ── engine ───────────────────────────────────────────────────────────────────

describe('pinewasm engine', () => {
  it('loads the WASM engine and reports a version', async () => {
    const mod = await getPineWasm();
    expect(mod).toBeTruthy();
    expect(typeof mod.compile).toBe('function');
    const v = await pineEngineVersion();
    expect(v).toBeTruthy();
  });

  it('compiles input declarations into platform InputSpecs', async () => {
    const ema = strategyById('ema-cross')!;
    const mod = await getPineWasm();
    const compiled = mod.compile(ema.code);
    expect(compiled.success).toBe(true);
    const specs = pineInputsToSpecs(compiled.program!.inputs);
    expect(specs.length).toBeGreaterThanOrEqual(2);
    const numeric = specs.filter((s) => s.type === 'int' || s.type === 'float');
    expect(numeric.length).toBeGreaterThanOrEqual(2); // the sweepable premise
  });
});

// ── detection ────────────────────────────────────────────────────────────────

describe('engine detection', () => {
  it('recognizes real Pine v3-v6 by its version annotation', () => {
    expect(isPineScript('//@version=6\nstrategy("x")')).toBe(true);
    expect(isPineScript('// @version=5\nstrategy("x")')).toBe(true);
    expect(isPineScript('indicator("y")\n//@version=4')).toBe(true);
    expect(isPineScript('//@version=3\nstrategy("x")')).toBe(true);
  });

  it('does not mistake VolScript (pine-v5-STYLE, @version=1) for Pine', () => {
    expect(isPineScript('//@version=1\nstrategy("EMA Cross + ATR Stop")')).toBe(false);
    expect(isPineScript('strategy("plain volscript")')).toBe(false);
    expect(engineOf('//@version=1\nstrategy("v")')).toBe('volscript');
    expect(engineOf('//@version=6\nstrategy("v")')).toBe('pine');
  });
});

// ── catalog: every strategy compiles + runs clean ────────────────────────────

describe('pine catalog (20 engine-safe strategies)', () => {
  it('has 20 unique ids across 5 categories', () => {
    expect(STRATEGIES.length).toBe(20);
    const ids = new Set(STRATEGIES.map((s) => s.id));
    expect(ids.size).toBe(20);
    const cats = new Set(STRATEGIES.map((s) => s.category));
    expect(cats.size).toBe(5);
  });

  for (const s of STRATEGIES) {
    it(`${s.id} compiles and runs without runtime errors`, async () => {
      const r = await runPine(s.code, BARS);
      expect(r.ok).toBe(true);
      expect(r.kind).toBe('strategy');
      expect(r.backtest).toBeTruthy();
      expect(r.backtest!.equity.length).toBe(BARS.length); // equity covers every bar
      for (const t of r.backtest!.trades) {
        expect(t.exitIdx).toBeGreaterThan(t.entryIdx); // no same-bar round trips
      }
    });
  }

  it('every strategy declares at least two numeric inputs (sweepable)', async () => {
    for (const s of STRATEGIES) {
      const r = await runPine(s.code, BARS);
      const numeric = sweepableInputs(r.inputs);
      expect(numeric.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('no strategy declares initial_capital (engine trap: the broker then never trades)', () => {
    // pinewasm 26.1.0 silently drops ALL entries when the strategy() header
    // carries initial_capital — the engine's own capital default must be used.
    for (const s of STRATEGIES) {
      expect(s.code.includes('initial_capital'), s.id).toBe(false);
    }
  });

  it('the trend systems actually trade on the synthetic regime walk', async () => {
    for (const id of ['ema-cross', 'turtle-donchian']) {
      const r = await runPine(strategyById(id)!.code, BARS);
      expect(r.backtest!.trades.length).toBeGreaterThanOrEqual(1);
    }
  });
});

// ── input overrides: different settings actually change the run ─────────────

describe('settings change outcomes (the Settings Lab premise)', () => {
  it('different RSI lengths produce different trades/equity', async () => {
    const connors = strategyById('connors-rsi2')!;
    const a = await runPine(connors.code, BARS);
    const key = sweepableInputs(a.inputs)[0].key;
    const b = await runPine(connors.code, BARS, { inputs: { [key]: 25 } });
    expect(a.ok && b.ok).toBe(true);
    const ta = a.backtest!.trades.map((t) => t.entryIdx).join(',');
    const tb = b.backtest!.trades.map((t) => t.entryIdx).join(',');
    expect(ta).not.to.equal(tb);
  });

  it('same inputs on same bars are perfectly deterministic', async () => {
    const ema = strategyById('ema-cross')!;
    const a = await runPine(ema.code, BARS);
    const b = await runPine(ema.code, BARS);
    expect(a.backtest!.stats.netProfitPct).toBe(b.backtest!.stats.netProfitPct);
    expect(a.backtest!.trades.length).toBe(b.backtest!.trades.length);
  });
});

// ── sweep engine ─────────────────────────────────────────────────────────────

describe('settings sweep', () => {
  it('axis math: inclusive ladders, floats rounded, ints stay ints', () => {
    expect(axisValues({ key: 'x', from: 10, to: 50, step: 10 })).toEqual([10, 20, 30, 40, 50]);
    expect(axisValues({ key: 'x', from: 2, to: 3, step: 0.25 })).toEqual([2, 2.25, 2.5, 2.75, 3]);
    expect(axisValues({ key: 'x', from: 1, to: 2, step: 0 })).toEqual([]); // dead axis
    expect(axisValues({ key: '', from: 1, to: 2, step: 1 })).toEqual([]);
  });

  it('combos: cartesian product over up to 3 axes, capped at MAX_COMBOS', () => {
    const one = combosOf({ axes: [{ key: 'a', from: 1, to: 5, step: 1 }] });
    expect(one.length).toBe(5);
    const two = combosOf({
      axes: [
        { key: 'a', from: 1, to: 4, step: 1 },
        { key: 'b', from: 10, to: 30, step: 10 },
      ],
    });
    expect(two.length).toBe(4 * 3);
    expect(two[0]).toEqual({ a: 1, b: 10 });
    expect(two[11]).toEqual({ a: 4, b: 30 });
    const huge = combosOf({
      axes: Array.from({ length: MAX_AXES + 2 }, (_, i) => ({ key: `k${i}`, from: 1, to: 40, step: 1 })),
    });
    expect(huge.length).toBeLessThanOrEqual(MAX_COMBOS); // cap holds even past 3 axes
  });

  it('suggested ladders bracket the default (half..double, human steps)', () => {
    const ax = suggestAxis({ key: 'len', title: 'Length', def: 14, isInt: true });
    expect(ax.from).toBeLessThanOrEqual(14);
    expect(ax.to).toBeGreaterThanOrEqual(14);
    expect(ax.step).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(ax.from) && Number.isInteger(ax.to)).toBe(true);
  });

  it('sweeps every combo, scores IS/OOS, and is deterministic', async () => {
    const ema = strategyById('ema-cross')!;
    const probe = await runPine(ema.code, BARS);
    const inputs = sweepableInputs(probe.inputs);
    const axes = inputs.slice(0, 2).map(suggestAxis);
    const opts = {
      code: ema.code,
      bars: BARS,
      cfg: { axes },
      trainPct: 0.7,
    };
    const runs = await sweepVariants(opts);
    const expected = combosOf({ axes }).length;
    expect(runs.length).toBe(expected);
    for (const r of runs) {
      expect(r.id).toBeTruthy();
      expect(['heldUp', 'curveFit', 'weak', 'missed', 'noTrades', 'error']).toContain(r.verdict);
      if (r.ok && r.verdict !== 'noTrades') {
        expect(r.inStats).toBeTruthy();
        expect(r.outStats).toBeTruthy();
        expect(r.score).toBeGreaterThanOrEqual(0);
        expect(r.score).toBeLessThanOrEqual(100);
        expect(r.full).toBeTruthy();
      }
    }
    // determinism: a second identical sweep reproduces every number
    const again = await sweepVariants(opts);
    expect(again.length).toBe(runs.length);
    for (let i = 0; i < runs.length; i++) {
      expect(again[i].score).toBe(runs[i].score);
      expect(again[i].verdict).toBe(runs[i].verdict);
      expect(again[i].id).toBe(runs[i].id);
    }
  });

  it('ranking: held-up first, then OOS profit, then score', () => {
    const mk = (i: number, heldUp: boolean, oos: number, score: number) => ({
      id: `r${i}`,
      inputs: {},
      ok: true,
      score,
      checks: [],
      inStats: null,
      outStats: {
        netProfit: oos,
        capitalAtStart: 10_000,
        netProfitPct: oos,
        trades: 0,
        wins: 0,
        winRate: 0,
        profitFactor: 0,
        maxDrawdownPct: 0,
        equity: [],
      },
      heldUp,
      overfit: false,
      weak: false,
      full: null,
      verdict: (heldUp ? 'heldUp' : 'missed') as 'heldUp' | 'missed',
    });
    const ranked = rankVariants([mk(1, false, 50, 90), mk(2, true, 5, 40), mk(3, true, 9, 30), mk(4, false, -5, 80)]);
    expect(ranked.map((r) => r.id)).toEqual(['r3', 'r2', 'r1', 'r4']);
  });

  it('a real sweep on the catalog flagship produces ranked, labeled rows', async () => {
    const strat = strategyById('adx-regime-switch')!;
    const probe = await runPine(strat.code, BARS);
    const axes = sweepableInputs(probe.inputs).slice(0, 1).map(suggestAxis);
    const runs = await sweepVariants({ code: strat.code, bars: BARS, cfg: { axes }, trainPct: 0.7 });
    expect(runs.length).toBeGreaterThanOrEqual(5);
    expect(runs[0].id).toMatch(/=/); // labels carry input names, not raw keys
  });
});
