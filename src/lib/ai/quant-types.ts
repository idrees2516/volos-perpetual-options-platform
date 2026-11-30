// ---------------------------------------------------------------------------
// quant-types — CLIENT-SAFE types shared by the Quant copilot UI, the store
// bridge and the API route. No engine imports here: this file is bundled into
// the browser, so everything must be JSON-serializable and dependency-free.
// ---------------------------------------------------------------------------

/** what the studio looks like right now — shipped with every copilot request */
export interface QuantStudioContext {
  view: 'scriptlab';
  symbol: string;
  tf: string;
  limit: number;
  bars: number | null;
  barsSource: string | null;
  scriptName: string;
  /** true when the editor holds a Pine v3-v6 strategy (sweepable) */
  isPine: boolean;
  /** true when the editor holds ANY runnable strategy (has a backtest) */
  isStrategy: boolean;
  engine: 'pine' | 'volscript' | null;
  loop: {
    running: boolean;
    phase: string | null;
    best: string | null;
  } | null;
  criteria: { minProfitFactor: number; minWinRatePct: number; maxDrawdownPct: number; minTrades: number };
  trainPct: number;
  maxAttempts: number;
  /** the editor's current code — the tools' "strategy on the chart" default */
  code?: string;
}

/** one chart-changing instruction the copilot hands to the client */
export interface QuantClientAction {
  type:
    | 'load_strategy'
    | 'set_dataset'
    | 'configure_loop'
    | 'start_loop'
    | 'open_tab'
    | 'run_sweep';
  /** load_strategy */ strategyId?: string;
  /** set_dataset */ dataset?: { symbol?: string; tf?: string; limit?: number };
  /** configure_loop */ loop?: {
    criteria?: { minProfitFactor?: number; minWinRatePct?: number; maxDrawdownPct?: number; minTrades?: number };
    trainPct?: number;
    maxAttempts?: number;
    goal?: string;
  };
  /** open_tab */ tab?: 'editor' | 'backtest' | 'performance' | 'simulation' | 'loop' | 'settings' | 'library' | 'options' | 'data' | 'ai';
  /** run_sweep */ axes?: Array<{ key: string; from: number; to: number; step: number }>;
  /** why the copilot did this (shown on Apply in Manual mode) */
  reason?: string;
}

/** the plan card's data (the video's brief → plan) */
export interface QuantPlanData {
  symbol: string;
  tf: string;
  bars: number;
  strategy: string;
  strategyName: string;
  criteria: { minProfitFactor: number; minWinRatePct: number; maxDrawdownPct: number; minTrades: number };
  capital: number;
  equityPct: number;
  maxEntries: number;
  trainPct: number;
  attempts: number;
  goal: string;
  headline: string;
  isOos: boolean;
}
