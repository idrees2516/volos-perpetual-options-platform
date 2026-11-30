// POST /api/pinewasm/sweep — the Settings Lab backend: ONE strategy, up to
// three of its numeric inputs, a value ladder each. Every combination is
// backtested on the same real venue bars, split in/out-of-sample and scored
// with the walk-forward scorer (the same judge the AI Backtest Loop uses).
// The response is ranked (held-up first) and lean (no equity arrays), and
// includes the DEFAULT-settings baseline so the UI can show default-vs-best.
import { guard, qOk, qErr } from '@/lib/quant/http';
import { loadBars, TF_KEYS, TF_SECONDS, type TfKey } from '@/lib/quant/indicator-service';
import {
  runPine,
  strategyById,
  sweepVariants,
  rankVariants,
  MAX_AXES,
  MAX_COMBOS,
} from '@/lib/pinewasm';
import type { VariantRun } from '@/lib/pinewasm';
import type { ScriptBar } from '@/lib/scriptlang/types';
import type { LoopCriteria } from '@/lib/scriptlang/walkforward';
import { DEFAULT_LOOP_CRITERIA, scoreWindows } from '@/lib/scriptlang/walkforward';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

interface AxisBody {
  key?: string;
  from?: number;
  to?: number;
  step?: number;
}

interface SweepBody {
  strategyId?: string;
  code?: string;
  baseInputs?: Record<string, number | string | boolean>;
  axes?: AxisBody[];
  criteria?: Partial<LoopCriteria>;
  trainPct?: number;
  symbol?: string;
  tf?: string;
  limit?: number;
  /** the studio's own bars (chart-exact) — loaded server-side when omitted */
  bars?: ScriptBar[];
}

/** sanitize a client bar ladder: numeric OHLCV rows, 60..2000 bars */
function sanitizeBars(raw: unknown): ScriptBar[] | null {
  if (!Array.isArray(raw) || raw.length < 60 || raw.length > 2000) return null;
  const out: ScriptBar[] = [];
  for (const b of raw) {
    if (typeof b !== 'object' || b === null) return null;
    const r = b as Record<string, unknown>;
    const ts = Number(r.ts);
    const o = Number(r.o), h = Number(r.h), l = Number(r.l), c = Number(r.c), v = Number(r.v ?? 0);
    if (![ts, o, h, l, c].every(Number.isFinite)) return null;
    out.push({ ts, o, h, l, c, v: Number.isFinite(v) ? v : 0, tb: Number(r.tb ?? 0) || 0 });
  }
  return out;
}

/** drop equity arrays — they would be megabytes across 240 combos */
function leanRun(r: VariantRun) {
  const lean = (w: VariantRun['inStats']) =>
    w
      ? {
          netProfitPct: w.netProfitPct,
          trades: w.trades,
          winRate: w.winRate,
          profitFactor: w.profitFactor,
          maxDrawdownPct: w.maxDrawdownPct,
        }
      : null;
  return {
    id: r.id,
    inputs: r.inputs,
    ok: r.ok,
    score: r.score,
    checks: r.checks,
    inStats: lean(r.inStats),
    outStats: lean(r.outStats),
    heldUp: r.heldUp,
    overfit: r.overfit,
    weak: r.weak,
    full: r.full,
    verdict: r.verdict,
    ...(r.error != null ? { error: r.error } : {}),
  };
}

export async function POST(req: Request) {
  return guard(async () => {
    const body = (await req.json().catch(() => ({}))) as SweepBody;

    let code: string | null = null;
    let strategyName = 'Custom Pine';
    if (body.strategyId) {
      const s = strategyById(body.strategyId);
      if (!s) return qErr(`unknown strategyId '${body.strategyId}'`, 400);
      code = s.code;
      strategyName = s.name;
    } else if (typeof body.code === 'string' && body.code.trim().length > 0) {
      if (body.code.length > 128_000) return qErr('code too large (max 128KB)', 400);
      code = body.code;
    }
    if (!code) return qErr('provide strategyId or code', 400);

    const axesIn = Array.isArray(body.axes) ? body.axes : [];
    if (!axesIn.length) return qErr('provide at least one sweep axis {key, from, to, step}', 400);
    if (axesIn.length > MAX_AXES) return qErr(`at most ${MAX_AXES} axes per sweep`, 400);
    const axes = axesIn.map((a) => ({
      key: String(a.key ?? ''),
      from: Number(a.from ?? 0),
      to: Number(a.to ?? 0),
      step: Number(a.step ?? 0),
    }));
    if (axes.some((a) => !a.key || !(a.step > 0))) return qErr('every axis needs key and step > 0', 400);

    const clientBars = body.bars ? sanitizeBars(body.bars) : null;
    if (body.bars && !clientBars) return qErr('bars must be 60..2000 OHLCV rows {ts,o,h,l,c,v}', 400);

    const symbol = (body.symbol ?? 'BTC').toUpperCase();
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) return qErr(`bad symbol '${symbol}'`, 400);
    const tf = body.tf ?? '1h';
    if (!TF_KEYS.includes(tf as TfKey)) return qErr(`unknown tf '${tf}' — use ${TF_KEYS.join('|')}`, 400);
    const limitRaw = Number(body.limit ?? 1000);
    const limit = Number.isFinite(limitRaw) ? Math.max(60, Math.min(1000, Math.round(limitRaw))) : 1000;

    const criteria: LoopCriteria = { ...DEFAULT_LOOP_CRITERIA, ...(body.criteria ?? {}) };
    const trainPct = Number.isFinite(body.trainPct)
      ? Math.max(0.5, Math.min(0.8, Number(body.trainPct)))
      : 0.7;

    let bars: ScriptBar[];
    let source: string;
    if (clientBars) {
      bars = clientBars;
      source = 'studio-bars';
    } else {
      ({ bars, source } = await loadBars(symbol, tf as TfKey, limit));
    }

    // baseline: the strategy's OWN default settings, scored the same way
    let baseline: ReturnType<typeof leanRun> | null = null;
    try {
      const base = await runPine(code, bars, {});
      if (base.ok && base.kind === 'strategy' && base.backtest) {
        const splitIdx = Math.round(bars.length * trainPct);
        const sc = scoreWindows(base.backtest, criteria, splitIdx);
        baseline = leanRun({
          id: 'default',
          inputs: {},
          ok: true,
          score: sc.score,
          checks: sc.checks,
          inStats: sc.inStats,
          outStats: sc.outStats,
          heldUp: sc.heldUp,
          overfit: sc.overfit,
          weak: sc.weak,
          full: {
            netProfitPct: base.backtest.stats.netProfitPct,
            trades: base.backtest.stats.trades,
            winRate: base.backtest.stats.winRate,
            profitFactor: base.backtest.stats.profitFactor,
            maxDrawdownPct: base.backtest.stats.maxDrawdownPct,
          },
          verdict: sc.heldUp ? 'heldUp' : sc.metInSample ? 'curveFit' : sc.weak ? 'weak' : 'missed',
        });
      }
    } catch {
      baseline = null; // baseline is a bonus, never a failure
    }

    const runs = await sweepVariants({
      code,
      bars,
      baseInputs: body.baseInputs,
      cfg: { axes },
      criteria,
      trainPct,
    });
    const ranked = rankVariants(runs).map(leanRun);

    return qOk(
      {
        strategy: body.strategyId ?? 'custom',
        strategyName,
        symbol,
        tf,
        tfSec: TF_SECONDS[tf as TfKey],
        source,
        bars: bars.length,
        trainPct,
        total: ranked.length,
        capped: ranked.length >= MAX_COMBOS,
        criteria,
        baseline,
        runs: ranked,
      },
      { sources: [source === 'live' ? 'binance-fapi' : 'sqlite-kline-mirror'] },
    );
  });
}
