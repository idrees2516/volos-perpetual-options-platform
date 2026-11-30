/**
 * Harvest 2.0 — the full test round on REAL venue bars, Backtest-Loop graded.
 *
 * - 6 datasets (BTC 1h/4h/15m/5m, ETH 1h, SOL 1h) through the platform's
 *   store-first ladder.
 * - 25 strategies (15 TradingView built-in ports + 10 web-harvest ports) ×
 *   6 datasets = 150 runs, each with:
 *   - full stats (net, WR, PF, maxDD)
 *   - honest gates: runs ok, ≥ 10 trades on the best dataset, no same-bar
 *     round trips, nothing force-closed at the last bar, equity covering
 *     every bar
 *   - trade-level in/out-of-sample split at the 70% bar (first 700 bars)
 *   - the AI Backtest Loop's own walk-forward scorer (scoreWindows with the
 *     DEFAULT_LOOP_CRITERIA — PF ≥ 1.4, WR ≥ 55, DD ≤ 10, ≥ 40 in-trades)
 *     → per-dataset 0-100 score, criteria checks, heldUp / overfit / weak —
 *     the exact grading the loop panel shows per attempt
 * - dumps scripts/harvest2-fulltest-results.json for the workbook (xlsx) and
 *   the GIF data pass.
 */
import { runPine, BUILTIN_PINE_SCRIPTS, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
import { scoreWindows, DEFAULT_LOOP_CRITERIA } from '../src/lib/scriptlang/walkforward.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { writeFileSync } from 'node:fs';

const DATASETS = [
  { symbol: 'BTC', tf: '1h', limit: 1000 },
  { symbol: 'BTC', tf: '4h', limit: 1000 },
  { symbol: 'BTC', tf: '15m', limit: 1000 },
  { symbol: 'BTC', tf: '5m', limit: 1000 },
  { symbol: 'ETH', tf: '1h', limit: 1000 },
  { symbol: 'SOL', tf: '1h', limit: 1000 },
];
const SPLIT = 700; // in-sample boundary (70%)

const out = {
  generatedAt: new Date().toISOString(),
  engineVersion: await pineEngineVersion(),
  criteria: DEFAULT_LOOP_CRITERIA,
  datasets: {},
  strategies: [],
};

// ---- load real bars ----
const loaded = {};
for (const d of DATASETS) {
  const { bars, source } = await loadBars(d.symbol, d.tf, d.limit);
  loaded[`${d.symbol}-${d.tf}`] = bars;
  console.log(`dataset ${d.symbol} ${d.tf}: ${bars.length} bars (${source})  ${new Date(bars[0].ts).toISOString()} → ${new Date(bars[bars.length - 1].ts).toISOString()}`);
  out.datasets[`${d.symbol}-${d.tf}`] = {
    ...d,
    n: bars.length,
    source,
    from: new Date(bars[0].ts).toISOString(),
    to: new Date(bars[bars.length - 1].ts).toISOString(),
  };
}

// freeze the exact bar windows this round ran on — the GIF pass and the
// workbook read the snapshot, not a re-sweep (deterministic, reproducible)
out.barsSnapshot = Object.fromEntries(
  Object.entries(loaded).map(([k, bars]) => [k, bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }))]),
);

const pool = BUILTIN_PINE_SCRIPTS.filter(
  (s) => (s.category === 'tradingview-builtins' || s.category === 'web-strategies-2') && s.kind === 'strategy',
);
console.log(`\nstrategies in the round: ${pool.length} (TV built-ins ${pool.filter((s) => s.category === 'tradingview-builtins').length} + web harvest ${pool.filter((s) => s.category === 'web-strategies-2').length})`);

let passCount = 0;
for (const script of pool) {
  const runs = {};
  let best = null;
  let runFail = false;
  for (const [key, bars] of Object.entries(loaded)) {
    let r;
    try {
      r = await runPine(script.code, bars);
    } catch (e) {
      runs[key] = { ok: false, error: String(e).slice(0, 160) };
      runFail = true;
      continue;
    }
    if (!r.ok || !r.backtest) {
      runs[key] = { ok: false, error: `line ${r.error?.line}: ${r.error?.message}` };
      runFail = true;
      continue;
    }
    const bt = r.backtest;
    const trades = bt.trades;
    const tradeCount = trades.length;
    const sameBar = trades.filter((t) => t.exitIdx === t.entryIdx).length;
    const endForced = trades.filter((t) => t.reason === 'end').length;
    const equityOk = bt.equity.length === bars.length;
    const loop = scoreWindows(bt, DEFAULT_LOOP_CRITERIA, SPLIT);
    runs[key] = {
      ok: true,
      stats: bt.stats,
      trades: tradeCount,
      sameBar,
      endForced,
      equityOk,
      // backtest-loop style grading (the panel's numbers per attempt)
      loopScore: loop.score,
      heldUp: loop.heldUp,
      overfit: loop.overfit,
      weak: loop.weak,
      inSample: {
        trades: loop.inStats.trades,
        net: +loop.inStats.netProfitPct.toFixed(2),
        wr: +loop.inStats.winRate.toFixed(1),
        pf: +loop.inStats.profitFactor.toFixed(2),
        dd: +loop.inStats.maxDrawdownPct.toFixed(2),
      },
      outSample: {
        trades: loop.outStats.trades,
        net: +loop.outStats.netProfitPct.toFixed(2),
        wr: +loop.outStats.winRate.toFixed(1),
        pf: +loop.outStats.profitFactor.toFixed(2),
        dd: +loop.outStats.maxDrawdownPct.toFixed(2),
      },
      tradeList: trades.map((t) => ({ e: t.entryIdx, x: t.exitIdx, pnl: +t.pnl.toFixed(2), reason: t.reason, ep: +t.entryPrice.toFixed(2), xp: +t.exitPrice.toFixed(2) })),
      equity: bt.equity.map((v) => +v.toFixed(2)),
    };
    const score = tradeCount * 100 + Math.abs(bt.stats.netProfitPct);
    if (!best || score > best.score) best = { key, score };
  }
  const bestKey = best?.key ?? 'BTC-1h';
  const bestRun = runs[bestKey];
  const gates = {
    runsOk: !runFail,
    minTrades: (bestRun?.ok ? bestRun.trades : 0) >= 10,
    noSameBar: Object.values(runs).every((v) => !v.ok || v.sameBar === 0),
    noEndForced: Object.values(runs).every((v) => !v.ok || v.endForced === 0),
    equityOk: Object.values(runs).every((v) => !v.ok || v.equityOk),
  };
  const passed = Object.values(gates).every(Boolean);
  if (passed) passCount++;
  out.strategies.push({
    name: script.name,
    category: script.category,
    provenance: script.web ? { author: script.web.author, license: script.web.license, url: script.web.url } : null,
    migratedFrom: script.web?.migratedFrom ?? null,
    preferredTf: script.preferredTf ?? null,
    runs,
    bestKey,
    gates,
    passed,
  });
  const g = Object.entries(gates).filter(([, v]) => !v).map(([k]) => k);
  console.log(
    `${passed ? 'PASS' : 'FAIL'} ${script.name.slice(0, 46).padEnd(46)} best=${bestKey} ` +
    `trades=${bestRun?.ok ? bestRun.trades : 0} net=${bestRun?.ok ? bestRun.stats.netProfitPct.toFixed(1) : '?'}% ` +
    `loop=${bestRun?.ok ? bestRun.loopScore : '?'}${bestRun?.ok && bestRun.heldUp ? ' HELD-UP' : ''}${g.length ? '  [' + g.join(',') + ']' : ''}`,
  );
}

out.summary = {
  total: pool.length,
  passed: passCount,
  failed: pool.length - passCount,
  totalRuns: pool.length * DATASETS.length,
};
console.log(`\n=== ${out.summary.passed}/${out.summary.total} strategies pass the honest gates (${out.summary.totalRuns} runs)`);

writeFileSync('scripts/harvest2-fulltest-results.json', JSON.stringify(out));
console.log('snapshot written: scripts/harvest2-fulltest-results.json');
