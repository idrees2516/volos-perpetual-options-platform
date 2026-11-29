/**
 * The TradeIQ catalog on PineWASM — EVERY script compiled and run.
 * For indicators: plots must be produced with sane coverage.
 * For strategies: the broker emulator must produce a backtest.
 */
import { describe, expect, it } from "vitest";
import { runPine, pineProbeBars, BUILTIN_PINE_SCRIPTS, pineEngineVersion } from "@/lib/pinewasm";

/** deterministic random-walk bars with trends, ranges and volume variety */
function rwBars(n: number, seed = 7): ReturnType<typeof pineProbeBars> {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const bars = pineProbeBars(0);
  bars.length = 0;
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

const bars = rwBars(420);

describe("TradeIQ catalog on PineWASM", () => {
  it("engine reports its version", async () => {
    const v = await pineEngineVersion();
    expect(v).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("catalog is substantive", () => {
    expect(BUILTIN_PINE_SCRIPTS.length).toBeGreaterThanOrEqual(35);
    const names = new Set(BUILTIN_PINE_SCRIPTS.map((s) => s.name));
    expect(names.size).toBe(BUILTIN_PINE_SCRIPTS.length); // unique names
    for (const s of BUILTIN_PINE_SCRIPTS) {
      // v6 must be declared; web ports keep their upstream license comment
      // lines above the version header (TradingView allows comments first)
      expect(s.code).toMatch(/^(\s*(\/\/[^\n]*)?\n)*\/\/@version=6\n/);
      if (s.source) {
        expect(s.source.videoId).toMatch(/^[\w-]{11}$/);
        expect(s.source.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  for (const script of BUILTIN_PINE_SCRIPTS) {
    it(`${script.kind === "strategy" ? "backtests" : "runs"}: ${script.name}`, async () => {
      const r = await runPine(script.code, bars);
      if (!r.ok) {
        throw new Error(`${script.name}: line ${r.error?.line}: ${r.error?.message}`);
      }
      expect(r.kind).toBe(script.kind);
      expect(r.title.length).toBeGreaterThan(0);

      if (script.kind === "indicator") {
        const isWeb = Boolean(script.web);
        expect(r.plots.length + r.hlines.length + r.shapes.length).toBeGreaterThan(0);
        if (!isWeb) {
          // curated TradeIQ ports must cover the window; web signal tools
          // (entry/stop/target lines, arrows) plot conditionally by design —
          // their real-bar verification lives in the harvest harness
          const coverage = r.plots.some((p) => p.data.filter(Number.isFinite).length > 60);
          expect(coverage).toBe(true);
        }
      } else {
        expect(r.backtest).toBeTruthy();
        const bt = r.backtest!;
        expect(bt.equity.length).toBeGreaterThan(0);
        expect(Number.isFinite(bt.stats.netProfitPct)).toBe(true);
        expect(bt.stats.trades).toBeGreaterThanOrEqual(0);
        expect(bt.stats.winRate).toBeGreaterThanOrEqual(0);
        expect(bt.stats.winRate).toBeLessThanOrEqual(100);
      }
      // every script should finish fast on 420 bars
      expect(r.runtimeMs).toBeLessThan(5000);
    });
  }

  it("reruns deterministically (compile-once semantics)", async () => {
    const s = BUILTIN_PINE_SCRIPTS.find((x) => x.name === "AlphaTrend")!;
    const a = await runPine(s.code, bars);
    const b = await runPine(s.code, bars);
    expect(a.plots[0].data).toEqual(b.plots[0].data);
  });
});
