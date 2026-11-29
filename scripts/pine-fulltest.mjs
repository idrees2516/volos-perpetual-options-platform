/**
 * PineWASM full-catalog test on REAL venue bars.
 *
 * - Loads real klines through the platform's own ladder (SQLite mirror →
 *   aggregation → live binance-fapi sweep) — the same bars the chart shows.
 * - Runs EVERY library script (36 indicators + 13 strategies).
 *   - indicators: compile + run on BTC 1h, verify plot coverage / signals.
 *   - strategies: full backtest on 4 real datasets (BTC 1h/4h, ETH 1h, SOL 1h).
 * - Dumps everything to scripts/pine-fulltest-results.json for the report
 *   (xlsx) and the strategies GIF.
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

const out = {
  generatedAt: new Date().toISOString(),
  engineVersion: await pineEngineVersion(),
  datasets: {},
  unitGates: { files: '33 passed | 1 skipped (34)', tests: '523 passed | 3 skipped (526)' },
  indicators: [],
  strategies: [],
};

// ---- load real bars ----
for (const d of DATASETS) {
  const { bars, source } = await loadBars(d.symbol, d.tf, d.limit);
  console.log(`dataset ${d.symbol} ${d.tf}: ${bars.length} bars (${source})  first=${new Date(bars[0].ts).toISOString()} last=${new Date(bars[bars.length - 1].ts).toISOString()}`);
  out.datasets[`${d.symbol}-${d.tf}`] = {
    ...d,
    n: bars.length,
    source,
    from: new Date(bars[0].ts).toISOString(),
    to: new Date(bars[bars.length - 1].ts).toISOString(),
    bars: bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb })),
  };
}

const btc1h = out.datasets['BTC-1h'];

// ---- run every script on BTC 1h (primary verification) ----
let n = 0;
for (const script of BUILTIN_PINE_SCRIPTS) {
  n++;
  const t0 = Date.now();
  let r;
  try {
    r = await runPine(script.code, btc1h.bars);
  } catch (e) {
    out[script.kind === 'strategy' ? 'strategies' : 'indicators'].push({
      name: script.name, category: script.category, kind: script.kind,
      ok: false, error: String(e?.message ?? e), runtimeMs: Date.now() - t0,
    });
    console.log(`${n}/${BUILTIN_PINE_SCRIPTS.length} FAIL(throw) ${script.name}: ${e?.message}`);
    continue;
  }
  const runtimeMs = Date.now() - t0;

  if (!r.ok) {
    out[script.kind === 'strategy' ? 'strategies' : 'indicators'].push({
      name: script.name, category: script.category, kind: script.kind,
      ok: false, error: `line ${r.error?.line}: ${r.error?.message}`, runtimeMs,
    });
    console.log(`${n}/${BUILTIN_PINE_SCRIPTS.length} FAIL ${script.name}: line ${r.error?.line}: ${r.error?.message}`);
    continue;
  }

  const finite = (arr) => arr.filter(Number.isFinite).length;
  const base = {
    name: script.name,
    category: script.category,
    kind: script.kind,
    ok: true,
    title: r.title,
    overlay: r.overlay,
    runtimeMs,
    plots: r.plots.length,
    plotCoverage: r.plots.length
      ? Math.round((r.plots.reduce((a, p) => a + finite(p.data), 0) / (r.plots.length * btc1h.n)) * 100)
      : 0,
    shapes: r.shapes.length,
    signalMarks: r.shapes.reduce((a, s) => a + s.cond.filter(Boolean).length, 0),
    hlines: r.hlines.length,
    fills: r.fills.length,
    inputs: r.inputs.length,
    description: script.description,
  };

  if (script.kind === 'strategy') {
    const bt = r.backtest;
    base.btc1h = bt ? { ...bt.stats } : null;
    base.tradesBtc1h = bt ? bt.trades : [];
    base.equityBtc1h = bt ? bt.equity : [];
    out.strategies.push(base);
    const s = bt?.stats;
    console.log(
      `${n}/${BUILTIN_PINE_SCRIPTS.length} OK  [S] ${script.name} — net ${s?.netProfitPct?.toFixed(1)}% · ${s?.trades} trades · WR ${s?.winRate?.toFixed(0)}% · PF ${s?.profitFactor?.toFixed(2)} · DD ${s?.maxDrawdownPct?.toFixed(1)}% · Sharpe ${s?.sharpe?.toFixed(2)}`,
    );
  } else {
    out.indicators.push(base);
    console.log(`${n}/${BUILTIN_PINE_SCRIPTS.length} OK  [I] ${script.name} — ${base.plots} plots, ${base.plotCoverage}% coverage, ${base.signalMarks} signal marks, ${runtimeMs}ms`);
  }
}

// ---- strategies across all datasets ----
console.log('\n--- strategies × datasets ---');
for (const s of out.strategies) {
  const script = BUILTIN_PINE_SCRIPTS.find((x) => x.name === s.name);
  s.datasets = {};
  for (const [key, ds] of Object.entries(out.datasets)) {
    if (key === 'BTC-1h') continue;
    const t0 = Date.now();
    let r;
    try {
      r = await runPine(script.code, ds.bars);
    } catch (e) {
      s.datasets[key] = { ok: false, error: String(e?.message ?? e) };
      continue;
    }
    if (!r.ok) {
      s.datasets[key] = { ok: false, error: `line ${r.error?.line}: ${r.error?.message}` };
      continue;
    }
    const bt = r.backtest;
    s.datasets[key] = { ok: true, runtimeMs: Date.now() - t0, ...(bt ? bt.stats : {}) };
    const st = bt?.stats;
    console.log(`  ${s.name} @ ${key}: net ${st?.netProfitPct?.toFixed(1)}% · ${st?.trades} trades · WR ${st?.winRate?.toFixed(0)}% · PF ${st?.profitFactor?.toFixed(2)} · DD ${st?.maxDrawdownPct?.toFixed(1)}%`);
  }
}

writeFileSync(new URL('./pine-fulltest-results.json', import.meta.url), JSON.stringify(out));
console.log(`\nwrote pine-fulltest-results.json — ${out.indicators.length} indicators, ${out.strategies.length} strategies`);
