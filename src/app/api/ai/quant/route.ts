// POST /api/ai/quant — the QUANT COPILOT endpoint (the "Quant 2.0" desk).
//
// Vercel AI SDK streamText over the studio tool belt: brief → plan →
// backtest → sweep → loop → Monte Carlo, streamed to the browser as an AI
// SDK data stream consumed by useChat(). Tool results carry clientAction
// payloads the frontend applies (Auto) or shows behind Apply (Manual).
//
// MODEL-ROUTED: OmniRoute (or any OpenAI-compatible gateway) when configured,
// with automatic failover to the in-sandbox GLM backend — see model-router.

import { streamText, convertToCoreMessages } from 'ai';
import { deskModel } from '@/lib/ai/agents';
import { quantStudioTools, quantStudioSystemPrompt, setQuantContextCode } from '@/lib/ai/quant-studio-tools';
import type { QuantStudioContext } from '@/lib/ai/quant-types';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      messages?: Array<{ role: string; content?: unknown; parts?: unknown }>;
      context?: QuantStudioContext | null;
    };
    const messages = Array.isArray(body.messages) ? body.messages : [];

    // the tools' "strategy on the chart" default — refreshed per request from
    // the live context snapshot (editor code) shipped by the frontend
    const ctx = body.context ?? null;
    setQuantContextCode(ctx?.code && ctx.code.trim().length > 0 ? ctx.code : null);

    const result = streamText({
      model: deskModel,
      system: quantStudioSystemPrompt(ctx),
      messages: convertToCoreMessages(messages as never),
      tools: quantStudioTools,
      maxSteps: 12,
      maxTokens: 2000, // free routes cap low when unset — a cut mid-tool-call breaks the bridge
      temperature: 0.3,
      onFinish: ({ usage }) => {
        console.log(
          `[quant] finished · promptTokens=${usage.promptTokens} completionTokens=${usage.completionTokens}` +
            `${ctx ? ` · ctx=${ctx.symbol}/${ctx.tf}/${ctx.scriptName}` : ''}`,
        );
      },
    });

    return result.toDataStreamResponse({
      headers: {
        'X-Quant-Desk': 'volos-quant',
        'Cache-Control': 'no-cache',
      },
    });
  } catch (err) {
    console.error('[quant] error:', err);
    return new Response(JSON.stringify({ error: 'quant copilot unavailable' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
