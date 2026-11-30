// POST /api/pinewasm/run — compile + run ONE Pine v6 script (catalog strategy
// or editor code) with optional input overrides on real venue bars. Returns
// the platform RunResult: plots for the chart, backtest for the panels — the
// same shape the VolScript runner produces, so the whole studio works with
// Pine unmodified.
import { guard, qOk, qErr } from '@/lib/quant/http';
import { loadBars, TF_KEYS, TF_SECONDS, type TfKey } from '@/lib/quant/indicator-service';
import { runPine, strategyById } from '@/lib/pinewasm';
import type { ScriptBar } from '@/lib/scriptlang/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface RunBody {
  strategyId?: string;
  code?: string;
  inputs?: Record<string, number | string | boolean>;
  symbol?: string;
  tf?: string;
  limit?: number;
  /** the studio's own bars (chart-exact, replay-aware) — loaded server-side when omitted */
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

export async function POST(req: Request) {
  return guard(async () => {
    const body = (await req.json().catch(() => ({}))) as RunBody;

    let code: string | null = null;
    if (body.strategyId) {
      const s = strategyById(body.strategyId);
      if (!s) return qErr(`unknown strategyId '${body.strategyId}'`, 400);
      code = s.code;
    } else if (typeof body.code === 'string' && body.code.trim().length > 0) {
      if (body.code.length > 128_000) return qErr('code too large (max 128KB)', 400);
      code = body.code;
    }
    if (!code) return qErr('provide strategyId or code', 400);

    const clientBars = body.bars ? sanitizeBars(body.bars) : null;
    if (body.bars && !clientBars) return qErr('bars must be 60..2000 OHLCV rows {ts,o,h,l,c,v}', 400);

    const symbol = (body.symbol ?? 'BTC').toUpperCase();
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) return qErr(`bad symbol '${symbol}'`, 400);
    const tf = body.tf ?? '1h';
    if (!TF_KEYS.includes(tf as TfKey)) return qErr(`unknown tf '${tf}' — use ${TF_KEYS.join('|')}`, 400);
    const limitRaw = Number(body.limit ?? 1000);
    const limit = Number.isFinite(limitRaw) ? Math.max(60, Math.min(1000, Math.round(limitRaw))) : 1000;

    let bars: ScriptBar[];
    let source: string;
    if (clientBars) {
      bars = clientBars;
      source = 'studio-bars';
    } else {
      ({ bars, source } = await loadBars(symbol, tf as TfKey, limit));
    }
    const result = await runPine(code, bars, { inputs: body.inputs });
    return qOk(
      { result, symbol, tf, tfSec: TF_SECONDS[tf as TfKey], source, bars: bars.length },
      { sources: [source === 'live' ? 'binance-fapi' : 'sqlite-kline-mirror'] },
    );
  });
}
