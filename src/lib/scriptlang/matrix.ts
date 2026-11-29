// ─────────────────────────────────────────────────────────────────────────────
// The Matrix — the professional multi-strategy × multi-symbol × multi-timeframe
// backtester. Pick any set of strategies (VolScript templates, TradeIQ pine v6
// ports, saved scripts), any symbols, any timeframes — every combination runs
// on its own real bars through the SAME unified engine the chart uses
// (runUnified: PineWASM for pine, the in-page interpreter for VolScript), is
// split in-sample / out-of-sample and scored with the SAME walk-forward scorer
// as the AI loop and the variant sweep, and reports the full professional
// metric set (net, PF, WR, DD, Sharpe, Sortino, Calmar, CAGR, payoff).
//
// Rows stream out cooperatively (one microtask per run, bars fetched once per
// unique symbol+tf and reused across strategies), the whole sweep is abortable,
// and every dependency is injectable so the engine is unit-testable without
// network or wasm.
// ─────────────────────────────────────────────────────────────────────────────

import { runUnified, engineOf } from './unified';
import { scoreWindows, type LoopCriteria } from './walkforward';
import { proMetrics, type ProMetrics } from './prometrics';
import type { ScriptBar } from './types';

/** one strategy of the matrix */
export interface MatrixScript {
  name: string;
  code: string;
}

export interface MatrixCfg {
  symbols: string[];
  /** timeframe keys — '1m' | '5m' | … | '1d' */
  tfs: string[];
  scripts: MatrixScript[];
  /** bars per dataset (60-1000) */
  limit: number;
  /** in-sample share, 0.5-0.8 (shared with the loop + sweep) */
  trainPct: number;
  criteria: LoopCriteria;
}

/** one cell of the matrix: script × symbol × tf */
export interface MatrixRow {
  script: string;
  symbol: string;
  tf: string;
  engine: 'pine' | 'volscript';
  ok: boolean;
  error?: string;
  bars: number;
  trades: number;
  netPct: number;
  winRate: number;
  profitFactor: number;
  maxDDPct: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  cagrPct: number;
  payoff: number;
  /** walk-forward score 0-100 (in-sample closeness) */
  score: number;
  heldUp: boolean;
  inNetPct: number;
  outNetPct: number;
  inTrades: number;
  outTrades: number;
  pro: ProMetrics | null;
}

/** hard cap — the matrix runs on the UI thread, cooperatively */
export const MAX_MATRIX_RUNS = 240;

export type MatrixRunFn = typeof runUnified;
export type MatrixBarsFn = (symbol: string, tf: string, limit: number) => Promise<ScriptBar[]>;

/** default bar source — the platform's own store-first ladder */
const defaultFetchBars: MatrixBarsFn = async (symbol, tf, limit) => {
  const res = await fetch(`/api/scriptlab/bars?symbol=${encodeURIComponent(symbol)}&tf=${tf}&limit=${limit}`);
  const j = (await res.json()) as { success?: boolean; data?: { bars: ScriptBar[] }; error?: { message?: string } };
  if (!j.success || !j.data) throw new Error(j.error?.message ?? 'bars request failed');
  return j.data.bars;
};

function emptyRow(script: string, symbol: string, tf: string, engine: 'pine' | 'volscript', err?: string): MatrixRow {
  return {
    script,
    symbol,
    tf,
    engine,
    ok: false,
    error: err,
    bars: 0,
    trades: 0,
    netPct: 0,
    winRate: 0,
    profitFactor: 0,
    maxDDPct: 0,
    sharpe: 0,
    sortino: 0,
    calmar: 0,
    cagrPct: 0,
    payoff: 0,
    score: 0,
    heldUp: false,
    inNetPct: 0,
    outNetPct: 0,
    inTrades: 0,
    outTrades: 0,
    pro: null,
  };
}

export interface MatrixOpts {
  cfg: MatrixCfg;
  /** injectable for tests */
  run?: MatrixRunFn;
  fetchBars?: MatrixBarsFn;
  onProgress?: (done: number, total: number, row: MatrixRow) => void;
  signal?: { aborted: boolean };
}

/**
 * Run the whole matrix. Datasets are fetched once per unique symbol+tf and
 * reused for every strategy; each run yields to the event loop so the UI
 * stays live; `signal.aborted` stops early and returns what already landed.
 */
export async function runMatrix(opts: MatrixOpts): Promise<MatrixRow[]> {
  const { cfg, onProgress, signal } = opts;
  const run = opts.run ?? runUnified;
  const fetchBars = opts.fetchBars ?? defaultFetchBars;

  const combos = cfg.scripts.flatMap((s) =>
    cfg.symbols.flatMap((sym) => cfg.tfs.map((tf) => ({ script: s, symbol: sym, tf }))),
  );
  const capped = combos.slice(0, MAX_MATRIX_RUNS);
  const rows: MatrixRow[] = [];

  // bars cache — one fetch per unique dataset, shared across strategies
  const barsCache = new Map<string, ScriptBar[]>();
  const barsOf = async (symbol: string, tf: string): Promise<ScriptBar[]> => {
    const key = `${symbol}:${tf}`;
    let b = barsCache.get(key);
    if (!b) {
      b = await fetchBars(symbol, tf, cfg.limit);
      barsCache.set(key, b);
    }
    return b;
  };

  let done = 0;
  for (const c of capped) {
    if (signal?.aborted) break;
    const engine = engineOf(c.script.code);
    let row: MatrixRow;
    try {
      const bars = await barsOf(c.symbol, c.tf);
      const r = await run(c.script.code, bars, {});
      if (!r.ok) {
        row = emptyRow(c.script.name, c.symbol, c.tf, engine, r.error ? `line ${r.error.line}: ${r.error.message}` : 'compile error');
        row.bars = bars.length;
      } else if (r.kind !== 'strategy' || !r.backtest) {
        row = emptyRow(c.script.name, c.symbol, c.tf, engine, r.kind === 'indicator' ? 'indicator — no backtest' : 'no strategy');
        row.bars = bars.length;
      } else {
        const bt = r.backtest;
        const sc = scoreWindows(bt, cfg.criteria, Math.round(bars.length * Math.max(0.5, Math.min(0.8, cfg.trainPct))));
        const pro = proMetrics(bt, bars);
        const s = bt.stats;
        row = {
          script: c.script.name,
          symbol: c.symbol,
          tf: c.tf,
          engine,
          ok: true,
          bars: bars.length,
          trades: s.trades,
          netPct: s.netProfitPct,
          winRate: s.winRate,
          profitFactor: s.profitFactor,
          maxDDPct: s.maxDrawdownPct,
          sharpe: s.sharpe,
          sortino: pro.sortino,
          calmar: pro.calmar,
          cagrPct: pro.cagrPct,
          payoff: pro.payoffRatio,
          score: sc.score,
          heldUp: sc.heldUp,
          inNetPct: sc.inStats.netProfitPct,
          outNetPct: sc.outStats.netProfitPct,
          inTrades: sc.inStats.trades,
          outTrades: sc.outStats.trades,
          pro,
        };
      }
    } catch (e) {
      row = emptyRow(c.script.name, c.symbol, c.tf, engine, e instanceof Error ? e.message : String(e));
    }
    rows.push(row);
    done++;
    onProgress?.(done, capped.length, row);
    await new Promise((res) => setTimeout(res, 0));
  }
  return rows;
}

/** rank the matrix: held-up first, then walk-forward score, then OOS profit */
export function rankMatrix(rows: MatrixRow[]): MatrixRow[] {
  return [...rows].sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (a.heldUp !== b.heldUp) return a.heldUp ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return b.outNetPct - a.outNetPct;
  });
}

/** the headline summary of a finished matrix — for the report strip */
export function matrixSummary(rows: MatrixRow[]): {
  runs: number;
  ok: number;
  trading: number;
  heldUp: number;
  positive: number;
  best: MatrixRow | null;
} {
  const okRows = rows.filter((r) => r.ok);
  const trading = okRows.filter((r) => r.trades > 0);
  const positive = trading.filter((r) => r.netPct > 0);
  const best = trading.length
    ? trading.reduce((b, r) => (r.outNetPct > b.outNetPct || (r.outNetPct === b.outNetPct && r.score > b.score) ? r : b), trading[0])
    : null;
  return {
    runs: rows.length,
    ok: okRows.length,
    trading: trading.length,
    heldUp: trading.filter((r) => r.heldUp).length,
    positive: positive.length,
    best,
  };
}
