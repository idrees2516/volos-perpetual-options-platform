'use client';

// VolOS — perpetual options strategy terminal.
//
// UNIFIED COLLAPSIBLE WORKBENCH shell:
//   • One rail   — STRATEGIES pinned on top, then Paper Desk and every
//                  analytics view below (the old left/right panels merged)
//   • Center     — the active workspace under a breadcrumb header
//   • Right      — the AI Copilot drawer (grounded in live terminal context)
//
// The former two-sided shell (left Analytics rail + right Strategy Lab rail)
// is retired; the merged rail collapses to a slim icon strip (keyboard `[` / `]`),
// and the active view, rail state and the selected strategy all persist across
// reloads. The AI Copilot is grounded in the live terminal context via
// CopilotContextBridge.

import { useEffect } from 'react';
import { MarketProvider } from '@/hooks/use-market';
import { usePersistedString } from '@/hooks/use-persisted-state';
import { TopBar, type ViewId } from '@/components/terminal/topbar';
import { Workbench, useRailHotkeys } from '@/components/terminal/workbench';
import { StrategiesView } from '@/components/terminal/strategies/strategies-view';
import { GammaLabView } from '@/components/terminal/gamma-lab/gamma-lab-view';
import { QuantLabView } from '@/components/terminal/quantlab/quantlab-view';
import { OrderFlowView } from '@/components/terminal/orderflow/orderflow-view';
import { ForecastView } from '@/components/terminal/forecast/forecast-view';
import { ChainView } from '@/components/terminal/chain-view';
import { TradeView } from '@/components/terminal/trade-view';
import { PaperView } from '@/components/terminal/paper-view';
import { ScriptLabView } from '@/components/terminal/scriptlab/scriptlab-view';
import { PineLabView } from '@/components/terminal/pine/pine-lab-view';
import { MentalModelsView } from '@/components/terminal/models/mental-models-view';
import { StudioView } from '@/components/terminal/studio/studio-view';
import { PriceChartView } from '@/components/terminal/chartdesk/price-chart-view';
import { CopilotPanel, MarketSpotBridge, CopilotContextBridge } from '@/components/terminal/copilot/copilot-panel';
import { useCopilot } from '@/stores/copilot-store';
import { rehydrateStrategy } from '@/stores/strategy-store';
import { usePersistedFlag } from '@/hooks/use-persisted-flag';

const VALID_VIEWS: ViewId[] = ['strategies', 'models', 'studio', 'gamma', 'quant', 'orderflow', 'forecast', 'chain', 'trade', 'paper', 'scriptlab', 'chartdesk', 'pinelab'];

function Terminal() {
  // The active workspace persisted as an external store — restored without a
  // setState-in-effect (SSR snapshot `strategies`, reconciled after hydration).
  const [savedView, setView] = usePersistedString('volos-view', 'strategies');
  const view: ViewId = VALID_VIEWS.includes(savedView as ViewId) ? (savedView as ViewId) : 'strategies';
  const [railCollapsed, toggleRail] = usePersistedFlag('volos-rail-collapsed', false);
  const copilotOpen = useCopilot((s) => s.open);
  useRailHotkeys(toggleRail);

  // Restore the persisted strategy selection after mount (zustand store — not React state).
  useEffect(() => {
    rehydrateStrategy();
  }, []);

  return (
    // fixed terminal shell: topbar + workspace, all inside the viewport
    // (h-dvh) — every view scrolls internally. On the Chart Desk studio the
    // topbar ticker strip is OFF and the page footer is gone everywhere —
    // the whole viewport belongs to the chart + the script panel below it.
    <div className="flex flex-col overflow-hidden bg-[#05070a] text-zinc-200" style={{ height: '100dvh' }}>
      {view !== 'chartdesk' && <TopBar />}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Workbench view={view} onView={(v) => setView(v)} collapsed={railCollapsed} onToggleCollapsed={toggleRail}>
          {view === 'strategies' && <StrategiesView onOpenTrade={() => setView('trade')} />}
          {view === 'models' && <MentalModelsView />}
          {view === 'studio' && <StudioView />}
          {view === 'gamma' && <GammaLabView />}
          {view === 'quant' && <QuantLabView />}
          {view === 'orderflow' && <OrderFlowView />}
          {view === 'forecast' && <ForecastView />}
          {view === 'chain' && <ChainView onOpenBuilder={() => setView('strategies')} />}
          {view === 'trade' && <TradeView onOpenBuilder={() => setView('strategies')} />}
          {view === 'paper' && <PaperView />}
          {view === 'scriptlab' && <ScriptLabView />}
          {view === 'pinelab' && <PineLabView />}
          {view === 'chartdesk' && <PriceChartView />}
        </Workbench>
        <CopilotPanel view={view} onView={setView} />
      </div>
      <MarketSpotBridge />
      <CopilotContextBridge view={view} />
    </div>
  );
}

export default function Home() {
  return (
    <MarketProvider>
      <Terminal />
    </MarketProvider>
  );
}
