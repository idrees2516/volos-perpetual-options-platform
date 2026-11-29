/**
 * Advanced Mixed strategies — the full test round on REAL venue bars.
 *
 * - 6 datasets (BTC 1h/4h/15m/5m, ETH 1h, SOL 1h) through the platform's
 *   store-first ladder (SQLite mirror → aggregation → live fapi sweep).
 * - 11 hybrid strategies × 6 datasets = 66 runs, each with:
 *   - full stats (net, WR, PF, maxDD, sharpe, avg hold, exposure)
 *   - honest gates: runs ok, ≥ 10 trades on the best dataset, all trades
 *     closed with exitIdx > entryIdx (no same-bar round trips), equity
 *     covering every bar
 *   - trade-level in/out-of-sample split at the 70% bar (first 700 bars =
 *     in-sample, last 300 = out-of-sample) — net/WR/PF reported for both
 * - dumps scripts/mixed-fulltest-results.json for the workbook (xlsx) and
 *   the GIF data pass.
 */
import { runPine, BUILTIN_PINE_SCRIPTS, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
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
const SPLIT = 700; // in-sample boundary

function partitionStats(trades) {
  const is = trades.filter((t) => t.entryIdx < SPLIT);
  const os = trades.filter((t) => t.entryIdx >= SPLIT);
  const agg = (ts) => {
    if (!ts.length) return { trades: 0, net: 0, wr: 0, pf: 0 };
    const wins = ts.filter((t) => t.pnl > 0);
    const gp = wins.reduce((a, t) => a + t.pnl, 0);
    const gl = Math.abs(ts.filter((t) => t.pnl <= 0).reduce((a, t) => a + t.pnl, 0));
    return {
      trades: ts.length,
      net: +ts.reduce((a, t) => a + t.pnl, 0).toFixed(2),
      wr: +((100 * wins.length) / ts.length).toFixed(1),
      pf: gl > 0 ? +(gp / gl).toFixed(2) : gp > 0 ? 99 : 0,
    };
  };
  return { inSample: agg(is), outSample: agg(os) };
}

const out = {
  generatedAt: new Date().toISOString(),
  engineVersion: await pineEngineVersion(),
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

const mixed = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === 'mixed-advanced');
let passCount = 0;

for (const script of mixed) {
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
    const tradeCount = bt.trades.length;
    const trades = bt.trades;
    const sameBar = trades.filter((t) => t.exitIdx === t.entryIdx).length;
    const equityOk = bt.equity.length === bars.length;
    const split = partitionStats(trades);
    runs[key] = {
      ok: true,
      stats: bt.stats,
      trades: tradeCount,
      sameBar,
      equityOk,
      split,
      tradeList: trades.map((t) => ({ e: t.entryIdx, x: t.exitIdx, pnl: +t.pnl.toFixed(2), reason: t.reason })),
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
    equityOk: Object.values(runs).every((v) => !v.ok || v.equityOk),
  };
  const pass = gates.runsOk && gates.minTrades && gates.noSameBar && gates.equityOk;
  if (pass) passCount++;
  out.strategies.push({
    name: script.name,
    description: script.description,
    preferredTf: script.preferredTf,
    best: bestKey,
    gates,
    pass,
    runs: Object.fromEntries(
      Object.entries(runs).map(([k, v]) => [
        k,
        v.ok
          ? {
              trades: v.trades,
              net: +v.stats.netProfitPct.toFixed(2),
              wr: +v.stats.winRate.toFixed(1),
              pf: +v.stats.profitFactor.toFixed(2),
              dd: +v.stats.maxDrawdownPct.toFixed(2),
              sharpe: +v.stats.sharpe.toFixed(2),
              hold: +v.stats.avgHoldBars.toFixed(1),
              sameBar: v.sameBar,
              split: v.split,
            }
          : { error: v.error },
      ]),
    ),
  });
  const b = bestRun?.ok ? bestRun : null;
  console.log(
    `${pass ? 'PASS' : 'FAIL'} ${script.name} · best=${bestKey} ` +
      (b ? `${b.trades}t net${b.stats.netProfitPct.toFixed(2)}% wr${b.stats.winRate.toFixed(0)}% pf${b.stats.profitFactor.toFixed(2)} IS:${b.split.inSample.net} OS:${b.split.outSample.net}` : `(${bestRun?.error})`),
  );
}

out.summary = { total: mixed.length, passed: passCount, failed: mixed.length - passCount };
writeFileSync(new URL('./mixed-fulltest-results.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n${passCount}/${mixed.length} passed the honest gates`);
console.log('wrote scripts/mixed-fulltest-results.json');
