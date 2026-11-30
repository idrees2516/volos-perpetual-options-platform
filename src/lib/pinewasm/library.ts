/**
 * Pine Script library — curated from the TradeIQ YouTube channel
 * (https://www.youtube.com/@TradeIQ) last-month video catalog.
 *
 * Every entry is a Pine Script v6 port of an indicator or strategy covered
 * in a specific video, runnable through the PineWASM engine.
 */
import type { ScriptBar } from "@/lib/scriptlang/types";
import { MOMENTUM_SCRIPTS } from "./scripts/momentum";
import { MEAN_REVERSION_SCRIPTS } from "./scripts/meanreversion";
import { VOLATILITY_SCRIPTS } from "./scripts/volatility";
import { VOLUME_SCRIPTS } from "./scripts/volume";
import { SMART_MONEY_SCRIPTS } from "./scripts/smartmoney";
import { SCALPING_SCRIPTS } from "./scripts/scalping";
import { AI_SCRIPTS } from "./scripts/ai";
import { STRATEGY_SCRIPTS } from "./scripts/strategies";
import { MIXED_SCRIPTS } from "./scripts/mixed";
import { WEB_STRATEGY_SCRIPTS, WEB_INDICATOR_SCRIPTS } from "./scripts/web";
import { TRADINGVIEW_BUILTIN_SCRIPTS } from "./scripts/tradingview";
import { HARVEST2_STRATEGY_SCRIPTS, HARVEST2_INDICATOR_SCRIPTS } from "./scripts/harvest2";

export type PineCategory = {
  key: string;
  label: string;
  description: string;
};

export type PineLibraryScript = {
  name: string;
  category: string;
  kind: "indicator" | "strategy";
  description: string;
  code: string;
  /** The timeframe this system was BUILT for (from its video) — opening it
   *  switches the chart + dataset so it backtests on its native bars. */
  preferredTf?: "1m" | "5m" | "15m" | "30m" | "1h" | "4h" | "1d";
  /** Provenance: the TradeIQ video(s) this script came from. */
  source?: {
    videoId: string;
    title: string;
    date: string;
    /** Original TradingView script/author when the video covered a community indicator. */
    original?: string;
  };
  /** Provenance: the public web source this script was imported from. */
  web?: {
    /** repository / page URL ("" for fresh implementations of public-domain concepts) */
    url: string;
    author: string;
    license: string;
    /** file path inside the source repo */
    path?: string;
    /** original //@version before the auto-migration to v6 */
    migratedFrom?: "v4" | "v5";
    /** engine repairs applied on import (exit persistence…) */
    repaired?: boolean;
  };
};

export const PINE_CATEGORIES: PineCategory[] = [
  { key: "tradeiq-momentum", label: "TradeIQ · Momentum & Trend", description: "Trend-following and momentum ports from TradeIQ videos" },
  { key: "tradeiq-mean-reversion", label: "TradeIQ · Mean Reversion", description: "Reversal and exhaustion setups from TradeIQ videos" },
  { key: "tradeiq-volatility", label: "TradeIQ · Volatility & Bands", description: "Volatility bands, ATR stops and squeeze ports" },
  { key: "tradeiq-volume", label: "TradeIQ · Volume", description: "Volume-confirmed signals from TradeIQ videos" },
  { key: "tradeiq-smart-money", label: "TradeIQ · Smart Money & Liquidity", description: "ICT / SMC concepts: sessions, liquidity sweeps, order blocks" },
  { key: "tradeiq-scalping", label: "TradeIQ · Scalping", description: "Fast-timeframe scalping systems tested on the channel" },
  { key: "tradeiq-ai", label: "TradeIQ · AI Indicators", description: "AI-branded indicators reviewed and rebuilt by TradeIQ" },
  { key: "web-strategies", label: "Web · Strategy Ports", description: "Verified Pine ports from public GitHub collections — auto-migrated v4/v5 → v6, exit-repaired, backtested on real bars" },
  { key: "web-indicators", label: "Web · Indicator Ports", description: "Signal indicators & tools from public collections — entry/stop/target lines, divergences, zones" },
  { key: "tradingview-builtins", label: "TradingView Built-Ins · Classic Systems", description: "Engine-safe ports of the classic strategy concepts shipped inside TradingView and its community's standard-formula canon — Stochastic, Williams %R, Awesome Oscillator, Fisher, Ichimoku, Keltner, Parabolic SAR, Aroon, Elder Ray, TSI, Chande Kroll, Choppiness, Hull, McGinley, Coppock" },
  { key: "web-strategies-2", label: "Web Harvest II · Strategy Ports", description: "Second licensed-repo harvest (casoon v6 refresh, JoelPasapera v6, mitchell-917 lab, quant-pine) — auto-migrated, exit-repaired, verified on real bars" },
  { key: "web-indicators-2", label: "Web Harvest II · Indicator Ports", description: "Signal indicators & tools from the second licensed-repo harvest — compile- and plot-verified on real bars" },
  { key: "mixed-advanced", label: "Advanced Mixed · Hybrid Systems", description: "Fresh hybrid systems deliberately mixing 2-4 strategy families — regime switches, squeeze+momentum, VWAP fades, liquidity sweeps, ensemble votes, ORB+ADX, ATR-regime engines, divergence+SAR, session confluence, and the Grand Confluence flagship" },
  { key: "core", label: "Pine Core", description: "Reference Pine v6 scripts exercising the engine" },
];

/** Engine warm-up/probe bars used for compile checks. */
export function pineProbeBars(n = 260): ScriptBar[] {
  const bars: ScriptBar[] = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 18) * 2 + Math.sin(i / 55) * 4;
    const o = 100 + wave;
    const c = o + Math.sin(i / 7) * 0.8;
    bars.push({
      ts: Date.UTC(2026, 0, 1) + i * 3600_000,
      o,
      h: Math.max(o, c) + 0.6,
      l: Math.min(o, c) - 0.6,
      c,
      v: 1000 + Math.abs(Math.sin(i / 5)) * 900,
      tb: 500 + Math.abs(Math.cos(i / 6)) * 400,
    });
    void p;
  }
  return bars;
}

export const defaultPineScript = `//@version=6
indicator("EMA Ribbon", overlay=true)
fast = ta.ema(close, 21)
slow = ta.ema(close, 55)
plot(fast, "EMA 21", color=color.new(color.lime, 0))
plot(slow, "EMA 55", color=color.new(color.orange, 0))
`;

/** The catalog: core reference scripts + every TradeIQ port. */
export const BUILTIN_PINE_SCRIPTS: PineLibraryScript[] = [
  {
    name: "EMA Ribbon",
    category: "core",
    kind: "indicator",
    description: "Reference overlay: 21/55 EMA pair.",
    code: defaultPineScript,
  },
  {
    name: "SMA Crossover Strategy",
    category: "core",
    kind: "strategy",
    description: "Reference strategy: long on 10/30 SMA golden cross, flat on the cross down.",
    code: `//@version=6
strategy("SMA Crossover", overlay=true)
fast = ta.sma(close, 10)
slow = ta.sma(close, 30)
if ta.crossover(fast, slow)
    strategy.entry("long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("long")
plot(fast, "SMA 10")
plot(slow, "SMA 30")
`,
  },
  ...MOMENTUM_SCRIPTS,
  ...MEAN_REVERSION_SCRIPTS,
  ...VOLATILITY_SCRIPTS,
  ...VOLUME_SCRIPTS,
  ...SMART_MONEY_SCRIPTS,
  ...SCALPING_SCRIPTS,
  ...AI_SCRIPTS,
  ...STRATEGY_SCRIPTS,
  ...MIXED_SCRIPTS,
  ...TRADINGVIEW_BUILTIN_SCRIPTS,
  ...HARVEST2_STRATEGY_SCRIPTS,
  ...HARVEST2_INDICATOR_SCRIPTS,
  ...WEB_STRATEGY_SCRIPTS,
  ...WEB_INDICATOR_SCRIPTS,
];

export function pineCategoryCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of BUILTIN_PINE_SCRIPTS) counts[s.category] = (counts[s.category] ?? 0) + 1;
  return counts;
}
