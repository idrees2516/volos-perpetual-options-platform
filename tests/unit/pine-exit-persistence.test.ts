/**
 * Regression: strategy.exit persistence.
 *
 * The PineWASM engine (26.1.0) does not persist stop/limit orders that are
 * declared ONCE inside the entry `if` — TradingView semantics keep them
 * active until filled or cancelled. The library strategies therefore capture
 * their stop/target into `var` floats at entry and re-declare strategy.exit
 * on every bar while in position (the Turtle shape).
 *
 * These tests pin that shape: on random-walk data every patched strategy
 * that enters must produce CLOSED trades, none of them same-bar round
 * trips (the dead-order signature), with a sane equity curve.
 */
import { describe, expect, it } from "vitest";
import { runPine, BUILTIN_PINE_SCRIPTS } from "@/lib/pinewasm";
import type { ScriptBar } from "@/lib/scriptlang/types";

const PATCHED = [
  "Impulse Breakout Bot",
  "Scalping Combo 1m",
  "Inside Bar Breakout",
  "Opening Range Breakout",
  "Fear & Greed Scalper",
  "Smart Money Concepts Backtest",
  "Money Management Lab",
  "Ranked Survivor Strategy",
];

/** deterministic random-walk with trends, ranges and volume variety */
function rwBars(n: number, seed = 11): ScriptBar[] {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const bars: ScriptBar[] = [];
  let p = 100;
  let regime = 0;
  for (let i = 0; i < n; i++) {
    if (i % 60 === 0) regime = Math.floor(rnd() * 3) - 1;
    const o = p;
    const c = o + regime * 0.3 + (rnd() - 0.5) * 2.2;
    bars.push({
      ts: Date.UTC(2026, 0, 1) + i * 3600_000,
      o,
      h: Math.max(o, c) + rnd() * 0.8,
      l: Math.min(o, c) - rnd() * 0.8,
      c,
      v: 800 + rnd() * 2400,
      tb: 400 + rnd() * 1200,
    });
    p = c;
  }
  return bars;
}

describe("strategy.exit persistence (entry-capture shape)", () => {
  const bars = rwBars(600);

  for (const name of PATCHED) {
    it(`closes trades with live stops/targets: ${name}`, async () => {
      const script = BUILTIN_PINE_SCRIPTS.find((s) => s.name === name);
      expect(script, `library script ${name}`).toBeTruthy();
      // the patched shape: stop captured in a var, exit re-declared while in position
      expect(script!.code).toMatch(/var float \w+Stop = na/);
      expect(script!.code).toMatch(/if strategy\.position_size > 0\n\s+strategy\.exit/);

      const r = await runPine(script!.code, bars);
      expect(r.ok, `line ${r.error?.line}: ${r.error?.message}`).toBe(true);
      expect(r.backtest).toBeTruthy();
      const bt = r.backtest!;
      expect(bt.equity.length).toBe(bars.length);
      if (bt.trades.length > 0) {
        // same-bar round trips = the dead-order bug signature
        const sameBar = bt.trades.filter((t) => t.bars === 0 && t.exitIdx === t.entryIdx);
        expect(sameBar, `${sameBar.length} same-bar round trips`).toHaveLength(0);
        for (const t of bt.trades) {
          expect(Number.isFinite(t.pnl)).toBe(true);
          expect(t.entryIdx).toBeLessThan(t.exitIdx);
        }
      }
    });
  }

  it("at least one patched strategy closes trades on this data (sanity)", async () => {
    let anyTrades = false;
    for (const name of PATCHED) {
      const script = BUILTIN_PINE_SCRIPTS.find((s) => s.name === name)!;
      const r = await runPine(script.code, bars);
      if (r.ok && r.backtest && r.backtest.trades.length > 0) anyTrades = true;
    }
    expect(anyTrades).toBe(true);
  });
});
