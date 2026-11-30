// ─────────────────────────────────────────────────────────────────────────────
// Sweep core — the PURE parts of the Settings Lab engine: axis math, combo
// generation, ladder suggestions, verdict types and ranking. No engine
// imports, so the browser (the scriptlab store, the Settings Lab panel) can
// use it directly while the heavy sweepVariants runner stays server-side.
// ─────────────────────────────────────────────────────────────────────────────

import type { InputSpec, RunResult, StrategyStats } from '@/lib/scriptlang/types';
import type { CriteriaCheck, WindowStats } from '@/lib/scriptlang/walkforward';

/** one swept input axis */
export interface SweepAxis {
  /** input key (a numeric input of the strategy) */
  key: string;
  from: number;
  to: number;
  step: number;
}

export interface SweepConfig {
  axes: SweepAxis[];
}

/** sweep up to three inputs at a time */
export const MAX_AXES = 3;
/** hard cap on combinations — keeps a sweep under a few seconds server-side */
export const MAX_COMBOS = 240;

export function axisValues(ax: SweepAxis): number[] {
  if (!ax.key || ax.step <= 0) return [];
  const out: number[] = [];
  const n = Math.floor((ax.to - ax.from) / ax.step);
  for (let i = 0; i <= n; i++) out.push(Number((ax.from + i * ax.step).toFixed(6)));
  return out;
}

/** cartesian product of every axis ladder, capped at MAX_COMBOS */
export function combosOf(cfg: SweepConfig): Array<Record<string, number>> {
  let acc: Array<Record<string, number>> = [{}];
  for (const ax of cfg.axes.slice(0, MAX_AXES)) {
    const vals = axisValues(ax);
    if (!vals.length) continue;
    const next: Array<Record<string, number>> = [];
    for (const base of acc) for (const v of vals) next.push({ ...base, [ax.key]: v });
    acc = next;
    if (acc.length > MAX_COMBOS) break;
  }
  return acc.slice(0, MAX_COMBOS);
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

/** numeric inputs of a run — the sweepable surface of a strategy */
export function sweepableInputs(specs: readonly InputSpec[]): SweepableInput[] {
  return specs
    .filter((s) => s.type === 'int' || s.type === 'float')
    .map((s) => ({
      key: s.key,
      title: s.title,
      def: typeof s.def === 'number' ? s.def : Number(s.def) || 0,
      minval: s.minval,
      maxval: s.maxval,
      isInt: s.type === 'int',
    }));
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
 * strategy's own setting, 5-9 rungs, ints stay integers. This is what the
 * Settings Lab pre-fills so "Run sweep" is always one click away.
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

// ── verdicts ──────────────────────────────────────────────────────────────────

export type VariantVerdict = 'heldUp' | 'curveFit' | 'weak' | 'missed' | 'noTrades' | 'error';

/** one swept combination's outcome */
export interface VariantRun {
  /** human label, e.g. "Fast Length=12 · Slow Length=26" */
  id: string;
  /** swept input values */
  inputs: Record<string, number>;
  ok: boolean;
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

export function verdictOf(r: {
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
