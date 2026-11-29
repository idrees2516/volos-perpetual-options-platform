// POST /api/pinewasm/run — compile and run a Pine Script v6 script on real
// market bars through the PineWASM engine (Rust->WASM CSIL VM). Returns the
// platform RunResult: plots, shapes, hlines, fills, inputs, and — for
// strategy() scripts — the full broker-emulator backtest.
import { loadBars, TF_KEYS, TF_SECONDS, type TfKey } from '@/lib/quant/indicator-service';
import { guard, qOk, qErr } from '@/lib/quant/http';
import { runPine } from '@/lib/pinewasm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type RunBody = {
  code?: string;
  symbol?: string;
  tf?: string;
  limit?: number;
  inputs?: Record<string, number | string | boolean>;
};

export async function POST(req: Request) {
  return guard(async () => {
    const b = (await req.json()) as RunBody;
    const code = b.code ?? '';
    if (!code.trim() || code.length > 40_000) return qErr('code must be 1-40000 characters', 400);
    const symbol = (b.symbol ?? 'BTC').toUpperCase();
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) return qErr(`bad symbol '${symbol}'`, 400);
    const t = b.tf ?? '1h';
    if (!TF_KEYS.includes(t as TfKey)) return qErr(`unknown tf '${t}' — use ${TF_KEYS.join('|')}`, 400);
    const limitRaw = Number(b.limit ?? 500);
    const limit = Number.isFinite(limitRaw) ? Math.max(60, Math.min(1000, Math.round(limitRaw))) : 500;

    const { bars, source } = await loadBars(symbol, t as TfKey, limit);
    const result = await runPine(code, bars, { inputs: b.inputs });
    if (!result.ok) {
      return qOk({ result, symbol, tf: t, source }, { note: `pine: ${result.error?.message ?? 'failed'}` });
    }
    return qOk(
      { result, symbol, tf: t, tfSec: TF_SECONDS[t as TfKey], source, asOf: Date.now() },
      { sources: [source === 'live' ? 'binance-fapi' : 'sqlite-kline-mirror'] },
    );
  });
}
