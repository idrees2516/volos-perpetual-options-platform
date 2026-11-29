// ─────────────────────────────────────────────────────────────────────────────
// Variant sweep — the deterministic optimization engine behind the Variants
// tab. The user picks one or two numeric inputs of the applied strategy and a
// value ladder for each; EVERY combination is backtested on the studio's live
// bars, split in-sample / out-of-sample exactly like the AI Backtest Loop,
// and scored with the same walk-forward scorer (0-100 in-sample closeness,
// held-up / curve-fit / weak verdicts). The best variant applies back to the
// chart + editor in one click.
//
// Pure async generator over runUnified — works for VolScript AND real Pine
// v6 strategies (the TradeIQ catalog) with no distinction.
// ─────────────────────────────────────────────────────────────────────────────

import { runUnified } from './unified';
import { engineOf } from './unified';
import type { RunResult, ScriptBar, StrategyStats } from './types';
import type { LoopCriteria, CriteriaCheck, WindowStats } from './walkforward';
import { scoreWindows } from './walkforward';

/** one swept input axis */
export interface SweepAxis {
  /** input key (must be numeric in the strategy's input specs) */
  key: string;
  from: number;
  to: number;
  step: number;
}

export interface SweepConfig {
  a: SweepAxis;
  /** second axis — disabled when key is '' */
  b: SweepAxis;
}

export const DEFAULT_SWEEP: SweepConfig = {
  a: { key: '', from: 10, to: 50, step: 5 },
  b: { key: '', from: 0, to: 0, step: 0 },
};

/** hard cap on combinations — the sweep runs on the UI thread, cooperatively */
export const MAX_COMBOS = 120;

export function axisValues(ax: SweepAxis): number[] {
  if (!ax.key || ax.step <= 0) return [];
  const out: number[] = [];
  const n = Math.floor((ax.to - ax.from) / ax.step);
  for (let i = 0; i <= n; i++) out.push(Number((ax.from + i * ax.step).toFixed(6)));
  return out;
}

export function combosOf(cfg: SweepConfig): Array<Record<string, number>> {
  const av = axisValues(cfg.a);
  const bv = axisValues(cfg.b);
  if (!av.length) return [];
  const out: Array<Record<string, number>> = [];
  if (!bv.length) {
    for (const v of av) out.push({ [cfg.a.key]: v });
    return out;
  }
  for (const v of av) for (const w of bv) out.push({ [cfg.a.key]: v, [cfg.b.key]: w });
  return out;
}

// ── smart ladders ─────────────────────────────────────────────────────────────

/** a numeric input the sweep can chew on */
export interface SweepableInput {
  key: string;
  title: string;
  def: number;
  minval?: number;
  maxval?: number;
  isInt: boolean;
}

/** round to 1-2 significant digits — human ladders (2, 5, 10, 25…) not 7.333 */
function nice(v: number, isInt: boolean): number {
  if (!Number.isFinite(v) || v <= 0) return isInt ? 1 : 0.5;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const norm = v / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const out = niceNorm * mag;
  return isInt ? Math.max(1, Math.round(out)) : Number(out.toFixed(4));
}

/**
 * A sensible value ladder around the input's DEFAULT — half to double the
 * video's own setting, 5-9 rungs, ints stay integers. This is what the
 * variants tab pre-fills so "run sweep" is always one click away.
 */
export function suggestAxis(inp: SweepableInput): SweepAxis {
  const def = Number.isFinite(inp.def) && inp.def > 0 ? inp.def : 10;
  const lo = Math.max(inp.minval ?? (inp.isInt ? 2 : 0.5), def * 0.5);
  const hiRaw = def * 2;
  const hi = Math.min(inp.maxval ?? hiRaw, hiRaw);
  const step = nice((hi - lo) / 6, inp.isInt);
  let from = inp.isInt ? Math.max(1, Math.round(lo)) : Number(lo.toFixed(4));
  let to = inp.isInt ? Math.round(hi) : Number(hi.toFixed(4));
  if (to <= from) to = from + step * 4;
  return { key: inp.key, from, to, step };
}

/**
 * Keep the sweep axes pointing at inputs that EXIST on the applied strategy:
 * when a new strategy lands, an axis referencing a gone input is replaced by
 * a suggested ladder for the first numeric input (axis B is cleared instead).
 * Returns null when nothing changes — pure, no store access.
 */
export function alignVariantCfg(cfg: SweepConfig, inputs: SweepableInput[]): SweepConfig | null {
  const has = (k: string) => inputs.some((i) => i.key === k);
  const aOk = cfg.a.key && has(cfg.a.key);
  const bOk = cfg.b.key && has(cfg.b.key);
  if (aOk && bOk) return null;
  const first = inputs[0];
  return {
    a: aOk ? cfg.a : first ? suggestAxis(first) : { key: '', from: 10, to: 50, step: 5 },
    b: bOk ? cfg.b : { key: '', from: 0, to: 0, step: 0 },
  };
}

export type VariantVerdict = 'heldUp' | 'curveFit' | 'weak' | 'missed' | 'noTrades' | 'error';

/** one swept combination's outcome */
export interface VariantRun {
  id: string;
  /** swept input values, e.g. { fast: 12, atr: 2 } */
  inputs: Record<string, number>;
  ok: boolean;
  engine: 'pine' | 'volscript';
  /** 0-100 walk-forward score (in-sample closeness) */
  score: number;
  checks: CriteriaCheck[];
  inStats: WindowStats | null;
  outStats: WindowStats | null;
  heldUp: boolean;
  overfit: boolean;
  weak: boolean;
  /** full-window stats for the headline numbers */
  full: Pick<StrategyStats, 'netProfitPct' | 'trades' | 'winRate' | 'profitFactor' | 'maxDrawdownPct'> | null;
  verdict: VariantVerdict;
  error?: string;
}

export interface SweepOpts {
  code: string;
  bars: ScriptBar[];
  baseInputs: Record<string, number | boolean | string>;
  cfg: SweepConfig;
  criteria: LoopCriteria;
  /** in-sample share, 0.5-0.8 (same field the AI loop uses) */
  trainPct: number;
  onProgress?: (done: number, total: number) => void;
  signal?: { aborted: boolean };
}

function verdictOf(r: {
  ok: boolean;
  kind?: string;
  backtest?: RunResult['backtest'];
  heldUp: boolean;
  metInSample: boolean;
  weak: boolean;
}): VariantVerdict {
  if (!r.ok) return 'error';
  if (r.kind !== 'strategy' || !r.backtest) return 'noTrades';
  if (r.heldUp) return 'heldUp';
  if (r.metInSample) return 'curveFit';
  if (r.weak) return 'weak';
  return 'missed';
}

/**
 * Run the full sweep. Combinations are yielded cooperatively (one microtask
 * per combo) so the UI thread stays responsive; `signal.aborted` stops early
 * and returns what already landed.
 */
export async function sweepVariants(opts: SweepOpts): Promise<VariantRun[]> {
  const { code, bars, baseInputs, cfg, criteria, trainPct, onProgress, signal } = opts;
  const combos = combosOf(cfg).slice(0, MAX_COMBOS);
  const splitIdx = Math.round(bars.length * Math.max(0.5, Math.min(0.8, trainPct)));
  const engine = engineOf(code);
  const runs: VariantRun[] = [];
  let done = 0;
  for (const combo of combos) {
    if (signal?.aborted) break;
    const inputs = { ...baseInputs, ...combo };
    let rec: VariantRun;
    try {
      const r = await runUnified(code, bars, { inputs });
      if (!r.ok || r.kind !== 'strategy' || !r.backtest) {
        rec = {
          id: Object.entries(combo).map(([k, v]) => `${k}=${v}`).join(' · '),
          inputs: combo,
          ok: false,
          engine,
          score: 0,
          checks: [],
          inStats: null,
          outStats: null,
          heldUp: false,
          overfit: false,
          weak: false,
          full: null,
          verdict: verdictOf(r as never),
          error: r.ok ? undefined : r.error?.message,
        };
      } else {
        const sc = scoreWindows(r.backtest, criteria, splitIdx);
        const s = r.backtest.stats;
        rec = {
          id: Object.entries(combo).map(([k, v]) => `${k}=${v}`).join(' · '),
          inputs: combo,
          ok: true,
          engine,
          score: sc.score,
          checks: sc.checks,
          inStats: sc.inStats,
          outStats: sc.outStats,
          heldUp: sc.heldUp,
          overfit: sc.overfit,
          weak: sc.weak,
          full: {
            netProfitPct: s.netProfitPct,
            trades: s.trades,
            winRate: s.winRate,
            profitFactor: s.profitFactor,
            maxDrawdownPct: s.maxDrawdownPct,
          },
          verdict: verdictOf({ ok: true, kind: r.kind, backtest: r.backtest, ...sc }),
        };
      }
    } catch (e) {
      rec = {
        id: Object.entries(combo).map(([k, v]) => `${k}=${v}`).join(' · '),
        inputs: combo,
        ok: false,
        engine,
        score: 0,
        checks: [],
        inStats: null,
        outStats: null,
        heldUp: false,
        overfit: false,
        weak: false,
        full: null,
        verdict: 'error',
        error: e instanceof Error ? e.message : String(e),
      };
    }
    runs.push(rec);
    done++;
    onProgress?.(done, combos.length);
    // yield to the event loop between combos
    await new Promise((res) => setTimeout(res, 0));
  }
  return runs;
}

/** rank: held-up first, then score, then out-of-sample profit */
export function rankVariants(runs: VariantRun[]): VariantRun[] {
  return [...runs].sort((x, y) => {
    const hx = x.ok && x.heldUp ? 1 : 0;
    const hy = y.ok && y.heldUp ? 1 : 0;
    if (hx !== hy) return hy - hx;
    if (hy && hx) return (y.outStats?.netProfitPct ?? 0) - (x.outStats?.netProfitPct ?? 0);
    return y.score - x.score;
  });
}
