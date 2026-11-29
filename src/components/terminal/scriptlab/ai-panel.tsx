'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab — AiPanel. The strategy copilot, now a first-class studio tab
// (AI Desk, directly below the OpenAlgoCharts chart) and still embedded in
// the Pine editor tab. Describe an indicator or strategy in plain English
// and the desk model writes VolScript — grounded in the live dataset
// (symbol, timeframe, orderflow natives). Translate Pine → VolScript and
// RESOLVE issues in the script through the VERIFIED resolver: the server
// compiles every AI attempt on the live bars and loops the errors back to
// the model until it runs clean, so the code that lands here is code that
// works. One click moves generated code straight into the editor and
// applies it to the chart above.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, Loader2, Play, FileInput, Wand2, BookOpenText, RefreshCcw, MessageSquareText, BrainCircuit, BadgeCheck, Repeat, BarChart3, Trash2 } from 'lucide-react';
import { useScriptLab, type ChatMessage } from '@/stores/scriptlab-store';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CodeBlock } from './code-editor';
import { ScrollArea } from '@/components/ui/scroll-area';

// ── the probability report card (study mode) ─────────────────────────────────

function StudyCard({ m, onApply }: { m: ChatMessage; onApply: (code: string) => void }) {
  const { deleteChatMessage } = useScriptLab();
  const s = m.study;
  if (!s) return null;
  const st = s.stats;
  const range = st.from && st.to
    ? `${new Date(st.from).toISOString().slice(0, 10)} – ${new Date(st.to).toISOString().slice(0, 10)}`
    : 'no occurrences on this window';
  const drift = Math.abs(st.drift) < 8 ? 'no clear drift' : `drifting ${st.drift > 0 ? 'up' : 'down'} ${Math.abs(st.drift).toFixed(0)} pts`;
  return (
    <div className="mt-1.5 rounded-lg border border-teal-700/50 bg-teal-950/15 p-2 ring-1 ring-teal-500/20">
      <div className="flex items-center gap-1.5">
        <BarChart3 className="h-3 w-3 text-teal-300" />
        <p className="truncate font-mono text-[10.5px] font-bold text-teal-200">{s.title}</p>
        <span className="ml-auto font-mono text-[8px] text-zinc-500">{s.symbol} {s.tf} · {s.bars} bars</span>
      </div>

      {/* headline numbers */}
      <div className="mt-1.5 grid grid-cols-3 gap-1">
        <div className="rounded border border-teal-800/40 bg-zinc-950/60 px-1.5 py-1">
          <p className="text-[7px] font-bold uppercase tracking-wider text-zinc-600">hit rate</p>
          <p className="font-mono text-[13px] font-bold text-teal-300">{st.rate.toFixed(1)}%</p>
        </div>
        <div className="rounded border border-zinc-800/60 bg-zinc-950/60 px-1.5 py-1">
          <p className="text-[7px] font-bold uppercase tracking-wider text-zinc-600">95% range</p>
          <p className="font-mono text-[11px] font-semibold text-zinc-200">{st.ciLow.toFixed(0)}–{st.ciHigh.toFixed(0)}%</p>
        </div>
        <div className="rounded border border-zinc-800/60 bg-zinc-950/60 px-1.5 py-1">
          <p className="text-[7px] font-bold uppercase tracking-wider text-zinc-600">episodes</p>
          <p className="font-mono text-[11px] font-semibold text-zinc-200">{st.n}</p>
        </div>
      </div>

      {/* stability + sample */}
      <p className="mt-1.5 font-mono text-[8.5px] leading-relaxed text-zinc-400">
        <span className="font-bold text-zinc-300">STABILITY:</span> older half {st.olderHalf.rate.toFixed(0)}% → newer half {st.newerHalf.rate.toFixed(0)}% · {drift}
      </p>
      <p className="font-mono text-[8.5px] text-zinc-500">{range} · horizon {s.horizonBars} bars · {st.hits}/{st.n} hits</p>

      {/* per-month breakdown */}
      {st.byMonth.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[8px] text-zinc-500">
          {st.byMonth.map((b) => (
            <span key={b.label} title={`${b.hits}/${b.n} hits in ${b.label}`}>
              <span className="text-zinc-400">{b.label}</span>{' '}
              <span className={b.rate >= st.rate ? 'text-emerald-400' : 'text-rose-400'}>{b.rate.toFixed(0)}%</span>
              <span className="text-zinc-600">({b.n})</span>
            </span>
          ))}
        </div>
      )}

      <p className="mt-1.5 text-[8px] italic leading-relaxed text-zinc-600">
        Historical frequency, not a prediction.
      </p>

      {/* actions — the video's "</> Turn into an indicator" + "Delete" */}
      <div className="mt-1.5 flex gap-1.5">
        <Button
          size="sm"
          className="h-6 gap-1 bg-teal-600 px-2 text-[9px] font-bold text-zinc-950 hover:bg-teal-500"
          onClick={() => onApply(s.code)}
          title="The study script is verified — apply it to the chart (Event marks below bars, Hit marks above bars)"
        >
          <Play className="h-2.5 w-2.5" /> turn into an indicator
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-6 gap-1 border-zinc-800 bg-zinc-950 px-2 text-[9px] text-zinc-400"
          onClick={() => deleteChatMessage(m.id)}
          title="Delete this report"
        >
          <Trash2 className="h-2.5 w-2.5" /> delete
        </Button>
      </div>
    </div>
  );
}

type Mode = 'generate' | 'explain' | 'improve' | 'translate' | 'fix';

interface ProvidersReply {
  active?: string;
  model?: string;
  zai?: { source?: string; envConfigured?: boolean; model?: string };
}

const QUICK_PROMPTS = [
  { label: 'RSI + volume strategy', text: 'Write a strategy that enters long when RSI(14) crosses back above 30 and taker buy ratio is above 0.5, with a 2-ATR stop. Plot the RSI too.' },
  { label: 'Bollinger squeeze', text: 'Write an indicator that detects Bollinger squeeze (bb width at its 100-bar low) and marks breakout bars with triangles.' },
  { label: 'Delta divergence', text: 'Write an indicator that flags divergence between price making new 20-bar highs while cvd fails to make new 20-bar highs.' },
  { label: 'Mean reversion', text: 'Write a mean-reversion strategy: enter long when the 20-bar z-score is below -2, exit at the mean or via 3-ATR stop.' },
];

export function AiPanel() {
  const {
    chat, aiBusy, aiResolveBusy, aiDiagnostics, aiSend, aiStudy, loadScript, rerun, bars, symbol, tf, scriptCode, scriptName, result,
    loopJob, loopStarting, startLoop, setOptimizeView,
  } = useScriptLab();
  const [prompt, setPrompt] = useState('');
  /** when true the textarea holds Pine source, and Enter → verified translate */
  const [pineMode, setPineMode] = useState(false);
  /** when true the prompt is a market question, and Enter → probability report */
  const [studyMode, setStudyMode] = useState(false);
  const [provider, setProvider] = useState<ProvidersReply | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chat, aiBusy, aiResolveBusy]);

  // the Z.ai configuration is visible right on the desk: which backend
  // answers, which model, where its credentials come from
  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai/providers')
      .then((r) => r.json())
      .then((j: ProvidersReply) => { if (!cancelled) setProvider(j); })
      .catch(() => { /* badge degrades to the static footer */ });
    return () => { cancelled = true; };
  }, []);

  const busy = aiBusy || aiResolveBusy;
  const loopRunning = loopJob?.status === 'running';

  const send = (mode: Mode, text?: string, useCurrentCode = false) => {
    // the prompt box's content backs generate/translate when no explicit text
    const body = text ?? ((mode === 'generate' || mode === 'translate') ? prompt : '');
    if (!body.trim() && !useCurrentCode && !['explain', 'improve', 'fix'].includes(mode)) return;
    if (mode === 'generate' || mode === 'translate') setPrompt('');
    void aiSend(mode, body, useCurrentCode);
  };

  const submit = () => {
    if (studyMode) {
      const q = prompt;
      if (!q.trim()) return;
      setPrompt('');
      void aiStudy(q);
      return;
    }
    send(pineMode ? 'translate' : 'generate');
  };

  const applyCode = (code: string) => {
    // pull a script title out of the declaration if present
    const title = code.match(/(?:indicator|strategy)\("([^"]+)"/)?.[1] ?? 'AI Study';
    loadScript({ name: title, code, category: 'trend', description: 'Generated by the AI desk' });
    if (bars) setTimeout(() => rerun({ code, inputs: {} }), 0);
  };

  // study cards also land here — hoisted above the JSX so StudyCard can use it

  const runLoopFromChat = () => {
    // "⚡ backtest loop" — jump to the Optimize tab's AI-loop view and start improving
    setOptimizeView('loop');
    void startLoop();
  };

  const hasError = !!result && !result.ok;

  const providerLabel = provider
    ? `${provider.active ?? 'zai'} · ${provider.model ?? provider.zai?.model ?? 'glm'} · ${provider.zai?.envConfigured ? 'env' : provider.zai?.source ?? '—'} config`
    : 'zai · glm desk model';

  return (
    <div className="flex h-full min-h-0 flex-col p-2.5">
      {/* header chips */}
      <div className="mb-1.5 flex flex-wrap items-center gap-1">
        {QUICK_PROMPTS.slice(0, 3).map((q) => (
          <button
            key={q.label}
            onClick={() => { setPineMode(false); send('generate', q.text); }}
            disabled={busy}
            className="rounded-full border border-zinc-800 bg-zinc-900/50 px-2 py-0.5 text-[8.5px] text-zinc-400 transition hover:border-teal-700/50 hover:text-teal-300 disabled:opacity-40"
          >
            {q.label}
          </button>
        ))}
        <button
          onClick={() => send('explain', undefined, true)}
          disabled={busy || !scriptCode}
          className="flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/50 px-2 py-0.5 text-[8.5px] text-zinc-400 transition hover:border-violet-700/50 hover:text-violet-300 disabled:opacity-40"
        >
          <BookOpenText className="h-2.5 w-2.5" /> explain current
        </button>
        <button
          onClick={() => send('improve', 'Make this script more robust and better commented.', true)}
          disabled={busy || !scriptCode}
          className="flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/50 px-2 py-0.5 text-[8.5px] text-zinc-400 transition hover:border-violet-700/50 hover:text-violet-300 disabled:opacity-40"
        >
          <Wand2 className="h-2.5 w-2.5" /> improve current
        </button>
        {/* resolve every issue in the current script — verified repair loop */}
        <button
          onClick={() => send('fix')}
          disabled={busy || !scriptCode}
          className="flex items-center gap-1 rounded-full border border-emerald-700/50 bg-emerald-950/40 px-2 py-0.5 text-[8.5px] text-emerald-300 transition hover:bg-emerald-900/50 disabled:opacity-40"
          title="Send the script + its issues to the AI resolver — every attempt is compiled on the live dataset until it runs clean, then auto-applied"
        >
          <BadgeCheck className="h-2.5 w-2.5" /> resolve issues
        </button>
        {/* fix the compile error straight from the chat */}
        {hasError && (
          <button
            onClick={() => send('fix')}
            disabled={busy || !scriptCode}
            className="flex items-center gap-1 rounded-full border border-rose-700/50 bg-rose-950/50 px-2 py-0.5 text-[8.5px] text-rose-300 transition hover:bg-rose-900/50 disabled:opacity-40"
            title={`line ${result?.error?.line ?? '?'}: ${result?.error?.message ?? 'compile error'}`}
          >
            <Wand2 className="h-2.5 w-2.5" /> fix line {result?.error?.line ?? '?'}
          </button>
        )}
        {/* the backtest loop — the desk improves the applied strategy autonomously */}
        <button
          onClick={runLoopFromChat}
          disabled={busy || loopStarting || loopRunning || !scriptCode}
          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8.5px] font-bold transition disabled:opacity-40 ${
            loopRunning
              ? 'border-violet-500/60 bg-violet-950/60 text-violet-300'
              : 'border-violet-800/50 bg-violet-950/40 text-violet-300 hover:bg-violet-900/50'
          }`}
          title="Run the backtest loop on the applied strategy — the desk writes improved variants, each scored in-sample AND out-of-sample against your criteria (AI Loop tab)"
        >
          {loopRunning || loopStarting ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Repeat className="h-2.5 w-2.5" />}
          {loopRunning ? 'loop ' + (loopJob?.attempts.length ?? 0) + '/' + ((loopJob?.maxAttempts ?? 0) + 1) : 'backtest loop'}
        </button>
        <button
          onClick={() => setPineMode((v) => !v)}
          disabled={busy}
          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8.5px] transition disabled:opacity-40 ${
            pineMode
              ? 'border-amber-500/60 bg-amber-950/50 text-amber-300'
              : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-amber-700/50 hover:text-amber-300'
          }`}
          title="Paste Pine Script (v4/v5/v6) below — the resolver translates it to VolScript and compiles every attempt on the live dataset until it runs clean"
        >
          <RefreshCcw className="h-2.5 w-2.5" /> translate pine{pineMode ? ' ✓' : ''}
        </button>
        {/* study mode — a market question becomes a probability report card */}
        <button
          onClick={() => { setStudyMode((v) => !v); if (!studyMode) setPineMode(false); }}
          disabled={busy}
          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8.5px] font-bold transition disabled:opacity-40 ${
            studyMode
              ? 'border-teal-500/60 bg-teal-950/60 text-teal-300'
              : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-teal-700/50 hover:text-teal-300'
          }`}
          title="Study mode: ask a market question — the desk writes a verified study (setup marks + outcome marks) and reports the historical hit rate, 95% range and stability; one click turns it into an indicator"
        >
          <BarChart3 className="h-2.5 w-2.5" /> study{studyMode ? ' ✓' : ''}
        </button>
      </div>

      {/* issues the resolver fixed on its way to a clean compile */}
      {aiDiagnostics && aiDiagnostics.length > 0 && (
        <div className="mb-1.5 rounded-md border border-emerald-800/50 bg-emerald-950/20 px-2 py-1">
          <p className="flex items-center gap-1 text-[8.5px] font-semibold text-emerald-300">
            <BrainCircuit className="h-2.5 w-2.5" /> issues resolved by AI
          </p>
          <ul className="mt-0.5 space-y-0.5">
            {aiDiagnostics.map((d, i) => (
              <li key={i} className="font-mono text-[8px] text-zinc-500">
                round {d.round}: {d.line ? `line ${d.line} — ` : ''}{d.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* the agent status pill — what the desk is doing right now (loop narrates here) */}
      {(loopRunning || loopStarting) && (
        <div className="mb-1.5 flex items-center gap-1.5 rounded-md border border-violet-800/50 bg-violet-950/20 px-2 py-1">
          <Loader2 className="h-3 w-3 animate-spin text-violet-400" />
          <p className="text-[9px] font-semibold text-violet-300">
            running the backtest loop
            {loopJob ? ' — attempt ' + loopJob.attempts.length + '/' + (loopJob.maxAttempts + 1) + (loopJob.foundCount ? ' · ' + loopJob.foundCount + ' held up' : '') : ''}
          </p>
        </div>
      )}

      {/* messages */}
      <ScrollArea className="min-h-0 flex-1 rounded-md border border-zinc-800/70 bg-[#07090d]/70">
        <div className="space-y-2 p-2.5">
          {chat.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-4 text-center text-zinc-600">
              <Sparkles className="h-5 w-5 text-violet-400/70" />
              <p className="text-[10.5px] text-zinc-400">the AI writes and repairs VolScript for you</p>
              <p className="max-w-[240px] text-[9px] leading-relaxed text-zinc-600">
                describe any indicator or analysis tool — “mean reversion with 2-ATR stop and delta confirmation”, paste
                Pine Script to translate (verified — it compiles before you see it), ask a market question in{' '}
                <span className="text-teal-300">study</span> mode for a probability report, or hit{' '}
                <span className="text-emerald-300">resolve issues</span> when the script fails.
                Generated code opens in the editor beside this chat and applies to the chart above.
              </p>
            </div>
          )}
          {chat.map((m) => (
            <div key={m.id} className={`flex gap-1.5 ${m.role === 'user' ? 'justify-end' : ''}`}>
              {m.role === 'assistant' && (
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-violet-950/80 text-violet-300 ring-1 ring-violet-500/30">
                  <Sparkles className="h-2.5 w-2.5" />
                </span>
              )}
              <div className={`max-w-[88%] ${m.role === 'user' ? 'rounded-lg bg-teal-950/50 px-2.5 py-1.5 ring-1 ring-teal-500/20' : 'rounded-lg bg-zinc-900/60 px-2.5 py-1.5 ring-1 ring-zinc-800'}`}>
                <p className="whitespace-pre-wrap text-[10px] leading-relaxed text-zinc-300">{m.text}</p>
                {m.study && <StudyCard m={m} onApply={applyCode} />}
                {m.code && (
                  <div className="mt-1.5 space-y-1.5">
                    <CodeBlock code={m.code} maxH={180} />
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        className="h-6 gap-1 bg-teal-600 px-2 text-[9px] font-semibold text-zinc-950 hover:bg-teal-500"
                        onClick={() => applyCode(m.code as string)}
                      >
                        <Play className="h-2.5 w-2.5" /> open &amp; run
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 gap-1 border-zinc-800 bg-zinc-950 px-2 text-[9px]"
                        onClick={() => applyCode(m.code as string)}
                      >
                        <FileInput className="h-2.5 w-2.5" /> editor
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          {aiBusy && (
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
              <Loader2 className="h-3 w-3 animate-spin text-violet-400" />
              {studyMode ? 'measuring the study on the live dataset…' : 'the desk is writing VolScript…'}
            </div>
          )}
          {aiResolveBusy && (
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
              <Loader2 className="h-3 w-3 animate-spin text-emerald-400" />
              the AI is resolving script issues — each attempt is compiled on the live {symbol} {tf} dataset…
            </div>
          )}
          <div ref={endRef} />
        </div>
      </ScrollArea>

      {/* input */}
      <div className="relative mt-1.5">
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={
            studyMode
              ? 'ask a market question — e.g. “how often does a 20-bar high breakout follow through by 1 ATR within 12 bars?” (Enter → probability report)'
              : pineMode
                ? 'paste the Pine Script source here… (Enter → translate & verify)'
                : 'describe an indicator or strategy… (Enter to send)'
          }
          aria-label={studyMode ? 'market question for a probability report' : pineMode ? 'Pine Script source to translate' : 'AI prompt'}
          className={`min-h-[54px] resize-none border-zinc-800 bg-zinc-950 pr-16 text-[10.5px] ${
            studyMode ? 'border-teal-700/50' : pineMode ? 'font-mono border-amber-700/40' : ''
          }`}
        />
        <Button
          size="sm"
          className={`absolute bottom-1.5 right-1.5 h-7 gap-1 px-2.5 text-[10px] font-semibold text-white ${
            studyMode ? 'bg-teal-600 hover:bg-teal-500' : pineMode ? 'bg-amber-600 hover:bg-amber-500' : 'bg-violet-600 hover:bg-violet-500'
          }`}
          onClick={submit}
          disabled={busy || !prompt.trim()}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
          {studyMode ? 'study' : pineMode ? 'translate' : 'send'}
        </Button>
      </div>
      <p className="mt-1 flex items-center gap-1 text-[8px] text-zinc-700">
        <MessageSquareText className="h-2.5 w-2.5" /> {providerLabel} · grounded on {symbol} {tf} · {bars?.length ?? 0} bars · Pine-v5-style VolScript
        {scriptName ? ` · editing “${scriptName}”` : ''}
      </p>
    </div>
  );
}
