/**
 * Unified runner tests — the detector that routes scripts to the right engine
 * (real Pine v6 on PineWASM vs the VolScript interpreter) and the variant
 * sweep engine that optimizes EITHER language's strategies through it.
 */
import { describe, expect, it } from "vitest";
import { isPineScript, engineOf, runUnified } from "./unified";
import { combosOf, axisValues, sweepVariants, rankVariants, DEFAULT_SWEEP } from "./variants";
import { pineProbeBars } from "@/lib/pinewasm";
import type { ScriptBar } from "./types";

const bars = pineProbeBars(300);

describe("isPineScript / engineOf", () => {
  it("detects pine by version header only", () => {
    expect(isPineScript('//@version=6\nindicator("x")')).toBe(true);
    expect(isPineScript('//@version=5\nstrategy("x")')).toBe(true);
    expect(isPineScript('// @version = 4\nindicator("x")')).toBe(true);
    // leading whitespace + BOM-ish junk tolerated
    expect(isPineScript('\n\n  //@version=6\nstrategy("x")')).toBe(true);
  });

  it("does NOT flag volscript (same strategy()/indicator() headers, no version)", () => {
    expect(isPineScript('strategy("EMA Cross + ATR Stop", overlay=true)')).toBe(false);
    expect(isPineScript('indicator("My Indicator", overlay=true)\nlen = input.int(20)')).toBe(false);
    expect(isPineScript("")).toBe(false);
  });

  it("engineOf mirrors the detector", () => {
    expect(engineOf('//@version=6\nindicator("x")')).toBe("pine");
    expect(engineOf('indicator("x")')).toBe("volscript");
  });
});

describe("runUnified", () => {
  it("runs a pine script through the pine engine", async () => {
    const r = await runUnified(
      `//@version=6
indicator("Pine Detached", overlay=false)
plot(ta.rsi(close, 14), "RSI")
`,
      bars,
    );
    expect(r.ok).toBe(true);
    expect(r.plots.length).toBe(1);
    expect(r.plots[0].data.filter(Number.isFinite).length).toBeGreaterThan(50);
  });

  it("runs a volscript through the scriptlang interpreter", async () => {
    const r = await runUnified(
      `indicator("VolScript SMA", overlay=true)
plot(ta.sma(close, 20), "SMA")
`,
      bars,
    );
    expect(r.ok).toBe(true);
    expect(r.plots.length).toBe(1);
  });

  it("runs a pine STRATEGY and returns the backtest contract", async () => {
    const r = await runUnified(
      `//@version=6
strategy("SMAC", overlay=true)
fast = ta.sma(close, 10)
slow = ta.sma(close, 30)
if ta.crossover(fast, slow)
    strategy.entry("long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("long")
plot(fast)
plot(slow)
`,
      bars,
    );
    expect(r.ok).toBe(true);
    expect(r.kind).toBe("strategy");
    expect(r.backtest).toBeTruthy();
    expect(r.backtest!.trades.length).toBeGreaterThan(0);
  });
});

describe("variant sweep engine", () => {
  const pineStrategy = `//@version=6
strategy("Sweep Me", overlay=true)
fastLen = input.int(10, "Fast Length", minval=2)
slowLen = input.int(40, "Slow Length", minval=5)
fast = ta.sma(close, fastLen)
slow = ta.sma(close, slowLen)
if ta.crossover(fast, slow)
    strategy.entry("long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("long")
plot(fast)
plot(slow)
`;

  it("axisValues ladders from..to..step inclusive", () => {
    expect(axisValues({ key: "a", from: 10, to: 50, step: 5 })).toEqual([10, 15, 20, 25, 30, 35, 40, 45, 50]);
    expect(axisValues({ key: "a", from: 5, to: 5, step: 1 })).toEqual([5]);
    expect(axisValues({ key: "", from: 1, to: 9, step: 2 })).toEqual([]);
    expect(axisValues({ key: "a", from: 1, to: 2, step: 3 })).toEqual([1]);
  });

  it("combosOf builds 1-axis and 2-axis grids, keyed by input", () => {
    const one = combosOf({ a: { key: "x", from: 1, to: 3, step: 1 }, b: { ...DEFAULT_SWEEP.b } });
    expect(one).toEqual([{ x: 1 }, { x: 2 }, { x: 3 }]);
    const two = combosOf({ a: { key: "x", from: 1, to: 2, step: 1 }, b: { key: "y", from: 10, to: 20, step: 10 } });
    expect(two).toEqual([
      { x: 1, y: 10 },
      { x: 1, y: 20 },
      { x: 2, y: 10 },
      { x: 2, y: 20 },
    ]);
  });

  it("sweeps a pine strategy: every combo scored both windows, inputs applied", async () => {
    // probe once for the engine-assigned input keys (input #0 = fastLen)
    const probe = await runUnified(pineStrategy, bars, {});
    expect(probe.ok).toBe(true);
    const fastKey = probe.inputs.find((i) => i.title === "Fast Length")!.key;
    const baseInputs: Record<string, number | boolean | string> = { [fastKey]: 10 };
    const runs = await sweepVariants({
      code: pineStrategy,
      bars,
      baseInputs,
      cfg: { a: { key: fastKey, from: 6, to: 14, step: 4 }, b: { ...DEFAULT_SWEEP.b } },
      criteria: { minProfitFactor: 0.8, minWinRatePct: 20, maxDrawdownPct: 90, minTrades: 1 },
      trainPct: 0.6,
    });
    expect(runs.length).toBe(3); // fastLen 6, 10, 14
    // every run actually RAN the swept value through the engine: distinct
    // trade counts or stats prove the input reached the script
    for (const r of runs) {
      expect(r.engine).toBe("pine");
      expect(r.ok).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.inStats).toBeTruthy();
      expect(r.outStats).toBeTruthy();
      expect(r.checks.length).toBe(4);
    }
    // ids name the swept value
    expect(runs.map((r) => r.id)).toEqual([`${fastKey}=6`, `${fastKey}=10`, `${fastKey}=14`]);
    // PROOF the swept input reached the engine: re-running fastLen=6 by hand
    // must reproduce the sweep's first row exactly (same trades, same P&L)
    const manual = await runUnified(pineStrategy, bars, { inputs: { [fastKey]: 6 } });
    expect(manual.ok && manual.backtest).toBeTruthy();
    expect(runs[0].full?.trades).toBe(manual.backtest!.stats.trades);
    expect(runs[0].full?.netProfitPct).toBeCloseTo(manual.backtest!.stats.netProfitPct, 6);
    // and a different fastLen lands in a different row object
    expect(runs[1].inputs[fastKey]).toBe(10);
  });

  it("rankVariants puts held-up variants first, then score", () => {
    const mk = (id: string, ok: boolean, heldUp: boolean, score: number, out = 0) => ({
      id,
      inputs: {},
      ok,
      engine: "pine" as const,
      score,
      checks: [],
      inStats: null,
      outStats: { netProfitPct: out } as never,
      heldUp,
      overfit: false,
      weak: false,
      full: null,
      verdict: (heldUp ? "heldUp" : "missed") as never,
    });
    const ranked = rankVariants([mk("low", true, false, 90), mk("held", true, true, 40, 5), mk("held2", true, true, 30, 9), mk("err", false, false, 0)]);
    expect(ranked.map((r) => r.id)).toEqual(["held2", "held", "low", "err"]);
  });

  it("abort stops the sweep early and keeps landed runs", async () => {
    const signal = { aborted: false };
    const seen: number[] = [];
    const probe = await runUnified(pineStrategy, bars, {});
    const fastKey = probe.ok ? probe.inputs.find((i) => i.title === "Fast Length")!.key : "0";
    const runs = await sweepVariants({
      code: pineStrategy,
      bars,
      baseInputs: { [fastKey]: 10 },
      cfg: { a: { key: fastKey, from: 2, to: 30, step: 1 }, b: { ...DEFAULT_SWEEP.b } },
      criteria: { minProfitFactor: 0.5, minWinRatePct: 10, maxDrawdownPct: 99, minTrades: 1 },
      trainPct: 0.6,
      signal,
      onProgress: (d) => {
        seen.push(d);
        if (d >= 3) signal.aborted = true;
      },
    });
    expect(runs.length).toBeGreaterThanOrEqual(3);
    expect(runs.length).toBeLessThan(29);
  });
});

describe("the loop's pine reference strategy compiles on the engine", () => {
  it("PINE_LOOP_REFERENCE-shaped strategy runs", async () => {
    // the exact strategy shape the AI loop embeds in its pine prompts must
    // compile and trade on this engine
    const r = await runUnified(
      `//@version=6
strategy("Z Band Reversion", overlay=true,
     commission_type=strategy.commission.percent, commission_value=0.05)
len  = input.int(20, "Band Length", minval=5)
mult = input.float(2.0, "Band Width", step=0.1)
basis = ta.sma(close, len)
dev   = mult * ta.stdev(close, len)
upper = basis + dev
lower = basis - dev
longSig  = ta.crossover(close, lower)
shortSig = ta.crossunder(close, upper)
var float stopPx = na
var float tgtPx  = na
atr = ta.atr(14)
if longSig and strategy.position_size <= 0
    strategy.entry("long", strategy.long)
    stopPx := close - 1.5 * atr
    tgtPx  := close + 2.0 * atr
if shortSig and strategy.position_size >= 0
    strategy.entry("short", strategy.short)
    stopPx := close + 1.5 * atr
    tgtPx  := close - 2.0 * atr
if strategy.position_size > 0
    strategy.exit("lx", from_entry="long", stop=stopPx, limit=tgtPx)
if strategy.position_size < 0
    strategy.exit("sx", from_entry="short", stop=stopPx, limit=tgtPx)
plot(basis, "Basis", color=color.new(color.orange, 0))
p1 = plot(upper, "Upper", color=color.new(color.teal, 0))
p2 = plot(lower, "Lower", color=color.new(color.teal, 0))
fill(p1, p2, color=color.new(color.teal, 92))`,
      bars,
    );
    expect(r.ok).toBe(true);
    expect(r.kind).toBe("strategy");
    expect(r.backtest!.trades.length).toBeGreaterThan(0);
  });
});
