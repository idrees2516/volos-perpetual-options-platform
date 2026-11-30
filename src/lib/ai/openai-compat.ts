// ---------------------------------------------------------------------------
// openai-compat — a Vercel AI SDK (ai v4) LanguageModelV1 provider for ANY
// OpenAI-compatible HTTP endpoint. Built for OmniRoute (the free AI gateway
// that aggregates 375+ providers behind one /v1 endpoint with quota-aware
// auto-fallback), but works unchanged against OpenRouter / LiteLLM / vLLM /
// Ollama / a raw OpenAI key — anything speaking POST {base}/chat/completions.
//
// Differences from the in-sandbox zai provider (zai-provider.ts):
//   • transport is plain fetch with `Authorization: Bearer <key>`
//   • the HTTP call happens BEFORE the ReadableStream is returned, so a
//     dead/misconfigured gateway REJECTS from doGenerate/doStream itself —
//     which is what lets the model-router fail over to the GLM backend
//     cleanly, before a single token has been streamed to the browser.
//   • no `thinking` flag (OmniRoute routes to many backends; some reject
//     unknown params — unknown fields would also be forwarded verbatim).
//
// Shared prompt conversion / SSE parsing / tool-arg repair live in
// zai-provider.ts (exported there) and are reused verbatim.
// ---------------------------------------------------------------------------

import type {
  LanguageModelV1,
  LanguageModelV1CallOptions,
  LanguageModelV1FinishReason,
  LanguageModelV1Prompt,
  LanguageModelV1StreamPart,
} from '@ai-sdk/provider';
import {
  estimateTokens,
  mapFinishReason,
  mapToolChoice,
  sanitizeToolArgs,
  sseEvents,
  toOpenAIMessages,
  type OpenAIChatResponse,
} from './zai-provider';

export interface OpenAICompatConfig {
  /** Provider id used in AI SDK metadata + logs (e.g. 'omniroute'). */
  id: string;
  /** Base URL WITHOUT trailing slash, e.g. `https://omniroute.online/v1`. */
  baseUrl: string;
  apiKey: string;
  /** OmniRoute model id — `auto`, `auto/cheap`, `openai/gpt-5.4`, `glm/glm-5.2`… */
  model: string;
  /** Extra headers (rare). */
  headers?: Record<string, string>;
  /** Per-attempt timeout (default 75 s, matching the zai provider). */
  timeoutMs?: number;
  /** Max attempts on 429/5xx/network (default 3). */
  maxAttempts?: number;
}

const DEFAULT_TIMEOUT_MS = 75_000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
    }, ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** POST the chat completions endpoint with 429/5xx retry + capped backoff. */
async function callChat(
  cfg: OpenAICompatConfig,
  body: Record<string, unknown>,
): Promise<Response> {
  const url = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const maxAttempts = cfg.maxAttempts ?? 3;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await withTimeout(
        fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
            ...(cfg.headers ?? {}),
          },
          body: JSON.stringify(body),
        }),
        cfg.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        `${cfg.id} request`,
      );
      if (res.ok) return res;
      const text = await res.text().catch(() => '');
      const retryable = res.status === 429 || res.status >= 500;
      const err = new Error(`${cfg.id} HTTP ${res.status}: ${text.slice(0, 300)}`);
      if (!retryable || attempt === maxAttempts) throw err;
      lastErr = err;
    } catch (err) {
      const retryableNetwork = err instanceof TypeError; // fetch network failure
      if (!retryableNetwork || attempt === maxAttempts) throw err;
      lastErr = err;
    }
    const waitMs = Math.min(Math.round(1200 * Math.pow(2.2, attempt - 1)) + Math.random() * 600, 12_000);
    console.warn(`[openai-compat:${cfg.id}] retrying in ${waitMs}ms (attempt ${attempt}/${maxAttempts})`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  throw lastErr;
}

/** Build the OpenAI-format request body shared by doGenerate/doStream. */
function buildBody(
  cfg: OpenAICompatConfig,
  options: LanguageModelV1CallOptions,
  stream: boolean,
): Record<string, unknown> {
  const tools = options.mode?.type === 'regular' ? options.mode.tools : undefined;
  const toolChoice = options.mode?.type === 'regular' ? options.mode.toolChoice : undefined;
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: toOpenAIMessages(options.prompt as LanguageModelV1Prompt),
  };
  if (stream) body.stream = true;
  if (options.maxTokens != null) body.max_tokens = options.maxTokens;
  if (options.temperature != null && options.temperature > 0) body.temperature = options.temperature;
  if (options.topP != null) body.top_p = options.topP;
  if (tools && tools.length > 0) {
    body.tools = tools
      .filter((t) => t.type === 'function')
      .map((t) => {
        const ft = t as unknown as { name: string; description?: string; parameters: Record<string, unknown> };
        return {
          type: 'function',
          function: { name: ft.name, description: ft.description ?? '', parameters: ft.parameters },
        };
      });
    const tc = mapToolChoice(toolChoice);
    if (tc != null) body.tool_choice = tc;
    // Free content-only routes need the strict tagged-JSON protocol.
    injectToolProtocol(body);
  }
  return body;
}

// --- tool-call bridge (content-only free routes) -----------------------------
//
// Many free OmniRoute routes (the keyless browser-backed pool: GLM, Kimi,
// GPT-OSS, DeepSeek…) never emit native OpenAI tool calls — they role-play
// the call inside the message text instead. When the request carries tools we
// (a) append a strict protocol to the system prompt asking for tagged JSON
// spans, and (b) convert those spans — plus the untagged shapes these models
// fall back to — back into REAL tool calls, so the AI SDK tool loop (the
// quant copilot, agents) runs unchanged on free AI. Models with native call
// support are unaffected: native output is always preferred.

export const TAG_OPEN = '\u003c\u003c' + 'TOOL' + '_' + 'CALL' + '\u003e\u003e';
export const TAG_CLOSE = '\u003c\u003c/' + 'TOOL' + '_' + 'CALL' + '\u003e\u003e';
const TRIGGERS = [TAG_OPEN, 'tool' + '_call(', 'call' + '_tool('];
const MAX_TRIGGER_LEN = Math.max(...TRIGGERS.map((t) => t.length));

export interface BridgedToolCall {
  name: string;
  args: string;
}

/** The protocol appended to the system prompt when the request carries tools. */
export function toolProtocolBlock(): string {
  return [
    'TOOL PROTOCOL (strict) — you have tools available.',
    'To call one, output one line in EXACTLY this format:',
    TAG_OPEN + '{"name":"tool_name","arguments":{"param":"value"}}' + TAG_CLOSE,
    'Rules: valid JSON only; one call per line; nothing else on that line;',
    'stop immediately after the call and wait for the result;',
    'never invent tool results; if no tool is needed, answer normally without tags.',
    '',
    'EXAMPLE of a correct call (this exact format, nothing else on the line):',
    'user: "plan a mean reversion test on ETH 1h with 5000 capital"',
    'assistant: ' + TAG_OPEN + '{"name":"quant_plan","arguments":{"brief":"plan a mean reversion test on ETH 1h with 5000 capital"}}' + TAG_CLOSE,
    'When a tool fits, output ONLY the call line. Do not narrate, do not ask for',
    'confirmation, and never mention MCP or unavailable toolsets.',
  ].join('\n');
}

/** Append the protocol to the system message (or prepend one) when tools exist,
 *  and add a short call-to-action to the LAST USER message — content-only
 *  routes follow instructions at the end of the context far better. The
 *  nudge is only added to fresh questions, never after a tool result (that
 *  would push the model to call again when it should summarize). */
function injectToolProtocol(body: Record<string, unknown>): void {
  const messages = body.messages as Array<Record<string, unknown>> | undefined;
  if (!messages || messages.length === 0) return;
  const block = '\n\n' + toolProtocolBlock();
  if (messages[0]?.role === 'system' && typeof messages[0].content === 'string') {
    messages[0].content += block;
  } else {
    messages.unshift({ role: 'system', content: block.trim() });
  }
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      if (typeof messages[i].content === 'string') {
        messages[i].content +=
          '\n\n[If a tool fits, call it NOW: output ONLY the single ' +
          TAG_OPEN +
          '"name"/"arguments" JSON line' +
          TAG_CLOSE +
          '.]';
      }
      break;
    }
    break; // last message is not a user question — no nudge
  }
}

function wantsTools(body: Record<string, unknown>): boolean {
  return Array.isArray(body.tools) && body.tools.length > 0;
}

function toolNamesFromBody(body: Record<string, unknown>): Set<string> | undefined {
  const tools = body.tools as Array<{ function?: { name?: string } }> | undefined;
  if (!tools || tools.length === 0) return undefined;
  const names = new Set<string>();
  for (const t of tools) if (t?.function?.name) names.add(t.function.name);
  return names.size > 0 ? names : undefined;
}

/** Lenient JSON.parse: tolerates single quotes, unquoted keys, trailing commas. */
function looseJsonParse(raw: string): unknown | undefined {
  const s = raw.trim();
  try {
    return JSON.parse(s);
  } catch {
    /* fall through */
  }
  const single = s.replace(/'/g, '"');
  try {
    return JSON.parse(single);
  } catch {
    /* fall through */
  }
  const fixed = single
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g, '$1"$2"$3')
    .replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(fixed);
  } catch {
    return undefined;
  }
}

/** Index of the matching close brace for the '{' at openIdx, respecting strings. -1 if unbalanced. */
function scanBalanced(s: string, openIdx: number): number {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openIdx; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Resolve an invented tool name to a real one from the request's tool set.
 *  Free models write "backtest_plan", "plan", "run_monte_carlo"… — match by
 *  longest suffix/substring so the call still lands on a real tool. */
function resolveToolName(invented: string, validNames: Set<string>): string | null {
  if (validNames.has(invented)) return invented;
  const flat = (s: string) => s.toLowerCase().replace(/[ _-]/g, '');
  const inv = flat(invented);
  let best: string | null = null;
  let bestLen = 0;
  for (const valid of validNames) {
    // the tool's distinctive suffix comes from the RAW name (quant_plan → plan)
    const suffixRaw = valid.includes('_') ? valid.slice(valid.lastIndexOf('_') + 1) : valid;
    const suffix = flat(suffixRaw);
    // match either direction: invented ⊃ tool-suffix, or tool ⊃ invented
    const hit = (suffix.length >= 3 && inv.includes(suffix)) || (inv.length >= 3 && flat(valid).includes(inv));
    if (hit && suffix.length > bestLen) {
      best = valid;
      bestLen = suffix.length;
    }
  }
  return best;
}

/** Common verb → tool-suffix semantics, for nameless calls like
 *  {"action": "list_strategies"} — matched against the whole span text. */
const TOOL_KEYWORDS: Array<[RegExp, string]> = [
  [/catalog|list[_ -]?strateg|what.*(strateg|tools)/i, 'catalog'],
  [/monte|carlo|simulat|risk[_ -]?(of|test)|ruin/i, 'montecarlo'],
  [/sweep|settings|optimi[sz]e[_ -]?(input|setting|param)/i, 'sweep'],
  [/back[_ -]?test|run[_ -]?(the[_ -]?)?test|performance/i, 'backtest'],
  [/plan|brief/i, 'plan'],
  [/\bload\b|apply[_ -]?strateg|put.*on.*chart/i, 'load'],
  [/loop|improve|iterat|variant/i, 'loop'],
  [/status|progress|how[_ -]?(is|going)/i, 'status'],
];

/** Infer the intended tool from span text when the model named no tool. */
function inferToolFromText(text: string, validNames: Set<string>): string | null {
  for (const [re, suffix] of TOOL_KEYWORDS) {
    if (!re.test(text)) continue;
    for (const valid of validNames) {
      if (valid.toLowerCase().endsWith(suffix)) return valid;
    }
  }
  return null;
}

function callFromTag(inner: string, validNames?: Set<string>): BridgedToolCall | null {
  // shape A — a JSON object: {"name"|"tool"|"tool_name"|"action": ..., "arguments": ...}
  const parsed = looseJsonParse(inner) as Record<string, unknown> | undefined;
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const name = parsed.name ?? parsed.tool ?? parsed.tool_name ?? parsed.action ?? parsed.command ?? parsed.function;
    let resolved: string | null = null;
    if (typeof name === 'string' && name.length > 0) {
      resolved = validNames ? resolveToolName(name, validNames) : name;
      if (!resolved && validNames) resolved = inferToolFromText(name, validNames);
    } else if (validNames) {
      resolved = inferToolFromText(inner, validNames); // nameless {"action": ...}
    }
    if (resolved) {
      // lenient args: arguments/parameters/args, else everything but the name key
      let args = parsed.arguments ?? parsed.parameters ?? parsed.args;
      if (args === undefined) {
        const rest: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (!['name', 'tool', 'tool_name', 'action', 'command', 'function'].includes(k)) rest[k] = v;
        }
        args = Object.keys(rest).length > 0 ? rest : {};
      }
      return { name: resolved, args: typeof args === 'string' ? args : JSON.stringify(args) };
    }
    if (!validNames && typeof name === 'string' && name.length > 0) {
      return { name, args: JSON.stringify(argsOf(parsed)) };
    }
    return null;
  }
  // shape B — free models write: toolname{json}, "name"/{json}, name({json})
  const m = /^\s*"?([A-Za-z_][\w-]*)"?\s*[/:]?\s*[({]([\s\S]*)[})]\s*$/.exec(inner.trim());
  if (m) {
    let resolved = validNames ? resolveToolName(m[1], validNames) : m[1];
    if (!resolved && validNames) resolved = inferToolFromText(m[1] + ' ' + m[2], validNames);
    if (!resolved) return null;
    // the regex consumed the wrapping brace/paren — put it back for parsing
    const body = looseJsonParse('{' + m[2] + '}') as Record<string, unknown> | undefined;
    if (body && typeof body === 'object') return { name: resolved, args: JSON.stringify(body) };
    return { name: resolved, args: '{}' };
  }
  // shape C — a bare keyword span like "list strategies" with no structure
  if (validNames) {
    const inferred = inferToolFromText(inner, validNames);
    if (inferred) return { name: inferred, args: '{}' };
  }
  return null;
}

function argsOf(parsed: Record<string, unknown>): Record<string, unknown> {
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (!['name', 'tool', 'tool_name', 'action', 'command', 'function'].includes(k)) rest[k] = v;
  }
  return rest;
}

/**
 * Extract tool calls a content-only model hid in its text. Returns the calls
 * plus the remaining prose (valid call spans removed). Tagged spans win;
 * without them the common untagged shape is tried. Unknown tool names are
 * never converted (the span stays visible as text).
 */
export function extractToolCalls(content: string, validNames?: Set<string>): { calls: BridgedToolCall[]; text: string } {
  const calls: BridgedToolCall[] = [];

  // models love to fence the call in a markdown block — unwrap ONLY fences
  // that immediately wrap a tag span (prose code blocks stay untouched)
  const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const openFence = new RegExp('```[^\\n]*\\n\\s*(?=' + reEsc(TAG_OPEN) + ')', 'g');
  const closeFence = new RegExp('(?<=' + reEsc(TAG_CLOSE) + ')\\s*\\n```', 'g');
  const work = content.replace(openFence, '').replace(closeFence, '');

  // 1 — tagged spans (the strict protocol)
  let rest = work;
  let out = '';
  for (let guard = 0; guard < 20; guard++) {
    const open = rest.indexOf(TAG_OPEN);
    if (open === -1) {
      out += rest;
      break;
    }
    const close = rest.indexOf(TAG_CLOSE, open + TAG_OPEN.length);
    if (close === -1) {
      out += rest; // unterminated → leave visible
      break;
    }
    const call = callFromTag(rest.slice(open + TAG_OPEN.length, close), validNames);
    out += rest.slice(0, open);
    if (call) calls.push(call);
    else out += rest.slice(open, close + TAG_CLOSE.length);
    rest = rest.slice(close + TAG_CLOSE.length);
  }
  if (calls.length > 0) return { calls, text: out };

  // 2 — untagged shapes free models emit even with the protocol:
  //     name="x", arguments={...}  (both the plain and the call_-prefixed form)
  const re = new RegExp(
    '(?:tool' + '_call|call' + '_tool)' + '\\(\\s*(?:tool' + '_)?name\\s*=\\s*["\']([^"\']+)["\']\\s*,\\s*(?:arguments|args|params)\\s*=\\s*',
    'g',
  );
  let m: RegExpExecArray | null;
  let last = 0;
  out = '';
  while ((m = re.exec(content)) !== null) {
    const brace = m.index + m[0].length;
    if (content[brace] !== '{') continue;
    const closeIdx = scanBalanced(content, brace);
    if (closeIdx === -1) continue;
    if (validNames && !validNames.has(m[1])) continue;
    const parsed = looseJsonParse(content.slice(brace, closeIdx + 1)) as unknown;
    if (parsed === undefined || typeof parsed !== 'object') continue;
    out += content.slice(last, m.index);
    calls.push({ name: m[1], args: JSON.stringify(parsed) });
    last = closeIdx + 1;
    if (content[last] === ')') last += 1; // swallow the call's closing paren
  }
  if (calls.length > 0) {
    out += content.slice(last);
    return { calls, text: out };
  }
  return { calls: [], text: content };
}

/** Earliest index of any trigger (a full call-span start) in s; -1 when none. */
function firstTriggerIndex(s: string): number {
  let best = -1;
  for (const t of TRIGGERS) {
    const i = s.indexOf(t);
    if (i !== -1 && (best === -1 || i < best)) best = i;
  }
  return best;
}

/** Length of the longest suffix of s that is a proper prefix of a trigger. */
function partialTriggerSuffix(s: string): number {
  for (let k = Math.min(s.length, MAX_TRIGGER_LEN - 1); k > 0; k--) {
    const tail = s.slice(s.length - k);
    if (TRIGGERS.some((t) => t.startsWith(tail))) return k;
  }
  return 0;
}

export function createOpenAICompatModel(cfg: OpenAICompatConfig): LanguageModelV1 {
  const provider: LanguageModelV1 = {
    specificationVersion: 'v1',
    provider: cfg.id,
    modelId: cfg.model,
    defaultObjectGenerationMode: 'tool',
    supportsImageUrls: false,

    async doGenerate(options: LanguageModelV1CallOptions) {
      const body = buildBody(cfg, options, false);
      const res = await callChat(cfg, body);
      const json = (await res.json()) as OpenAIChatResponse;
      const choice = json.choices?.[0];
      const msg = choice?.message;
      const nativeCalls = (msg?.tool_calls ?? []).map((tc, i) => ({
        toolCallType: 'function' as const,
        toolCallId: tc.id ?? `${cfg.id}-${Date.now()}-${i}`,
        toolName: tc.function.name,
        args: sanitizeToolArgs(tc.function.arguments ?? '{}'),
      }));
      let text = msg?.content ?? undefined;
      // a 200 with NO content and NO tool calls = degraded free route — treat
      // as a hard failure so the model-router fails over to the GLM backend
      if (!text && nativeCalls.length === 0) {
        throw new Error(`${cfg.id} returned an empty completion (route degraded)`);
      }
      let finishReason = mapFinishReason(choice?.finish_reason);
      let toolCalls = nativeCalls;
      // Bridge: convert call spans the model hid in its text (free
      // content-only routes) into real tool calls.
      if (toolCalls.length === 0 && wantsTools(body) && text) {
        const bridged = extractToolCalls(text, toolNamesFromBody(body));
        if (bridged.calls.length > 0) {
          text = bridged.text.trim().length > 0 ? bridged.text : undefined;
          toolCalls = bridged.calls.map((c, i) => ({
            toolCallType: 'function' as const,
            toolCallId: `${cfg.id}-bridge-${Date.now()}-${i}`,
            toolName: c.name,
            args: sanitizeToolArgs(c.args),
          }));
          if (finishReason === 'stop') finishReason = 'tool-calls';
        }
      }
      return {
        text,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        finishReason,
        usage: {
          promptTokens: json.usage?.prompt_tokens ?? estimateTokens(body.messages as never),
          completionTokens: json.usage?.completion_tokens ?? 0,
        },
        rawCall: { rawPrompt: body, rawSettings: {} },
      };
    },

    async doStream(options: LanguageModelV1CallOptions) {
      const body = buildBody(cfg, options, true);
      // Fetch FIRST: a dead gateway or bad key rejects here (before any token
      // reaches the browser) so the router can fail over transparently.
      const res = await callChat(cfg, body);

      // Non-SSE reply (some gateways ignore `stream`) → emit as one delta.
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.body || !contentType.includes('event-stream')) {
        const json = (await res.json()) as OpenAIChatResponse;
        const choice = json.choices?.[0];
        const msg = choice?.message;
        const parts: LanguageModelV1StreamPart[] = [];
        let contentText = msg?.content ?? '';
        let oneShotFinish = mapFinishReason(choice?.finish_reason);
        const nativeCalls = msg?.tool_calls ?? [];
        // degraded free route: 200 with nothing in it → hard-fail → failover
        if (!contentText && nativeCalls.length === 0) {
          throw new Error(`${cfg.id} returned an empty completion (route degraded)`);
        }
        const bridgedCalls: Array<{ name: string; args: string }> = [];
        if (nativeCalls.length === 0 && wantsTools(body) && contentText.length > 0) {
          const bridged = extractToolCalls(contentText, toolNamesFromBody(body));
          if (bridged.calls.length > 0) {
            contentText = bridged.text;
            bridgedCalls.push(...bridged.calls);
            if (oneShotFinish === 'stop') oneShotFinish = 'tool-calls';
          }
        }
        if (contentText) parts.push({ type: 'text-delta', textDelta: contentText });
        for (const c of bridgedCalls) {
          parts.push({
            type: 'tool-call',
            toolCallType: 'function',
            toolCallId: `${cfg.id}-bridge-${Date.now()}-${parts.length}`,
            toolName: c.name,
            args: sanitizeToolArgs(c.args),
          });
        }
        for (const [i, tc] of nativeCalls.entries()) {
          parts.push({
            type: 'tool-call',
            toolCallType: 'function',
            toolCallId: tc.id ?? `${cfg.id}-${Date.now()}-${i}`,
            toolName: tc.function.name,
            args: sanitizeToolArgs(tc.function.arguments ?? '{}'),
          });
        }
        parts.push({
          type: 'finish',
          finishReason: oneShotFinish,
          usage: {
            promptTokens: json.usage?.prompt_tokens ?? estimateTokens(body.messages as never),
            completionTokens: json.usage?.completion_tokens ?? 0,
          },
        });
        const oneShot = new ReadableStream<LanguageModelV1StreamPart>({
          start(controller) {
            for (const p of parts) controller.enqueue(p);
            controller.close();
          },
        });
        return { stream: oneShot, rawCall: { rawPrompt: body, rawSettings: {} } };
      }

      // Real SSE streaming — same accumulation semantics as the zai provider.
      const stream = new ReadableStream<LanguageModelV1StreamPart>({
        async start(controller) {
          const accToolCalls = new Map<number, { id?: string; name: string; args: string }>();
          let finishReason: LanguageModelV1FinishReason = 'stop';
          let completionTokens = 0;
          let promptTokens = 0;
          // Tool-bridge hold-back: text that may be a hidden call is buffered
          // (`pending`) instead of streamed; at finish it is either converted
          // into real tool calls or flushed untouched as prose.
          let pending = '';
          let holding = false;
          const pushText = (t: string) => {
            if (t.length > 0) controller.enqueue({ type: 'text-delta', textDelta: t });
          };
          try {
            for await (const chunk of sseEvents(res.body!.getReader())) {
              const choice = chunk.choices?.[0];
              if (choice?.delta?.content) {
                const delta = choice.delta.content;
                completionTokens += Math.max(1, Math.ceil(delta.length / 3.6));
                if (holding) {
                  pending += delta;
                  continue;
                }
                const combined = pending + delta;
                const ti = firstTriggerIndex(combined);
                if (ti !== -1) {
                  pushText(combined.slice(0, ti));
                  pending = combined.slice(ti);
                  holding = true;
                  continue;
                }
                const held = partialTriggerSuffix(combined);
                if (held > 0) {
                  pending = combined; // tail may start a call span — hold it back
                  continue;
                }
                pushText(combined);
                pending = '';
              }
              for (const dtc of choice?.delta?.tool_calls ?? []) {
                const idx = dtc.index ?? 0;
                const cur = accToolCalls.get(idx) ?? { id: undefined, name: '', args: '' };
                if (dtc.id) cur.id = dtc.id;
                if (dtc.function?.name) cur.name = dtc.function.name;
                if (dtc.function?.arguments) cur.args += dtc.function.arguments;
                accToolCalls.set(idx, cur);
              }
              if (choice?.finish_reason) finishReason = mapFinishReason(choice.finish_reason);
              if (chunk.usage) {
                promptTokens = chunk.usage.prompt_tokens ?? promptTokens;
                completionTokens = chunk.usage.completion_tokens ?? completionTokens;
              }
            }
            // Bridge: convert call spans the model hid in its held-back text;
            // anything that turns out not to be a call is flushed as prose.
            const validNames = toolNamesFromBody(body);
            const bridged = holding ? extractToolCalls(pending, validNames) : { calls: [], text: pending };
            if (bridged.calls.length === 0) {
              pushText(pending);
            } else {
              pushText(bridged.text);
              for (const [i, c] of bridged.calls.entries()) {
                controller.enqueue({
                  type: 'tool-call',
                  toolCallType: 'function',
                  toolCallId: `${cfg.id}-bridge-${Date.now()}-${i}`,
                  toolName: c.name,
                  args: sanitizeToolArgs(c.args),
                });
              }
              if (finishReason === 'stop') finishReason = 'tool-calls';
            }

            for (const [idx, tc] of [...accToolCalls.entries()].sort((a, b) => a[0] - b[0])) {
              if (!tc.name) continue;
              controller.enqueue({
                type: 'tool-call',
                toolCallType: 'function',
                toolCallId: tc.id ?? `${cfg.id}-${Date.now()}-${idx}`,
                toolName: tc.name,
                args: sanitizeToolArgs(tc.args),
              });
              if (finishReason === 'stop') finishReason = 'tool-calls';
            }
            controller.enqueue({
              type: 'finish',
              finishReason,
              usage: {
                promptTokens: promptTokens || estimateTokens(body.messages as never),
                completionTokens,
              },
            });
            controller.close();
          } catch (err) {
            controller.enqueue({ type: 'error', error: err });
            controller.close();
          }
        },
      });
      return { stream, rawCall: { rawPrompt: body, rawSettings: {} } };
    },
  };

  return provider;
}
