/**
 * Imported-strategies demo — the 19 battle-tested Pine ports (everything but
 * the fresh canonical ema-cross) running the full pipeline on REAL venue
 * bars: backtest with the strategy's own defaults → walk-forward 70/30
 * verdict (the same judge the AI Backtest Loop uses) → Settings Lab sweep
 * over the strategy's own inputs, ranked, best vs default.
 *
 * Frozen to scripts/pinewasm-imported-results.json for the demo GIF.
 * Every featured strategy is an IMPORTED port (TradingView built-ins,
 * Alorse/public ports, authored hybrids) — none were written for this round.
 *
 * Run: node scripts/pinewasm-imported-demo.mjs
 */
import {
  runPine,
  sweepVariants,
  rankVariants,
  suggestAxis,
  sweepableInputs,
  strategyById,
  pineEngineVersion,
  combosOf,
  STRATEGIES,
} from '../src/lib/pinewasm/index.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { scoreWindows } from '../src/lib/scriptlang/walkforward.ts';
import { writeFileSync } from 'node:fs';

/** featured imported strategies — id → datasets (default: 1h + 4h) */
const FEATURED = [
  { id: 'supertrend', datasets: ['BTC-1h', 'BTC-4h'] },
  { id: 'turtle-donchian', datasets: ['BTC-1h', 'BTC-4h'] },
  { id: 'connors-rsi2', datasets: ['BTC-1h', 'BTC-4h'] },
  { id: 'stochastic', datasets: ['BTC-5m', 'BTC-1h'] },
];
const DATASETS = [
  { symbol: 'BTC', tf: '1h', limit: 1000 },
  { symbol: 'BTC', tf: '4h', limit: 1000 },
  { symbol: 'BTC', tf: '5m', limit: 1000 },
];
const TRAIN_PCT = 0.7;
const MAX_DEMO_COMBOS = 40;
const CRITERIA = { minProfitFactor: 1.4, minWinRatePct: 55, maxDrawdownPct: 10, minTrades: 10 };

const leanWin = (w) =>
  w ? {
    netProfitPct: w.netProfitPct, trades: w.trades, winRate: w.winRate,
    profitFactor: w.profitFactor, maxDrawdownPct: w.maxDrawdownPct,
  } : null;

function fitAxes(axes) {
  const a = [...axes];
  while (combosOf({ axes: a }).length > MAX_DEMO_COMBOS && a.length > 1) {
    a[1] = { ...a[1], step: a[1].step * 2 };
    if (combosOf({ axes: a }).length > MAX_DEMO_COMBOS && a[1].step > (a[1].to - a[1].from)) break;
  }
  return a;
}

const out = {
  generatedAt: new Date().toISOString(),
  engineVersion: await pineEngineVersion(),
  criteria: CRITERIA,
  criteriaNote: 'PF ≥ 1.4 · win rate ≥ 55% · drawdown ≤ 10% in BOTH windows · ≥ 10 in-sample trades (the AI-loop default of 40 fits high-frequency baselines, not classic swing strategies on 1000 bars)',
  trainPct: TRAIN_PCT,
  /** the imported catalog: all ports, excluding the fresh canonical ema-cross */
  importedCatalog: STRATEGIES
    .filter((s) => s.id !== 'ema-cross')
    .map((s) => ({ id: s.id, name: s.name, category: s.category, description: s.description })),
  datasets: {},
  sweeps: [],
};

// ---- load real bars through the platform's own ladder ----
for (const d of DATASETS) {
  const { bars, source } = await loadBars(d.symbol, d.tf, d.limit);
  console.log(`dataset ${d.symbol} ${d.tf}: ${bars.length} bars (${source})  ${new Date(bars[0].ts).toISOString()} → ${new Date(bars[bars.length - 1].ts).toISOString()}`);
  out.datasets[`${d.symbol}-${d.tf}`] = {
    ...d, n: bars.length, source,
    from: new Date(bars[0].ts).toISOString(),
    to: new Date(bars[bars.length - 1].ts).toISOString(),
    bars: bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb })),
  };
}

// ---- every featured sweep: backtest → walk-forward → improve ----
let sweepNo = 0;
for (const { id, datasets } of FEATURED) {
  const strat = strategyById(id);
  if (!strat) throw new Error(`unknown strategy ${id}`);

  const probe = await runPine(strat.code, out.datasets['BTC-1h'].bars);
  if (!probe.ok) throw new Error(`${id} failed to compile/run: ${probe.error?.message}`);
  const numeric = sweepableInputs(probe.inputs);
  const axes = fitAxes(numeric.slice(0, 2).map(suggestAxis));
  const titles = new Map(probe.inputs.map((i) => [i.key, i.title]));

  for (const key of datasets) {
    const bars = out.datasets[key].bars;
    sweepNo++;
    const t0 = Date.now();

    // 1) BACKTEST — the strategy's own default settings, full run
    const base = await runPine(strat.code, bars);
    if (!base.ok || !base.backtest) throw new Error(`${id} @ ${key} backtest failed`);
    const splitIdx = Math.round(bars.length * TRAIN_PCT);

    // 2) WALK-FORWARD — same judge the AI Backtest Loop uses, 70/30
    const baseScore = scoreWindows(base.backtest, CRITERIA, splitIdx);

    // 3) IMPROVE — Settings Lab sweep over the strategy's own inputs
    const runs = rankVariants(
      await sweepVariants({ code: strat.code, bars, cfg: { axes }, criteria: CRITERIA, trainPct: TRAIN_PCT }),
    );
    const heldUp = runs.filter((r) => r.heldUp);
    const best = runs[0] ?? null;
    const baseOos = baseScore?.outStats?.netProfitPct ?? null;
    const bestOos = best?.outStats?.netProfitPct ?? null;

    out.sweeps.push({
      strategyId: id,
      strategyName: strat.name,
      category: strat.category,
      description: strat.description,
      dataset: key,
      axes: axes.map((a) => ({ ...a, title: titles.get(a.key) ?? a.key })),
      combos: runs.length,
      backtest: {
        runtimeMs: base.runtimeMs,
        stats: {
          netProfitPct: base.backtest.stats.netProfitPct,
          trades: base.backtest.stats.trades,
          winRate: base.backtest.stats.winRate,
          profitFactor: base.backtest.stats.profitFactor,
          maxDrawdownPct: base.backtest.stats.maxDrawdownPct,
          sharpe: base.backtest.stats.sharpe,
          expectancyPct: base.backtest.stats.expectancyPct,
          avgHoldBars: base.backtest.stats.avgHoldBars,
        },
        equity: base.backtest.equity,
        trades: base.backtest.trades.map((t) => ({
          side: t.side, entryIdx: t.entryIdx, exitIdx: t.exitIdx,
          pnlPct: t.pnlPct, reason: t.reason, bars: t.bars,
        })),
      },
      walkforward: baseScore
        ? {
            splitIdx,
            splitBarTs: new Date(bars[splitIdx]?.ts ?? bars[0].ts).toISOString(),
            verdict: baseScore.heldUp ? 'heldUp' : baseScore.metInSample ? 'curveFit' : baseScore.weak ? 'weak' : 'missed',
            score: baseScore.score,
            inStats: leanWin(baseScore.inStats),
            outStats: leanWin(baseScore.outStats),
            inEquity: baseScore.inStats.equity,
            outEquity: baseScore.outStats.equity,
          }
        : null,
      runs: runs.map((r) => ({
        id: r.id, inputs: r.inputs, ok: r.ok, score: r.score, verdict: r.verdict,
        heldUp: r.heldUp, overfit: r.overfit, weak: r.weak,
        inStats: leanWin(r.inStats), outStats: leanWin(r.outStats), full: r.full,
        ...(r.error ? { error: r.error } : {}),
      })),
      best: best
        ? {
            id: best.id, inputs: best.inputs, score: best.score, verdict: best.verdict,
            inStats: leanWin(best.inStats), outStats: leanWin(best.outStats), full: best.full,
            inEquity: best.inStats?.equity ?? [],
            outEquity: best.outStats?.equity ?? [],
          }
        : null,
      summary: {
        okRuns: runs.filter((r) => r.ok && r.verdict !== 'noTrades').length,
        heldUp: heldUp.length,
        baseOos,
        bestOos,
        deltaOos: baseOos != null && bestOos != null ? bestOos - baseOos : null,
      },
      elapsedMs: Date.now() - t0,
    });
    console.log(
      `${String(sweepNo).padStart(2, '0')} ${id} @ ${key}: backtest ${base.backtest.stats.trades} trades (${base.runtimeMs}ms) · ` +
      `WF ${baseScore.heldUp ? 'HELD UP' : baseScore.metInSample ? 'CURVE FIT' : baseScore.weak ? 'WEAK' : 'MISSED'} · ` +
      `${runs.length} combos, heldUp ${heldUp.length} · default OOS ${baseOos == null ? '—' : baseOos.toFixed(2) + '%'} → best OOS ${bestOos == null ? '—' : bestOos.toFixed(2) + '%'} ` +
      `(${((Date.now() - t0) / 1000).toFixed(1)}s)`,
    );
  }
}

// ---- totals ----
out.totals = {
  sweeps: out.sweeps.length,
  combos: out.sweeps.reduce((s, x) => s + x.combos, 0),
  heldUpCombos: out.sweeps.reduce((s, x) => s + x.summary.heldUp, 0),
  sweepsWhereBestBeatsDefaultOos: out.sweeps.filter((x) => (x.summary.deltaOos ?? -1) > 0).length,
  defaultHeldUp: out.sweeps.filter((x) => x.walkforward?.verdict === 'heldUp').length,
  importedStrategies: out.importedCatalog.length,
};
console.log('\nTOTALS', JSON.stringify(out.totals, null, 2));

writeFileSync(new URL('./pinewasm-imported-results.json', import.meta.url), JSON.stringify(out));
console.log('\nfrozen → scripts/pinewasm-imported-results.json');
