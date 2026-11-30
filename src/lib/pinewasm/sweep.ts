// ─────────────────────────────────────────────────────────────────────────────
// Settings sweep — the deterministic engine behind the Settings Lab. Pick ONE
// strategy, pick up to three of its numeric inputs, give each a value ladder:
// EVERY combination is backtested on the same bars, split in-sample /
// out-of-sample exactly like the AI Backtest Loop, and scored with the same
// walk-forward scorer (0-100 in-sample closeness; held-up / curve-fit / weak
// verdicts). Results are ranked so "which settings actually hold up?" is one
// glance. Pure function of (code, bars, axes) — fully deterministic.
//
// The pure helpers (axis math, ladders, verdicts, ranking) live in
// sweep-core.ts so the browser can use them without the engine.
// ─────────────────────────────────────────────────────────────────────────────

import { runPine } from './adapter';
import type { ScriptBar } from '@/lib/scriptlang/types';
import type { LoopCriteria } from '@/lib/scriptlang/walkforward';
import { DEFAULT_LOOP_CRITERIA, scoreWindows } from '@/lib/scriptlang/walkforward';
import { combosOf, verdictOf } from './sweep-core';
import type { SweepAxis, SweepConfig, VariantRun } from './sweep-core';

export * from './sweep-core';

export interface SweepOpts {
  /** Pine Script v6 source (from the catalog or the editor) */
  code: string;
  bars: ScriptBar[];
  /** non-swept input overrides (defaults when omitted) */
  baseInputs?: Record<string, number | string | boolean>;
  cfg: SweepConfig;
  criteria?: LoopCriteria;
  /** in-sample share, 0.5-0.8 (the AI loop's default is 0.7) */
  trainPct?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: { aborted: boolean };
}

function labelOf(combo: Record<string, number>, titles: Map<string, string>): string {
  return Object.entries(combo).map(([k, v]) => `${titles.get(k) ?? k}=${v}`).join(' · ');
}

/**
 * Run the full sweep. Deterministic: same code + bars + axes → same results.
 * The engine is synchronous per combo; a microtask yield between combos keeps
 * server event loops healthy and lets `signal.aborted` stop early.
 */
export async function sweepVariants(opts: SweepOpts): Promise<VariantRun[]> {
  const { code, bars, baseInputs = {}, cfg, criteria = DEFAULT_LOOP_CRITERIA, trainPct = 0.7, onProgress, signal } = opts;
  const combos = combosOf(cfg);
  const splitIdx = Math.round(bars.length * Math.max(0.5, Math.min(0.8, trainPct)));

  // input titles for readable combo labels (compile once)
  const titles = new Map<string, string>();
  try {
    const probe = await runPine(code, bars.slice(0, Math.min(60, bars.length)));
    for (const s of probe.inputs) titles.set(s.key, s.title);
  } catch {
    /* labels fall back to keys */
  }

  const runs: VariantRun[] = [];
  let done = 0;
  for (const combo of combos) {
    if (signal?.aborted) break;
    const inputs = { ...baseInputs, ...combo };
    let rec: VariantRun;
    try {
      const r = await runPine(code, bars, { inputs });
      if (!r.ok || r.kind !== 'strategy' || !r.backtest) {
        rec = {
          id: labelOf(combo, titles),
          inputs: combo,
          ok: false,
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
          id: labelOf(combo, titles),
          inputs: combo,
          ok: true,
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
        id: labelOf(combo, titles),
        inputs: combo,
        ok: false,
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
