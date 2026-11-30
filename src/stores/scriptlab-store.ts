'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Script Lab store — the whole VolScript studio state. The studio is ONE
// unified surface: the indicator/strategy applies to the price chart up top,
// and everything about that script lives in the panel below the chart — the
// Pine-style editor (with the AI desk embedded beside it), the backtest
// results and the performance analytics. There is no separate backtesting
// module; dataset, draft, run result, AI chat and user scripts persist to
// localStorage like the rest of the terminal.
//
// Bar replay lives here too (EXPERIMENTAL): while replay is active the
// visible dataset is bars.slice(0, replayIdx + 1) — the chart AND the script
// engine only ever see the bars revealed so far, so indicators, strategies,
// backtests and performance all replay bar-by-bar exactly like TradingView.
// Replay state is deliberately transient (never persisted).
// ─────────────────────────────────────────────────────────────────────────────

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { runScript } from '@/lib/scriptlang/internal';
import { defaultScript, SCRIPT_CATEGORIES } from '@/lib/scriptlang/library';
import type { RunResult, ScriptBar } from '@/lib/scriptlang/types';
import type { LoopJobPublic, LoopCriteria } from '@/lib/ai/backtest-loop';
import { DEFAULT_LOOP_CRITERIA } from '@/lib/scriptlang/walkforward';
import type { McMethod } from '@/lib/scriptlang/montecarlo';
import type { StudyStats } from '@/lib/scriptlang/study';
import { isPineScript } from '@/lib/pinewasm/detect';
import { suggestAxis } from '@/lib/pinewasm/sweep-core';
import type { SweepAxis } from '@/lib/pinewasm/sweep-core';
import { strategyById } from '@/lib/pinewasm/catalog';
import type { QuantClientAction, QuantPlanData, QuantStudioContext } from '@/lib/ai/quant-types';

/** The tabs of the panel that lives directly below the chart. */
export type BottomTab = 'editor' | 'backtest' | 'performance' | 'simulation' | 'loop' | 'settings' | 'library' | 'options' | 'data' | 'ai';

export interface UserScript {
  id: string;
  name: string;
  description: string | null;
  category: string;
  kind: string;
  code: string;
  updatedAt: string;
}

/** payload the AI desk renders as a probability report card */
export interface StudyCardData {
  title: string;
  question: string;
  code: string;
  horizonBars: number;
  symbol: string;
  tf: string;
  bars: number;
  stats: StudyStats;
}

/** Settings Lab — one ranked combination row (lean API mirror) */
export interface SweepWindowStats {
  netProfitPct: number;
  trades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdownPct: number;
}

export interface SweepRunRow {
  id: string;
  inputs: Record<string, number>;
  ok: boolean;
  score: number;
  inStats: SweepWindowStats | null;
  outStats: SweepWindowStats | null;
  heldUp: boolean;
  overfit: boolean;
  weak: boolean;
  full: { netProfitPct: number; trades: number; winRate: number; profitFactor: number; maxDrawdownPct: number } | null;
  verdict: 'heldUp' | 'curveFit' | 'weak' | 'missed' | 'noTrades' | 'error';
  error?: string;
}

export interface SweepResponse {
  strategy: string;
  strategyName: string;
  symbol: string;
  tf: string;
  source: string;
  bars: number;
  trainPct: number;
  total: number;
  capped: boolean;
  baseline: SweepRunRow | null;
  runs: SweepRunRow[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  code?: string;
  /** probability report card (study mode) */
  study?: StudyCardData;
  ts: number;
}

export type TfKey2 = '5m' | '15m' | '30m' | '1h' | '4h' | '1d';
export const SCRIPTLAB_TFS: TfKey2[] = ['5m', '15m', '30m', '1h', '4h', '1d'];
export const SCRIPTLAB_SYMBOLS = ['BTC', 'ETH', 'SOL'] as const;

/** default share of the workspace the price chart takes (rest = the panel) */
export const DEFAULT_CHART_SPLIT = 58;
const SPLIT_MIN = 22;
const SPLIT_MAX = 82;

/** bar-replay playback speeds — ms per revealed bar (EXPERIMENTAL feature) */
export const REPLAY_SPEEDS: { label: string; ms: number }[] = [
  { label: '0.5×', ms: 1200 },
  { label: '1×', ms: 500 },
  { label: '2×', ms: 220 },
  { label: '5×', ms: 80 },
];

/** the live playback timer — module-level so it survives store re-creation */
let replayTimer: ReturnType<typeof setInterval> | null = null;

/** monotonic rerun sequence — out-of-order pine responses are dropped */
let rerunSeq = 0;

/** slice bars to the replay cursor (identity when replay is off) */
function replaySlice(bars: ScriptBar[] | null, active: boolean, idx: number): ScriptBar[] | null {
  if (!bars || !active) return bars;
  return bars.slice(0, Math.min(bars.length, Math.max(0, idx) + 1));
}

interface ScriptLabState {
  // dataset
  symbol: string;
  tf: TfKey2;
  limit: number;
  bars: ScriptBar[] | null;
  barsSource: string | null;
  barsAsOf: number | null;
  barsLoading: boolean;
  barsError: string | null;

  // editor draft
  scriptName: string;
  scriptCode: string;
  scriptCategory: string;
  scriptDescription: string;
  scriptDirty: boolean;

  // run
  inputs: Record<string, number | boolean | string>;
  result: RunResult | null;
  running: boolean;
  /** which engine produced `result` — 'pine' (PineWASM, server) or 'volscript' (in-page) */
  engine: 'pine' | 'volscript';

  // Settings Lab (same strategy · different settings — the pine settings sweep)
  sweepAxes: SweepAxis[];
  sweepRunning: boolean;
  sweepError: string | null;
  sweepResult: SweepResponse | null;
  /** the code the current sweepResult belongs to (Apply disabled when stale) */
  sweepCode: string | null;

  // unified layout — chart on top, one panel below it
  bottomTab: BottomTab;
  aiOpen: boolean;
  chartSplitPct: number;
  bottomCollapsed: boolean;
  /** set when a script is loaded from the library / AI / template — auto-reveals backtest results */
  autoShowBacktest: boolean;

  // bar replay (EXPERIMENTAL — transient, never persisted)
  replayActive: boolean;
  /** index of the last revealed bar (0-based) */
  replayIdx: number;
  replayPlaying: boolean;
  /** ms per revealed bar — one of REPLAY_SPEEDS */
  replaySpeedMs: number;

  // AI
  chat: ChatMessage[];
  aiBusy: boolean;
  /** the VERIFIED resolver (/api/scriptlab/ai/resolve) — compile-checked AI repair/translation */
  aiResolveBusy: boolean;
  /** issues the resolver fixed on its way to a clean compile (last resolve) */
  aiDiagnostics: Array<{ round: number; line?: number; message: string }> | null;

  // AI Backtest Loop (the "Quant 2.0" optimization loop)
  loopCriteria: LoopCriteria;
  /** in-sample share, 0.5-0.8 */
  loopTrainPct: number;
  /** improvement attempts after the baseline */
  loopMaxAttempts: number;
  /** free-form goal for the desk model */
  loopGoal: string;
  /** live job state (polled while running) */
  loopJob: LoopJobPublic | null;
  /** starting the job (POST in flight) */
  loopStarting: boolean;

  // Quant copilot (the "Quant 2.0" desk — brief → plan → loop → Monte Carlo)
  /** the copilot drawer is open */
  quantOpen: boolean;
  /** Auto: clientActions apply instantly; Manual: behind Apply buttons */
  quantAuto: boolean;
  /** "Quant's drawings" — trade markers on the chart (toggle from the copilot) */
  showQuantDrawings: boolean;
  /** true while a copilot-driven action is moving the chart/loop */
  quantControlling: boolean;
  /** the plan card's data (set by the quant_plan tool result) */
  quantPlan: QuantPlanData | null;

  // Monte Carlo simulation config (the Simulation tab)
  simMethod: McMethod;
  simRuns: number;
  simSeed: number;
  simRuinDdPct: number;

  // user scripts
  userScripts: UserScript[];

  // actions
  setDataset: (patch: { symbol?: string; tf?: TfKey2; limit?: number }) => void;
  refreshBars: () => Promise<void>;
  rerun: (opts?: { code?: string; inputs?: Record<string, number | boolean | string> }) => void;
  setCode: (code: string) => void;
  setDraftMeta: (patch: { name?: string; category?: string; description?: string }) => void;
  setInput: (key: string, value: number | boolean | string) => void;
  loadScript: (s: { name: string; code: string; category?: string; description?: string }) => void;
  newFromTemplate: (kind: 'indicator' | 'strategy') => void;

  setBottomTab: (tab: BottomTab) => void;
  toggleAiOpen: () => void;
  setChartSplitPct: (pct: number) => void;
  resetChartSplit: () => void;
  toggleBottomCollapsed: () => void;

  // Settings Lab
  /** set axis at index, or clear it with null */
  setSweepAxis: (index: number, axis: SweepAxis | null) => void;
  /** prefill suggested ladders from the applied script's numeric inputs */
  autoSweepAxes: () => void;
  runSweep: () => Promise<void>;
  /** apply one swept combination to the chart + editor inputs */
  applySweepInputs: (combo: Record<string, number>) => void;

  // bar replay (EXPERIMENTAL)
  enterReplay: (idx?: number) => void;
  exitReplay: () => void;
  replayStep: (delta: number) => void;
  replaySeek: (idx: number) => void;
  replayTogglePlay: () => void;
  replaySetSpeed: (ms: number) => void;
  replayPlay: () => void;
  replayPause: () => void;

  pushChat: (m: Omit<ChatMessage, 'id' | 'ts'>) => void;
  setAiBusy: (b: boolean) => void;

  // AI Backtest Loop
  setLoopConfig: (patch: { criteria?: Partial<LoopCriteria>; trainPct?: number; maxAttempts?: number; goal?: string }) => void;
  startLoop: () => Promise<void>;
  stopLoop: () => Promise<void>;
  /** apply the loop's best variant to the chart + editor (the video's Add-to-chart) */
  applyLoopBest: () => void;

  // Quant copilot
  toggleQuantOpen: () => void;
  setQuantAuto: (auto: boolean) => void;
  toggleQuantDrawings: () => void;
  setQuantPlan: (plan: QuantPlanData | null) => void;
  /** the live studio snapshot shipped with every copilot request */
  quantSnapshot: () => QuantStudioContext;
  /** execute one copilot clientAction (Auto mode + Manual Apply) */
  applyQuantAction: (action: QuantClientAction) => void;

  // simulation
  setSimConfig: (patch: { method?: McMethod; runs?: number; seed?: number; ruinDdPct?: number }) => void;
  /** the one AI desk action — shared by the AI panel and the editor's fix button */
  aiSend: (mode: 'generate' | 'explain' | 'improve' | 'translate' | 'fix', text?: string, useCurrentCode?: boolean) => Promise<void>;
  /**
   * The VERIFIED AI desk action: translate Pine (or repair the current script)
   * through /api/scriptlab/ai/resolve — the server compiles each AI attempt on
   * the live dataset and feeds errors back until it runs clean. 'fix' mode
   * auto-applies the resolved script (it was broken a second ago); 'translate'
   * lands in the chat with an Apply button unless autoApply is forced.
   */
  aiResolve: (mode: 'translate' | 'fix', opts?: { source?: string; autoApply?: boolean }) => Promise<void>;

  /** study mode: a market question → probability report card (verified code) */
  aiStudy: (question: string) => Promise<void>;
  /** remove a chat message (the report card's delete button) */
  deleteChatMessage: (id: string) => void;

  fetchUserScripts: () => Promise<void>;
  saveScript: () => Promise<string | null>;
  deleteUserScript: (id: string) => Promise<void>;
}

export const useScriptLab = create<ScriptLabState>()(
  persist(
    (set, get) => ({
      symbol: 'BTC',
      tf: '1h',
      limit: 600,
      bars: null,
      barsSource: null,
      barsAsOf: null,
      barsLoading: false,
      barsError: null,

      scriptName: 'EMA Cross + ATR Stop',
      scriptCode: defaultScript,
      scriptCategory: 'trend',
      scriptDescription: 'Default strategy — fast/slow EMA cross with an ATR trailing stop.',
      scriptDirty: false,

      inputs: {},
      result: null,
      running: false,
      engine: 'volscript',

      sweepAxes: [],
      sweepRunning: false,
      sweepError: null,
      sweepResult: null,
      sweepCode: null,

      bottomTab: 'editor',
      aiOpen: true,
      chartSplitPct: DEFAULT_CHART_SPLIT,
      bottomCollapsed: false,
      autoShowBacktest: false,

      replayActive: false,
      replayIdx: 0,
      replayPlaying: false,
      replaySpeedMs: 500,

      chat: [],
      aiBusy: false,
      aiResolveBusy: false,
      aiDiagnostics: null,

      loopCriteria: { ...DEFAULT_LOOP_CRITERIA },
      loopTrainPct: 0.6,
      loopMaxAttempts: 8,
      loopGoal: '',
      loopJob: null,
      loopStarting: false,

      quantOpen: false,
      quantAuto: true,
      showQuantDrawings: true,
      quantControlling: false,
      quantPlan: null,

      simMethod: 'resample',
      simRuns: 1000,
      simSeed: 7,
      simRuinDdPct: 30,

      userScripts: [],

      setDataset: (patch) => set(patch),

      refreshBars: async () => {
        const { symbol, tf, limit, replayActive } = get();
        set({ barsLoading: true, barsError: null });
        try {
          const res = await fetch(`/api/scriptlab/bars?symbol=${symbol}&tf=${tf}&limit=${limit}`);
          const json = (await res.json()) as {
            success?: boolean;
            data?: { bars: ScriptBar[]; source: string; asOf: number };
            error?: { message?: string };
          };
          if (!json.success || !json.data) throw new Error(json.error?.message ?? 'bars request failed');
          const bars = json.data.bars;
          // a fresh dataset may be shorter than the replay cursor — clamp it
          const replayIdx = replayActive ? Math.min(get().replayIdx, bars.length - 1) : get().replayIdx;
          set({
            bars,
            barsSource: json.data.source,
            barsAsOf: json.data.asOf,
            barsLoading: false,
            replayIdx,
          });
          get().rerun();
        } catch (e) {
          set({ barsLoading: false, barsError: e instanceof Error ? e.message : String(e) });
        }
      },

      rerun: (opts) => {
        const { bars, scriptCode, inputs, replayActive, replayIdx } = get();
        // replay: the script engine only sees bars revealed so far — the
        // indicator, its backtest and its performance all replay with the chart
        const visible = replaySlice(bars, replayActive, replayIdx);
        if (!visible || visible.length === 0) return;
        const code = opts?.code ?? scriptCode;
        const mergedInputs = { ...inputs, ...(opts?.inputs ?? {}) };
        const seq = ++rerunSeq;
        const stale = () => seq !== rerunSeq;
        const finish = (result: RunResult) => {
          if (stale()) return; // a newer rerun already landed
          const patch: Partial<ScriptLabState> = { result, running: false, inputs: mergedInputs };
          // a script that just arrived from the library / AI desk / template:
          // reveal the backtest results below the chart straight away
          if (get().autoShowBacktest) {
            patch.autoShowBacktest = false;
            if (result.ok && result.kind === 'strategy' && !replayActive) patch.bottomTab = 'backtest';
          }
          set(patch);
          // replaying a strategy re-runs every bar — the runs ledger records the
          // full-window run only (the non-replay rerun), never the replay steps
          if (result.ok && result.kind === 'strategy' && !replayActive) {
            // append-only track record — fire and forget, never blocks the UI
            const { symbol, tf } = get();
            void fetch('/api/scriptlab/runs', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                scriptName: get().scriptName,
                symbol,
                tf,
                bars: visible.length,
                metrics: result.backtest?.stats,
                code,
              }),
            }).catch(() => undefined);
          }
        };
        set({ running: true });
        if (isPineScript(code)) {
          // Pine v3-v6 → the PineWASM engine (server-side compile + run on
          // these exact bars, replay-aware). Same RunResult shape downstream.
          set({ engine: 'pine' });
          const { symbol, tf } = get();
          fetch('/api/pinewasm/run', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ code, inputs: mergedInputs, symbol, tf, bars: visible }),
          })
            .then((r) => r.json())
            .then((json) => {
              if (!json?.success || !json?.data?.result) {
                throw new Error(json?.error?.message ?? 'pine run failed');
              }
              finish(json.data.result as RunResult);
            })
            .catch((e) => {
              finish({
                ok: false,
                error: { line: 0, col: 0, message: e instanceof Error ? e.message : String(e), stage: 'runtime' as const },
                kind: 'indicator' as const,
                title: 'Pine Script',
                overlay: true,
                plots: [], shapes: [], hlines: [], fills: [],
                background: null, barColors: null,
                inputs: [], logs: [],
                runtimeMs: 0, bars: visible.length,
              } as RunResult);
            });
          return;
        }
        set({ engine: 'volscript' });
        finish(runScript(code, visible, { inputs: mergedInputs }));
      },

      setCode: (code) => set({ scriptCode: code, scriptDirty: true }),
      setDraftMeta: (patch) =>
        set({
          ...(patch.name !== undefined ? { scriptName: patch.name } : {}),
          ...(patch.category !== undefined ? { scriptCategory: patch.category } : {}),
          ...(patch.description !== undefined ? { scriptDescription: patch.description } : {}),
          scriptDirty: true,
        }),
      setInput: (key, value) => {
        const inputs = { ...get().inputs, [key]: value };
        set({ inputs });
        get().rerun({ inputs });
      },

      loadScript: (s) =>
        set({
          scriptName: s.name,
          scriptCode: s.code,
          scriptCategory: s.category ?? 'trend',
          scriptDescription: s.description ?? '',
          scriptDirty: false,
          inputs: {},
          result: null,
          sweepAxes: [],
          sweepResult: null,
          sweepError: null,
          sweepCode: null,
          autoShowBacktest: true,
        }),

      newFromTemplate: (kind) => {
        const tpl =
          kind === 'strategy'
            ? defaultScript
            : `//@version=1\nindicator("My Indicator", overlay=true)\nlen = input.int(20, "Length")\nplot(ta.sma(close, len), "SMA", color.teal, 2)\n`;
        set({
          scriptName: kind === 'strategy' ? 'New Strategy' : 'New Indicator',
          scriptCode: tpl,
          scriptCategory: 'trend',
          scriptDescription: '',
          scriptDirty: true,
          inputs: {},
          result: null,
          autoShowBacktest: kind === 'strategy',
        });
      },

      setBottomTab: (tab) => set({ bottomTab: tab, bottomCollapsed: false }),
      toggleAiOpen: () => set({ aiOpen: !get().aiOpen }),
      setChartSplitPct: (pct) => set({ chartSplitPct: Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, pct)) }),
      resetChartSplit: () => set({ chartSplitPct: DEFAULT_CHART_SPLIT }),
      toggleBottomCollapsed: () => set({ bottomCollapsed: !get().bottomCollapsed }),

      // ── Settings Lab ─────────────────────────────────────────────────
      setSweepAxis: (index, axis) => {
        const axes = [...get().sweepAxes];
        if (axis === null) {
          if (index < axes.length) axes.splice(index, 1);
        } else {
          axes[index] = axis;
        }
        set({ sweepAxes: axes.slice(0, 3) });
      },

      autoSweepAxes: () => {
        const { result, sweepAxes } = get();
        if (sweepAxes.length > 0) return; // never clobber user edits
        if (!result?.ok) return;
        const numeric = result.inputs.filter((i) => i.type === 'int' || i.type === 'float');
        const axes = numeric.slice(0, 2).map((inp) =>
          suggestAxis({
            key: inp.key,
            title: inp.title,
            def: typeof inp.def === 'number' ? inp.def : Number(inp.def) || 10,
            minval: inp.minval,
            maxval: inp.maxval,
            isInt: inp.type === 'int',
          }),
        );
        set({ sweepAxes: axes });
      },

      runSweep: async () => {
        const { scriptCode, inputs, bars, symbol, tf, sweepAxes, replayActive } = get();
        if (!bars || !sweepAxes.length) return;
        if (!isPineScript(scriptCode)) {
          set({ sweepError: 'Settings Lab sweeps Pine v3-v6 strategies — load one from Library → Pine, or paste //@version=4-6 code in the editor.' });
          return;
        }
        if (replayActive) {
          set({ sweepError: 'Exit bar replay first — a settings sweep needs the full dataset.' });
          return;
        }
        set({ sweepRunning: true, sweepError: null });
        try {
          const res = await fetch('/api/pinewasm/sweep', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              code: scriptCode,
              baseInputs: inputs,
              axes: sweepAxes,
              symbol,
              tf,
              bars,
              trainPct: 0.7,
            }),
          });
          const json = (await res.json()) as {
            success?: boolean;
            data?: SweepResponse;
            error?: { message?: string };
          };
          if (!json?.success || !json?.data) throw new Error(json?.error?.message ?? 'sweep failed');
          set({ sweepResult: json.data, sweepCode: scriptCode, sweepRunning: false });
        } catch (e) {
          set({ sweepError: e instanceof Error ? e.message : String(e), sweepRunning: false, sweepResult: null, sweepCode: null });
        }
      },

      applySweepInputs: (combo) => {
        const merged = { ...get().inputs, ...combo };
        set({ inputs: merged });
        get().rerun({ inputs: merged });
      },

      // ── bar replay (EXPERIMENTAL) ───────────────────────────────────────
      enterReplay: (idx) => {
        const { bars } = get();
        if (!bars || bars.length < 2) return;
        const start = Math.max(0, Math.min(bars.length - 1, idx ?? Math.floor(bars.length * 0.66)));
        if (replayTimer) {
          clearInterval(replayTimer);
          replayTimer = null;
        }
        set({ replayActive: true, replayIdx: start, replayPlaying: false });
        get().rerun();
      },
      exitReplay: () => {
        if (replayTimer) {
          clearInterval(replayTimer);
          replayTimer = null;
        }
        set({ replayActive: false, replayPlaying: false, replayIdx: 0 });
        get().rerun();
      },
      replayStep: (delta) => {
        const { bars, replayActive, replayIdx } = get();
        if (!replayActive || !bars) return;
        const next = Math.max(0, Math.min(bars.length - 1, replayIdx + delta));
        if (next === replayIdx) {
          if (delta > 0) get().replayPause();
          return;
        }
        set({ replayIdx: next });
        get().rerun();
      },
      replaySeek: (idx) => {
        const { bars, replayActive } = get();
        if (!replayActive || !bars) return;
        const next = Math.max(0, Math.min(bars.length - 1, Math.round(idx)));
        set({ replayIdx: next });
        get().rerun();
      },
      replayTogglePlay: () => {
        const { replayPlaying } = get();
        if (replayPlaying) get().replayPause();
        else get().replayPlay();
      },
      replaySetSpeed: (ms) => {
        set({ replaySpeedMs: ms });
        // a live playback moves to the new speed immediately
        if (get().replayPlaying) {
          get().replayPause();
          get().replayPlay();
        }
      },
      replayPlay: () => {
        const { bars, replayActive, replayIdx, replayPlaying, replaySpeedMs } = get();
        if (!replayActive || replayPlaying || !bars) return;
        if (replayIdx >= bars.length - 1) return; // already at the live edge
        set({ replayPlaying: true });
        replayTimer = setInterval(() => {
          const s = get();
          if (!s.replayActive || !s.replayPlaying) {
            if (replayTimer) clearInterval(replayTimer);
            replayTimer = null;
            return;
          }
          const next = s.replayIdx + 1;
          if (next >= (s.bars?.length ?? 0)) {
            // reached the live edge — stop the tape
            if (replayTimer) clearInterval(replayTimer);
            replayTimer = null;
            set({ replayPlaying: false, replayIdx: (s.bars?.length ?? 1) - 1 });
            return;
          }
          set({ replayIdx: next });
          get().rerun();
        }, Math.max(60, replaySpeedMs));
      },
      replayPause: () => {
        if (replayTimer) {
          clearInterval(replayTimer);
          replayTimer = null;
        }
        if (get().replayPlaying) set({ replayPlaying: false });
      },

      pushChat: (m) => {
        const chat = [...get().chat, { ...m, id: `m${Date.now()}${Math.random().toString(36).slice(2, 6)}`, ts: Date.now() }];
        set({ chat: chat.slice(-60) });
      },
      setAiBusy: (b) => set({ aiBusy: b }),

      // ── study mode: question → probability report ─────────────────────
      aiStudy: async (question) => {
        const q = question.trim();
        if (!q) return;
        const { symbol, tf, limit, bars } = get();
        get().pushChat({ role: 'user', text: q });
        set({ aiBusy: true });
        try {
          const res = await fetch('/api/scriptlab/study', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              question: q,
              symbol,
              tf,
              limit: Math.min(limit, bars?.length ?? limit),
            }),
          });
          const j = (await res.json()) as {
            ok?: boolean;
            title?: string;
            question?: string;
            code?: string;
            horizonBars?: number;
            study?: StudyStats;
            narration?: string;
            symbol?: string;
            tf?: string;
            bars?: number;
            error?: { message?: string };
          };
          if (!j.ok || !j.study || !j.code) throw new Error(j.error?.message ?? 'study failed');
          get().pushChat({
            role: 'assistant',
            text: j.narration ?? '',
            study: {
              title: j.title ?? 'Study',
              question: j.question ?? q,
              code: j.code,
              horizonBars: j.horizonBars ?? 8,
              symbol: j.symbol ?? symbol,
              tf: j.tf ?? tf,
              bars: j.bars ?? 0,
              stats: j.study,
            },
          });
        } catch (e) {
          get().pushChat({ role: 'assistant', text: e instanceof Error ? e.message : 'study failed' });
        } finally {
          set({ aiBusy: false });
        }
      },

      deleteChatMessage: (id) => {
        set({ chat: get().chat.filter((m) => m.id !== id) });
      },

      // ── AI Backtest Loop ──────────────────────────────────────────────
      setLoopConfig: (patch) => {
        set({
          ...(patch.criteria ? { loopCriteria: { ...get().loopCriteria, ...patch.criteria } } : {}),
          ...(patch.trainPct !== undefined ? { loopTrainPct: Math.min(0.8, Math.max(0.5, patch.trainPct)) } : {}),
          ...(patch.maxAttempts !== undefined ? { loopMaxAttempts: Math.min(24, Math.max(2, Math.round(patch.maxAttempts))) } : {}),
          ...(patch.goal !== undefined ? { loopGoal: patch.goal } : {}),
        });
      },

      startLoop: async () => {
        const { scriptCode, symbol, tf, limit, loopCriteria, loopTrainPct, loopMaxAttempts, loopGoal, replayActive } = get();
        if (get().loopJob?.status === 'running') return;
        if (!scriptCode.trim()) {
          get().pushChat({ role: 'assistant', text: 'nothing to optimize — write or load a strategy first, then run the loop.' });
          return;
        }
        if (replayActive) {
          get().pushChat({ role: 'assistant', text: 'exit bar replay first — the loop optimizes on the full window.' });
          return;
        }
        set({ loopStarting: true, loopJob: null });
        get().pushChat({
          role: 'user',
          text: `Run the backtest loop on "${get().scriptName}" — ${symbol} ${tf}, in-sample ${Math.round(loopTrainPct * 100)}%, criteria: PF ≥ ${loopCriteria.minProfitFactor}, WR ≥ ${loopCriteria.minWinRatePct}%, DD ≤ ${loopCriteria.maxDrawdownPct}%, ≥ ${loopCriteria.minTrades} trades${loopGoal ? `, goal: ${loopGoal}` : ''}`,
        });
        try {
          const res = await fetch('/api/scriptlab/loop', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              code: scriptCode,
              symbol,
              tf,
              limit,
              criteria: loopCriteria,
              trainPct: loopTrainPct,
              maxAttempts: loopMaxAttempts,
              goal: loopGoal || undefined,
              // pin the loop to the chart's own bars — the best variant then
              // backtests identically when applied back to the chart
              bars: get().bars ?? undefined,
            }),
          });
          const j = (await res.json()) as { ok?: boolean; job?: LoopJobPublic; error?: { message?: string } };
          if (!j.ok || !j.job) throw new Error(j.error?.message ?? 'loop failed to start');
          set({ loopJob: j.job, loopStarting: false });
          get().pushChat({
            role: 'assistant',
            text: `running the backtest loop on ${j.job.bars} ${j.job.symbol} ${j.job.tf} bars — every attempt is scored in-sample AND out-of-sample; I'll report the best variant that holds up.`,
          });
          startLoopPolling(j.job.id);
        } catch (e) {
          set({ loopStarting: false });
          get().pushChat({ role: 'assistant', text: `the loop could not start: ${e instanceof Error ? e.message : String(e)}` });
        }
      },

      stopLoop: async () => {
        const { loopJob } = get();
        if (!loopJob) return;
        if (loopJob.status === 'running') {
          try {
            await fetch('/api/scriptlab/loop', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'stop', jobId: loopJob.id }),
            });
          } catch {
            /* the poll loop will notice the terminal state anyway */
          }
          stopLoopPolling();
          set({ loopJob: { ...loopJob, status: 'stopped' } });
        }
      },

      applyLoopBest: () => {
        const { loopJob } = get();
        const best = loopJob?.best;
        if (!best?.code) return;
        get().loadScript({
          name: best.label,
          code: best.code,
          category: 'trend',
          description: `${best.aiNote ? `${best.aiNote} · ` : ''}backtest loop variant #${best.idx} — score ${best.score}/100, ${best.heldUp ? 'held up out of sample' : best.overfit ? 'meets criteria in-sample only (curve fit)' : 'best available'} (in ${best.inStats.netProfitPct >= 0 ? '+' : ''}${best.inStats.netProfitPct.toFixed(1)}% / out ${best.outStats.netProfitPct >= 0 ? '+' : ''}${best.outStats.netProfitPct.toFixed(1)}%)`,
        });
        const { bars } = get();
        if (bars) setTimeout(() => get().rerun({ code: best.code, inputs: best.inputs ?? {} }), 0);
      },

      // ── Quant copilot (the "Quant 2.0" desk) ───────────────────────────
      toggleQuantOpen: () => set((s) => ({ quantOpen: !s.quantOpen })),
      setQuantAuto: (auto) => set({ quantAuto: auto }),
      toggleQuantDrawings: () => set((s) => ({ showQuantDrawings: !s.showQuantDrawings })),
      setQuantPlan: (plan) => set({ quantPlan: plan }),

      quantSnapshot: () => {
        const s = get();
        return {
          view: 'scriptlab' as const,
          symbol: s.symbol,
          tf: s.tf,
          limit: s.limit,
          bars: s.bars?.length ?? null,
          barsSource: s.barsSource,
          scriptName: s.scriptName,
          isPine: isPineScript(s.scriptCode),
          isStrategy: s.result?.kind === 'strategy',
          engine: s.result ? (isPineScript(s.scriptCode) ? 'pine' : 'volscript') : null,
          loop: s.loopJob
            ? {
                running: s.loopJob.status === 'running',
                phase: s.loopJob.status === 'running' ? s.loopJob.phase : null,
                best: s.loopJob.best ? s.loopJob.best.label : null,
              }
            : null,
          criteria: s.loopCriteria,
          trainPct: s.loopTrainPct,
          maxAttempts: s.loopMaxAttempts,
          code: s.scriptCode,
        };
      },

      applyQuantAction: (action) => {
        const s = get();
        switch (action.type) {
          case 'load_strategy': {
            const strat = strategyById(action.strategyId ?? '');
            if (!strat) break;
            set({ quantControlling: true });
            s.loadScript({ name: strat.name, code: strat.code, category: strat.category, description: strat.description });
            break;
          }
          case 'set_dataset': {
            set({ quantControlling: true });
            s.setDataset({
              ...(action.dataset?.symbol ? { symbol: action.dataset.symbol as typeof s.symbol } : {}),
              ...(action.dataset?.tf ? { tf: action.dataset.tf as typeof s.tf } : {}),
              ...(action.dataset?.limit ? { limit: action.dataset.limit } : {}),
            });
            break;
          }
          case 'configure_loop': {
            set({ quantControlling: true });
            s.setLoopConfig({
              ...(action.loop?.criteria ? { criteria: action.loop.criteria } : {}),
              ...(action.loop?.trainPct !== undefined ? { trainPct: action.loop.trainPct } : {}),
              ...(action.loop?.maxAttempts !== undefined ? { maxAttempts: action.loop.maxAttempts } : {}),
              ...(action.loop?.goal !== undefined ? { goal: action.loop.goal } : {}),
            });
            break;
          }
          case 'start_loop': {
            set({ quantControlling: true });
            // the loop baselines whatever is on the chart — if the editor is
            // empty and a plan picked a base strategy, load it first
            if (!s.scriptCode.trim() && s.quantPlan && s.quantPlan.strategy !== 'custom') {
              const strat = strategyById(s.quantPlan.strategy);
              if (strat) s.loadScript({ name: strat.name, code: strat.code, category: strat.category, description: strat.description });
            }
            if (s.replayActive) s.exitReplay();
            void s.startLoop();
            break;
          }
          case 'open_tab': {
            if (action.tab) s.setBottomTab(action.tab);
            break;
          }
          case 'run_sweep': {
            set({ quantControlling: true });
            if (action.axes && action.axes.length > 0) {
              action.axes.slice(0, 3).forEach((ax, i) => s.setSweepAxis(i, ax as SweepAxis));
              void s.runSweep();
            } else {
              s.autoSweepAxes();
              void s.runSweep();
            }
            break;
          }
        }
      },

      setSimConfig: (patch) => {
        set({
          ...(patch.method ? { simMethod: patch.method } : {}),
          ...(patch.runs !== undefined ? { simRuns: Math.min(5000, Math.max(100, Math.round(patch.runs))) } : {}),
          ...(patch.seed !== undefined ? { simSeed: Math.max(1, Math.round(patch.seed)) } : {}),
          ...(patch.ruinDdPct !== undefined ? { simRuinDdPct: Math.min(90, Math.max(5, patch.ruinDdPct)) } : {}),
        });
      },

      aiSend: async (mode, text, useCurrentCode = false) => {
        // translate + fix run through the VERIFIED resolver: every AI attempt
        // is compiled server-side on the live dataset, errors looped back —
        // the desk only ever hands back code that actually runs.
        if (mode === 'fix') return get().aiResolve('fix');
        if (mode === 'translate') return get().aiResolve('translate', { source: text });
        const { scriptCode, scriptName, bars, symbol, tf } = get();
        const p = (text ?? '').trim();
        if (!p && !useCurrentCode && !['explain', 'improve'].includes(mode)) return;
        if ((mode === 'explain' || mode === 'improve') && !scriptCode) return;
        const userText =
          mode === 'explain'
            ? `Explain the current script (${scriptName})`
            : mode === 'improve'
              ? `Improve the current script (${scriptName})`
              : p;
        get().pushChat({ role: 'user', text: userText });
        set({ aiBusy: true });
        try {
          const res = await fetch('/api/scriptlab/ai', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              mode,
              prompt: p,
              code: useCurrentCode || ['explain', 'improve'].includes(mode) ? scriptCode : undefined,
              symbol,
              tf,
              bars: bars?.length ?? 0,
            }),
          });
          const j = (await res.json()) as { ok?: boolean; reply?: string; code?: string; error?: { message?: string } };
          if (!j.ok) throw new Error(j.error?.message ?? 'AI request failed');
          get().pushChat({ role: 'assistant', text: j.reply ?? '', code: j.code });
        } catch (e) {
          get().pushChat({ role: 'assistant', text: e instanceof Error ? e.message : 'AI request failed' });
        } finally {
          set({ aiBusy: false });
        }
      },

      aiResolve: async (mode, opts) => {
        const { scriptCode, scriptName, bars, symbol, tf, limit, result } = get();
        const source = opts?.source;
        if (mode === 'fix' && !scriptCode) return;
        if (mode === 'translate' && !source?.trim()) return;
        const autoApply = opts?.autoApply ?? mode === 'fix';
        const err = result && !result.ok ? result.error : undefined;
        const userText =
          mode === 'fix'
            ? `Resolve the issues in "${scriptName}"${err ? ` — compile error at line ${err.line}: ${err.message}` : ' (make it compile and run)'}`
            : `Translate this Pine Script (${(source?.split('\n').length ?? 0)} lines) to VolScript — resolve every issue until it compiles clean`;
        get().pushChat({ role: 'user', text: userText });
        set({ aiResolveBusy: true, aiDiagnostics: null });
        try {
          const res = await fetch('/api/scriptlab/ai/resolve', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              mode,
              prompt: mode === 'translate' ? source : undefined,
              code: mode === 'fix' ? scriptCode : undefined,
              error: mode === 'fix' && err ? { line: err.line, message: err.message } : undefined,
              symbol,
              tf,
              bars: Math.min(limit, bars?.length ?? limit),
              preferStrategy: true,
            }),
          });
          const j = (await res.json()) as {
            ok?: boolean;
            verified?: boolean;
            reply?: string;
            code?: string;
            rounds?: number;
            diagnostics?: Array<{ round: number; line?: number; message: string }>;
            error?: { message?: string };
          };
          if (!j.ok) throw new Error(j.error?.message ?? 'AI resolve failed');
          const resolved = j.diagnostics?.length ?? 0;
          const verifiedNote = j.verified
            ? `✔ verified — compiles clean on the live ${symbol} ${tf} dataset (round ${j.rounds}${resolved ? `, ${resolved} issue${resolved > 1 ? 's' : ''} resolved by AI` : ''})`
            : '';
          set({ aiDiagnostics: j.diagnostics ?? null });
          get().pushChat({ role: 'assistant', text: [j.reply ?? '', verifiedNote].filter(Boolean).join('\n'), code: j.code });
          if (autoApply && j.verified && j.code) {
            const title = j.code.match(/(?:indicator|strategy)\("([^"]+)"/)?.[1] ?? scriptName;
            get().loadScript({
              name: title,
              code: j.code,
              category: mode === 'translate' ? 'structure' : get().scriptCategory,
              description: mode === 'translate' ? 'Pine port by the AI resolver' : 'Repaired by the AI resolver',
            });
            if (bars) setTimeout(() => get().rerun({ code: j.code as string, inputs: {} }), 0);
          }
        } catch (e) {
          get().pushChat({ role: 'assistant', text: e instanceof Error ? e.message : 'AI resolve failed' });
        } finally {
          set({ aiResolveBusy: false });
        }
      },

      fetchUserScripts: async () => {
        try {
          const res = await fetch('/api/scriptlab/scripts');
          const json = (await res.json()) as { ok?: boolean; data?: UserScript[] };
          if (json.ok && json.data) set({ userScripts: json.data });
        } catch {
          /* offline-tolerant */
        }
      },

      saveScript: async () => {
        const { scriptName, scriptCode, scriptCategory, scriptDescription, result } = get();
        if (!scriptName.trim()) return 'Script needs a name';
        try {
          const res = await fetch('/api/scriptlab/scripts', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              name: scriptName.trim(),
              code: scriptCode,
              category: scriptCategory,
              description: scriptDescription,
              kind: result?.kind ?? 'indicator',
            }),
          });
          const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
          if (!json.ok) return json.error?.message ?? 'save failed';
          set({ scriptDirty: false });
          await get().fetchUserScripts();
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : 'save failed';
        }
      },

      deleteUserScript: async (id) => {
        try {
          await fetch(`/api/scriptlab/scripts/${id}`, { method: 'DELETE' });
          await get().fetchUserScripts();
        } catch {
          /* ignore */
        }
      },
    }),
    {
      name: 'volos-scriptlab',
      storage: createJSONStorage(() => localStorage),
      skipHydration: true, // rehydrate from an effect — keeps SSR/hydration safe
      version: 3,
      migrate: (persisted) => {
        // v1 kept a floating-window layout — retired in favor of the unified
        // chart + below-panel studio; drop the stale window geometry. v3 adds
        // loop + simulation config (defaults merge in automatically).
        const s = persisted as Record<string, unknown>;
        const { windows: _w, zTop: _z, ...rest } = s;
        return rest as unknown as ScriptLabState;
      },
      partialize: (s) => ({
        symbol: s.symbol,
        tf: s.tf,
        limit: s.limit,
        scriptName: s.scriptName,
        scriptCode: s.scriptCode,
        scriptCategory: s.scriptCategory,
        scriptDescription: s.scriptDescription,
        inputs: s.inputs,
        bottomTab: s.bottomTab,
        aiOpen: s.aiOpen,
        chartSplitPct: s.chartSplitPct,
        bottomCollapsed: s.bottomCollapsed,
        chat: s.chat.slice(-30),
        loopCriteria: s.loopCriteria,
        loopTrainPct: s.loopTrainPct,
        loopMaxAttempts: s.loopMaxAttempts,
        loopGoal: s.loopGoal,
        simMethod: s.simMethod,
        simRuns: s.simRuns,
        simRuinDdPct: s.simRuinDdPct,
      }),
    },
  ),
);

export { SPLIT_MIN, SPLIT_MAX };
export const CATEGORY_KEYS = SCRIPT_CATEGORIES.map((c) => c.key);

/** Call once from a top-level client effect to restore persisted studio state. */
export function rehydrateScriptLab(): void {
  void useScriptLab.persist.rehydrate();
}

// ── loop polling — module-level so it survives store re-creation ────────────
let loopPollTimer: ReturnType<typeof setInterval> | null = null;

function startLoopPolling(jobId: string): void {
  stopLoopPolling();
  loopPollTimer = setInterval(async () => {
    const st = useScriptLab.getState();
    const current = st.loopJob;
    if (!current || current.id !== jobId) {
      stopLoopPolling();
      return;
    }
    if (current.status !== 'running') {
      stopLoopPolling();
      return;
    }
    try {
      const res = await fetch(`/api/scriptlab/loop?id=${encodeURIComponent(jobId)}`);
      if (!res.ok) throw new Error(`poll ${res.status}`);
      const j = (await res.json()) as { ok?: boolean; job?: LoopJobPublic };
      if (!j.ok || !j.job) throw new Error('job vanished');
      useScriptLab.setState({ loopJob: j.job });
      // terminal state → stop the poller and narrate the result in the AI desk
      if (j.job.status !== 'running') {
        stopLoopPolling();
        const best = j.job.best;
        const verdict = best
          ? best.heldUp
            ? `found one that holds up: "${best.label}" (score ${best.score}/100) — in-sample ${best.inStats.netProfitPct >= 0 ? '+' : ''}${best.inStats.netProfitPct.toFixed(1)}% (PF ${best.inStats.profitFactor.toFixed(2)}), out-of-sample ${best.outStats.netProfitPct >= 0 ? '+' : ''}${best.outStats.netProfitPct.toFixed(1)}% (PF ${best.outStats.profitFactor.toFixed(2)}).`
            : best.overfit
              ? `best attempt "${best.label}" (score ${best.score}/100) meets every criterion in-sample but fails out-of-sample — curve fit, I would not trade it as-is. Loosen a criterion or raise the attempt budget and re-run.`
              : `best attempt "${best.label}" scored ${best.score}/100 but is still weak out-of-sample. Consider loosening the criteria or a different strategy family.`
          : 'no compiling variant was produced — the desk model could not improve this script.';
        useScriptLab.getState().pushChat({
          role: 'assistant',
          text: `backtest loop ${j.job.status}${j.job.note ? ` — ${j.job.note}` : ''}. ${verdict}${best?.code ? ' Apply it from the AI Loop tab ("apply to chart").' : ''}`,
        });
      }
    } catch {
      // network hiccup — keep polling; the terminal state handles cleanup
    }
  }, 1500);
}

function stopLoopPolling(): void {
  if (loopPollTimer) {
    clearInterval(loopPollTimer);
    loopPollTimer = null;
  }
}
