// POST /api/scriptlab/ai/resolve — the VERIFIED AI script-issue resolver.
//
// The difference from /api/scriptlab/ai's one-shot modes: this endpoint
// COMPILES what the model returns, in-process, on the live dataset — and
// when the code still fails, it feeds the fresh compile error back to the
// model for another round (bounded loop). The trader only ever sees code
// that actually runs, plus the list of issues that were resolved.
//
//   mode=translate  prompt = Pine Script source (v4/v5/v6) → VolScript port
//   mode=fix        code    = broken VolScript, error = compile error → repair
//
// Rounds (default 3, max 4): generate → extract code → runScript(bars) →
// ok ? done : next round with the newest error line + message. Bars come
// from the same loader as /api/scriptlab/bars, so verification runs on the
// exact numbers the chart is showing.

import { generateText } from 'ai';
import { createZaiModel } from '@/lib/ai/zai-provider';
import { defaultZaiModel } from '@/lib/ai/zai-config';
import { runScript } from '@/lib/scriptlang';
import { VOLSCRIPT_REFERENCE } from '@/lib/scriptlang/ai-reference';
import { loadBars, TF_KEYS, TF_SECONDS, type TfKey } from '@/lib/quant/indicator-service';
import type { ScriptBar } from '@/lib/scriptlang/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const MAX_SOURCE_CHARS = 24_000;
const MAX_ROUNDS_CAP = 4;

interface ResolveBody {
  mode?: 'translate' | 'fix';
  prompt?: string;
  code?: string;
  error?: { line?: number; message?: string };
  symbol?: string;
  tf?: string;
  bars?: number;
  preferStrategy?: boolean;
  maxRounds?: number;
}

function extractCode(reply: string): string | undefined {
  const fence = reply.match(/```(?:volscript|pine|v5|v6|javascript)?\s*\n([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  // degenerate: whole reply looks like a script (no fences)
  if (/^\/\/@version|^(indicator|strategy)\(/m.test(reply.trim()) && reply.includes('plot(')) {
    return reply.trim();
  }
  return undefined;
}

function stripCode(reply: string): string {
  return reply
    .replace(/```(?:volscript|pine|v5|v6|javascript)?\s*\n[\s\S]*?```/gi, '')
    .replace(/```/g, '')
    .trim();
}

const TRANSLATE_BRIEF = `You are translating Pine Script (v4/v5/v6) to VolScript so it COMPILES on the first try. Preserve the trading logic and the visual intent; substitute unsupported features with the nearest supported equivalent and note each substitution in ONE short comment line at the top of the script. Hard rules — the interpreter REJECTS all of these:
- NO for/while loops and NO var arrays: restructure with series expressions (ta.valuewhen, ta.barssince, ta.cum, plot conditions). Track "last signal level/price" with ta.valuewhen(cond, expr, 0).
- NO user-defined functions: inline their bodies once, or precompute as series assignments.
- NO request.security: approximate the higher timeframe with a LONGER EMA on the current timeframe (e.g. daily trend ≈ ta.ema(close, 200)) and say so in the substitution note.
- barstate.isconfirmed/islast/isfirst do not exist: on historical bars every bar is confirmed — drop them.
- ta.dmi(diLen, adxLen) IS available and returns the [+DI, -DI, ADX] tuple — destructure it exactly like Pine ([dip, dim, adxV] = ta.dmi(14, 14)).
- color.from_gradient is unavailable: pick fixed colors with a ternary. Hex color literals ARE supported (#6b6f7a style) as well as named colors (color.teal, color.rose, …).
- label.new/line.new/box.new/table.new/fill-between-drawings/alertcondition are parsed but IGNORED: never carry logic through them. Express marks as plotshape(cond, ...) instead; express zones/levels as plot(...) or hline(...).
- input.* : use ONLY input.int, input.float, input.bool, input.string (plain defaults, no tooltips/groups/options lists — pick the default and note the original choices in a comment). NEVER input.color / input.timeframe / input.symbol — hardcode colors (hex or named) and timeframe choices as constants.`;

const FIX_BRIEF = `You are repairing a VolScript so it COMPILES on the first try. Keep the trading logic and the plot layout intact — repair the syntax/semantics only (unknown names, wrong arity, unsupported constructs, type errors). When a construct has no direct equivalent, substitute the nearest supported one with a ONE short comment line saying what changed. When an error points at line N, the offending line's SOURCE TEXT is quoted for you — repair THAT exact construct; do not rewrite unrelated sections (that re-introduces new errors).`;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ResolveBody;
    const mode = body.mode === 'fix' ? 'fix' : 'translate';
    const source = (body.prompt ?? '').slice(0, MAX_SOURCE_CHARS); // Pine source (translate)
    const currentCode = (body.code ?? '').slice(0, MAX_SOURCE_CHARS);
    const preferStrategy = body.preferStrategy !== false; // default: port as strategy when it makes sense

    if (mode === 'translate' && !source) {
      return Response.json({ ok: false, error: { message: 'no Pine source to translate' } }, { status: 400 });
    }
    if (mode === 'fix' && !currentCode) {
      return Response.json({ ok: false, error: { message: 'no script to repair' } }, { status: 400 });
    }

    // --- verification dataset: the same ladder the chart's bars use -------
    const symbol = ((body.symbol ?? 'BTC').toUpperCase().match(/^[A-Z0-9]{2,10}$/)?.[0]) ?? 'BTC';
    const tfRaw = body.tf ?? '1h';
    const tf = (TF_KEYS.includes(tfRaw as TfKey) ? tfRaw : '1h') as TfKey;
    const limitRaw = Number(body.bars ?? 400);
    const limit = Number.isFinite(limitRaw) ? Math.max(60, Math.min(1000, Math.round(limitRaw))) : 400;

    let bars: ScriptBar[] = [];
    let barsSource = 'none';
    try {
      const loaded = await loadBars(symbol, tf, limit);
      bars = loaded.bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb }));
      barsSource = loaded.source;
    } catch {
      // verification without bars: compile-check still runs on an empty
      // series (syntax/arity errors surface; NaN-dependent logic will not)
    }

    const maxRounds = Math.max(1, Math.min(MAX_ROUNDS_CAP, Math.round(body.maxRounds ?? 3)));

    const diagnostics: Array<{ round: number; line?: number; message: string }> = [];
    let lastReply = '';
    let workingCode: string | undefined;
    let roundError: { line?: number; message?: string; lineText?: string } | undefined = mode === 'fix' ? body.error : undefined;
    let inputErrNote = '';

    for (let round = 1; round <= maxRounds; round++) {
      // round 1 translates (or repairs) from the submitted source; EVERY later
      // round repairs the PREVIOUS AI attempt instead of re-translating from
      // scratch — re-translating re-makes different mistakes, repairing
      // converges (what worked stays, only the flagged line changes).
      const repairing = round > 1 && !!workingCode;
      const repairTarget = repairing ? (workingCode as string) : currentCode;
      const brief =
        repairing || mode === 'fix'
          ? FIX_BRIEF
          : TRANSLATE_BRIEF;
      const roundTag = round === 1
        ? 'First attempt.'
        : `Attempt ${round}. The previous VolScript attempt FAILED to compile — error at line ${roundError?.line ?? '?'}: "${roundError?.message ?? 'unknown error'}".${roundError?.lineText ? ` The offending line ${roundError.line} reads EXACTLY: ${JSON.stringify(roundError.lineText)} — repair that construct (and only that construct).` : ''} Repair THAT and re-output the FULL script (keep everything that already works).`;

      const task = repairing
        ? [`Repair the VolScript below so it compiles and runs.`, roundTag].join(' ')
        : mode === 'translate'
          ? [
              `Translate the Pine Script source below into ONE complete VolScript script.`,
              preferStrategy
                ? 'Port it as a strategy(...) — REQUIRED (the desk will backtest it): declare strategy("…", overlay=true, commission=0.04); wire the source\'s buy signal to strategy.entry("L", strategy.long) and its sell signal to strategy.entry("S", strategy.short), with the source\'s own stop logic via strategy.exit (stop = entry ± stopAtr × ATR). Keep the source\'s plots/plots/plotshape marks as plots so the chart still shows the signals. Flip the position on opposite signals (one position at a time).'
                : 'Keep the source\'s declaration kind (indicator/strategy).',
              roundTag,
            ].join(' ')
          : [`Repair the VolScript below so it compiles and runs.`, roundTag].join(' ');

      const userMsg = [
        `Live dataset for verification: ${symbol} perp, ${tf} timeframe (${TF_SECONDS[tf]}s bars), ${bars.length} OHLCV bars${bars.length ? ' with taker-flow (buyvol/sellvol/delta/cvd) available' : ''}.`,
        brief,
        task,
        inputErrNote,
        repairing
          ? `CURRENT SCRIPT (the previous attempt — repair it):\n${repairTarget}`
          : mode === 'translate'
            ? `PINE SOURCE:\n${source}`
            : `CURRENT SCRIPT:\n${repairTarget}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const { text } = await generateText({
        model: createZaiModel(defaultZaiModel()),
        system: VOLSCRIPT_REFERENCE,
        prompt: userMsg,
        temperature: 0.2,
        maxTokens: 4096,
      });

      lastReply = text;
      const code = extractCode(text);
      if (!code) {
        // model talked instead of coding → push it back toward outputting code
        inputErrNote = 'Your last reply contained NO code block. Output the FULL script in one ```volscript fenced block this time.';
        diagnostics.push({ round, message: 'model reply contained no code block' });
        roundError = { line: undefined, message: 'no code block in reply' };
        continue;
      }
      workingCode = code;

      // ── the verification step: compile on the live bars ────────────────
      const result = runScript(code, bars.length ? bars : [], { inputs: {} });
      if (result.ok) {
        return Response.json({
          ok: true,
          verified: true,
          mode,
          rounds: round,
          diagnostics,
          code,
          reply: stripCode(text) || 'script verified — it compiles and runs on the live dataset.',
          kind: result.kind,
          title: result.title,
          overlay: result.overlay,
          bars: bars.length,
          barsSource,
          symbol,
          tf,
          ...(result.kind === 'strategy' && result.backtest
            ? { stats: result.backtest.stats, trades: result.backtest.trades.length }
            : {}),
        });
      }

      // still broken → next round gets the FRESH error (+ the offending line's
      // source text, so the model repairs the exact construct instead of
      // re-counting lines in its own output)
      roundError = { line: result.error?.line, message: result.error?.message };
      if (result.error?.line) {
        const ln = result.error.line;
        const lines = code.split('\n');
        if (ln >= 1 && ln <= lines.length) {
          roundError.lineText = lines[ln - 1].trim();
        }
      }
      diagnostics.push({
        round,
        line: result.error?.line,
        message: result.error?.message ?? 'compile failed',
      });
      inputErrNote = '';
    }

    // out of rounds — return the best code we have with the diagnostics
    return Response.json({
      ok: false,
      verified: false,
      mode,
      rounds: maxRounds,
      diagnostics,
      code: workingCode ?? currentCode,
      reply:
        stripCode(lastReply) ||
        `could not resolve all issues in ${maxRounds} rounds — the freshest error is in diagnostics`,
      symbol,
      tf,
      bars: bars.length,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'AI resolve failed';
    const friendly = /429|too many requests/i.test(msg)
      ? 'The AI desk is rate-limited right now — try again in a few seconds.'
      : msg.slice(0, 300);
    return Response.json({ ok: false, error: { message: friendly } }, { status: 502 });
  }
}
