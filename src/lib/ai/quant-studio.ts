// ---------------------------------------------------------------------------
// quant-studio — the Quant copilot's COMPUTE PLANE (server-safe, pure-ish).
//
// Everything the AI's tools need to actually DO things on the desk:
//   • clampDataset / clampCriteria / clampTrainPct — the LLM can hallucinate
//     garbage parameters; nothing reaches the engines unclamped
//   • planFromBrief — parse a natural-language brief ("backtest opening range
//     breakout on bitcoin 15m, profit factor at least 1.3, $25,000 capital")
//     into a concrete, honest plan (the video's plan card)
//   • studioBacktest — run ONE strategy (catalog id or bare Pine/VolScript
//     code) on the live dataset: full-window stats + walk-forward verdict
//   • studioSweep — the Settings Lab, headless: suggest axes, sweep, rank
//   • studioMonteCarlo — runMonteCarlo + histograms for the risk panel
//
// HONESTY RULE: every number these functions return was computed by the
// engines — nothing is invented, smoothed or "projected" by the model.
// ---------------------------------------------------------------------------

import { STRATEGIES, strategyById } from '@/lib/pinewasm/catalog';
import { isPineScript } from '@/lib/pinewasm/detect';
import { runPine } from '@/lib/pinewasm/adapter';
import { runScript } from '@/lib/scriptlang';
import type { RunResult, ScriptBar } from '@/lib/scriptlang/types';
import {
  DEFAULT_LOOP_CRITERIA,
  scoreWindows,
  type CriteriaCheck,
  type LoopCriteria,
  type WindowStats,
} from '@/lib/scriptlang/walkforward';
import { runMonteCarlo, histogram, type MonteCarloOpts, type MonteCarloResult } from '@/lib/scriptlang/montecarlo';
import { suggestAxis, sweepableInputs, MAX_AXES, type SweepAxis } from '@/lib/pinewasm/sweep-core';
import { sweepVariants } from '@/lib/pinewasm/sweep';
import type { TfKey } from '@/lib/quant/indicator-service';

export const STUDIO_TFS = ['5m', '15m', '30m', '1h', '4h', '1d'] as const;
export const STUDIO_SYMBOLS = ['BTC', 'ETH', 'SOL'] as const;

// ── clamps (the LLM never gets to send garbage to the engines) ──────────────

export function clampDataset(input: { symbol?: unknown; tf?: unknown; limit?: unknown }): {
  symbol: string;
  tf: TfKey;
  limit: number;
} {
  const rawSymbol = typeof input.symbol === 'string' ? input.symbol.trim().toUpperCase() : '';
  const symbol = (STUDIO_SYMBOLS as readonly string[]).includes(rawSymbol) ? rawSymbol : 'BTC';
  const rawTf = typeof input.tf === 'string' ? input.tf.trim().toLowerCase() : '';
  const tf = ((STUDIO_TFS as readonly string[]).includes(rawTf) ? rawTf : '1h') as TfKey;
  const limit = Math.max(120, Math.min(1000, Math.round(Number(input.limit) || 600)));
  return { symbol, tf, limit };
}

export function clampCriteria(input: Partial<Record<keyof LoopCriteria, unknown>> | undefined | null): LoopCriteria {
  const num = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return d;
    return Math.min(hi, Math.max(lo, n));
  };
  return {
    minProfitFactor: num(input?.minProfitFactor, 0.5, 10, DEFAULT_LOOP_CRITERIA.minProfitFactor),
    minWinRatePct: num(input?.minWinRatePct, 5, 95, DEFAULT_LOOP_CRITERIA.minWinRatePct),
    maxDrawdownPct: num(input?.maxDrawdownPct, 1, 80, DEFAULT_LOOP_CRITERIA.maxDrawdownPct),
    minTrades: Math.round(num(input?.minTrades, 3, 500, DEFAULT_LOOP_CRITERIA.minTrades)),
  };
}

export function clampTrainPct(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0.6;
  return Math.min(0.8, Math.max(0.5, n));
}

// ── the plan (NL brief → concrete, honest plan card) ───────────────────────

export interface QuantPlan {
  symbol: string;
  tf: TfKey;
  limit: number;
  criteria: LoopCriteria;
  capital: number;
  equityPct: number;
  maxEntries: number;
  trainPct: number;
  attempts: number;
  goal: string;
  /** catalog strategy id when the brief named one, else 'custom' */
  strategy: string;
  strategyName: string;
}

const TF_WORDS: Array<[RegExp, string]> = [
  [/\b(?:5[\s-]*min(?:ute)?s?|5m)\b/i, '5m'],
  [/\b(?:15[\s-]*min(?:ute)?s?|15m)\b/i, '15m'],
  [/\b(?:30[\s-]*min(?:ute)?s?|30m)\b/i, '30m'],
  [/\b(?:1[\s-]*hour?|1h|hourly)\b/i, '1h'],
  [/\b(?:4[\s-]*hour?s?|4h)\b/i, '4h'],
  [/\b(?:daily|1d)\b/i, '1d'],
];

function tfFromBrief(text: string): TfKey {
  for (const [re, tf] of TF_WORDS) if (re.test(text)) return tf as TfKey;
  return '1h';
}

function symbolFromBrief(text: string): string {
  const t = text.toLowerCase();
  if (/\bbitcoin\b|\bbtc\b/.test(t)) return 'BTC';
  if (/\bethereum\b|\beth\b/.test(t)) return 'ETH';
  if (/\bsolana\b|\bsol\b/.test(t)) return 'SOL';
  return 'BTC';
}

/** first number attached to a criterion word, e.g. "profit factor at least 1.3" */
function criterionNumber(text: string, keys: RegExp, lo: number, hi: number, dflt: number): number {
  const m = keys.exec(text);
  if (!m) return dflt;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

const PF_RE = /profit\s*factor[^0-9]{0,24}(\d+(?:\.\d+)?)/i;
const WR_RE = /win\s*rate[^0-9]{0,24}(\d+(?:\.\d+)?)/i;
const DD_RE = /(?:drawdown|dd)[^0-9]{0,24}(\d+(?:\.\d+)?)/i;
const TRADES_RE = /(?:at\s*least|≥|>=|minimum(?:\s+of)?|min)?\s*(\d+)\s*(?:trades|closed trades|round trips)/i;

/** "$25,000 capital" / "capital of $25k" / "25,000 USD" */
const CAPITAL_BEFORE = /(?:capital|account|balance|bankroll)\D{0,12}?\$?\s*([\d,.]+)\s*(?:k\b)?\s*(?:usd|dollars?)?/i;
const CAPITAL_AFTER = /\$\s*([\d,.]+)\s*(?:k\b)?\s*(?:usd|dollars?)?\s*(?:capital|account|balance|bankroll)/i;
const CAPITAL_BARE = /\$\s*([\d,.]+)\s*(?:k\b)?\s*(?:usd|dollars?)?/i;

function capitalFromBrief(text: string): number {
  const k = (m: RegExpExecArray | null) => {
    if (!m) return null;
    const raw = m[1].replace(/,/g, '');
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    const kMult = /\bk\b/i.test(m[0]) || /k\b/.test(m[1] ?? '') ? 1000 : 1;
    const v = n * kMult;
    return v >= 100 && v <= 100_000_000 ? v : null;
  };
  const a = k(CAPITAL_BEFORE.exec(text)) ?? k(CAPITAL_AFTER.exec(text));
  if (a != null) return Math.round(a);
  const b = k(CAPITAL_BARE.exec(text));
  if (b != null) return Math.round(b);
  return 10_000;
}

/** "risk 100% of equity" / "50% of equity per trade" */
function equityPctFromBrief(text: string): number {
  const m = /(\d+(?:\.\d+)?)\s*%\s*(?:of\s*)?(?:equity|account|capital)/i.exec(text) ?? /risk\s+(\d+(?:\.\d+)?)\s*%/i.exec(text);
  if (!m) return 100;
  return Math.min(100, Math.max(1, Number(m[1])));
}

function maxEntriesFromBrief(text: string): number {
  const m = /(?:max(?:imum)?|up\s*to)\s*(\d+)\s*(?:concurrent\s*)?entr(?:y|ies)/i.exec(text);
  if (!m) return 1;
  return Math.min(10, Math.max(1, Math.round(Number(m[1]))));
}

function attemptsFromBrief(text: string): number {
  const m = /(?:up\s*to|at\s*most|max(?:imum)?)\s*(\d+)\s*(?:attempts|tries|variants|iterations)/i.exec(text);
  if (!m) return 8;
  return Math.min(24, Math.max(2, Math.round(Number(m[1]))));
}

function strategyFromBrief(text: string): { id: string; name: string } {
  const t = text.toLowerCase();
  // direct id/name hit against the catalog
  for (const s of STRATEGIES) {
    if (t.includes(s.id.toLowerCase()) || t.includes(s.name.toLowerCase())) return { id: s.id, name: s.name };
  }
  // family words → a sensible catalog flagship
  if (/\bopen(?:ing)? range breakout\b|\borb\b/.test(t)) {
    const orb = strategyById('opening-range-breakout');
    if (orb) return { id: orb.id, name: orb.name };
  }
  if (/\bbreakout\b/.test(t)) {
    const bo = STRATEGIES.find((s) => s.category === 'volatility-breakout');
    if (bo) return { id: bo.id, name: bo.name };
  }
  if (/\bmean[\s-]*reversion\b/.test(t)) {
    const mr = STRATEGIES.find((s) => s.category === 'mean-reversion');
    if (mr) return { id: mr.id, name: mr.name };
  }
  if (/\btrend\b/.test(t)) {
    const tr = STRATEGIES.find((s) => s.category === 'trend-following');
    if (tr) return { id: tr.id, name: tr.name };
  }
  return { id: 'custom', name: 'Custom strategy' };
}

/**
 * Parse a natural-language brief into a concrete plan. Deliberately REGEX
 * based (deterministic, instant, testable) — the LLM handles conversation,
 * this file guarantees the plan's numbers are sane.
 */
export function planFromBrief(brief: string, dataset?: { symbol?: string; tf?: string; limit?: number }): QuantPlan {
  const text = brief ?? '';
  const criteria = clampCriteria({
    minProfitFactor: criterionNumber(text, PF_RE, 0.5, 10, DEFAULT_LOOP_CRITERIA.minProfitFactor),
    minWinRatePct: criterionNumber(text, WR_RE, 5, 95, DEFAULT_LOOP_CRITERIA.minWinRatePct),
    maxDrawdownPct: criterionNumber(text, DD_RE, 1, 80, DEFAULT_LOOP_CRITERIA.maxDrawdownPct),
    minTrades: criterionNumber(text, TRADES_RE, 3, 500, DEFAULT_LOOP_CRITERIA.minTrades),
  });
  const strat = strategyFromBrief(text);
  const ds = clampDataset({
    symbol: dataset?.symbol ?? symbolFromBrief(text),
    tf: dataset?.tf ?? tfFromBrief(text),
    limit: dataset?.limit ?? 600,
  });
  return {
    symbol: ds.symbol,
    tf: ds.tf,
    limit: ds.limit,
    criteria,
    capital: capitalFromBrief(text),
    equityPct: equityPctFromBrief(text),
    maxEntries: maxEntriesFromBrief(text),
    trainPct: /\b(\d{1,2})\s*%\s*(?:in[\s-]*sample|training)/i.test(text)
      ? clampTrainPct(Number(RegExp.$1) / 100)
      : 0.6,
    attempts: attemptsFromBrief(text),
    goal: text.trim().slice(0, 300) || 'beat the criteria honestly',
    strategy: strat.id,
    strategyName: strat.name,
  };
}

// ── one strategy, one dataset, full truth ──────────────────────────────────

export interface StudioBacktestResult {
  ok: boolean;
  error?: string;
  engine: 'pine' | 'volscript';
  title: string;
  bars: number;
  /** full-window stats */
  stats?: {
    netProfit: number;
    netProfitPct: number;
    trades: number;
    winRate: number;
    profitFactor: number;
    maxDrawdownPct: number;
    initialCapital: number;
  };
  /** walk-forward split (in-sample tuned / out-of-sample held back) */
  walkForward?: {
    trainPct: number;
    score: number;
    heldUp: boolean;
    checks: CriteriaCheck[];
    inStats: WindowStats;
    outStats: WindowStats;
  };
  /** lean trade list for Monte Carlo */
  trades: Array<{ side: 'long' | 'short'; entryIdx: number; exitIdx: number; pnl: number; pnlPct: number }>;
}

/** Route code to the right engine: Pine v3-v6 → PineWASM, else VolScript. */
export function routeEngine(code: string): 'pine' | 'volscript' {
  return isPineScript(code) ? 'pine' : 'volscript';
}

export async function runStrategy(
  code: string,
  bars: readonly ScriptBar[],
  inputs?: Record<string, number | boolean | string>,
): Promise<RunResult> {
  if (isPineScript(code)) return runPine(code, bars, { inputs });
  return runScript(code, bars as ScriptBar[], inputs ?? {});
}

/** Backtest a strategy (catalog id or bare code) on a bar ladder. */
export async function studioBacktest(
  what: string,
  bars: readonly ScriptBar[],
  opts: {
    inputs?: Record<string, number | boolean | string>;
    criteria?: LoopCriteria;
    trainPct?: number;
  } = {},
): Promise<StudioBacktestResult> {
  const strat = strategyById(what);
  const code = strat ? strat.code : what;
  const engine = routeEngine(code);
  const criteria = clampCriteria(opts.criteria as never);
  const trainPct = clampTrainPct(opts.trainPct ?? 0.6);
  const r = await runStrategy(code, bars, opts.inputs);
  if (!r.ok) {
    return {
      ok: false,
      engine,
      title: strat?.name ?? r.title,
      bars: bars.length,
      error: r.error ? `line ${r.error.line}: ${r.error.message}` : 'compile failed',
      trades: [],
    };
  }
  const lean: StudioBacktestResult['trades'] = (r.backtest?.trades ?? []).map((t) => ({
    side: t.side,
    entryIdx: t.entryIdx,
    exitIdx: t.exitIdx,
    pnl: t.pnl,
    pnlPct: t.pnlPct,
  }));
  if (!r.backtest) {
    return { ok: true, engine, title: r.title, bars: bars.length, trades: [] };
  }
  const splitIdx = Math.floor(bars.length * trainPct);
  const wf = scoreWindows(r.backtest, criteria, splitIdx);
  const s = r.backtest.stats;
  return {
    ok: true,
    engine,
    title: strat?.name ?? r.title,
    bars: bars.length,
    stats: {
      netProfit: s.netProfit,
      netProfitPct: s.netProfitPct,
      trades: s.trades,
      winRate: s.winRate,
      profitFactor: s.profitFactor,
      maxDrawdownPct: s.maxDrawdownPct,
      initialCapital: s.initialCapital,
    },
    walkForward: {
      trainPct,
      score: wf.score,
      heldUp: wf.heldUp,
      checks: wf.checks,
      inStats: wf.inStats,
      outStats: wf.outStats,
    },
    trades: lean,
  };
}

// ── the Settings Lab, headless ─────────────────────────────────────────────

export interface StudioSweepResult {
  ok: boolean;
  error?: string;
  axes: SweepAxis[];
  baseline: { id: string; score: number; heldUp: boolean } | null;
  variants: Array<{
    id: string;
    score: number;
    heldUp: boolean;
    verdict: string;
    inputs: Record<string, number>;
    inStats: Pick<WindowStats, 'netProfitPct' | 'trades' | 'winRate' | 'profitFactor' | 'maxDrawdownPct'> | null;
    outStats: Pick<WindowStats, 'netProfitPct' | 'trades' | 'winRate' | 'profitFactor' | 'maxDrawdownPct'> | null;
  }>;
  note?: string;
}

export async function studioSweep(
  code: string,
  bars: readonly ScriptBar[],
  opts: {
    baseInputs?: Record<string, number | boolean | string>;
    maxAxes?: number;
    trainPct?: number;
    criteria?: LoopCriteria;
  } = {},
): Promise<StudioSweepResult> {
  const engine = routeEngine(code);
  if (engine !== 'pine') {
    return { ok: false, error: 'settings sweeps run on Pine strategies (the catalog or //@version=4-6 code)', axes: [], baseline: null, variants: [] };
  }
  // suggest axes from the strategy's own inputs
  const probe = await runPine(code, bars.slice(0, Math.min(60, bars.length)));
  const nAxes = Math.min(MAX_AXES, Math.max(1, Math.round(opts.maxAxes ?? 2)));
  const axes = sweepableInputs(probe.ok ? probe.inputs : []).slice(0, nAxes).map(suggestAxis);
  if (axes.length === 0) {
    return { ok: false, error: 'this strategy has no sweepable numeric inputs', axes: [], baseline: null, variants: [] };
  }
  const trainPct = clampTrainPct(opts.trainPct ?? 0.7);
  const criteria = clampCriteria(opts.criteria as never);
  const runs = await sweepVariants({
    code,
    bars: bars as ScriptBar[],
    cfg: { axes },
    baseInputs: opts.baseInputs,
    trainPct,
    criteria,
  });
  // the baseline = the user's current settings, scored with the SAME ruler
  // (scoreWindows on the same split) so best-vs-baseline is apples-to-apples
  let baseline: StudioSweepResult['baseline'] = null;
  try {
    const base = await runPine(code, bars, { inputs: opts.baseInputs });
    if (base.ok && base.backtest) {
      const splitIdx = Math.round(bars.length * trainPct);
      const sc = scoreWindows(base.backtest, criteria, splitIdx);
      baseline = { id: 'baseline (your settings)', score: sc.score, heldUp: sc.heldUp };
    }
  } catch {
    /* baseline stays null — sweep variants are still comparable among themselves */
  }
  const lean = (st: WindowStats | null) =>
    st ? { netProfitPct: st.netProfitPct, trades: st.trades, winRate: st.winRate, profitFactor: st.profitFactor, maxDrawdownPct: st.maxDrawdownPct } : null;
  return {
    ok: true,
    axes,
    baseline,
    variants: runs
      .filter((v) => v.ok)
      .slice(0, 40)
      .map((v) => ({
        id: v.id,
        score: v.score,
        heldUp: v.heldUp,
        verdict: v.verdict,
        inputs: (v.inputs ?? {}) as Record<string, number>,
        inStats: lean(v.inStats),
        outStats: lean(v.outStats),
      })),
  };
}

// ── Monte Carlo (the risk panel's engine) ─────────────────────────────────

export interface StudioMonteCarloResult {
  ok: boolean;
  error?: string;
  result: MonteCarloResult | null;
  profitHistogram: { lo: number; hi: number; counts: number[] } | null;
  drawdownHistogram: { lo: number; hi: number; counts: number[] } | null;
}

export function studioMonteCarlo(
  trades: Array<{ side: 'long' | 'short'; entryIdx: number; exitIdx: number; pnl: number; pnlPct: number }>,
  opts: Partial<Pick<MonteCarloOpts, 'initialCapital' | 'runs' | 'method' | 'seed' | 'ruinDdPct'>> = {},
): StudioMonteCarloResult {
  if (!trades || trades.length < 5) {
    return { ok: false, error: `need at least 5 closed trades for Monte Carlo (got ${trades?.length ?? 0})`, result: null, profitHistogram: null, drawdownHistogram: null };
  }
  const initialCapital = Math.max(100, Math.round(Number(opts.initialCapital) || 10_000));
  const runs = Math.min(5000, Math.max(200, Math.round(Number(opts.runs) || 1000)));
  const mc = runMonteCarlo(
    trades.map((t, i) => ({ ...t, id: `mc-${i}`, entryPrice: 0, exitPrice: 0, reason: 'signal' as const, bars: Math.max(1, t.exitIdx - t.entryIdx) })),
    {
      initialCapital,
      runs,
      method: opts.method === 'shuffle' ? 'shuffle' : 'resample',
      seed: Number.isFinite(Number(opts.seed)) ? Number(opts.seed) : 7,
      ruinDdPct: Math.min(90, Math.max(5, Number(opts.ruinDdPct) || 30)),
    },
  );
  return {
    ok: true,
    result: mc,
    profitHistogram: histogram(mc.finals, 24),
    drawdownHistogram: histogram(mc.maxDds, 24),
  };
}
