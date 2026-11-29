// ─────────────────────────────────────────────────────────────────────────────
// pine-tools — the AI COPILOT'S Pine Script toolbelt.
//
// Real Pine Script v6 through the PineWASM engine (Rust -> WASM):
//   • pine_catalog — the curated TradeIQ library (indicators + strategies
//                    ported from the channel's last-month videos) with each
//                    script's provenance and inputs.
//   • pine_run     — compile & run any Pine v6 source (or a catalog script
//                    by name) on live market bars: plots, signals, and the
//                    full strategy backtest with the broker emulator.
// ─────────────────────────────────────────────────────────────────────────────

import { tool, jsonSchema } from 'ai';
import { runPine, validatePine } from '@/lib/pinewasm';
import { BUILTIN_PINE_SCRIPTS, PINE_CATEGORIES } from '@/lib/pinewasm/library';
import { loadBars, TF_KEYS, type TfKey } from '@/lib/quant/indicator-service';

export const pineSystemPrompt = () =>
  `PINE LAB tools — you compile and run REAL Pine Script v6 through the PineWASM engine (a Rust compiler + CSIL bytecode VM compiled to WASM, with a strategy broker emulator). pine_catalog lists the curated TradeIQ indicator/strategy library (ported from the channel's videos, with provenance and inputs). pine_run compiles and runs ANY Pine v6 source — or a catalog script by name — on live market bars (BTC/ETH/SOL, 5m..1d) and returns plots, signal counts, and for strategy() scripts a full backtest (trades, netProfit, winRate, profitFactor, maxDrawdown, sharpe, equity curve). Use these for "test a supertrend strategy on BTC", "what does the TradeIQ RSI replacement do", "backtest the UT Bot on ETH 1h", "write me a Pine indicator and run it". When you write Pine: v6 only, no alert() calls (unsupported), ta.* lengths must be int literals or inputs.`;

export const pineTools = {
  pine_catalog: tool({
    description:
      'The Pine Lab catalog: every curated Pine Script v6 indicator/strategy ported from the TradeIQ channel (name, category, kind, description, inputs, and the source video). Use FIRST to answer "what TradeIQ indicators are available" or to pick a script to run by name.',
    parameters: jsonSchema<Record<string, never>>({ type: 'object', properties: {} }),
    execute: async () => ({
      categories: PINE_CATEGORIES.map((c) => ({ key: c.key, label: c.label, description: c.description })),
      scripts: BUILTIN_PINE_SCRIPTS.map((s) => ({
        name: s.name,
        category: s.category,
        kind: s.kind,
        description: s.description,
        inputs: (s.code.match(/input\.\w+\(/g) ?? []).length,
        source: s.source ? { video: s.source.title, date: s.source.date, videoId: s.source.videoId, original: s.source.original ?? null } : null,
      })),
      tool: 'pine_catalog',
    }),
  }),

  pine_run: tool({
    description:
      'Compile and run Pine Script v6 on live market bars through the PineWASM engine. Pass either a catalog script name OR full Pine source. Returns: compile diagnostics (with line numbers), the plot series (title + last values + coverage), signal counts, and — for strategy() scripts — the full backtest (trades, equity curve, netProfitPct, winRate, profitFactor, maxDrawdownPct, sharpe, avgHoldBars). Use for "run/backtest/test" requests about Pine scripts.',
    parameters: jsonSchema<{ name?: string; code?: string; symbol?: string; tf?: string; limit?: number }>({
      type: 'object',
      properties: {
        name: { type: 'string', description: 'a script name from pine_catalog (e.g. "UT Bot Alerts")' },
        code: { type: 'string', description: 'full Pine Script v6 source (//@version=6 …) — overrides name' },
        symbol: { type: 'string', enum: ['BTC', 'ETH', 'SOL'], description: 'market (default BTC)' },
        tf: { type: 'string', enum: [...TF_KEYS], description: '1m|5m|15m|30m|1h|4h|1d (default 1h)' },
        limit: { type: 'number', description: 'bar window 60–1000 (default 500)' },
      },
    }),
    execute: async ({ name, code, symbol, tf, limit }) => {
      const symbol_ = (symbol ?? 'BTC').toUpperCase() as 'BTC';
      const tf_ = (TF_KEYS.includes(tf as TfKey) ? tf : '1h') as TfKey;
      const limit_ = Math.max(60, Math.min(1000, Math.round(Number(limit ?? 500))));

      let source = code?.trim() ?? '';
      let scriptName = name?.trim() ?? null;
      if (!source && scriptName) {
        const hit = BUILTIN_PINE_SCRIPTS.find((s) => s.name.toLowerCase() === scriptName!.toLowerCase());
        if (!hit) {
          return {
            error: `no catalog script called "${scriptName}" — call pine_catalog for the list`,
            tool: 'pine_run',
          };
        }
        source = hit.code;
      }
      if (!source) {
        return { error: 'pass either a catalog script name or full Pine v6 source', tool: 'pine_run' };
      }

      try {
        const { bars, source: barSource } = await loadBars(symbol_, tf_, limit_);
        const t0 = Date.now();
        const result = await runPine(source, bars, {});
        const computeMs = Date.now() - t0;

        if (!result.ok) {
          return {
            ok: false,
            error: `line ${result.error?.line ?? '?'}: ${result.error?.message ?? 'compile failed'}`,
            kind: 'pine-compile',
            symbol: symbol_,
            tf: tf_,
            tool: 'pine_run',
          };
        }

        const out: Record<string, unknown> = {
          ok: true,
          title: result.title,
          kind: result.kind,
          symbol: symbol_,
          tf: tf_,
          bars: bars.length,
          barSource,
          computeMs,
          plots: result.plots.map((p) => {
            const fin = p.data.filter(Number.isFinite);
            return {
              title: p.title,
              style: p.style,
              color: p.color,
              last: fin.length ? Number(fin[fin.length - 1].toFixed(4)) : null,
              mean: fin.length ? Number((fin.reduce((a, b) => a + b, 0) / fin.length).toFixed(4)) : null,
              coveragePct: Number(((fin.length / (p.data.length || 1)) * 100).toFixed(1)),
            };
          }),
          signals: result.shapes.map((s) => ({
            title: s.title,
            count: s.cond.filter(Boolean).length,
            style: s.style,
            lastBar: s.cond.map(Boolean).lastIndexOf(true),
          })),
          levels: result.hlines.map((h) => ({ title: h.title, price: h.price })),
          tool: 'pine_run',
        };

        if (result.kind === 'strategy' && result.backtest) {
          const bt = result.backtest;
          const eq = bt.equity;
          const thin = eq.length > 120 ? eq.filter((_, i) => i % Math.ceil(eq.length / 120) === 0) : eq;
          out.backtest = {
            initialCapital: bt.stats.initialCapital,
            finalEquity: Number(bt.stats.finalEquity.toFixed(2)),
            netProfitPct: Number(bt.stats.netProfitPct.toFixed(2)),
            trades: bt.stats.trades,
            winRatePct: Number(bt.stats.winRate.toFixed(1)),
            profitFactor: Number(bt.stats.profitFactor.toFixed(2)),
            maxDrawdownPct: Number(bt.stats.maxDrawdownPct.toFixed(2)),
            sharpe: Number(bt.stats.sharpe.toFixed(2)),
            avgHoldBars: Number(bt.stats.avgHoldBars.toFixed(1)),
            expectancyPct: Number(bt.stats.expectancyPct.toFixed(3)),
            exposurePct: Number(bt.stats.exposurePct.toFixed(1)),
            equityCurve: thin.map((v) => Number(v.toFixed(2))),
            lastTrades: bt.trades.slice(-6).map((t) => ({
              side: t.side,
              entry: Number(t.entryPrice.toFixed(2)),
              exit: Number(t.exitPrice.toFixed(2)),
              pnlPct: Number(t.pnlPct.toFixed(2)),
              bars: t.bars,
            })),
          };
        }
        return out;
      } catch (e) {
        return {
          error: e instanceof Error ? e.message : 'pine run failed',
          tool: 'pine_run',
        };
      }
    },
  }),

  pine_validate: tool({
    description:
      'Compile-check Pine Script v6 source without running it. Returns structured errors (line numbers) and warnings from the PineWASM compiler. Use before pine_run when writing new Pine code.',
    parameters: jsonSchema<{ code: string }>({
      type: 'object',
      properties: {
        code: { type: 'string', description: 'full Pine Script v6 source to validate' },
      },
      required: ['code'],
    }),
    execute: async ({ code }) => {
      try {
        const v = await validatePine(code);
        return {
          ok: v.ok,
          errors: v.errors.map((e) => ({ line: e.line, col: e.col, message: e.message })),
          warnings: v.warnings.slice(0, 10),
          tool: 'pine_validate',
        };
      } catch (e) {
        return { error: e instanceof Error ? e.message : 'validate failed', tool: 'pine_validate' };
      }
    },
  }),
};
