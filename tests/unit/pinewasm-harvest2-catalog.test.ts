/**
 * The Harvest 2.0 catalogs on PineWASM — the 15 TradingView built-in ports
 * and the 10+21 second-repo web ports, compiled, run and backtested on
 * deterministic random-walk bars. Locks in the engine-trap regressions this
 * round found (same-bar round trips, never-closed positions) plus the new
 * WARMUP-TRAP regression: an entry signal firing before the ATR warm-up
 * poisons the entry-captured stop to na forever, the position never closes
 * and every later entry is blocked (found via Fisher/PSAR/McGinley).
 */
import { describe, expect, it } from "vitest";
import { runPine, pineProbeBars, BUILTIN_PINE_SCRIPTS, PINE_CATEGORIES } from "@/lib/pinewasm";

/** deterministic random-walk bars with trends, ranges and volume variety */
function rwBars(n: number, seed = 11): ReturnType<typeof pineProbeBars> {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const bars = pineProbeBars(0);
  bars.length = 0;
  let p = 100;
  let regime = 0;
  for (let i = 0; i < n; i++) {
    if (i % 55 === 0) regime = Math.floor(rnd() * 3) - 1;
    const o = p;
    const c = o + regime * 0.35 + (rnd() - 0.5) * 2.4;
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

const TV = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === "tradingview-builtins");
const H2S = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === "web-strategies-2");
const H2I = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === "web-indicators-2");

describe("TradingView Built-Ins catalog on PineWASM", () => {
  it("ships 15 classic-system ports under tradingview-builtins", () => {
    expect(TV.length).toBe(15);
    expect(TV.every((s) => s.kind === "strategy")).toBe(true);
    const cat = PINE_CATEGORIES.find((c) => c.key === "tradingview-builtins");
    expect(cat?.label).toContain("TradingView Built-Ins");
  });

  it("covers the concept gaps the round targeted", () => {
    const blob = TV.map((s) => `${s.name} ${s.description}`).join(" ").toLowerCase();
    for (const kw of ["stochastic", "williams %r", "awesome", "fisher", "ichimoku", "keltner", "parabolic sar", "aroon", "elder ray", "true strength", "chande kroll", "choppiness", "hull", "mcginley", "coppock"])
      expect(blob).toContain(kw);
  });

  it("carries public-domain provenance on every port", () => {
    for (const s of TV) {
      expect(s.web?.author).toContain("TradingView");
      expect(s.web?.license).toContain("public domain");
      expect(s.web?.url).toContain("tradingview.com");
    }
  });

  it("keeps catalog names unique and v6 declared", () => {
    const names = new Set(BUILTIN_PINE_SCRIPTS.map((s) => s.name));
    expect(names.size).toBe(BUILTIN_PINE_SCRIPTS.length);
    for (const s of TV) expect(s.code).toMatch(/^\/\/@version=6\n/);
  });

  it("gates every entry on the warmed ATR (the warmup trap)", () => {
    for (const s of TV) {
      expect(s.code).toContain("and not na(atr14)");
    }
  });

  for (const script of TV) {
    it(`backtests honestly: ${script.name}`, async () => {
      const r = await runPine(script.code, rwBars(420, 11));
      if (!r.ok) throw new Error(`line ${r.error?.line}: ${r.error?.message}`);
      expect(r.kind).toBe("strategy");
      const bt = r.backtest!;
      expect(bt.equity.length).toBe(420);
      for (const t of bt.trades) {
        expect(t.exitIdx).toBeGreaterThan(t.entryIdx);
        expect(Number.isFinite(t.pnl)).toBe(true);
      }
      // no same-bar round trips, nothing force-closed at the last bar
      expect(bt.trades.every((t) => t.exitIdx > t.entryIdx)).toBe(true);
      expect(bt.trades.some((t) => t.reason === "end")).toBe(false);
    });

    it(`trades on a second deterministic window: ${script.name}`, async () => {
      const r = await runPine(script.code, rwBars(420, 77));
      expect(r.ok).toBe(true);
      expect(r.backtest!.trades.length).toBeGreaterThan(0);
    });
  }
});

describe("Web Harvest II catalogs on PineWASM", () => {
  it("ships 10 strategies + 21 indicators from licensed repos only", () => {
    expect(H2S.length).toBe(10);
    expect(H2I.length).toBe(21);
    const licensed = ["MIT", "MPL-2.0", "Apache-2.0"];
    for (const s of [...H2S, ...H2I]) {
      expect(licensed.some((l) => s.web?.license.includes(l))).toBe(true);
      expect(s.web?.url.startsWith("https://github.com/")).toBe(true);
    }
    for (const s of H2S) expect(s.kind).toBe("strategy");
    for (const s of H2I) expect(s.kind).toBe("indicator");
  });

  it("registers the harvest-2 categories", () => {
    expect(PINE_CATEGORIES.find((c) => c.key === "web-strategies-2")?.label).toContain("Web Harvest II");
    expect(PINE_CATEGORIES.find((c) => c.key === "web-indicators-2")?.label).toContain("Web Harvest II");
  });

  it("descriptions carry the real-bar verification note", () => {
    for (const s of H2S) expect(s.description).toContain("verified on real venue bars");
    for (const s of H2I) expect(s.description).toContain("verified on real venue bars");
  });

  for (const script of H2S) {
    it(`runs + backtests honestly: ${script.name}`, async () => {
      const r = await runPine(script.code, rwBars(420, 11));
      if (!r.ok) throw new Error(`line ${r.error?.line}: ${r.error?.message}`);
      const bt = r.backtest!;
      expect(bt.equity.length).toBe(420);
      expect(bt.trades.every((t) => t.exitIdx > t.entryIdx)).toBe(true);
      expect(bt.trades.some((t) => t.reason === "end")).toBe(false);
    });
  }

  for (const script of H2I) {
    it(`compiles + plots: ${script.name}`, async () => {
      const r = await runPine(script.code, rwBars(420, 11));
      if (!r.ok) throw new Error(`line ${r.error?.line}: ${r.error?.message}`);
      expect(r.kind).toBe("indicator");
      expect((r.plots ?? []).length).toBeGreaterThan(0);
    });
  }
});
