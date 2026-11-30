/**
 * PineWASM Settings Lab demo — same strategy, different settings, on REAL
 * venue bars. 4 flagship strategies × 3 datasets (BTC 1h / 4h / 5m), 2-axis
 * settings grids, every combination scored in/out-of-sample by the same
 * walk-forward judge the AI Backtest Loop uses. The default-settings baseline
 * runs first so every sweep answers: do different settings actually help,
 * out of sample? Frozen to scripts/pinewasm-sweep-results.json for the xlsx
 * report and the demo GIF.
 *
 * Run: node scripts/pinewasm-sweep-demo.mjs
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
} from '../src/lib/pinewasm/index.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { scoreWindows, DEFAULT_LOOP_CRITERIA } from '../src/lib/scriptlang/walkforward.ts';
import { writeFileSync } from 'node:fs';

const DATASETS = [
  { symbol: 'BTC', tf: '1h', limit: 1000 },
  { symbol: 'BTC', tf: '4h', limit: 1000 },
  { symbol: 'BTC', tf: '5m', limit: 1000 },
];
const STRATEGY_IDS = ['ema-cross', 'connors-rsi2', 'supertrend', 'orb'];
/** session strategies (ORB) only make sense on intraday bars — their native tf */
const STRATEGY_DATASETS = {
  orb: ['BTC-5m'],
};
const TRAIN_PCT = 0.7;
const MAX_DEMO_COMBOS = 60;
/** the judge: the loop defaults demand ≥40 in-sample trades (built for the
 *  high-frequency AIO baseline); classic swing strategies on 1000 bars trade
 *  10–40 times, so the demo judges with the honest ≥10-trade gate instead —
 *  PF / win-rate / drawdown gates stay at the strict loop defaults. */
const CRITERIA = { minProfitFactor: 1.4, minWinRatePct: 55, maxDrawdownPct: 10, minTrades: 10 };

const leanWin = (w) =>
  w ? {
    netProfitPct: w.netProfitPct, trades: w.trades, winRate: w.winRate,
    profitFactor: w.profitFactor, maxDrawdownPct: w.maxDrawdownPct,
  } : null;

// keep the demo grids human-sized: widen steps on the second axis until ≤ cap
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

// ---- sweep every strategy on every dataset ----
let sweepNo = 0;
for (const id of STRATEGY_IDS) {
  const strat = strategyById(id);
  if (!strat) throw new Error(`unknown strategy ${id}`);

  // input surface + suggested ladders (compile once on the first dataset)
  const probe = await runPine(strat.code, out.datasets['BTC-1h'].bars);
  if (!probe.ok) throw new Error(`${id} failed to compile/run: ${probe.error?.message}`);
  const numeric = sweepableInputs(probe.inputs);
  const axes = fitAxes(numeric.slice(0, 2).map(suggestAxis));
  const titles = new Map(probe.inputs.map((i) => [i.key, i.title]));

  for (const d of DATASETS) {
    const key = `${d.symbol}-${d.tf}`;
    if (STRATEGY_DATASETS[id] && !STRATEGY_DATASETS[id].includes(key)) continue;
    const bars = out.datasets[key].bars;
    sweepNo++;
    const t0 = Date.now();

    // baseline: the strategy's OWN default settings, scored identically
    const base = await runPine(strat.code, bars);
    const splitIdx = Math.round(bars.length * TRAIN_PCT);
    const baseScore = base.ok && base.backtest
      ? scoreWindows(base.backtest, CRITERIA, splitIdx)
      : null;

    // the sweep: every settings combination
    const runs = rankVariants(
      await sweepVariants({ code: strat.code, bars, cfg: { axes }, criteria: CRITERIA, trainPct: TRAIN_PCT }),
    );
    const okRuns = runs.filter((r) => r.ok && r.verdict !== 'noTrades');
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
      baseline: base.ok && base.backtest && baseScore
        ? {
            inputs: {},
            full: {
              netProfitPct: base.backtest.stats.netProfitPct,
              trades: base.backtest.stats.trades,
              winRate: base.backtest.stats.winRate,
              profitFactor: base.backtest.stats.profitFactor,
              maxDrawdownPct: base.backtest.stats.maxDrawdownPct,
            },
            score: baseScore.score,
            verdict: baseScore.heldUp ? 'heldUp' : baseScore.metInSample ? 'curveFit' : baseScore.weak ? 'weak' : 'missed',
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
        okRuns: okRuns.length,
        heldUp: heldUp.length,
        baseOos,
        bestOos,
        deltaOos: baseOos != null && bestOos != null ? bestOos - baseOos : null,
      },
      elapsedMs: Date.now() - t0,
    });
    console.log(
      `${String(sweepNo).padStart(2, '0')}/12 ${id} @ ${key}: ${runs.length} combos · heldUp ${heldUp.length} · ` +
      `default OOS ${baseOos == null ? '—' : baseOos.toFixed(2) + '%'} → best OOS ${bestOos == null ? '—' : bestOos.toFixed(2) + '%'} ` +
      `(${((Date.now() - t0) / 1000).toFixed(1)}s)`,
    );
  }
}

// ---- totals ----
const totals = {
  sweeps: out.sweeps.length,
  combos: out.sweeps.reduce((s, x) => s + x.combos, 0),
  heldUpCombos: out.sweeps.reduce((s, x) => s + x.summary.heldUp, 0),
  sweepsWhereBestBeatsDefaultOos: out.sweeps.filter((x) => (x.summary.deltaOos ?? -1) > 0).length,
  sweepsWhereDefaultHeldUp: out.sweeps.filter((x) => x.baseline?.verdict === 'heldUp').length,
};
out.totals = totals;
console.log('\nTOTALS', JSON.stringify(totals, null, 2));

writeFileSync(new URL('./pinewasm-sweep-results.json', import.meta.url), JSON.stringify(out));
console.log('\nfrozen → scripts/pinewasm-sweep-results.json');
