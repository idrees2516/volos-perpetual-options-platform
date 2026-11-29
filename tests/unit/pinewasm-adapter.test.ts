/**
 * Adapter smoke test via vitest — run Pine through runPine and verify the
 * RunResult contract (plots/hlines/fills/shapes/backtest/inputs).
 */
import { describe, expect, it } from "vitest";
import { runPine, validatePine, pineProbeBars, pineEngineVersion } from "@/lib/pinewasm";

const bars = pineProbeBars(300);

describe("pinewasm adapter", () => {
  it("engine loads and reports a version", async () => {
    expect(await pineEngineVersion()).toBeTruthy();
  });

  it("runs an indicator with plots and inputs", async () => {
    const r = await runPine(`//@version=6
indicator("BB", overlay=false)
len = input.int(20, "Length")
mult = input.float(2.0, "Mult")
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
u = plot(basis + dev, "Upper")
l = plot(basis - dev, "Lower")
plot(basis, "Basis")
fill(u, l, color=color.new(color.teal, 92), title="Band")
`, bars);
    expect(r.ok).toBe(true);
    expect(r.kind).toBe("indicator");
    expect(r.title).toBe("BB");
    expect(r.plots.length).toBe(3);
    for (const p of r.plots) {
      expect(p.data.length).toBe(bars.length);
      expect(p.data.filter(Number.isFinite).length).toBeGreaterThan(50);
    }
    expect(r.fills.length).toBe(1);
    expect(r.inputs.length).toBe(2);
    expect(r.inputs[0]).toMatchObject({ key: "0", title: "Length", type: "int", def: 20 });
  });

  it("maps hline, shapes, bgcolor, barcolor", async () => {
    const r = await runPine(`//@version=6
indicator("kitchen")
basis = ta.sma(close, 20)
plot(basis, "Basis")
hline(100, "Center", color=color.gray)
plotshape(ta.crossover(close, basis), style=shape.triangleup, location=location.belowbar, color=color.lime)
bgcolor(close > basis ? color.new(color.blue, 90) : na)
barcolor(close > basis ? color.green : color.red)
`, bars);
    expect(r.ok).toBe(true);
    expect(r.hlines.length).toBe(1);
    expect(r.hlines[0].price).toBe(100);
    expect(r.shapes.length).toBe(1);
    expect(r.shapes[0].cond.filter(Boolean).length).toBeGreaterThan(0);
    expect(r.background?.colors.some(Boolean)).toBe(true);
    expect(r.barColors?.colors.some(Boolean)).toBe(true);
  });

  it("runs a strategy and builds the backtest result", async () => {
    const r = await runPine(`//@version=6
strategy("Golden cross")
fast = ta.sma(close, 10)
slow = ta.sma(close, 30)
if ta.crossover(fast, slow)
    strategy.entry("long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("long")
`, bars);
    expect(r.ok).toBe(true);
    expect(r.kind).toBe("strategy");
    expect(r.backtest).toBeTruthy();
    expect(r.backtest!.trades.length).toBeGreaterThan(0);
    expect(r.backtest!.equity.length).toBe(bars.length);
    const s = r.backtest!.stats;
    expect(s.trades).toBe(r.backtest!.trades.length);
    expect(Number.isFinite(s.netProfitPct)).toBe(true);
    expect(Number.isFinite(s.maxDrawdownPct)).toBe(true);
    expect(s.winRate).toBeGreaterThanOrEqual(0);
    expect(s.winRate).toBeLessThanOrEqual(100);
  });

  it("applies input overrides", async () => {
    const code = `//@version=6
indicator("len")
len = input.int(14, "Length", minval=2)
plot(ta.sma(close, len), "SMA")`;
    const a = await runPine(code, bars, { inputs: { "0": 50 } });
    expect(a.ok).toBe(true);
    const last = (arr: number[]) => arr.filter(Number.isFinite).at(-1) ?? Number.NaN;
    const b = await runPine(code, bars, { inputs: { "0": 10 } });
    expect(last(a.plots[0].data)).not.toEqual(last(b.plots[0].data));
  });

  it("reports compile diagnostics with line info", async () => {
    const v = await validatePine(`//@version=6
indicator("bad")
plot(ta.sma(close, "oops"))`);
    expect(v.ok).toBe(false);
    expect(v.errors.length).toBeGreaterThan(0);
    expect(v.errors[0].line).toBeGreaterThan(0);
    expect(v.errors[0].message).toMatch(/ta\.sma/);
  });

  it("reports runtime errors without throwing", async () => {
    const r = await runPine(`//@version=6
indicator("runtime boom")
x = close / (high - low)
plot(x)`, pineProbeBars(30));
    // division by zero on flat bars gives inf/na, not a crash: still ok or error, never throws
    expect(typeof r.ok).toBe("boolean");
  });
});
