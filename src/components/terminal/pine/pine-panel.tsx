'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Pine Lab — the panel below the chart: the Pine v6 editor (with the input
// form generated from the compiled program's input declarations), the
// backtest results and performance analytics (shared with the VolScript
// studio), the TradeIQ library browser, and the dataset provenance tab.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Braces, LineChart, Gauge, Library, Database, Play, Save, Trash2, CircleCheck, CircleX } from 'lucide-react';
import { usePineLab, type PineTab } from '@/stores/pine-store';
import { PINE_CATEGORIES, BUILTIN_PINE_SCRIPTS } from '@/lib/pinewasm/library';
import { BacktestPanel } from '@/components/terminal/scriptlab/backtest-panel';
import { PerformancePanel } from '@/components/terminal/scriptlab/performance-panel';
import { CodeEditor } from '@/components/terminal/scriptlab/code-editor';
import { pushPineScriptToChart } from '@/components/terminal/chartdesk/pine-bridge';
import type { RunResult } from '@/lib/scriptlang/types';

const TABS: { key: PineTab; label: string; icon: React.ReactNode }[] = [
  { key: 'editor', label: 'Pine Editor', icon: <Braces className="h-3 w-3" /> },
  { key: 'backtest', label: 'Backtest', icon: <LineChart className="h-3 w-3" /> },
  { key: 'performance', label: 'Performance', icon: <Gauge className="h-3 w-3" /> },
  { key: 'library', label: 'TradeIQ Library', icon: <Library className="h-3 w-3" /> },
  { key: 'data', label: 'Dataset', icon: <Database className="h-3 w-3" /> },
];

function InputForm({ result, inputs, onInput }: {
  result: RunResult | null;
  inputs: Record<string, number | boolean | string>;
  onInput: (key: string, value: number | boolean | string) => void;
}) {
  if (!result?.ok || result.inputs.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/70 bg-zinc-950/40 px-2.5 py-1.5">
      {result.inputs.map((inp) => (
        <label key={inp.key} className="flex items-center gap-1.5 text-[9px] text-zinc-500">
          <span className="uppercase tracking-wider">{inp.title}</span>
          {inp.type === 'bool' ? (
            <input
              type="checkbox"
              checked={Boolean(inputs[inp.key] ?? inp.def)}
              onChange={(e) => onInput(inp.key, e.target.checked)}
              className="h-3 w-3 accent-teal-500"
            />
          ) : (
            <input
              type={inp.type === 'int' || inp.type === 'float' ? 'number' : 'text'}
              value={String(inputs[inp.key] ?? inp.def)}
              min={inp.minval}
              max={inp.maxval}
              step={inp.step ?? (inp.type === 'int' ? 1 : undefined)}
              onChange={(e) => onInput(inp.key, inp.type === 'int' || inp.type === 'float' ? Number(e.target.value) : e.target.value)}
              className="h-5 w-[64px] rounded border border-zinc-800 bg-zinc-950 px-1 font-mono text-[9px] text-zinc-200 outline-none focus:border-teal-600"
            />
          )}
        </label>
      ))}
    </div>
  );
}

function EditorTab() {
  const {
    scriptName, scriptCode, scriptCategory, scriptDescription, result, inputs, running, scriptDirty,
    setDraft, rerun, setInput, saveScript,
  } = usePineLab();

  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const status = useMemo(() => {
    if (running) return { label: 'compiling…', cls: 'text-teal-300' };
    if (!result) return { label: 'idle', cls: 'text-zinc-500' };
    if (result.ok) return { label: `${result.kind} · ${result.plots.length} plots · ${result.runtimeMs}ms`, cls: 'text-emerald-300' };
    return { label: `line ${result.error?.line ?? '?'} — ${result.error?.message?.slice(0, 70) ?? 'error'}`, cls: 'text-rose-300' };
  }, [result, running]);

  const errorLine = result && !result.ok ? result.error?.line : undefined;

  const onCode = (code: string) => {
    setDraft({ scriptCode: code });
    rerun({ debounceMs: 500 });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* name + category row */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-800/70 bg-zinc-950/40 px-2.5 py-1.5">
        <input
          value={scriptName}
          onChange={(e) => setDraft({ scriptName: e.target.value })}
          className="h-6 w-[170px] rounded border border-zinc-800 bg-zinc-950 px-2 text-[11px] font-semibold text-zinc-100 outline-none focus:border-teal-600"
          placeholder="script name"
        />
        <select
          value={scriptCategory}
          onChange={(e) => setDraft({ scriptCategory: e.target.value })}
          className="h-6 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-[9px] text-zinc-400 outline-none focus:border-teal-600"
        >
          {PINE_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>{c.label}</option>
          ))}
        </select>
        <span className={`font-mono text-[9px] ${status.cls}`}>{status.label}</span>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => rerun({ debounceMs: 0 })}
            className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-teal-300 transition hover:border-teal-600"
            title="Compile & run (Ctrl+Enter in the editor)"
          >
            <Play className="h-3 w-3" /> run
          </button>
          <button
            onClick={() => void pushPineScriptToChart(scriptCode, scriptName)}
            className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-300 transition hover:border-sky-600"
            title="Register this Pine script as a Chart Desk study and open the chart"
          >
            <LineChart className="h-3 w-3" /> chart
          </button>
          <button
            onClick={async () => {
              await saveScript();
              setSaveMsg(scriptDirty ? 'saved' : 'saved');
              if (saveTimer.current) clearTimeout(saveTimer.current);
              saveTimer.current = setTimeout(() => setSaveMsg(null), 1800);
            }}
            className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-300 transition hover:border-zinc-600"
            title="Save to your Pine library"
          >
            <Save className="h-3 w-3" /> {saveMsg ?? 'save'}
          </button>
        </div>
      </div>

      {/* input form generated from the compiled program */}
      <InputForm result={result} inputs={inputs} onInput={setInput} />

      {/* the code */}
      <div className="min-h-0 flex-1 overflow-hidden p-2">
        <CodeEditor code={scriptCode} onChange={onCode} onRun={() => rerun({ debounceMs: 0 })} errorLine={errorLine} />
      </div>
    </div>
  );
}

function LibraryTab() {
  const { loadScript, userScripts, deleteUserScript } = usePineLab();
  const [cat, setCat] = useState('tradeiq-momentum');
  const builtins = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === cat);
  const mine = userScripts.filter((s) => s.category === cat || (cat === 'my-pine'));

  return (
    <div className="flex h-full min-h-0">
      <div className="w-[190px] shrink-0 overflow-y-auto border-r border-zinc-800/70 bg-zinc-950/40 p-1.5">
        {PINE_CATEGORIES.map((c) => {
          const n = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === c.key).length;
          return (
            <button
              key={c.key}
              onClick={() => setCat(c.key)}
              className={`mb-0.5 w-full rounded-md px-2 py-1 text-left text-[9.5px] font-semibold transition ${
                cat === c.key ? 'bg-zinc-800 text-teal-300' : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title={c.description}
            >
              {c.label}
              {n > 0 && <span className="ml-1 rounded-full bg-zinc-800/80 px-1 font-mono text-[8px] text-zinc-400">{n}</span>}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {builtins.map((s) => (
          <button
            key={s.name}
            onClick={() => loadScript(s.name, s.code, s.category, s.description)}
            className="mb-1 w-full rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-2.5 py-1.5 text-left transition hover:border-teal-700/60 hover:bg-zinc-900/60"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-zinc-100">{s.name}</span>
              <span className={`rounded px-1 font-mono text-[7.5px] font-bold uppercase ${s.kind === 'strategy' ? 'bg-amber-950/70 text-amber-300' : 'bg-teal-950/70 text-teal-300'}`}>{s.kind}</span>
            </div>
            <p className="mt-0.5 text-[9px] leading-relaxed text-zinc-500">{s.description}</p>
            {s.source && (
              <p className="mt-0.5 font-mono text-[8px] text-zinc-600">
                TradeIQ · {s.source.date} · {s.source.title.slice(0, 48)}
                {s.source.original ? ` · orig: ${s.source.original.slice(0, 40)}` : ''}
              </p>
            )}
          </button>
        ))}
        {mine.length > 0 && (
          <>
            <p className="mb-1 mt-2 text-[8px] font-bold uppercase tracking-[0.16em] text-zinc-600">saved</p>
            {mine.map((s) => (
              <div key={s.id} className="mb-1 flex items-center gap-1 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-2.5 py-1.5">
                <button onClick={() => loadScript(s.name, s.code, s.category, s.description ?? '')} className="min-w-0 flex-1 text-left">
                  <span className="text-[11px] font-semibold text-zinc-100">{s.name}</span>
                  <p className="truncate text-[9px] text-zinc-600">{s.description || s.kind}</p>
                </button>
                <button onClick={() => void deleteUserScript(s.id)} className="text-zinc-600 transition hover:text-rose-400" title="Delete">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </>
        )}
        {builtins.length === 0 && mine.length === 0 && (
          <p className="p-4 text-center text-[10px] text-zinc-600">no scripts in this category yet</p>
        )}
      </div>
    </div>
  );
}

function DataTab() {
  const { symbol, tf, limit, bars, barsSource, barsError, engineVersion } = usePineLab();
  const stats = useMemo(() => {
    if (!bars || bars.length === 0) return null;
    const first = bars[0], last = bars[bars.length - 1];
    const tfSec = Math.round((bars[1]?.ts - bars[0]?.ts) / 1000) || 0;
    return { from: new Date(first.ts).toISOString().slice(0, 16), to: new Date(last.ts).toISOString().slice(0, 16), tfSec };
  }, [bars]);
  return (
    <div className="h-full overflow-y-auto p-3 font-mono text-[10px] text-zinc-400">
      <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-600">dataset</p>
      <p>symbol <span className="text-zinc-200">{symbol}</span> · tf <span className="text-zinc-200">{tf}</span> · window <span className="text-zinc-200">{limit}</span></p>
      {stats && <p>coverage <span className="text-zinc-200">{stats.from}</span> → <span className="text-zinc-200">{stats.to}</span> (~{stats.tfSec}s bars)</p>}
      <p>bars <span className="text-zinc-200">{bars?.length ?? 0}</span> · source <span className="text-zinc-200">{barsSource ?? '—'}</span></p>
      {barsError && <p className="mt-1 text-rose-400">error: {barsError}</p>}
      <p className="mb-1 mt-3 text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-600">engine</p>
      <p>PineWASM <span className="text-teal-300">{engineVersion ?? 'loading…'}</span> · Pine Script v6 · CSIL bytecode VM</p>
      <p className="mt-2 text-[8.5px] leading-relaxed text-zinc-600">
        Compiler and runtime by AI Edge (PineWASM, AGPL-3.0). Runs in-browser; market data from the platform&apos;s kline mirror / live sweep.
      </p>
    </div>
  );
}

export function PinePanel() {
  const { bottomTab, bottomCollapsed, setLayout, result, bars, symbol, tf } = usePineLab();

  const strat = result?.ok && result.kind === 'strategy' ? result.backtest : null;

  return (
    <div className={`flex min-h-0 flex-col ${bottomCollapsed ? 'shrink-0' : 'flex-1'}`}>
      {/* tab strip */}
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-zinc-800/70 bg-zinc-950/70 px-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setLayout({ bottomTab: t.key })}
            className={`flex shrink-0 items-center gap-1 border-b-2 px-2 py-1 text-[9.5px] font-semibold uppercase tracking-wider transition ${
              bottomTab === t.key && !bottomCollapsed
                ? 'border-teal-500 text-teal-300'
                : 'border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {t.icon}
            {t.label}
            {t.key === 'backtest' && strat && (
              <span className="rounded bg-zinc-800/80 px-1 font-mono text-[8px] text-amber-300">
                {strat.stats.trades}t {strat.stats.netProfitPct >= 0 ? '+' : ''}{strat.stats.netProfitPct.toFixed(1)}%
              </span>
            )}
          </button>
        ))}
        <button
          onClick={() => setLayout({ bottomCollapsed: !bottomCollapsed })}
          className="ml-auto shrink-0 px-2 py-1 font-mono text-[9px] text-zinc-500 transition hover:text-zinc-300"
          title={bottomCollapsed ? 'Expand panel' : 'Collapse panel'}
        >
          {bottomCollapsed ? '▲' : '▼'}
        </button>
      </div>

      {/* body */}
      {!bottomCollapsed && (
        <div className="min-h-0 flex-1 bg-[#06080d]">
          {bottomTab === 'editor' && <EditorTab />}
          {bottomTab === 'backtest' && (
            <BacktestPanel resultOverride={result} showRunHistory={false} />
          )}
          {bottomTab === 'performance' && (
            <PerformancePanel resultOverride={result} barsOverride={bars} symbolOverride={symbol} tfOverride={tf} />
          )}
          {bottomTab === 'library' && <LibraryTab />}
          {bottomTab === 'data' && <DataTab />}
        </div>
      )}
    </div>
  );
}

/** the draggable divider between the chart and the panel (mirrors ScriptPanel's) */
export function PineSplitDivider({ containerRef }: { containerRef: React.RefObject<HTMLDivElement | null> }) {
  const { chartSplitPct, setLayout, bottomCollapsed } = usePineLab();
  const dragging = useRef(false);
  if (bottomCollapsed) return null;

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientY - rect.top) / rect.height) * 100;
      setLayout({ chartSplitPct: Math.max(22, Math.min(82, pct)) });
    };
    const onUp = () => {
      dragging.current = false;
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [containerRef, setLayout]);

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      onMouseDown={() => {
        dragging.current = true;
        document.body.style.userSelect = 'none';
      }}
      onDoubleClick={() => setLayout({ chartSplitPct: 58 })}
      className="group relative h-1 shrink-0 cursor-row-resize bg-zinc-900 transition-colors hover:bg-teal-800/60"
      title="Drag to resize · double-click to reset"
    />
  );
}
