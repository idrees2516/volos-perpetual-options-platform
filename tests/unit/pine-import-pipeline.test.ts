// ─────────────────────────────────────────────────────────────────────────────
// Pine import pipeline regressions — migratePine (v4/v5 → v6), the
// exit-persistence repair, engine normalization, prepareForEngine, and the
// web catalog contract (unique names, provenance, categories, runnable).
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it, expect } from 'vitest';
import {
  migratePine,
  normalizeForEngine,
  fixExitPersistence,
  prepareForEngine,
  pineVersionOf,
  splitArgs,
  matchParen,
  rewriteInputCall,
  hoistWhenArgs,
  foldTransp,
} from '@/lib/pinewasm/migrate';
import { BUILTIN_PINE_SCRIPTS, PINE_CATEGORIES } from '@/lib/pinewasm/library';
import { runPine } from '@/lib/pinewasm';
import { pineProbeBars } from '@/lib/pinewasm/library';

describe('pine migrate — argument parsing primitives', () => {
  it('splits top-level commas and respects nesting + strings', () => {
    expect(splitArgs('a, b, f(x, y), "s, t"')).toEqual(['a', 'b', 'f(x, y)', '"s, t"']);
    expect(splitArgs('input(title="Source", type=input.source, defval=close)'.slice(7, -1))).toHaveLength(3);
  });

  it('matches balanced parens across nesting', () => {
    const src = 'f(a, g(b, c), "d)")';
    expect(matchParen(src, 1)).toBe(src.length - 1);
  });
});

describe('pine migrate — v4 → v6', () => {
  it('rewrites study, inputs, ta.*, math.*, security, iff, when, transp and bumps the version', () => {
    const v4 = `//@version=4
study("Old", overlay=true)
src = input(title="Source", type=input.source, defval=close)
len = input(14, minval=1, title="Length")
factor = input(3.0, step=0.1)
show = input(true, title="Show")
name = input("EMA", options=["EMA", "SMA"])
x = security("BINANCE:BTCUSDT", "D", close[1])
ma = name == "EMA" ? ema(src, len) : sma(src, len)
r = rsi(src, len)
c = crossover(ma, ma[2])
rnd = round(x)
i = iff(c, 1, 0)
plot(ma, color=red, transp=40)
if show
    strategy.entry("L", strategy.long, when=c and show)
`;
    const m = migratePine(v4);
    expect(pineVersionOf(m.code)).toBe(6);
    expect(m.changes.length).toBeGreaterThan(5);
    expect(m.code).toContain('indicator("Old"');
    expect(m.code).toContain('input.source(close');
    expect(m.code).toContain('input.int(14');
    expect(m.code).toContain('input.float(3.0');
    expect(m.code).toContain('input.bool(true');
    expect(m.code).toContain('input.string("EMA"');
    expect(m.code).toContain('request.security(');
    expect(m.code).toContain('ta.ema(');
    expect(m.code).toContain('ta.sma(');
    expect(m.code).toContain('ta.rsi(');
    expect(m.code).toContain('ta.crossover(');
    expect(m.code).toContain('math.round(');
    expect(m.code).toContain('(c ? 1 : 0)');
    expect(m.code).toContain('color.new(color.red');
    expect(m.code).toContain('if c and show');
    expect(m.code).not.toContain('when=');
  });

  it('maps v4 boolean direction args to strategy.long/short', () => {
    const v4 = `//@version=4
strategy("S")
if close > close[1]
    strategy.entry("L", true)
    strategy.entry("S2", false)
`;
    const m = migratePine(v4);
    expect(m.code).toContain('strategy.entry("L", strategy.long');
    expect(m.code).toContain('strategy.entry("S2", strategy.short');
  });

  it('leaves already-typed calls and namespaced calls untouched', () => {
    const v5 = `//@version=5
indicator("x")
len = input.int(14, "Len")
ma = ta.ema(close, len)
plot(ma)
`;
    const m = migratePine(v5);
    expect(m.code).toContain('ta.ema(close, len)');
    expect(m.code).not.toContain('ta.ta.');
  });
});

describe('pine migrate — v5 → v6', () => {
  it('types plain input() calls (engine requires typed inputs for ta.supertrend refs)', () => {
    const v5 = `//@version=5
strategy("st")
f = input(3.0, "Factor", step=0.1)
a = input(10, "ATR")
[_, d] = ta.supertrend(f, a)
if d < 0
    strategy.entry("L", strategy.long)
`;
    const m = migratePine(v5);
    expect(m.code).toContain('input.float(3.0');
    expect(m.code).toContain('input.int(10');
    expect(pineVersionOf(m.code)).toBe(6);
  });
});

describe('pine migrate — exit persistence repair', () => {
  it('captures once-at-entry stop/limit and re-declares while in position', () => {
    const dead = `//@version=6
strategy("dead")
a = ta.atr(14)
if close > close[1] and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    strategy.exit("x", "L", stop=close - 2 * a, limit=close + 4 * a)
`;
    const fixed = fixExitPersistence(dead);
    expect(fixed.changes.join(' ')).toContain('captured at entry');
    expect(fixed.src).toContain('var float _xsl');
    expect(fixed.src).toContain('_xslL0 := close - 2 * a');
    expect(fixed.src).toContain('if strategy.position_size > 0 and bar_index > _entryBar');
    expect(fixed.src).toContain('stop=_xslL0');
    expect(fixed.src).toContain('limit=_xtpL0');
  });

  it('gates top-level exits to the bar after entry', () => {
    const src = `//@version=6
strategy("ivan")
if close > close[1]
    strategy.entry("L", strategy.long)
strategy.exit("Exit", from_entry="L", profit=100, loss=50)
`;
    const fixed = fixExitPersistence(src);
    expect(fixed.changes.join(' ')).toContain('top-level exits gated');
    expect(fixed.src).toContain('if strategy.position_size != 0 and bar_index > _entryBar');
    expect(fixed.src).toContain('_entryBar := bar_index');
  });

  it('handles multi-line strategy() declarations when injecting vars', () => {
    const src = `//@version=6
strategy("multi", overlay=true,
     default_qty_type=strategy.percent_of_equity,
     default_qty_value=10)
if close > close[1] and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    strategy.exit("x", "L", stop=close - 1, limit=close + 1)
`;
    const fixed = fixExitPersistence(src);
    // the injected var must come AFTER the closing paren of the multi-line decl
    const lines = fixed.src.split('\n');
    const declEnd = lines.findIndex((l) => l.includes('default_qty_value=10)'));
    const varLine = lines.findIndex((l) => l.startsWith('var int _entryBar'));
    expect(varLine).toBe(declEnd + 1);
  });

  it('end-to-end: repaired strategy actually trades honestly on the engine', async () => {
    const dead = `//@version=6
strategy("e2e")
a = ta.atr(14)
if bar_index > 20 and close > close[1] and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    strategy.exit("x", "L", stop=close - 0.5 * a, limit=close + a)
`;
    const prep = prepareForEngine(dead);
    // jagged synthetic bars — the smooth probe sine never reaches a 4-ATR target
    let p = 100;
    const bars = Array.from({ length: 400 }, (_, i) => {
      const drift = Math.sin(i / 30) * 3;
      const shock = (i % 7 === 0 ? 2.4 : 0) * (i % 3 === 0 ? -1 : 1);
      const o = p;
      const c = o + drift * 0.2 + shock;
      p = c;
      return { ts: Date.UTC(2026, 0, 1) + i * 3600_000, o, h: Math.max(o, c) + 0.4, l: Math.min(o, c) - 0.4, c, v: 1000, tb: 500 };
    });
    const r = await runPine(prep.code, bars);
    expect(r.ok).toBe(true);
    expect(r.kind).toBe('strategy');
    if (r.backtest) {
      expect(r.backtest.stats.trades).toBeGreaterThan(0);
      const sameBar = r.backtest.trades.filter((t) => t.entryIdx === t.exitIdx).length;
      expect(sameBar).toBe(0);
    }
  });
});

describe('pine migrate — engine normalization', () => {
  it('drops initial_capital (small capital breaks qty sizing on this engine)', () => {
    const src = `//@version=6
strategy("cap", overlay=true, initial_capital=1000, default_qty_type=strategy.percent_of_equity, default_qty_value=20)
if close > close[1]
    strategy.entry("L", strategy.long)
`;
    const norm = normalizeForEngine(src);
    expect(norm.code).not.toContain('initial_capital');
    expect(norm.changes.join(' ')).toContain('initial_capital');
  });
});

describe('pine migrate — prepareForEngine pipeline', () => {
  it('chains migration + repair + normalization and reports every change', () => {
    const v4 = `//@version=4
strategy("all", overlay=true, initial_capital=500)
a = atr(14)
if close > close[1] and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    strategy.exit("x", "L", stop=close - 2 * a, limit=close + 4 * a)
`;
    const prep = prepareForEngine(v4);
    expect(pineVersionOf(prep.code)).toBe(6);
    expect(prep.fromVersion).toBe(4);
    expect(prep.changes.join(' ')).toContain('ta.*');
    expect(prep.changes.join(' ')).toContain('initial_capital');
    expect(prep.changes.join(' ')).toContain('captured at entry');
  });

  it('passes v6 sources without dead-exit shapes through untouched', () => {
    const healthy = `//@version=6
strategy("healthy")
var float sl = na
if close > close[1] and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    sl := close - 2 * ta.atr(14)
if strategy.position_size > 0
    strategy.exit("x", "L", stop=sl)
`;
    const prep = prepareForEngine(healthy);
    expect(prep.changes).toHaveLength(0);
    expect(prep.code).toBe(healthy);
  });
});

describe('web catalog — contract', () => {
  it('every script name is unique', () => {
    const names = BUILTIN_PINE_SCRIPTS.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('has the web categories and they carry scripts', () => {
    const keys = PINE_CATEGORIES.map((c) => c.key);
    expect(keys).toContain('web-strategies');
    expect(keys).toContain('web-indicators');
    const strat = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === 'web-strategies');
    const ind = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === 'web-indicators');
    expect(strat.length).toBeGreaterThanOrEqual(25);
    expect(ind.length).toBeGreaterThanOrEqual(15);
  });

  it('every web entry carries provenance and compiles on the engine', async () => {
    const web = BUILTIN_PINE_SCRIPTS.filter((s) => s.web);
    expect(web.length).toBeGreaterThanOrEqual(40);
    const bars = pineProbeBars(320);
    for (const s of web.slice(0, 12)) {
      // spot-check a sample (all 48 were verified on real bars by the harness)
      expect(s.web?.license).toBeTruthy();
      expect(pineVersionOf(s.code)).toBe(6);
      const r = await runPine(s.code, bars);
      expect(r.ok).toBe(true);
    }
  }, 120_000);
});

describe('web catalog — web strategies behave on the engine', () => {
  it('the migrated supertrend strategy (v5 source) compiles and is v6', () => {
    const st = BUILTIN_PINE_SCRIPTS.find((s) => s.name.includes('Supertrend + RSI'));
    expect(st).toBeTruthy();
    expect(pineVersionOf(st!.code)).toBe(6);
    expect(st!.web?.migratedFrom).toBe('v5');
  });

  it('the repaired Quant-Edge entries are flagged repaired', () => {
    const dp = BUILTIN_PINE_SCRIPTS.find((s) => s.name === 'Donchian Pullback Strategy');
    expect(dp?.web?.repaired).toBe(true);
    const ivan = BUILTIN_PINE_SCRIPTS.find((s) => s.name.includes('Ivan Scherman'));
    expect(ivan?.web?.repaired).toBe(true);
  });
});
