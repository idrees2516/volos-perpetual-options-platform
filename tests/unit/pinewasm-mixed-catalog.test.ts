/**
 * The Advanced Mixed catalog on PineWASM — every hybrid strategy compiled,
 * run and backtested on deterministic random-walk bars, with the engine-trap
 * regressions that the real-data round found once (same-bar round trips,
 * never-closed positions, dead once-at-entry strategy.exit orders).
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

const MIXED = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === "mixed-advanced");

describe("Advanced Mixed catalog on PineWASM", () => {
  it("ships 11 hybrid strategies under the mixed-advanced category", () => {
    expect(MIXED.length).toBe(11);
    expect(MIXED.every((s) => s.kind === "strategy")).toBe(true);
    const cat = PINE_CATEGORIES.find((c) => c.key === "mixed-advanced");
    expect(cat?.label).toContain("Advanced Mixed");
  });

  it("every mixed script documents which families it mixes", () => {
    for (const s of MIXED) {
      expect(s.description).toContain("Mixes:");
      // provenance: fresh VolOS implementations, public-domain concepts
      expect(s.web?.author).toBe("VolOS");
      expect(s.web?.license).toBe("MIT");
    }
  });

  it("keeps catalog names unique and v6 declared", () => {
    const names = new Set(BUILTIN_PINE_SCRIPTS.map((s) => s.name));
    expect(names.size).toBe(BUILTIN_PINE_SCRIPTS.length);
    for (const s of MIXED) expect(s.code).toMatch(/^\/\/@version=6\n/);
  });

  for (const script of MIXED) {
    it(`backtests honestly: ${script.name}`, async () => {
      const r = await runPine(script.code, rwBars(420, 11));
      if (!r.ok) throw new Error(`line ${r.error?.line}: ${r.error?.message}`);
      expect(r.kind).toBe("strategy");
      expect(r.backtest).toBeTruthy();
      const bt = r.backtest!;
      // equity covers every bar
      expect(bt.equity.length).toBe(420);
      const trades = bt.trades;
      // engine-trap regressions: no same-bar round trips, every trade closed
      for (const t of trades) {
        expect(t.exitIdx).toBeGreaterThan(t.entryIdx);
        expect(t.exitPrice).toBeGreaterThan(0);
        expect(Number.isFinite(t.pnl)).toBe(true);
      }
      // every trade reports a sane notional-relative pnl
      for (const t of trades) {
        expect(Number.isFinite(t.pnlPct)).toBe(true);
      }
      // stats internally consistent
      if (trades.length > 0) {
        const wins = trades.filter((t) => t.pnl > 0).length;
        expect(bt.stats.trades).toBe(trades.length);
        expect(Math.abs(bt.stats.winRate - (100 * wins) / trades.length)).toBeLessThan(0.51);
      }
    });
  }

  it("at least some mixed strategies trade on the random walk (420 bars)", async () => {
    let traded = 0;
    for (const s of MIXED) {
      const r = await runPine(s.code, rwBars(420, 11));
      if (r.ok && (r.backtest?.trades.length ?? 0) > 0) traded++;
    }
    expect(traded).toBeGreaterThanOrEqual(4);
  });

  it("compiles on the flat sine probe bars too (no data-shape assumptions)", async () => {
    for (const s of MIXED) {
      const r = await runPine(s.code, pineProbeBars(300));
      expect(r.ok).toBe(true);
    }
  });
});
