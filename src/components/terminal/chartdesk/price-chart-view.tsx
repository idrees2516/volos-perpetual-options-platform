'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Chart Desk — THE full-screen charting studio, powered by OpenAlgo Charts
// (npm openalgo-charts, Apache-2.0): full candles widget (top bar with symbol
// search + interval pills + chart types, drawing rail with 90 tools, indicator
// picker with 112 built-ins, objects/data/alerts panels, status line, replay,
// crosshair, touch layout).
//
// The shell chrome around the chart is OFF on this view (no topbar ticker
// strip, no breadcrumb header, no view header strip, no page footer) — the
// whole viewport is the studio:
//
//   ┌──────────────────────────────────────────────┐
//   │  the BIG OpenAlgoCharts price surface        │  ← the widget's own topbar
//   │  (candles · studies · drawings · replay)     │     IS the toolbar
//   ├──────────────────────────────────────────────┤
//   │  Pine Editor | Backtest | Performance |      │  ← the script panel:
//   │  Options | Library | Dataset                 │     backtesting +
//   └──────────────────────────────────────────────┘     pinescript, below
//
// The deep product loops:
//   • bars ride OUR OWN data plane (/api/chartdesk/bars: SQLite mirror → live)
//   • every saved VolScript/Pine script becomes a registered study in the same
//     picker — AI-written, hand-written or copied from TradingView all run here
//   • the script in the editor below compiles → it re-applies as a study on
//     the chart above, live (code or input changes swap the study in place)
//   • chart symbol/interval changes flow into the script dataset, so the
//     backtest + performance below always run on the same bars as the chart
//   • a study's legend SOURCE button (hasSource) opens its code in the pine
//     editor directly below — chart → editor in one click, no view switch
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChartCandlestick, Sparkles } from 'lucide-react';
import { useScriptLab, rehydrateScriptLab, SCRIPTLAB_TFS } from '@/stores/scriptlab-store';
import { useCopilot } from '@/stores/copilot-store';
import { BUILTIN_SCRIPTS, defaultScript } from '@/lib/scriptlang/library';
import { isPineScript } from '@/lib/scriptlang/unified';
import { CHART_TFS, createVolosFeed } from './volos-feed';
import { registerVolScript, slugifyScript } from './volscript-bridge';
import { registerPineStudies, setPinePushTarget, slugifyPineScript, createPineRunner, registerPineScript, type PineRunner } from './pine-bridge';
import { useChartDesk, setChartDeskHandle, openScriptInEditor } from './chart-push';
import { ScriptPanel, SplitDivider } from '@/components/terminal/scriptlab/script-panel';

// ── the view ──────────────────────────────────────────────────────────────────

export function PriceChartView() {
  const store = useChartDesk();
  const { symbol, tf, status } = store;
  const hostRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [libError, setLibError] = useState<string | null>(null);
  const registeredRef = useRef(false);

  // the studio reuses the scriptlab store: the panel below is store-driven and
  // the chart/panel split + collapse + active tab persist with it
  const chartSplitPct = useScriptLab((s) => s.chartSplitPct);
  const bottomCollapsed = useScriptLab((s) => s.bottomCollapsed);
  const scriptName = useScriptLab((s) => s.scriptName);
  const scriptCode = useScriptLab((s) => s.scriptCode);
  const inputs = useScriptLab((s) => s.inputs);
  const result = useScriptLab((s) => s.result);

  // the widget's chart API once booted (for live study swaps), and the live
  // instance of the editor's script currently applied to the chart
  const registerFnRef = useRef<((d: never) => void) | null>(null);
  const chartApiRef = useRef<{
    addIndicator: (id: string, settings?: Record<string, unknown>) => { id: string };
    removeIndicator: (instanceId: string) => boolean;
  } | null>(null);
  const appliedRef = useRef<{ id: string; instance: string } | null>(null);
  const lastSigRef = useRef<string | null>(null);
  // one warm Pine runner for every editor-draft pine study swap (the wasm
  // engine compiles off-thread in the worker — the runner caches results)
  const pineRunnerRef = useRef<PineRunner | null>(null);

  const copilot = useCopilot();

  // studio mount: restore the persisted script state + bars (the panel below
  // is store-driven), and stop any replay tape left running by the standalone
  // Script Lab view (this studio has no scriptlab-tape controls — the widget's
  // own bar replay covers the chart).
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    rehydrateScriptLab();
    void useScriptLab.getState().fetchUserScripts();
    void useScriptLab.getState().refreshBars();
    if (useScriptLab.getState().replayActive) useScriptLab.getState().exitReplay();
  }, []);

  // register the builtin script library + the user's saved scripts + the
  // editor draft (REGISTRATION ONLY — descriptors must exist in the registry
  // BEFORE the widget restores its saved layout, or the restore drops them
  // as "unavailable study").
  const registerAllScripts = useCallback(
    async (registerIndicator: (d: never) => void) => {
      let editorScript: { code: string; name: string } | null = null;
      // the product's curated library — registered synchronously, zero fetch
      for (const s of BUILTIN_SCRIPTS) {
        const id = `volscript:${slugifyScript(s.name)}`;
        registerVolScript(registerIndicator as never, id, s.name, s.code);
      }
      // the default editor script too — saved layouts reference it
      {
        const dTitle = defaultScript.match(/(?:indicator|strategy)\("([^\"]+)"\)/)?.[1] ?? 'Default Script';
        registerVolScript(registerIndicator as never, `volscript:${slugifyScript(dTitle)}`, dTitle, defaultScript);
      }
      // the script in the editor right now (unsaved draft) registers FIRST and
      // synchronously — the pending push too (both before any await). PINE
      // drafts register through the pine bridge instead (real Pine v6 on the
      // PineWASM engine): the descriptor exists at once, the probe finalizes
      // its plots/inputs as the worker warms.
      const pending = useChartDesk.getState().pending;
      if (pending) {
        const title = pending.name || 'Script';
        if (isPineScript(pending.code)) {
          void registerPineScript(
            registerIndicator as never,
            `pine:${slugifyPineScript(title)}`,
            title,
            pending.code,
            pineRunnerRef.current ?? createPineRunner(),
          );
        } else {
          const id = `volscript:${slugifyScript(title)}`;
          registerVolScript(registerIndicator as never, id, title, pending.code);
        }
        store.pushScriptName(title);
      }
      const lab = useScriptLab.getState();
      if (lab.scriptCode) {
        const name = lab.scriptName || 'Editor script';
        if (isPineScript(lab.scriptCode)) {
          editorScript = { code: lab.scriptCode, name };
          void registerPineScript(
            registerIndicator as never,
            `pine:${slugifyPineScript(name)}`,
            name,
            lab.scriptCode,
            pineRunnerRef.current ?? createPineRunner(),
          );
        } else {
          const id = `volscript:${slugifyScript(name)}`;
          registerVolScript(registerIndicator as never, id, name, lab.scriptCode);
        }
        store.pushScriptName(name);
      }
      try {
        const res = await fetch('/api/scriptlab/scripts');
        const j = (await res.json()) as { success?: boolean; data?: { scripts?: Array<{ id: string; name: string; code: string }> } };
        const scriptsList = j?.data?.scripts ?? [];
        for (const s of scriptsList.slice(0, 60)) {
          if (isPineScript(s.code)) {
            void registerPineScript(
              registerIndicator as never,
              `pine:${slugifyPineScript(s.name)}`,
              s.name,
              s.code,
              pineRunnerRef.current ?? createPineRunner(),
            );
          } else {
            registerVolScript(registerIndicator as never, `volscript:${slugifyScript(s.name)}`, s.name, s.code);
          }
          store.pushScriptName(s.name);
        }
      } catch {
        /* library cold — the picker still has the 112 built-ins */
      }
      return editorScript;
    },
    [store],
  );

  useEffect(() => {
    let widget: { destroy: () => void; chart: unknown; on: (e: string, cb: (p: never) => void) => void } | null = null;
    let dead = false;

    const boot = async () => {
      try {
        // lazy tiers: the widget (toolbar/rail/dialogs) + the 112 indicators
        const core = (await import('openalgo-charts')) as typeof import('openalgo-charts');
        const indicators = (await import('openalgo-charts/indicators')) as typeof import('openalgo-charts/indicators');
        const widgetMod = (await import('openalgo-charts/widget')) as typeof import('openalgo-charts/widget');
        if (!registeredRef.current) {
          registeredRef.current = true;
          indicators.registerBuiltinIndicators();
        }
        if (dead || !hostRef.current) return;

        const feed = createVolosFeed({ onStatus: (s) => store.setStatus(s) });
        widget = widgetMod.createWidget(hostRef.current, {
          feed,
          symbol: 'BTC',
          exchange: 'BINANCE',
          interval: '1h',
          intervals: [...CHART_TFS],
          chartType: 'candlestick',
          theme: 'dark',
          persist: 'chartdesk',
          lookbackBars: 800,
          topbar: true,
          statusline: true,
          rail: true,
          panels: true,
          indicators: true,
          locale: 'en-US',
          now: () => Date.now(),
        }) as unknown as typeof widget;

        const w = widget as unknown as {
          on: (e: string, cb: (p: { symbol?: string; interval?: string }) => void) => void;
          ready: Promise<void>;
          chart: {
            addIndicator: (id: string, settings?: Record<string, unknown>) => { id: string };
            removeIndicator: (instanceId: string) => boolean;
            on: (e: string, cb: (p: { indicatorId?: string }) => void) => void;
          };
          setSymbol: (s: string) => void;
          setInterval: (code: string) => void;
          symbol: () => string;
          interval: () => string;
        };

        w.on('symbol', (p) => {
          if (p?.symbol) store.setDataset({ symbol: p.symbol.toUpperCase().slice(0, 10) });
        });
        w.on('interval', (p) => {
          if (p?.interval) store.setDataset({ tf: p.interval });
        });
        // the deep loop: a study's SOURCE button opens its code in the pine
        // editor directly below (same studio — no view switch)
        w.chart.on('indicatorSource', (p) => {
          if (p?.indicatorId?.startsWith('volscript:') || p?.indicatorId?.startsWith('pine:')) openScriptInEditor(p.indicatorId);
        });

        // PINE studies register as soon as the engine worker is warm (the
        // 10MB wasm compiles off-thread — never blocks the chart boot). The
        // pending pine push re-adds itself here, and later pushes flow
        // through the pine push target below.
        setPinePushTarget(async (id, name, code) => {
          try {
            await registerPineScript(core.registerIndicator as never, id, name, code, createPineRunner());
            w.chart.addIndicator(id);
            return true;
          } catch {
            return false;
          }
        });
        void (async () => {
          try {
            const pendingPine = useChartDesk.getState().pendingPine;
            useChartDesk.getState().setPendingPine(null);
            await registerPineStudies(core.registerIndicator as never, null);
            if (pendingPine) {
              try {
                w.chart.addIndicator(`pine:${slugifyPineScript(pendingPine.name)}`);
                store.pushScriptName(pendingPine.name);
              } catch {
                /* compile error in the queued pine script */
              }
            }
          } catch {
            /* pine engine cold — the picker still has the volscript + builtin studies */
          }
        })();

        // expose the handle the editor / AI desk pushes scripts through
        setChartDeskHandle({
          addScriptToChart: (code, name) => {
            try {
              const title = name ?? code.match(/(?:indicator|strategy)\("([^"]+)"\)/)?.[1] ?? 'Script';
              if (isPineScript(code)) {
                // pine: the descriptor registers at once, the probe finalizes
                // plots/inputs as the worker warms
                const id = `pine:${slugifyPineScript(title)}`;
                void registerPineScript(core.registerIndicator as never, id, title, code, pineRunnerRef.current ?? createPineRunner());
                store.pushScriptName(title);
                w.chart.addIndicator(id);
                return id;
              }
              const id = `volscript:${slugifyScript(title)}`;
              registerVolScript(core.registerIndicator as never, id, title, code);
              store.pushScriptName(title);
              w.chart.addIndicator(id);
              return id;
            } catch {
              return null;
            }
          },
          setSymbol: (s) => {
            w.setSymbol(s);
            store.setDataset({ symbol: s });
          },
          setInterval: (tf) => {
            try {
              w.setInterval(tf);
            } catch {
              /* unknown interval pill — the store still moves below */
            }
            store.setDataset({ tf });
          },
        });

        // REGISTER every script descriptor NOW — synchronously for the
        // editor draft and the pending push — so the widget's saved-layout
        // restore (which runs while `ready` settles) finds them in the
        // registry instead of dropping them as "unavailable study"
        await registerAllScripts(core.registerIndicator as never);
        const pending = useChartDesk.getState().pending;
        useChartDesk.getState().setPending(null);

        // keep the chart API + register fn for live study swaps from the
        // sync effect below
        registerFnRef.current = core.registerIndicator as never;
        chartApiRef.current = w.chart;

        // the persisted layout + FIRST bar load must land before studies can
        // be ADDED (a chart without series drops them)
        try {
          await w.ready;
        } catch {
          /* storage refused — defaults are up, studies can still be added */
        }

        // add the pending push as a live instance (the editor draft's study
        // is applied by the sync effect the moment it compiles — tracked, so
        // it swaps in place on later edits instead of stacking)
        if (pending) {
          try {
            const title = pending.name || pending.code.match(/(?:indicator|strategy)\("([^"]+)"\)/)?.[1] || 'Script';
            const id = isPineScript(pending.code)
              ? `pine:${slugifyPineScript(title)}`
              : `volscript:${slugifyScript(title)}`;
            const api = w.chart.addIndicator(id);
            appliedRef.current = { id, instance: api.id };
          } catch {
            /* compile error — the study's data status shows it */
          }
        }

        // the widget restores its own persisted dataset — surface it in the
        // store so the script dataset below follows the chart
        try {
          store.setDataset({ symbol: w.symbol().toUpperCase().slice(0, 10), tf: w.interval() });
        } catch {
          /* default dataset is up */
        }

        if (!dead) {
          setReady(true);
          store.setStatus('live');
        }
      } catch (e) {
        if (!dead) setLibError(e instanceof Error ? e.message : 'failed to load OpenAlgo Charts');
      }
    };
    void boot();

    return () => {
      dead = true;
      setChartDeskHandle(null);
      setPinePushTarget(null);
      try {
        widget?.destroy();
      } catch {
        /* already gone */
      }
    };
  }, []);

  // ── the chart is the source of truth for the dataset: symbol/interval ──────
  // changes flow into the script dataset, so the backtest + performance below
  // always run on the same bars the chart is showing.
  useEffect(() => {
    const lab = useScriptLab.getState();
    if (lab.symbol !== symbol || lab.tf !== tf) {
      lab.setDataset({ symbol, tf: tf as (typeof SCRIPTLAB_TFS)[number] });
      void lab.refreshBars();
    }
  }, [symbol, tf]);

  // ── the deep loop: a script that compiles in the editor below applies ──────
  // as a study on the chart above. Code/name/input changes re-register the
  // descriptor and swap the live instance in place; dataset-only reruns (same
  // script) leave the chart study alone — it follows the chart's own bars.
  // Pine drafts (the TradeIQ catalog, AI translations, anything //@version)
  // register through the pine bridge on the PineWASM engine.
  useEffect(() => {
    if (!ready || !registerFnRef.current || !chartApiRef.current) return;
    if (!result?.ok || !scriptCode) return;
    const title = scriptName || result.title || 'Script';
    const pine = isPineScript(scriptCode);
    const id = pine ? `pine:${slugifyPineScript(title)}` : `volscript:${slugifyScript(title)}`;
    const sig = `${id}|${scriptCode}|${JSON.stringify(inputs)}`;
    if (sig === lastSigRef.current) return;
    lastSigRef.current = sig;
    const chart = chartApiRef.current;
    const swapIn = (api: { id: string }) => {
      // swap the live instance so the new calc closure takes effect
      if (appliedRef.current && appliedRef.current.id === id) {
        try {
          chart.removeIndicator(appliedRef.current.instance);
        } catch {
          /* already gone */
        }
      }
      appliedRef.current = { id, instance: api.id };
      store.pushScriptName(title);
    };
    if (pine) {
      // async register (the probe warms the worker cache); a stale sig lands
      // after a newer edit — only the newest sig may add its instance
      void registerPineScript(
        registerFnRef.current as never,
        id,
        title,
        scriptCode,
        (pineRunnerRef.current ??= createPineRunner()),
      )
        .then(() => {
          if (lastSigRef.current !== sig) return;
          try {
            swapIn(chart.addIndicator(id, inputs as Record<string, unknown>));
          } catch {
            /* compile error — the editor's status strip shows it */
          }
        })
        .catch(() => {
          /* compile error — the editor's status strip shows it */
        });
    } else {
      try {
        registerVolScript(registerFnRef.current as never, id, title, scriptCode);
        swapIn(chart.addIndicator(id, inputs as Record<string, unknown>));
      } catch {
        /* compile error — the editor's status strip shows it */
      }
    }
  }, [result, ready, scriptName, scriptCode, inputs]);

  return (
    <div ref={workspaceRef} className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#04060a]">
      {/* ── the BIG chart — the widget's own topbar IS the toolbar ─────────── */}
      <div
        className={`relative min-h-[280px] overflow-hidden ${bottomCollapsed ? 'flex-1' : 'flex-none'}`}
        style={bottomCollapsed ? undefined : { height: `${chartSplitPct}%` }}
      >
        <div ref={hostRef} className="h-full w-full" />

        {/* floating AI copilot chip — the shell topbar is off on this view */}
        <button
          onClick={copilot.toggle}
          title="AI Copilot — the agentic research desk"
          className={`absolute right-3 top-14 z-10 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider backdrop-blur transition ${
            copilot.open
              ? 'border-violet-500/60 bg-violet-950/70 text-violet-200 shadow-[0_0_14px_rgba(139,92,246,0.25)]'
              : 'border-zinc-700/60 bg-zinc-950/70 text-zinc-400 hover:border-violet-700/60 hover:text-violet-300'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          ai copilot
        </button>

        {/* connectivity guard while the feed warms up */}
        {ready && status && status !== 'live' && (
          <span className="absolute bottom-2 left-2 z-10 rounded-md border border-zinc-800 bg-zinc-950/90 px-2 py-0.5 font-mono text-[9px] text-zinc-400">
            {status}
          </span>
        )}

        {!ready && !libError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#04060a] text-zinc-500">
            <ChartCandlestick className="h-6 w-6 animate-pulse text-teal-400/70" />
            <p className="text-[11px]">loading OpenAlgo Charts…</p>
          </div>
        )}
        {libError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#04060a] text-rose-300">
            <ChartCandlestick className="h-6 w-6" />
            <p className="text-[11px]">chart engine failed to load</p>
            <p className="max-w-[420px] text-center text-[9px] text-zinc-500">{libError}</p>
          </div>
        )}
      </div>

      {/* the draggable divider between the chart and the script panel */}
      <SplitDivider containerRef={workspaceRef} />

      {/* ── backtesting + pinescript, below the chart: the unified panel ──── */}
      <ScriptPanel />
    </div>
  );
}
