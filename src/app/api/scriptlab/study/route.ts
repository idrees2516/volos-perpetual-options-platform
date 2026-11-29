// POST /api/scriptlab/study — the Quant desk's probability reports.
//
// A natural-language market question ("how often does a 20-bar breakout
// follow through by 1% within 6 hours?") becomes a MEASURABLE study: the
// desk model writes a VolScript indicator that marks the setup bars
// (plotshape title="Event") and the outcome-confirmed bars (plotshape
// title="Hit"), plus a horizon in bars. The server compiles the script on
// the live dataset (one repair round if needed), extracts the two boolean
// series, and the study engine produces the report: occurrences, hit rate,
// Wilson 95% range, older/newer-half stability, per-month breakdown.
//
// The verified script ships back with the report — "turn into an indicator"
// applies it to the chart as-is (it already runs clean).

import { generateText } from 'ai';
import { createZaiModel } from '@/lib/ai/zai-provider';
import { runScript } from '@/lib/scriptlang/internal';
import { VOLSCRIPT_REFERENCE } from '@/lib/scriptlang/ai-reference';
import { evaluateStudy, studyNarration, type StudyStats } from '@/lib/scriptlang/study';
import { loadBars, TF_KEYS, TF_SECONDS, type TfKey } from '@/lib/quant/indicator-service';
import type { ScriptBar, ShapeSpec } from '@/lib/scriptlang/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

interface StudyBody {
  question?: string;
  symbol?: string;
  tf?: string;
  limit?: number;
}

interface StudyDraft {
  title: string;
  horizonBars: number;
  code: string;
}

const BRIEF = `You turn a market question into a MEASURABLE historical study on OHLCV bars. Respond with ONE JSON object only:
{"title": "short study name", "horizonBars": <1-200>, "code": "<full VolScript indicator>"}

The code MUST be a VolScript INDICATOR (not strategy) that contains EXACTLY two plotshape marks:
- plotshape(event, title="Event", style=shape.triangleup, location=location.belowbar, color=color.teal) — true on bars where the setup occurs
- plotshape(hit, title="Hit", style=shape.triangleup, location=location.abovebar, color=color.amber) — true on the bar where the outcome becomes CONFIRMED (e.g. the target was reached)

Rules:
- "Event" fires when the setup's defining condition is met (e.g. close crosses above the 20-bar high). Keep it ONE clean condition, no stacking.
- "Hit" fires when the outcome is confirmed after a setup — the study engine pairs each Event with a Hit within horizonBars bars AFTER it. Do NOT try to window the hit yourself: make hit true exactly when the outcome condition is met (e.g. high >= breakout target).
- horizonBars = how many bars after the setup the outcome is allowed to take.
- Use ONLY VolScript built-ins from the reference. Use ta.valuewhen(cond, src, 0) to reference values from the setup bar (e.g. the breakout level).
- Prefer robust, standard definitions (breakout = close > ta.highest(high, 20)[1], RSI thresholds, ATR-sized moves, session ranges) over exotic ones.
- Output ONLY the JSON object — no prose, no code fences around the JSON.`;

function parseDraft(reply: string): StudyDraft | null {
  const m = reply.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { title?: string; horizonBars?: number; code?: string };
    if (!j.code || typeof j.code !== 'string') return null;
    return {
      title: (j.title ?? 'Study').slice(0, 80),
      horizonBars: Math.max(1, Math.min(200, Math.round(Number(j.horizonBars) || 8))),
      code: j.code,
    };
  } catch {
    return null;
  }
}

function markByTitle(shapes: ShapeSpec[], title: string): boolean[] | null {
  const t = title.toLowerCase();
  const found = shapes.find((s) => s.title.toLowerCase() === t);
  return found ? found.cond : null;
}

function verifyStudyCode(code: string, bars: ScriptBar[]): { ok: boolean; problem?: string } {
  const run = runScript(code, bars, {});
  if (!run.ok) return { ok: false, problem: `line ${run.error?.line ?? '?'}: ${run.error?.message ?? 'compile error'}` };
  if (!markByTitle(run.shapes, 'Event') || !markByTitle(run.shapes, 'Hit')) {
    return { ok: false, problem: 'the script compiles but is missing the plotshape marks titled "Event" and "Hit"' };
  }
  return { ok: true };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as StudyBody;
    const question = (body.question ?? '').trim().slice(0, 800);
    if (!question) {
      return Response.json({ ok: false, error: { message: 'ask a market question — e.g. "how often does the 15m opening range breakout hold?"' } }, { status: 400 });
    }
    const symbol = ((body.symbol ?? 'BTC').toUpperCase().match(/^[A-Z0-9]{2,10}$/)?.[0]) ?? 'BTC';
    const tfRaw = body.tf ?? '1h';
    const tf = (TF_KEYS.includes(tfRaw as TfKey) ? tfRaw : '1h') as TfKey;
    const limitRaw = Number(body.limit ?? 600);
    const limit = Number.isFinite(limitRaw) ? Math.max(120, Math.min(1000, Math.round(limitRaw))) : 600;

    const loaded = await loadBars(symbol, tf, limit);
    const bars: ScriptBar[] = loaded.bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb }));
    if (bars.length < 60) {
      return Response.json({ ok: false, error: { message: `not enough bars (${bars.length})` } }, { status: 400 });
    }

    const datasetLine = [
      `# Dataset: ${symbol} perp, ${tf} timeframe (${TF_SECONDS[tf]}s bars), ${bars.length} bars.`,
      `Price ${Math.min(...bars.map((b) => b.l)).toFixed(1)}-${Math.max(...bars.map((b) => b.h)).toFixed(1)}, last ${bars[bars.length - 1].c.toFixed(1)},`,
      `${new Date(bars[0].ts).toISOString().slice(0, 10)} → ${new Date(bars[bars.length - 1].ts).toISOString().slice(0, 10)}.`,
      'Orderflow natives available: buyvol, sellvol, delta, cvd.',
    ].join(' ');

    const basePrompt = [BRIEF, '', datasetLine, `# Trader question: ${question}`, '', '# VolScript reference', VOLSCRIPT_REFERENCE].join('\n');

    // generate → parse → verify; ONE repair round when the draft is broken
    let draft: StudyDraft | null = null;
    let problem = '';
    for (let round = 0; round < 2; round++) {
      const prompt =
        round === 0
          ? basePrompt
          : [
              `Your previous study was rejected: ${problem}.`,
              'Return the corrected JSON object {"title", "horizonBars", "code"} — the code must be a COMPLETE VolScript indicator with the two required plotshape marks (title="Event" and title="Hit").',
              '',
              'PREVIOUS CODE (fix it):',
              draft?.code ?? '(none)',
              '',
              basePrompt,
            ].join('\n');
      const res = await generateText({ model: createZaiModel(), prompt });
      const parsed = parseDraft(res.text);
      if (!parsed) {
        problem = 'the answer was not the required JSON object';
        draft = draft ?? parsed;
        continue;
      }
      draft = parsed;
      const v = verifyStudyCode(draft.code, bars);
      if (v.ok) break;
      problem = v.problem ?? 'verification failed';
    }

    if (!draft) {
      return Response.json({ ok: false, error: { message: 'the desk could not produce a study — rephrase the question' } }, { status: 422 });
    }
    const finalCheck = verifyStudyCode(draft.code, bars);
    if (!finalCheck.ok) {
      return Response.json({ ok: false, error: { message: `the study script did not verify: ${finalCheck.problem}` } }, { status: 422 });
    }

    const run = runScript(draft.code, bars, {});
    const eventCond = markByTitle(run.shapes, 'Event') as boolean[];
    const hitCond = markByTitle(run.shapes, 'Hit') as boolean[];
    const study: StudyStats = evaluateStudy(eventCond, hitCond, draft.horizonBars, bars);
    const narration = studyNarration(draft.title, study, symbol, tf);

    return Response.json({
      ok: true,
      title: draft.title,
      horizonBars: draft.horizonBars,
      question,
      code: draft.code,
      study,
      narration,
      symbol,
      tf,
      bars: bars.length,
      barsSource: loaded.source,
      runtimeMs: run.runtimeMs,
    });
  } catch (e) {
    return Response.json({ ok: false, error: { message: e instanceof Error ? e.message : 'study failed' } }, { status: 500 });
  }
}
