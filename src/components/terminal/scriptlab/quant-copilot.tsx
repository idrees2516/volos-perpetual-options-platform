'use client';

// ─────────────────────────────────────────────────────────────────────────────
// quant-copilot — the "Quant 2.0" desk: a slide-over copilot for the Script
// Lab that works like the reference video. The user drops a brief (typed or
// SPOKEN), Quant builds a plan card, loads the base strategy, runs the
// backtest loop with in-sample/out-of-sample honesty, then Monte Carlo —
// narrating progress as orange streaming pills, with a teal "Quant is
// controlling your chart" pill whenever it moves the studio.
//
// Tool results can carry clientAction(s): Auto mode applies them instantly,
// Manual mode shows Apply buttons. The chart's trade markers are "Quant's
// drawings" and can be toggled off from here.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import {
  Sparkles, Mic, MicOff, Square, Send, X, Eye, EyeOff, Zap, Hand,
  Play, RefreshCw, Coins,
} from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { MarkdownLite } from '@/components/terminal/copilot/markdown-lite';
import type { QuantClientAction, QuantPlanData } from '@/lib/ai/quant-types';

/** video-style narration for each tool while it runs */
const TOOL_LABELS: Record<string, string> = {
  quant_catalog: 'Reading the strategy catalog',
  quant_plan: 'Turning your brief into a plan',
  quant_load: 'Loading the strategy onto your chart',
  quant_backtest: 'Running the backtest',
  quant_sweep: 'Sweeping settings in-sample',
  quant_loop: 'Running the Backtest Loop',
  quant_loop_status: 'Scoring the attempts',
  quant_montecarlo: 'Running Monte Carlo',
};

const SUGGESTIONS = [
  'Backtest opening range breakout on bitcoin 15m, profit factor at least 1.2, win rate at least 40%, $25,000 capital',
  'Sweep the settings of the chart strategy and tell me what holds up out of sample',
  'Run Monte Carlo on the best variant — can it survive a 10% drawdown limit?',
];

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function fmtUsd(v: number): string {
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

// ── compact result cards (numbers from the engines, never the model) ────────

function ResultCard({ tool, result }: { tool: string; result: unknown }) {
  const r = result as Record<string, unknown> | null | undefined;
  if (!r || typeof r !== 'object') return null;
  if (tool === 'quant_backtest' && r.stats) {
    const s = r.stats as Record<string, number>;
    const wf = r.walkForward as { heldUp: boolean; score: number } | undefined;
    return (
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-300">
        <span>NET <b className={s.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{fmtUsd(s.netProfit)}</b></span>
        <span>WR <b className="text-zinc-100">{s.winRate.toFixed(1)}%</b></span>
        <span>PF <b className="text-zinc-100">{s.profitFactor.toFixed(3)}</b></span>
        <span>DD <b className="text-amber-300">{s.maxDrawdownPct.toFixed(2)}%</b></span>
        <span>TRADES <b className="text-zinc-100">{s.trades}</b></span>
        {wf && <span>OOS <b className={wf.heldUp ? 'text-emerald-400' : 'text-rose-400'}>{wf.heldUp ? 'held up' : `missed · ${wf.score}/100`}</b></span>}
      </div>
    );
  }
  if (tool === 'quant_montecarlo' && r.monteCarlo) {
    const m = r.monteCarlo as Record<string, number>;
    return (
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-300">
        <span>P(profit) <b className="text-emerald-400">{m.pProfit.toFixed(1)}%</b></span>
        <span>MEDIAN <b className="text-zinc-100">{fmtUsd(m.medianNet)}</b></span>
        <span>P95 DD <b className="text-amber-300">{m.p95DdPct.toFixed(1)}%</b></span>
        <span>RUIN <b className="text-rose-400">{m.riskOfRuinPct.toFixed(1)}%</b></span>
      </div>
    );
  }
  if (tool === 'quant_sweep' && Array.isArray(r.variants)) {
    const vs = r.variants as Array<{ id: string; score: number; heldUp: boolean }>;
    const best = [...vs].sort((a, b) => b.score - a.score)[0];
    if (!best) return <div className="font-mono text-[10px] text-zinc-500">sweep found nothing that compiles</div>;
    return (
      <div className="font-mono text-[10px] text-zinc-300">
        best settings: <b className="text-zinc-100">{best.id}</b> · {best.score}/100 ·{' '}
        <b className={best.heldUp ? 'text-emerald-400' : 'text-rose-400'}>{best.heldUp ? 'held up OOS' : 'in-sample only'}</b>
      </div>
    );
  }
  if (tool === 'quant_loop_status') {
    const best = r.best as { label: string; score: number; heldUp: boolean } | null;
    if (!best) return null;
    return (
      <div className="font-mono text-[10px] text-zinc-300">
        best: <b className="text-zinc-100">{best.label}</b> · {best.score}/100 ·{' '}
        <b className={best.heldUp ? 'text-emerald-400' : 'text-rose-400'}>{best.heldUp ? 'held up OOS' : 'curve fit'}</b>
      </div>
    );
  }
  return null;
}

// ── the plan card (the video's brief → plan) ────────────────────────────────

function PlanCard({ plan, onRunLoop, running }: { plan: QuantPlanData; onRunLoop: () => void; running: boolean }) {
  return (
    <div className="rounded-xl border border-teal-800/50 bg-gradient-to-b from-teal-950/30 to-zinc-950/60 p-3">
      <div className="mb-2 flex items-center gap-1.5">
        <Coins className="h-3.5 w-3.5 text-teal-400" />
        <span className="text-[11px] font-bold tracking-tight text-zinc-100">The plan</span>
        <span className="ml-auto font-mono text-[9px] text-zinc-500">{plan.symbol} {plan.tf} · {plan.bars} bars</span>
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {[
          `PF ≥ ${plan.criteria.minProfitFactor}`,
          `WR ≥ ${plan.criteria.minWinRatePct}%`,
          `DD ≤ ${plan.criteria.maxDrawdownPct}%`,
          `≥ ${plan.criteria.minTrades} trades`,
        ].map((c) => (
          <span key={c} className="rounded-full bg-teal-950/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-teal-300 ring-1 ring-teal-800/50">{c}</span>
        ))}
      </div>
      <div className="mb-2 grid grid-cols-3 gap-1 font-mono text-[9px] text-zinc-400">
        <span className="rounded bg-zinc-900/70 px-1.5 py-1 text-center">{fmtUsd(plan.capital)}<br /><span className="text-zinc-600">capital</span></span>
        <span className="rounded bg-zinc-900/70 px-1.5 py-1 text-center">{plan.equityPct}%<br /><span className="text-zinc-600">equity</span></span>
        <span className="rounded bg-zinc-900/70 px-1.5 py-1 text-center">max {plan.maxEntries}<br /><span className="text-zinc-600">entries</span></span>
      </div>
      <p className="mb-2 text-[10px] leading-relaxed text-zinc-500">
        Settings are tuned in-sample on {Math.round(plan.trainPct * 100)}% of the window; the rest is held back —
        out-of-sample only judges. {plan.attempts} attempts, up to {Math.max(1, Math.round(plan.attempts * 0.5))}h of loop time.
      </p>
      <button
        onClick={onRunLoop}
        disabled={running}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-500/90 px-2 py-1.5 text-[11px] font-bold text-zinc-950 transition hover:bg-teal-400 disabled:opacity-50"
      >
        <Play className="h-3 w-3" />
        {running ? 'Loop running…' : 'Run the loop'}
      </button>
    </div>
  );
}

// ── the copilot ─────────────────────────────────────────────────────────────

export function QuantCopilot() {
  const quantOpen = useScriptLab((s) => s.quantOpen);
  const quantAuto = useScriptLab((s) => s.quantAuto);
  const showQuantDrawings = useScriptLab((s) => s.showQuantDrawings);
  const quantControlling = useScriptLab((s) => s.quantControlling);
  const quantPlan = useScriptLab((s) => s.quantPlan);
  const loopRunning = useScriptLab((s) => s.loopJob?.status === 'running');
  const loopPhase = useScriptLab((s) => s.loopJob?.phase ?? null);
  const toggleQuantOpen = useScriptLab((s) => s.toggleQuantOpen);
  const setQuantAuto = useScriptLab((s) => s.setQuantAuto);
  const toggleQuantDrawings = useScriptLab((s) => s.toggleQuantDrawings);
  const setQuantPlan = useScriptLab((s) => s.setQuantPlan);
  const applyQuantAction = useScriptLab((s) => s.applyQuantAction);

  // Manual mode: actions landed but not applied yet
  const [pendingActions, setPendingActions] = useState<Array<{ action: QuantClientAction; key: string }>>([]);
  const [doneKeys, setDoneKeys] = useState<Set<string>>(new Set());

  // voice (degrades to typing when the browser has no SpeechRecognition)
  const [listening, setListening] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceSupported = useMemo(
    () => typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window),
    [],
  );

  const scrollRef = useRef<HTMLDivElement>(null);

  // the turn-finished bridge: collect clientActions + the plan from the
  // finished message (event callback — safe to set state / drive the store)
  const onTurnFinished = useCallback((m: { parts?: Array<{ type: string; toolInvocation?: { toolName: string; state: string; result?: unknown } }> }) => {
    const st = useScriptLab.getState();
    const actions: QuantClientAction[] = [];
    let plan: QuantPlanData | null = null;
    for (const part of m.parts ?? []) {
      if (part.type !== 'tool-invocation' || !part.toolInvocation) continue;
      const inv = part.toolInvocation;
      if (inv.state !== 'result' || !inv.result) continue;
      const res = inv.result as Record<string, unknown>;
      if (inv.toolName === 'quant_plan' && res.plan) plan = res.plan as QuantPlanData;
      if (Array.isArray(res.clientActions)) actions.push(...(res.clientActions as QuantClientAction[]));
      else if (res.clientAction) actions.push(res.clientAction as QuantClientAction);
    }
    if (plan) st.setQuantPlan(plan);
    if (st.quantAuto) {
      actions.forEach((a) => st.applyQuantAction(a));
    } else if (actions.length > 0) {
      setPendingActions((prev) => [...prev, ...actions.map((a, i) => ({ action: a, key: `${Date.now()}-${i}-${a.type}` }))]);
      setDoneKeys(new Set());
    }
  }, []);

  const { messages, input, handleInputChange, handleSubmit, isLoading, stop, append, error, setInput } =
    useChat({ api: '/api/ai/quant', onFinish: onTurnFinished });

  // keep the transcript pinned to the bottom
  const lastLen = messages[messages.length - 1]?.parts?.length ?? messages.length;
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastLen, pendingActions.length, quantPlan]);

  // fresh studio snapshot on every request (no stale closures)
  const ctxBody = useCallback(() => ({ context: useScriptLab.getState().quantSnapshot() }), []);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSubmit(e, { body: ctxBody() });
  };
  const ask = useCallback(
    (q: string) => {
      if (isLoading || !q.trim()) return;
      void append({ role: 'user', content: q }, { body: ctxBody() });
    },
    [isLoading, append, ctxBody],
  );

  // ── voice input ───────────────────────────────────────────────────────────
  const stopVoice = useCallback(() => {
    recRef.current?.stop();
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setListening(false);
  }, []);

  const startVoice = useCallback(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      setInput(text.trim());
    };
    rec.onend = () => stopVoice();
    rec.onerror = () => stopVoice();
    recRef.current = rec;
    setElapsed(0);
    setListening(true);
    rec.start();
    timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
  }, [setInput, stopVoice]);

  // ── live status pills: tools in flight + the loop's own phase ─────────────
  const livePills = useMemo(() => {
    const pills: Array<{ label: string; tone: 'working' | 'loop' }> = [];
    if (isLoading) {
      const last = [...messages].reverse().find((m) => m.role === 'assistant');
      const seen = new Set<string>();
      for (const part of (last?.parts ?? []) as Array<{ type: string; toolInvocation?: { toolName: string; state: string } }>) {
        if (part.type !== 'tool-invocation' || !part.toolInvocation) continue;
        const inv = part.toolInvocation;
        if (inv.state === 'result' || seen.has(inv.toolName)) continue;
        seen.add(inv.toolName);
        const label = TOOL_LABELS[inv.toolName];
        if (label) pills.push({ label, tone: 'working' });
      }
      if (pills.length === 0) pills.push({ label: 'Thinking', tone: 'working' });
    }
    if (loopRunning && loopPhase) pills.push({ label: `Backtest Loop · ${loopPhase}`, tone: 'loop' });
    return pills;
  }, [isLoading, messages, loopRunning, loopPhase]);

  const controlling = quantControlling && (isLoading || loopRunning);

  if (!quantOpen) return null;

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-[340px] max-w-[92vw] flex-col border-l border-zinc-800/70 bg-[#070a0f]/95 backdrop-blur">
      {/* header */}
      <div className="flex items-center gap-1.5 border-b border-zinc-800/70 px-3 py-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-teal-500/15 ring-1 ring-teal-500/30">
          <Sparkles className="h-3.5 w-3.5 text-teal-400" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-bold tracking-tight text-zinc-100">Quant</div>
          <div className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">strategy copilot · free ai via omniroute</div>
        </div>

        {/* Auto / Manual */}
        <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
          <button
            onClick={() => setQuantAuto(true)}
            title="Auto — Quant applies its actions to your chart instantly"
            className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase transition ${quantAuto ? 'bg-teal-500/20 text-teal-300' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <Zap className="h-2.5 w-2.5" /> Auto
          </button>
          <button
            onClick={() => setQuantAuto(false)}
            title="Manual — Quant proposes, you Apply"
            className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase transition ${!quantAuto ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <Hand className="h-2.5 w-2.5" /> Manual
          </button>
        </div>

        {/* Quant's drawings */}
        <button
          onClick={toggleQuantDrawings}
          title={showQuantDrawings ? "Hide Quant's drawings (trade markers)" : "Show Quant's drawings (trade markers)"}
          className={`rounded-lg border p-1 transition ${showQuantDrawings ? 'border-teal-700/50 bg-teal-950/50 text-teal-300' : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300'}`}
        >
          {showQuantDrawings ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
        </button>
        <button onClick={toggleQuantOpen} className="rounded-lg border border-zinc-800 bg-zinc-950 p-1 text-zinc-500 transition hover:text-zinc-200" title="Close">
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* "Quant is controlling your chart" */}
      {controlling && (
        <div className="flex items-center gap-1.5 border-b border-teal-900/40 bg-teal-950/30 px-3 py-1.5">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-400" />
          <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-teal-300">Quant is controlling your chart</span>
        </div>
      )}

      {/* transcript */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3">
        {messages.length === 0 && (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 px-3 py-2.5">
              <p className="text-[11.5px] leading-relaxed text-zinc-300">
                I&apos;m <b className="text-teal-300">Quant</b> — give me a brief and I&apos;ll build the plan, run the
                backtest loop in-sample and out-of-sample, then stress the best variant with Monte Carlo. Numbers come
                from the engines, never from me.
              </p>
            </div>
            {quantPlan && <PlanCard plan={quantPlan} onRunLoop={() => applyQuantAction({ type: 'start_loop' })} running={loopRunning} />}
            <div className="space-y-1">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="w-full rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-2.5 py-1.5 text-left text-[10.5px] leading-snug text-zinc-400 transition hover:border-teal-700/50 hover:text-zinc-200"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[88%] rounded-xl rounded-br-sm bg-teal-950/60 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-teal-50 ring-1 ring-teal-800/50">
                {typeof m.content === 'string' ? m.content : ''}
              </div>
            </div>
          ) : (
            <div key={m.id} className="space-y-1.5">
              {(m.parts ?? []).map((part, i) => {
                if (part.type === 'text' && part.text.trim().length > 0) {
                  return (
                    <div key={i} className="rounded-xl rounded-bl-sm border border-zinc-800/70 bg-zinc-900/40 px-2.5 py-2">
                      <MarkdownLite text={part.text} compact />
                    </div>
                  );
                }
                if (part.type === 'tool-invocation') {
                  const inv = part.toolInvocation;
                  const done = inv.state === 'result';
                  const res = done ? (inv.result as Record<string, unknown> | undefined) : undefined;
                  const card = done && res ? <ResultCard tool={inv.toolName} result={res} /> : null;
                  if (!card) return null;
                  return (
                    <div key={i} className="rounded-lg border border-zinc-800/60 bg-zinc-950/70 px-2.5 py-1.5">
                      {card}
                    </div>
                  );
                }
                return null;
              })}
            </div>
          ),
        )}

        {/* streaming status pills (the video's orange task states) */}
        {livePills.length > 0 && (
          <div className="space-y-1">
            {livePills.map((p, i) => (
              <div
                key={`${p.label}-${i}`}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1 ${
                  p.tone === 'loop' ? 'bg-amber-950/50 ring-amber-700/40' : 'bg-orange-950/40 ring-orange-700/40'
                }`}
              >
                <RefreshCw className="h-2.5 w-2.5 animate-spin text-orange-400" />
                <span className="font-mono text-[9.5px] font-bold text-orange-300">{p.label}…</span>
              </div>
            ))}
          </div>
        )}

        {/* Manual mode: Apply buttons */}
        {pendingActions.filter((p) => !doneKeys.has(p.key)).length > 0 && (
          <div className="space-y-1 rounded-xl border border-amber-800/40 bg-amber-950/20 p-2">
            <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-amber-400/80">Quant proposes</div>
            {pendingActions
              .filter((p) => !doneKeys.has(p.key))
              .map(({ action, key }) => (
                <div key={key} className="flex items-center gap-2 rounded-lg bg-zinc-950/70 px-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-zinc-300">
                    {action.reason ?? action.type.replace(/_/g, ' ')}
                  </span>
                  <button
                    onClick={() => {
                      applyQuantAction(action);
                      setDoneKeys((prev) => new Set(prev).add(key));
                    }}
                    className="rounded-md bg-amber-500/90 px-2 py-0.5 text-[9.5px] font-bold text-zinc-950 transition hover:bg-amber-400"
                  >
                    Apply
                  </button>
                </div>
              ))}
          </div>
        )}

        {error && (
          <div className="rounded-md border border-rose-900/60 bg-rose-950/30 px-2.5 py-2 text-[10.5px] text-rose-300">
            {error.message || 'the copilot hit an error — try again'}
          </div>
        )}

        <div className="px-0.5 pt-1 text-[8.5px] leading-relaxed text-zinc-600">
          Quant can make mistakes. Verify every number against the chart and the backtest panel.
        </div>
      </div>

      {/* plan card pinned above the composer once a plan exists */}
      {quantPlan && messages.length > 0 && (
        <div className="border-t border-zinc-800/70 px-3 py-2">
          <PlanCard plan={quantPlan} onRunLoop={() => applyQuantAction({ type: 'start_loop' })} running={loopRunning} />
        </div>
      )}

      {/* composer */}
      <form onSubmit={submit} className="border-t border-zinc-800/70 p-2">
        {/* voice bar */}
        {listening && (
          <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-orange-700/40 bg-orange-950/30 px-2.5 py-2">
            <span className="flex h-4 items-end gap-0.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="w-0.5 animate-pulse rounded-full bg-orange-400"
                  style={{ height: `${6 + ((i * 5 + elapsed * 3) % 10)}px`, animationDelay: `${i * 120}ms` }}
                />
              ))}
            </span>
            <span className="font-mono text-[10px] text-orange-300">
              listening · {String(Math.floor(elapsed / 60)).padStart(1, '0')}:{String(elapsed % 60).padStart(2, '0')}
            </span>
            <button type="button" onClick={stopVoice} className="ml-auto rounded-lg bg-zinc-800 p-1 text-zinc-300 transition hover:bg-zinc-700" title="Stop">
              <Square className="h-3 w-3" />
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-500/90 p-1 text-zinc-950 transition hover:bg-teal-400"
              title="Send"
            >
              <Send className="h-3 w-3" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-1.5">
          <button
            type="button"
            onClick={listening ? stopVoice : startVoice}
            disabled={!voiceSupported}
            title={voiceSupported ? (listening ? 'Stop listening' : 'Speak your brief') : 'voice not supported in this browser'}
            className={`rounded-lg border p-1.5 transition disabled:opacity-40 ${
              listening ? 'border-orange-700/50 bg-orange-950/50 text-orange-300' : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-teal-300'
            }`}
          >
            {voiceSupported ? (listening ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />) : <MicOff className="h-3.5 w-3.5" />}
          </button>
          <textarea
            value={input}
            onChange={handleInputChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e as unknown as React.FormEvent, { body: ctxBody() });
              }
            }}
            rows={2}
            placeholder={voiceSupported ? 'Type or speak a brief — e.g. "backtest ORB on ETH 15m with PF ≥ 1.2"' : 'Type a brief — e.g. "backtest ORB on ETH 15m with PF ≥ 1.2"'}
            className="min-h-[38px] flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:border-teal-700/60 focus:outline-none"
          />
          {isLoading ? (
            <button type="button" onClick={() => stop()} className="rounded-lg border border-rose-800/50 bg-rose-950/40 p-1.5 text-rose-300 transition hover:bg-rose-950/70" title="Stop">
              <Square className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} className="rounded-lg bg-teal-500/90 p-1.5 text-zinc-950 transition hover:bg-teal-400 disabled:opacity-40" title="Send">
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
