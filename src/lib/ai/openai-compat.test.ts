// Unit tests — the openai-compat provider's tool-call bridge for content-only
// free routes (OmniRoute's keyless pool): protocol injection, span extraction,
// and the streaming hold-back that never leaks tag text to the browser.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LanguageModelV1CallOptions, LanguageModelV1StreamPart } from '@ai-sdk/provider';
import { createOpenAICompatModel, extractToolCalls, TAG_OPEN, TAG_CLOSE, toolProtocolBlock } from './openai-compat';

const CALC = 'calculator';
const UNTAGGED_FN = 'tool' + '_call';
const CALL_TOOL_FN = 'call' + '_tool';

function tagged(args: string, name = CALC): string {
  return TAG_OPEN + '{"name":"' + name + '","arguments":' + args + '}' + TAG_CLOSE;
}

function callOptions(withTools: boolean, toolNames: string[] = [CALC]): LanguageModelV1CallOptions {
  return {
    mode: withTools
      ? {
          type: 'regular',
          toolChoice: 'auto' as const,
          tools: toolNames.map((n) => ({
            type: 'function' as const,
            name: n,
            description: 'test tool',
            parameters: { type: 'object', properties: { expr: { type: 'string' } }, required: ['expr'] },
          })),
        }
      : { type: 'regular' },
    prompt: [
      { role: 'user', content: [{ type: 'text', text: 'compute 2+2' }] },
    ],
  } as unknown as LanguageModelV1CallOptions;
}

function jsonResponse(content: string, extra: Record<string, unknown> = {}): Response {
  return new Response(
    JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
      ...extra,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// --- pure helpers -------------------------------------------------------------

describe('toolProtocolBlock', () => {
  it('teaches the tagged JSON format with both tags', () => {
    const block = toolProtocolBlock();
    expect(block).toContain(TAG_OPEN);
    expect(block).toContain(TAG_CLOSE);
    expect(block).toContain('"name"');
    expect(block).toContain('"arguments"');
  });
});

describe('extractToolCalls', () => {
  it('extracts a tagged call and strips the span from the text', () => {
    const content = 'Sure, checking. ' + tagged('{"expr":"2+2"}') + ' done.';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0].name).toBe(CALC);
    expect(JSON.parse(r.calls[0].args)).toEqual({ expr: '2+2' });
    expect(r.text).toBe('Sure, checking.  done.');
    expect(r.text).not.toContain(TAG_OPEN);
  });

  it('extracts multiple tagged calls', () => {
    const content = tagged('{"expr":"1+1"}') + '\n' + tagged('{"expr":"2+2"}');
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(2);
    expect(r.text.trim()).toBe('');
  });

  it('keeps an invalid tagged span as visible text', () => {
    const content = 'prefix ' + TAG_OPEN + '{oops not json' + TAG_CLOSE + ' suffix';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(0);
    expect(r.text).toBe(content);
  });

  it('never converts a call whose tool name is not in the request', () => {
    const content = tagged('{"expr":"2+2"}', 'not_a_real_tool');
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(0);
    expect(r.text).toContain(TAG_OPEN);
  });

  it('parses the untagged shape free models emit (double quotes)', () => {
    const content = 'I will compute. ' + UNTAGGED_FN + '(name="' + CALC + '", arguments={"expr":"2+2"}) thanks';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0].name).toBe(CALC);
    expect(JSON.parse(r.calls[0].args)).toEqual({ expr: '2+2' });
    expect(r.text.trim()).toBe('I will compute.  thanks');
  });

  it('accepts the tool/tool_name aliases inside a tagged span', () => {
    const content = TAG_OPEN + '{"tool":"' + CALC + '","arguments":{"expr":"5+5"}}' + TAG_CLOSE;
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(JSON.parse(r.calls[0].args)).toEqual({ expr: '5+5' });
  });

  it('accepts flat args (no arguments key) inside a tagged span', () => {
    const content = TAG_OPEN + '{"name":"' + CALC + '","expr":"7+7"}' + TAG_CLOSE;
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(JSON.parse(r.calls[0].args)).toEqual({ expr: '7+7' });
  });

  it('unwraps a markdown fence that wraps the tag span', () => {
    const content = 'Here:\n```\n' + TAG_OPEN + '{"name":"' + CALC + '","arguments":{"expr":"1+1"}}' + TAG_CLOSE + '\n```';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(r.text).toContain('Here:');
    expect(r.text).not.toContain('```');
  });

  it('never touches prose code blocks that are not calls', () => {
    const content = 'Example code:\n```\nplot(close)\n```\ndone.';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(0);
    expect(r.text).toBe(content);
  });

  it('bridges the pseudo-call shapes free models emit inside the tags', () => {
    const names = new Set(['quant_plan', 'quant_backtest', 'quant_montecarlo']);
    // toolname{json}
    const a = extractToolCalls(TAG_OPEN + 'build_strategy_plan{"timeframe":"15m","capital":25000}' + TAG_CLOSE, names);
    expect(a.calls[0]?.name).toBe('quant_plan');
    expect(JSON.parse(a.calls[0]?.args ?? '{}')).toEqual({ timeframe: '15m', capital: 25000 });
    // "quoted name"/{json}
    const b = extractToolCalls(TAG_OPEN + '"build_strategy_plan"/{"timeframe": "15m"}' + TAG_CLOSE, names);
    expect(b.calls[0]?.name).toBe('quant_plan');
    // invented names resolve to the closest real tool
    const c = extractToolCalls(TAG_OPEN + 'run_monte_carlo{"runs": 500}' + TAG_CLOSE, names);
    expect(c.calls[0]?.name).toBe('quant_montecarlo');
    // unresolvable names stay visible as text
    const d = extractToolCalls(TAG_OPEN + 'totally_unknown{"x":1}' + TAG_CLOSE, names);
    expect(d.calls).toHaveLength(0);
    expect(d.text).toContain(TAG_OPEN);
  });

  it('parses the call_tool variant with single quotes and unquoted keys', () => {
    const content = CALL_TOOL_FN + "(tool_name='" + CALC + "', args={expr: '3+3'})";
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(JSON.parse(r.calls[0].args)).toEqual({ expr: '3+3' });
  });

  it('handles nested braces inside argument strings', () => {
    const args = '{"expr":"2+2","note":"a } b { c"}';
    const content = UNTAGGED_FN + '(name="' + CALC + '", arguments=' + args + ')';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(1);
    expect(JSON.parse(r.calls[0].args).note).toBe('a } b { c');
  });

  it('leaves plain prose untouched', () => {
    const content = 'The strategy netted +444.32 USD over 97 trades.';
    const r = extractToolCalls(content, new Set([CALC]));
    expect(r.calls).toHaveLength(0);
    expect(r.text).toBe(content);
  });
});

// --- doGenerate ---------------------------------------------------------------

describe('createOpenAICompatModel.doGenerate', () => {
  const cfg = { id: 'test-gw', baseUrl: 'http://gw.test/v1', apiKey: 'k', model: 'auto' };

  it('bridges a tagged call from a content-only response', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return jsonResponse('Plan first. ' + tagged('{"expr":"2+2"}'));
      }),
    );
    const model = createOpenAICompatModel(cfg);
    const r = await model.doGenerate(callOptions(true));
    expect(r.toolCalls).toBeDefined();
    expect(r.toolCalls?.[0]?.toolName).toBe(CALC);
    expect(JSON.parse(r.toolCalls?.[0]?.args ?? '{}')).toEqual({ expr: '2+2' });
    expect(r.finishReason).toBe('tool-calls');
    expect(r.text).toBe('Plan first. ');
    // protocol injected into the request
    const messages = (bodies[0].messages as Array<{ role: string; content: string }>)[0];
    expect(messages.role).toBe('system');
    expect(messages.content).toContain(TAG_OPEN);
    expect(bodies[0].tools).toBeDefined();
    // the last USER message also carries the call-to-action nudge
    const user = (bodies[0].messages as Array<{ role: string; content: string }>).find((m) => m.role === "user")!;
    expect(user.content).toContain(TAG_OPEN);
  });

  it('does not nudge when the last message is a tool result (summarize, do not call)', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return jsonResponse('all done');
      }),
    );
    const opts = {
      mode: { type: 'regular', toolChoice: 'auto', tools: [{ type: 'function', name: CALC, description: 't', parameters: { type: 'object', properties: {} } }] },
      prompt: [
        { role: 'user', content: [{ type: 'text', text: 'compute' }] },
        {
          role: 'assistant',
          content: [{ type: 'tool-call', toolCallId: 'tc1', toolName: CALC, args: {} }],
        },
        { role: 'tool', content: [{ type: 'tool-result', toolCallId: 'tc1', toolName: CALC, result: '4' }] },
      ],
    } as unknown as LanguageModelV1CallOptions;
    const model = createOpenAICompatModel(cfg);
    await model.doGenerate(opts);
    const toolMsg = (bodies[0].messages as Array<{ role: string; content: string }>).find((m) => m.role === "tool")!;
    expect(toolMsg.content).toBe('4');
    const userMsg = (bodies[0].messages as Array<{ role: string; content: string }>).find((m) => m.role === "user")!;
    expect(userMsg.content).toBe('compute'); // untouched — no nudge after a tool result
  });

  it('prefers native calls when present', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse('ignored prose ' + tagged('{"expr":"9+9"}'), {
          choices: [
            {
              finish_reason: 'tool_calls',
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [{ id: 'tc1', type: 'function', function: { name: CALC, arguments: '{"expr":"1+1"}' } }],
              },
            },
          ],
        }),
      ),
    );
    const model = createOpenAICompatModel(cfg);
    const r = await model.doGenerate(callOptions(true));
    expect(r.toolCalls?.[0]?.toolName).toBe(CALC);
    expect(JSON.parse(r.toolCalls?.[0]?.args ?? '{}')).toEqual({ expr: '1+1' });
  });

  it('does not inject the protocol or bridge when no tools are requested', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return jsonResponse('plain answer');
      }),
    );
    const model = createOpenAICompatModel(cfg);
    const r = await model.doGenerate(callOptions(false));
    expect(r.toolCalls).toBeUndefined();
    expect(r.text).toBe('plain answer');
    expect(bodies[0].tools).toBeUndefined();
    const first = (bodies[0].messages as Array<{ role: string }>)[0];
    expect(first.role).toBe('user');
  });
});

// --- doStream -----------------------------------------------------------------

describe('createOpenAICompatModel.doStream', () => {
  const cfg = { id: 'test-gw', baseUrl: 'http://gw.test/v1', apiKey: 'k', model: 'auto' };

  async function collect(stream: ReadableStream<LanguageModelV1StreamPart>): Promise<LanguageModelV1StreamPart[]> {
    const parts: LanguageModelV1StreamPart[] = [];
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
    }
    return parts;
  }

  it('bridges a tagged call on the one-shot JSON path', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse('Checking. ' + tagged('{"expr":"2+2"}'))));
    const model = createOpenAICompatModel(cfg);
    const { stream } = await model.doStream(callOptions(true));
    const parts = await collect(stream);
    const text = parts
      .filter((p) => p.type === 'text-delta')
      .map((p) => (p as { textDelta: string }).textDelta)
      .join('');
    const calls = parts.filter((p) => p.type === 'tool-call');
    const finish = parts.find((p) => p.type === 'finish');
    expect(text).toBe('Checking. ');
    expect(calls).toHaveLength(1);
    expect((calls[0] as { toolName: string }).toolName).toBe(CALC);
    expect((finish as { finishReason: string }).finishReason).toBe('tool-calls');
  });

  it('holds back a call split across SSE deltas and never leaks the tag', async () => {
    const callText = tagged('{"expr":"2+2"}');
    const half = Math.floor(TAG_OPEN.length / 2);
    const deltas = [
      'I will check. ',
      TAG_OPEN.slice(0, half),
      TAG_OPEN.slice(half) + callText.slice(TAG_OPEN.length, -TAG_CLOSE.length),
      TAG_CLOSE,
      ' trailing',
    ];
    const sse = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const d of deltas) {
          controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ choices: [{ delta: { content: d } }] }) + '\n\n'));
        }
        controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\n'));
        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } })),
    );
    const model = createOpenAICompatModel(cfg);
    const { stream } = await model.doStream(callOptions(true));
    const parts = await collect(stream);
    const text = parts
      .filter((p) => p.type === 'text-delta')
      .map((p) => (p as { textDelta: string }).textDelta)
      .join('');
    expect(text).toBe('I will check. ' + ' trailing'); // prose around the converted span survives
    expect(text).not.toContain(TAG_OPEN);
    const calls = parts.filter((p) => p.type === 'tool-call');
    expect(calls).toHaveLength(1);
    expect((calls[0] as { toolName: string }).toolName).toBe(CALC);
    const finish = parts.find((p) => p.type === 'finish');
    expect((finish as { finishReason: string }).finishReason).toBe('tool-calls');
  });

  it('flushes held-back prose untouched when it is not a call', async () => {
    const deltas = ['The tool_', 'call protocol is strict.', ' All good.'];
    const sse = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const d of deltas) {
          controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ choices: [{ delta: { content: d } }] }) + '\n\n'));
        }
        controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\n'));
        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } })),
    );
    const model = createOpenAICompatModel(cfg);
    const { stream } = await model.doStream(callOptions(true));
    const parts = await collect(stream);
    const text = parts
      .filter((p) => p.type === 'text-delta')
      .map((p) => (p as { textDelta: string }).textDelta)
      .join('');
    expect(text).toBe('The tool_call protocol is strict. All good.');
    expect(parts.filter((p) => p.type === 'tool-call')).toHaveLength(0);
  });
});
