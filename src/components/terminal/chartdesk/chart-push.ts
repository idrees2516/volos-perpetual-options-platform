// ─────────────────────────────────────────────────────────────────────────────
// Chart Desk push channel — the chartdesk UI store + the widget handle the
// Script Lab (and the studio's own panel below the chart) talks to.
//
// Deliberately a SEPARATE module from price-chart-view: the Chart Desk studio
// now embeds the Script Lab panel components (editor/backtest/performance),
// and the editor imports pushScriptToChart — keeping both in the view would
// create an import cycle (view → panel → editor → view). This module sits at
// the bottom of the graph and everyone imports it.
// ─────────────────────────────────────────────────────────────────────────────

import { create } from 'zustand';
import { setPersistedString } from '@/hooks/use-persisted-state';
import { useScriptLab, SCRIPTLAB_TFS } from '@/stores/scriptlab-store';
import { getRegisteredScript } from './volscript-bridge';
import { getRegisteredPineScript } from './pine-bridge';

// ── chartdesk store (non-persisted UI state; the widget persists its own) ─────

interface ChartDeskState {
  symbol: string;
  tf: string;
  status: string;
  scripts: string[]; // registered script names
  /** a script pushed while the chart was unmounted — added on next mount */
  pending: { code: string; name: string } | null;
  /** a PINE script pushed while the chart was unmounted (PineWASM engine) */
  pendingPine: { code: string; name: string } | null;
  setDataset: (d: { symbol?: string; tf?: string }) => void;
  setStatus: (s: string) => void;
  pushScriptName: (name: string) => void;
  setPending: (p: { code: string; name: string } | null) => void;
  setPendingPine: (p: { code: string; name: string } | null) => void;
}

export const useChartDesk = create<ChartDeskState>((set) => ({
  symbol: 'BTC',
  tf: '1h',
  status: 'connecting…',
  scripts: [],
  pending: null,
  pendingPine: null,
  setDataset: (d) => set((s) => ({ symbol: d.symbol ?? s.symbol, tf: d.tf ?? s.tf })),
  setStatus: (status) => set({ status }),
  pushScriptName: (name) =>
    set((s) => ({ scripts: s.scripts.includes(name) ? s.scripts : [...s.scripts, name] })),
  setPending: (pending) => set({ pending }),
  setPendingPine: (pendingPine) => set({ pendingPine }),
}));

// ── the widget handle Script Lab pushes scripts onto ─────────────────────────

export interface ChartDeskHandle {
  addScriptToChart: (code: string, name?: string) => string | null;
  setSymbol: (s: string) => void;
  /** switch the chart's interval (also drives the script dataset below) */
  setInterval: (tf: string) => void;
}

let handle: ChartDeskHandle | null = null;
export function setChartDeskHandle(h: ChartDeskHandle | null) {
  handle = h;
}
export function getChartDeskHandle(): ChartDeskHandle | null {
  return handle;
}

/** one-click "open this script's code in the editor" — chart → the pine editor.
 *  In the Chart Desk studio the editor is the panel right below the chart, so
 *  the code opens in place; only when the studio is NOT mounted does it fall
 *  back to switching over to the standalone Script Lab view. Pine (`pine:`
 *  prefixed) studies open in the Pine Lab instead. */
export function openScriptInEditor(descriptorId: string) {
  if (descriptorId.startsWith('pine:')) {
    void import('@/stores/pine-store').then(({ usePineLab, rehydratePineLab }) => {
      rehydratePineLab();
      const script = getRegisteredPineScript(descriptorId);
      if (script) {
        usePineLab.getState().loadScript(script.name, script.code, 'my-pine', 'from the Chart Desk');
      }
      setPersistedString('volos-view', 'pinelab');
    });
    return;
  }
  const script = getRegisteredScript(descriptorId);
  const lab = useScriptLab.getState();
  if (script) {
    lab.loadScript({ name: script.name, code: script.code, category: 'trend', description: 'from the Chart Desk' });
  }
  if (getChartDeskHandle()) {
    lab.setBottomTab('editor');
  } else {
    setPersistedString('volos-view', 'scriptlab');
  }
}

/** one-click "put this script on the price chart" — editor → chart.
 *  Works even when the chart is unmounted: the script is queued and the
 *  Chart Desk adds it the moment it boots. */
export function pushScriptToChart(code: string, name?: string) {
  if (handle?.addScriptToChart(code, name)) {
    setPersistedString('volos-view', 'chartdesk');
    return 'pushed' as string | null;
  }
  useChartDesk.getState().setPending({ code, name: name ?? 'Script' });
  setPersistedString('volos-view', 'chartdesk');
  return 'queued';
}

/** Switch the whole studio's dataset — chart + scriptlab panel together.
 *
 *  With the Chart Desk mounted, the widget itself switches (its interval
 *  pills + persisted layout follow) and the symbol/interval events flow into
 *  the script dataset, so the backtest below always runs on the chart's own
 *  bars. Without it (the standalone Script Lab), the scriptlab store moves
 *  directly. Used by the library (a scalping strategy opens on its NATIVE
 *  timeframe — 1m/5m — not whatever the chart was on) and the optimize
 *  quick-picks / matrix apply. */
export function switchChartDataset(d: { symbol?: string; tf?: string }): void {
  const h = getChartDeskHandle();
  if (h) {
    if (d.symbol) h.setSymbol(d.symbol);
    if (d.tf) h.setInterval(d.tf);
    return;
  }
  const lab = useScriptLab.getState();
  const TF_SET = new Set<string>(SCRIPTLAB_TFS);
  const patch: { symbol?: string; tf?: (typeof SCRIPTLAB_TFS)[number] } = {};
  if (d.symbol && d.symbol !== lab.symbol) patch.symbol = d.symbol;
  if (d.tf && TF_SET.has(d.tf) && d.tf !== lab.tf) patch.tf = d.tf as (typeof SCRIPTLAB_TFS)[number];
  if (patch.symbol || patch.tf) {
    lab.setDataset(patch);
    void lab.refreshBars();
  }
}
