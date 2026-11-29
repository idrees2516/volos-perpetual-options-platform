/**
 * Web-harvested Pine script engine test.
 *
 * Runs every candidate from tool-results/web-pine-inventory.json through the
 * SAME PineWASM engine the chart uses, on real BTC 1h bars (1000). Records:
 * compile/run result, plots, trades, same-bar round trips (the dead-exit
 * symptom), open-position-at-end. Passing candidates get a deeper run on
 * 5m/15m/4h to find their best dataset.
 *
 * Output: tool-results/web-pine-test.json
 */
import { runPine, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/tmp/pinemin';
const inv = JSON.parse(readFileSync('tool-results/web-pine-inventory.json', 'utf8'));

const MAX_BYTES = 48000;
const candidates = inv.filter(
  (i) => (i.kind === 'strategy' || i.kind === 'indicator') && !i.customImport && i.bytes <= MAX_BYTES,
);
console.log(`candidates: ${candidates.length} (strategies ${candidates.filter(c => c.kind === 'strategy').length}, indicators ${candidates.filter(c => c.kind === 'indicator').length})`);

// ── real bars ────────────────────────────────────────────────────────────────
const { bars: btc1h } = await loadBars('BTC', '1h', 1000);
console.log(`BTC 1h: ${btc1h.length} bars`);

const out = {
  generatedAt: new Date().toISOString(),
  engineVersion: await pineEngineVersion(),
  dataset: { symbol: 'BTC', tf: '1h', n: btc1h.length },
  results: [],
};

let n = 0;
for (const c of candidates) {
  n++;
  let code;
  try {
    code = readFileSync(join(ROOT, c.file), 'utf8');
  } catch {
    out.results.push({ ...c, stage: 'read', ok: false, error: 'file read failed' });
    continue;
  }
  const t0 = Date.now();
  let r;
  try {
    r = await runPine(code, btc1h);
  } catch (e) {
    out.results.push({ ...c, stage: 'run', ok: false, error: String(e).slice(0, 300), ms: Date.now() - t0 });
    if (n % 25 === 0) console.log(`[${n}/${candidates.length}] …`);
    continue;
  }
  const ms = Date.now() - t0;
  if (!r.ok) {
    out.results.push({
      ...c, stage: 'compile', ok: false,
      error: r.error ? `line ${r.error.line}: ${String(r.error.message).slice(0, 200)}` : 'compile error',
      ms,
    });
    continue;
  }
  if (r.kind === 'strategy' && r.backtest) {
    const bt = r.backtest;
    const sameBar = bt.trades.filter((t) => t.entryIdx === t.exitIdx).length;
    const openAtEnd = bt.trades.some((t) => t.reason === 'end');
    const hold = bt.trades.length ? Math.round(bt.trades.reduce((s, t) => s + t.bars, 0) / bt.trades.length) : 0;
    out.results.push({
      ...c, stage: 'backtest', ok: true, ms,
      trades: bt.stats.trades,
      netPct: +bt.stats.netProfitPct.toFixed(2),
      wr: +bt.stats.winRate.toFixed(1),
      pf: +bt.stats.profitFactor.toFixed(2),
      maxDD: +bt.stats.maxDrawdownPct.toFixed(1),
      avgHoldBars: hold,
      sameBarRoundTrips: sameBar,
      openAtEnd: openAtEnd,
      // gate: honest exits = no same-bar round trips, positions closed by signals
      healthy: bt.stats.trades > 0 && sameBar === 0 && !openAtEnd,
    });
  } else {
    const nPlots = r.plots?.length ?? 0;
    out.results.push({ ...c, stage: 'indicator', ok: true, ms, plots: nPlots });
  }
  if (n % 25 === 0) console.log(`[${n}/${candidates.length}] …`);
}

writeFileSync('tool-results/web-pine-test.json', JSON.stringify(out, null, 2));

const okStrats = out.results.filter((r) => r.stage === 'backtest');
const healthyStrats = okStrats.filter((r) => r.healthy);
const okInds = out.results.filter((r) => r.stage === 'indicator');
console.log('\n=== SUMMARY (BTC 1h) ===');
console.log(`compile+run OK : strategies ${okStrats.length}/${candidates.filter(c=>c.kind==='strategy').length}, indicators ${okInds.length}/${candidates.filter(c=>c.kind==='indicator').length}`);
console.log(`healthy strategies (trades>0, no same-bar round trips, all closed): ${healthyStrats.length}`);
console.log(`compile failures: ${out.results.filter(r=>!r.ok).length}`);
console.log('\nTop healthy strategies by |net|:');
for (const s of healthyStrats.sort((a,b)=>Math.abs(b.netPct)-Math.abs(a.netPct)).slice(0,20)) {
  console.log(`  ${String(s.netPct).padStart(7)}%  wr${String(s.wr).padStart(5)}%  pf${String(s.pf).padStart(5)}  ${String(s.trades).padStart(3)}t  v${s.version ?? '?'}  ${s.title.slice(0,52)}  [${s.repo}]`);
}
