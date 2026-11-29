'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Pine Lab store — the Pine Script studio state. Real Pine Script v6 runs on
// the PineWASM engine (Rust -> WASM CSIL VM) directly in the browser: the
// wasm binary is fetched once from /pinewasm/pinewasm_bg.wasm and cached for
// the session, so re-runs on dataset/input changes are near-instant.
//
// The result is the same RunResult contract the VolScript studio produces, so
// the chart, backtest, and performance surfaces are shared components.
// ─────────────────────────────────────────────────────────────────────────────

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { runPine, validatePine } from '@/lib/pinewasm';
import { defaultPineScript, PINE_CATEGORIES, BUILTIN_PINE_SCRIPTS } from '@/lib/pinewasm/library';
import type { RunResult, ScriptBar } from '@/lib/scriptlang/types';

export type PineTab = 'editor' | 'backtest' | 'performance' | 'library' | 'data';

export interface UserPineScript {
  id: string;
  name: string;
  description: string | null;
  category: string;
  kind: string;
  code: string;
  updatedAt: string;
}

export type PineTf = '5m' | '15m' | '30m' | '1h' | '4h' | '1d';
export const PINE_TFS: PineTf[] = ['5m', '15m', '30m', '1h', '4h', '1d'];
export const PINE_SYMBOLS = ['BTC', 'ETH', 'SOL'] as const;

export const DEFAULT_CHART_SPLIT = 58;
const SPLIT_MIN = 22;
const SPLIT_MAX = 82;

/** compile+run debouncer — module-level so it survives store re-creation */
let runTimer: ReturnType<typeof setTimeout> | null = null;

interface PineLabState {
  // dataset
  symbol: string;
  tf: PineTf;
  limit: number;
  bars: ScriptBar[] | null;
  barsSource: string | null;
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
  engineVersion: string | null;

  // layout
  bottomTab: PineTab;
  chartSplitPct: number;
  bottomCollapsed: boolean;
  autoShowBacktest: boolean;

  // user library
  userScripts: UserPineScript[];

  // actions
  setDataset: (d: Partial<Pick<PineLabState, 'symbol' | 'tf' | 'limit'>>) => void;
  refreshBars: () => Promise<void>;
  setDraft: (d: Partial<Pick<PineLabState, 'scriptName' | 'scriptCode' | 'scriptCategory' | 'scriptDescription'>>) => void;
  rerun: (opts?: { debounceMs?: number }) => void;
  setInput: (key: string, value: number | boolean | string) => void;
  loadScript: (name: string, code: string, category?: string, description?: string) => void;
  saveScript: () => Promise<void>;
  deleteUserScript: (id: string) => Promise<void>;
  fetchUserScripts: () => Promise<void>;
  setLayout: (d: Partial<Pick<PineLabState, 'bottomTab' | 'chartSplitPct' | 'bottomCollapsed' | 'autoShowBacktest'>>) => void;
}

export const usePineLab = create<PineLabState>()(
  persist(
    (set, get) => ({
      symbol: 'BTC',
      tf: '1h',
      limit: 500,
      bars: null,
      barsSource: null,
      barsLoading: false,
      barsError: null,

      scriptName: 'EMA Ribbon',
      scriptCode: defaultPineScript,
      scriptCategory: 'core',
      scriptDescription: '',
      scriptDirty: false,

      inputs: {},
      result: null,
      running: false,
      engineVersion: null,

      bottomTab: 'editor',
      chartSplitPct: DEFAULT_CHART_SPLIT,
      bottomCollapsed: false,
      autoShowBacktest: false,

      userScripts: [],

      setDataset: (d) => set({ ...d }),

      refreshBars: async () => {
        const { symbol, tf, limit } = get();
        set({ barsLoading: true, barsError: null });
        try {
          const res = await fetch(`/api/scriptlab/bars?symbol=${symbol}&tf=${tf}&limit=${limit}`);
          const json = (await res.json()) as { success?: boolean; data?: { bars?: ScriptBar[]; source?: string }; error?: { message?: string } };
          if (!json.success || !json.data?.bars) throw new Error(json.error?.message ?? 'bars fetch failed');
          set({ bars: json.data.bars, barsSource: json.data.source ?? null, barsLoading: false });
          get().rerun();
        } catch (e) {
          set({ barsLoading: false, barsError: e instanceof Error ? e.message : 'bars fetch failed' });
        }
      },

      setDraft: (d) => set((s) => ({ ...d, scriptDirty: s.scriptDirty || 'scriptCode' in d || 'scriptName' in d })),

      rerun: (opts) => {
        const delay = opts?.debounceMs ?? 260;
        if (runTimer) clearTimeout(runTimer);
        runTimer = setTimeout(() => {
          const { scriptCode, bars, inputs } = get();
          if (!bars || bars.length === 0) return;
          set({ running: true });
          void runPine(scriptCode, bars, { inputs })
            .then((result) => {
              const cur = get();
              // ignore stale runs after a dataset/draft change
              if (cur.bars !== bars) return;
              set({ result, running: false, engineVersion: cur.engineVersion });
              if (result.ok && result.kind === 'strategy' && cur.autoShowBacktest) {
                set({ bottomTab: 'backtest', autoShowBacktest: false });
              }
            })
            .catch((e) => {
              set({
                running: false,
                result: {
                  ok: false,
                  error: { line: 0, col: 0, message: e instanceof Error ? e.message : 'engine failed', stage: 'runtime' as const },
                  kind: 'indicator',
                  title: 'Pine Script',
                  overlay: true,
                  plots: [], shapes: [], hlines: [], fills: [],
                  background: null, barColors: null, inputs: [], logs: [],
                  runtimeMs: 0, bars: 0,
                },
              });
            });
        }, delay);
      },

      setInput: (key, value) => {
        set((s) => ({ inputs: { ...s.inputs, [key]: value } }));
        get().rerun({ debounceMs: 120 });
      },

      loadScript: (name, code, category, description) => {
        set({
          scriptName: name,
          scriptCode: code,
          scriptCategory: category ?? 'my-pine',
          scriptDescription: description ?? '',
          scriptDirty: true,
          inputs: {},
          autoShowBacktest: true,
        });
        get().rerun({ debounceMs: 60 });
      },

      saveScript: async () => {
        const { scriptName, scriptCode, scriptCategory, scriptDescription, result } = get();
        const kind = result?.kind === 'strategy' ? 'pine-strategy' : 'pine-indicator';
        try {
          const res = await fetch('/api/pinewasm/scripts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: scriptName, code: scriptCode, category: scriptCategory, description: scriptDescription, kind }),
          });
          const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
          if (!json.ok) throw new Error(json.error?.message ?? 'save failed');
          set({ scriptDirty: false });
          await get().fetchUserScripts();
        } catch (e) {
          console.warn('[pine] save failed', e);
        }
      },

      deleteUserScript: async (id) => {
        try {
          await fetch(`/api/pinewasm/scripts/${id}`, { method: 'DELETE' });
          await get().fetchUserScripts();
        } catch (e) {
          console.warn('[pine] delete failed', e);
        }
      },

      fetchUserScripts: async () => {
        try {
          const res = await fetch('/api/pinewasm/scripts');
          const json = (await res.json()) as { ok?: boolean; data?: UserPineScript[] };
          if (json.ok && json.data) set({ userScripts: json.data });
        } catch {
          /* offline — the builtin catalog still works */
        }
      },

      setLayout: (d) => set(d),
    }),
    {
      name: 'volos-pinelab',
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      version: 1,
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
        chartSplitPct: s.chartSplitPct,
        bottomCollapsed: s.bottomCollapsed,
      }),
    },
  ),
);

export function rehydratePineLab(): void {
  void usePineLab.persist.rehydrate();
}

/** quick health check used by the editor badge */
export async function pineCompileHealth(code: string): Promise<{ ok: boolean; error?: string }> {
  const v = await validatePine(code);
  return { ok: v.ok, error: v.errors[0]?.message };
}

export { PINE_CATEGORIES, BUILTIN_PINE_SCRIPTS };
