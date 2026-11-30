// ---------------------------------------------------------------------------
// quant-studio-tools — the QUANT COPILOT'S tool belt (the AI SDK surface).
//
// Eight tools that make the copilot able to actually WORK the studio like the
// reference video: browse the strategy catalog, parse a brief into a plan,
// load a strategy onto the chart, run an honest backtest with walk-forward,
// sweep settings, launch the improvement loop, read loop status, and run
// Monte Carlo on the results.
//
// Every tool result can carry `clientAction(s)` — chart-changing instructions
// the frontend executes (Auto mode: instantly; Manual mode: behind an Apply
// button). All numbers come from the engines — never from the model.
// ---------------------------------------------------------------------------

import { tool, jsonSchema } from 'ai';
import { STRATEGIES, STRATEGY_CATEGORIES, strategyById } from '@/lib/pinewasm/catalog';
import { loadBars, type TfKey } from '@/lib/quant/indicator-service';
import type { ScriptBar } from '@/lib/scriptlang/types';
import { isPineScript } from '@/lib/pinewasm/detect';
import {
  STUDIO_SYMBOLS,
  STUDIO_TFS,
  clampCriteria,
  clampDataset,
  clampTrainPct,
  planFromBrief,
  studioBacktest,
  studioMonteCarlo,
  studioSweep,
} from './quant-studio';
import type { QuantClientAction, QuantPlanData, QuantStudioContext } from './quant-types';
import { latestJob } from './backtest-loop';

// ── shared helpers ──────────────────────────────────────────────────────────

async function studioBars(ds: { symbol?: unknown; tf?: unknown; limit?: unknown }): Promise<{ bars: ScriptBar[]; source: string; ds: { symbol: string; tf: TfKey; limit: number } }> {
  const d = clampDataset(ds);
  const loaded = await loadBars(d.symbol, d.tf, d.limit);
  const bars: ScriptBar[] = loaded.bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb }));
  return { bars, source: loaded.source, ds: d };
}

function planCard(p: ReturnType<typeof planFromBrief>, bars: number, headline: string): QuantPlanData {
  return {
    symbol: p.symbol,
    tf: p.tf,
    bars,
    strategy: p.strategy,
    strategyName: p.strategyName,
    criteria: p.criteria,
    capital: p.capital,
    equityPct: p.equityPct,
    maxEntries: p.maxEntries,
    trainPct: p.trainPct,
    attempts: p.attempts,
    goal: p.goal,
    headline,
    isOos: true,
  };
}

// ── the system prompt ───────────────────────────────────────────────────────

export function quantStudioSystemPrompt(ctx: QuantStudioContext | null): string {
  const ctxBlock = ctx
    ? `## The studio right now
- dataset: ${ctx.symbol} ${ctx.tf} · ${ctx.bars ?? '?'} bars (${ctx.barsSource ?? 'loading'}) · window ${ctx.limit}
- editor: "${ctx.scriptName}" (${ctx.engine ?? 'empty'}${ctx.isPine ? ', Pine — sweepable' : ''}${ctx.isStrategy ? ', has a backtest' : ''})
- loop criteria: PF ≥ ${ctx.criteria.minProfitFactor} · WR ≥ ${ctx.criteria.minWinRatePct}% · DD ≤ ${ctx.criteria.maxDrawdownPct}% · ≥ ${ctx.criteria.minTrades} trades · IS ${Math.round(ctx.trainPct * 100)}%
- loop: ${ctx.loop?.running ? `RUNNING (${ctx.loop.phase})` : ctx.loop?.best ? `last best: ${ctx.loop.best}` : 'idle'}`
    : '';
  return `You are Quant — the strategy copilot of the VolOS Script Lab. You behave like the reference product: the user gives a brief (typed or spoken), you build a PLAN, run the BACKTEST LOOP with walk-forward, report honest results, then Monte Carlo risk. You are concise, numeric and honest — never salesy.

## The flow you drive
1. BRIEF → quant_plan builds the plan (instrument, criteria, money management, IS/OOS split) and shows the plan card. Explain the in-sample/out-of-sample idea in one sentence: settings are tuned in-sample, the out-of-sample 15-40% is held back and only judges.
2. LOAD → quant_load puts the base strategy on the chart (clientAction).
3. TEST → quant_backtest gets the honest numbers; quant_sweep tries settings axes (same strategy, different settings).
4. IMPROVE → quant_loop launches the backtest loop (baseline + AI variants + tuning, every attempt scored in-sample AND out-of-sample).
5. RISK → quant_montecarlo resamples the best variant's trades (P(profit), median, P95/P99 drawdown, risk of ruin).

## Client actions
Tool results may include clientAction(s) — they change the user's chart and studio. In Auto mode they apply instantly; in Manual mode the user clicks Apply. Emit them for the natural next step of the plan (load the strategy, switch dataset, configure the loop, start the loop, open the right tab) — not for everything at once.

## Honesty rules (non-negotiable)
- Every number you state comes from a tool result. NEVER invent, round favorably, or extrapolate.
- If a strategy fails out-of-sample, say "curve fit" plainly. If a sweep finds nothing better, say so.
- Walk-forward means: tuned in-sample, judged out-of-sample. Never present in-sample numbers as proof.
- The user's money rules ($ capital, % equity, max entries) are constraints, not suggestions.
${ctxBlock}

Speak plainly (no emoji), use the user's language, keep answers short — the plan card and results panels carry the numbers.`;
}

// ── the tools ───────────────────────────────────────────────────────────────

export const quantStudioTools = {
  // 1 — catalog
  quant_catalog: tool({
    description:
      'The PineWASM strategy catalog: every runnable strategy (id, name, family, what it does). Use when picking a base strategy for a brief, or when the user asks what exists.',
    parameters: jsonSchema<Record<string, never>>({ type: 'object', properties: {} }),
    execute: async () => ({
      strategies: STRATEGIES.map((s) => ({ id: s.id, name: s.name, category: s.category, description: s.description })),
      categories: STRATEGY_CATEGORIES,
      symbols: STUDIO_SYMBOLS,
      timeframes: STUDIO_TFS,
      tool: 'quant_catalog',
    }),
  }),

  // 2 — brief → plan
  quant_plan: tool({
    description:
      'Turn a natural-language brief into the concrete plan card: instrument, timeframe, pass criteria (profit factor / win rate / drawdown / trades), money management ($ capital, % equity, max entries), in-sample share, attempts, goal. ALWAYS call this first when the user gives a brief like "backtest opening range breakout on bitcoin 15m with profit factor at least 1.3 and $25,000 capital". The brief (verbatim user words) is the most important argument.',
    parameters: jsonSchema<{
      brief?: string;
      symbol?: string;
      tf?: string;
      limit?: number;
      capital?: number;
      equityPct?: number;
      maxEntries?: number;
      trainPct?: number;
      attempts?: number;
      criteria?: {
        minProfitFactor?: number;
        minWinRatePct?: number;
        maxDrawdownPct?: number;
        minTrades?: number;
      };
    }>({
      type: 'object',
      properties: {
        brief: { type: 'string', description: 'the user brief, verbatim' },
        symbol: { type: 'string', description: 'override instrument: BTC | ETH | SOL (default: from the brief)' },
        tf: { type: 'string', description: 'override timeframe: 5m | 15m | 30m | 1h | 4h | 1d (default: from the brief)' },
        limit: { type: 'number', description: 'bar window, 120-1000 (default 600)' },
        capital: { type: 'number', description: 'starting capital in USD (default: from the brief, else $10,000)' },
        equityPct: { type: 'number', description: '% of equity risked per trade (default 100)' },
        maxEntries: { type: 'number', description: 'max concurrent entries (default 1)' },
        trainPct: { type: 'number', description: 'in-sample share 0.5-0.8 (default 0.6)' },
        attempts: { type: 'number', description: 'improvement attempts 2-24 (default 8)' },
        criteria: {
          type: 'object',
          properties: {
            minProfitFactor: { type: 'number' },
            minWinRatePct: { type: 'number', description: 'win rate %, 5-95' },
            maxDrawdownPct: { type: 'number', description: 'max drawdown %, 1-80' },
            minTrades: { type: 'number' },
          },
          description: 'pass criteria — overrides what the brief says',
        },
      },
    }),
    execute: async (args) => {
      // brief first (deterministic parse), then explicit structured overrides
      // — every number clamped, nothing the model sends reaches an engine raw
      const base = planFromBrief(args?.brief ?? '', { symbol: args?.symbol, tf: args?.tf, limit: args?.limit });
      const num = (v: unknown, lo: number, hi: number, d: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
      };
      const plan: typeof base = {
        ...base,
        criteria: args?.criteria
          ? clampCriteria({
              minProfitFactor: args.criteria.minProfitFactor ?? base.criteria.minProfitFactor,
              minWinRatePct: args.criteria.minWinRatePct ?? base.criteria.minWinRatePct,
              maxDrawdownPct: args.criteria.maxDrawdownPct ?? base.criteria.maxDrawdownPct,
              minTrades: args.criteria.minTrades ?? base.criteria.minTrades,
            })
          : base.criteria,
        capital: args?.capital != null ? Math.round(num(args.capital, 100, 100_000_000, base.capital)) : base.capital,
        equityPct: args?.equityPct != null ? Math.round(num(args.equityPct, 1, 100, base.equityPct)) : base.equityPct,
        maxEntries: args?.maxEntries != null ? Math.round(num(args.maxEntries, 1, 10, base.maxEntries)) : base.maxEntries,
        trainPct: args?.trainPct != null ? clampTrainPct(args.trainPct) : base.trainPct,
        attempts: args?.attempts != null ? Math.round(num(args.attempts, 2, 24, base.attempts)) : base.attempts,
      };
      const { bars, source } = await studioBars(plan);
      const card = planCard(
        plan,
        bars.length,
        `${plan.symbol} ${plan.tf} · ${bars.length} bars (${source}) · ${plan.strategyName}`,
      );
      const actions: QuantClientAction[] = [];
      if (plan.strategy !== 'custom') actions.push({ type: 'load_strategy', strategyId: plan.strategy, reason: `load ${plan.strategyName} as the base strategy` });
      actions.push({
        type: 'set_dataset',
        dataset: { symbol: plan.symbol, tf: plan.tf, limit: plan.limit },
        reason: `point the chart at ${plan.symbol} ${plan.tf}`,
      });
      actions.push({
        type: 'configure_loop',
        loop: { criteria: plan.criteria, trainPct: plan.trainPct, maxAttempts: plan.attempts, goal: plan.goal },
        reason: 'apply the plan to the backtest loop',
      });
      return { plan: card, clientActions: actions, tool: 'quant_plan' };
    },
  }),

  // 3 — load a strategy onto the chart
  quant_load: tool({
    description:
      'Load a catalog strategy onto the user chart (clientAction: load_strategy). Use after a plan picks the base strategy, or when the user names one.',
    parameters: jsonSchema<{ strategyId: string }>({
      type: 'object',
      properties: { strategyId: { type: 'string', description: 'catalog id from quant_catalog (e.g. "adx-regime-switch")' } },
      required: ['strategyId'],
    }),
    execute: async ({ strategyId }) => {
      const s = strategyById(strategyId ?? '');
      if (!s) return { error: `unknown strategy id "${strategyId}" — call quant_catalog`, tool: 'quant_load' };
      return {
        strategy: { id: s.id, name: s.name, category: s.category, description: s.description, engine: 'pine', sweepable: true },
        clientAction: { type: 'load_strategy', strategyId: s.id, reason: `load ${s.name}` },
        tool: 'quant_load',
      };
    },
  }),

  // 4 — honest backtest
  quant_backtest: tool({
    description:
      'Backtest ONE strategy on the live dataset and return the full truth: whole-window stats AND the walk-forward verdict (in-sample score, out-of-sample held-up, per-criterion checks). Use after loading, or to compare strategies.',
    parameters: jsonSchema<{
      what?: string;
      symbol?: string;
      tf?: string;
      limit?: number;
      criteria?: Record<string, number>;
      trainPct?: number;
    }>({
      type: 'object',
      properties: {
        what: { type: 'string', description: 'catalog id, or bare Pine/VolScript code (default: the strategy on the chart)' },
        symbol: { type: 'string', description: 'BTC | ETH | SOL' },
        tf: { type: 'string', description: '5m | 15m | 30m | 1h | 4h | 1d' },
        limit: { type: 'number' },
        criteria: {
          type: 'object',
          properties: {
            minProfitFactor: { type: 'number' },
            minWinRatePct: { type: 'number' },
            maxDrawdownPct: { type: 'number' },
            minTrades: { type: 'number' },
          },
          description: 'pass criteria (default: the studio loop criteria)',
        },
        trainPct: { type: 'number', description: 'in-sample share 0.5-0.8 (default 0.6)' },
      },
    }),
    execute: async ({ what, symbol, tf, limit, criteria, trainPct }) => {
      const { bars, source, ds } = await studioBars({ symbol, tf, limit });
      const target = what && what.trim().length > 0 ? what.trim() : (ctxCodeRef.code ?? '');
      if (!target) {
        return { error: 'no strategy: pass a catalog id or code, or load one on the chart first', tool: 'quant_backtest' };
      }
      const crit = clampCriteria(criteria as never);
      const r = await studioBacktest(target, bars, { criteria: crit, trainPct });
      return {
        dataset: { symbol: ds.symbol, tf: ds.tf, bars: bars.length, source },
        ...r,
        criteria: crit,
        tool: 'quant_backtest',
      };
    },
  }),

  // 5 — settings sweep
  quant_sweep: tool({
    description:
      'The Settings Lab, headless: sweep the numeric input axes of a Pine strategy (same strategy, different settings), score every combination in-sample, judge out-of-sample, rank. Use for "try different settings" / "optimize the inputs".',
    parameters: jsonSchema<{ what?: string; symbol?: string; tf?: string; limit?: number; maxAxes?: number; trainPct?: number }>({
      type: 'object',
      properties: {
        what: { type: 'string', description: 'catalog id or Pine code (default: the strategy on the chart)' },
        symbol: { type: 'string', description: 'BTC | ETH | SOL' },
        tf: { type: 'string', description: '5m | 15m | 30m | 1h | 4h | 1d' },
        limit: { type: 'number' },
        maxAxes: { type: 'number', description: 'axes to sweep, 1-3 (default 2)' },
        trainPct: { type: 'number', description: 'in-sample share (default 0.7)' },
      },
    }),
    execute: async ({ what, symbol, tf, limit, maxAxes, trainPct }) => {
      const { bars, ds } = await studioBars({ symbol, tf, limit });
      const target = what && what.trim().length > 0 ? what.trim() : (ctxCodeRef.code ?? '');
      if (!target) return { error: 'no Pine strategy to sweep — load one first (quant_load)', tool: 'quant_sweep' };
      if (!isPineScript(target)) {
        return { error: 'settings sweeps run on Pine strategies only', tool: 'quant_sweep' };
      }
      const r = await studioSweep(target, bars, { maxAxes, trainPct });
      return { dataset: { symbol: ds.symbol, tf: ds.tf, bars: bars.length }, ...r, tool: 'quant_sweep' };
    },
  }),

  // 6 — launch the loop
  quant_loop: tool({
    description:
      'Launch the backtest loop (clientAction: start_loop): baseline the current VolScript strategy, then AI variants + deterministic tuning attempt to beat the criteria — every attempt scored in-sample AND out-of-sample; the best that holds up wins. The loop runs VOLSCRIPT strategies; a Pine strategy on the chart gets the settings sweep (quant_sweep) instead.',
    parameters: jsonSchema<Record<string, never>>({ type: 'object', properties: {} }),
    execute: async () => {
      const chartCode = ctxCodeRef.code;
      if (chartCode && isPineScript(chartCode)) {
        return {
          error:
            'the chart holds a Pine strategy — the backtest loop runs VolScript strategies. Either call quant_sweep for a settings sweep of this Pine strategy, or quant_load a VolScript strategy first.',
          tool: 'quant_loop',
        };
      }
      const job = latestJob();
      return {
        loopRunning: job?.status === 'running',
        lastJob: job
          ? { status: job.status, attempts: job.attempts.length, best: job.best ? job.best.label : null, heldUp: job.best?.heldUp ?? false }
          : null,
        clientAction: { type: 'start_loop', reason: 'run the backtest loop on the plan' },
        tool: 'quant_loop',
      };
    },
  }),

  // 7 — loop status
  quant_loop_status: tool({
    description: 'Read the latest backtest-loop job: phase, attempts so far, baseline score, current best (label, in/out stats, held up). Use while a loop runs or to report the final result.',
    parameters: jsonSchema<Record<string, never>>({ type: 'object', properties: {} }),
    execute: async () => {
      const job = latestJob();
      if (!job) return { error: 'no loop has run yet — start one with quant_loop', tool: 'quant_loop_status' };
      return {
        status: job.status,
        phase: job.phase,
        dataset: { symbol: job.symbol, tf: job.tf, bars: job.bars, source: job.barsSource },
        criteria: job.criteria,
        splitIdx: job.splitIdx,
        attempts: job.attempts.map((a) => ({
          idx: a.idx,
          label: a.label,
          kind: a.kind,
          family: a.family,
          outcome: a.outcome,
          score: a.score,
          heldUp: a.heldUp,
        })),
        baselineScore: job.baselineScore,
        best: job.best
          ? { label: job.best.label, score: job.best.score, heldUp: job.best.heldUp, overfit: job.best.overfit, aiNote: job.best.aiNote ?? null }
          : null,
        foundCount: job.foundCount,
        tool: 'quant_loop_status',
      };
    },
  }),

  // 8 — Monte Carlo
  quant_montecarlo: tool({
    description:
      'Monte Carlo risk on a strategy backtest: resample/shuffle its closed trades thousands of times → P(profit), median net, P95/P99 drawdown, risk of ruin, percentile fan + histograms. Use after a good variant is found ("what are the odds", "stress test it").',
    parameters: jsonSchema<{
      what?: string;
      symbol?: string;
      tf?: string;
      limit?: number;
      capital?: number;
      runs?: number;
      method?: string;
      ruinDdPct?: number;
    }>({
      type: 'object',
      properties: {
        what: { type: 'string', description: 'catalog id or code (default: the strategy on the chart)' },
        symbol: { type: 'string', description: 'BTC | ETH | SOL' },
        tf: { type: 'string', description: '5m | 15m | 30m | 1h | 4h | 1d' },
        limit: { type: 'number' },
        capital: { type: 'number', description: 'initial capital (default from the plan, else $10,000)' },
        runs: { type: 'number', description: 'simulated paths, 200-5000 (default 1000)' },
        method: { type: 'string', description: 'resample (default) or shuffle' },
        ruinDdPct: { type: 'number', description: 'drawdown % that counts as ruin (default 30)' },
      },
    }),
    execute: async ({ what, symbol, tf, limit, capital, runs, method, ruinDdPct }) => {
      const { bars, ds } = await studioBars({ symbol, tf, limit });
      const target = what && what.trim().length > 0 ? what.trim() : (ctxCodeRef.code ?? '');
      if (!target) return { error: 'no strategy to simulate — load one first', tool: 'quant_montecarlo' };
      const bt = await studioBacktest(target, bars, {});
      if (!bt.ok || bt.trades.length < 5) {
        return { error: bt.ok ? `only ${bt.trades.length} closed trades — need ≥ 5 for Monte Carlo` : bt.error, tool: 'quant_montecarlo' };
      }
      const mc = studioMonteCarlo(bt.trades, {
        initialCapital: capital ?? bt.stats?.initialCapital ?? 10_000,
        runs,
        method: method === 'shuffle' ? 'shuffle' : 'resample',
        ruinDdPct,
      });
      const r = mc.result;
      return {
        dataset: { symbol: ds.symbol, tf: ds.tf, bars: bars.length },
        trades: bt.trades.length,
        monteCarlo: r
          ? {
              runs: r.runs,
              method: r.method,
              pProfit: r.pProfit,
              medianNet: r.medianNet,
              p5Net: r.p5Net,
              p95Net: r.p95Net,
              p95DdPct: r.p95DdPct,
              p99DdPct: r.p99DdPct,
              riskOfRuinPct: r.riskOfRuinPct,
              streaks: r.streaks,
            }
          : null,
        profitHistogram: mc.profitHistogram,
        drawdownHistogram: mc.drawdownHistogram,
        clientAction: { type: 'open_tab', tab: 'simulation', reason: 'open the Monte Carlo panel' },
        tool: 'quant_montecarlo',
      };
    },
  }),
};

// ── the chart-code side-channel ─────────────────────────────────────────────
// quant_backtest/sweep/montecarlo default to "the strategy on the chart" —
// the API route refreshes this ref from the request's context snapshot
// (the editor code) before the tools execute. Module-level on purpose: the
// tools are plain objects without per-request state.

const ctxCodeRef: { code: string | null } = { code: null };

export function setQuantContextCode(code: string | null): void {
  ctxCodeRef.code = code && code.trim().length > 0 ? code : null;
}

export function clampQuantTrainPct(v: unknown): number {
  return clampTrainPct(v);
}
