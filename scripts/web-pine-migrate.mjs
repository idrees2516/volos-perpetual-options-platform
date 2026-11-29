/**
 * Migrate every v4/v5 candidate to v6 and re-test on the engine.
 * Output: tool-results/web-pine-migrated.json (test results for migrated scripts)
 */
import { runPine, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
import { migratePine } from '../src/lib/pinewasm/migrate.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/tmp/pinemin';
const inv = JSON.parse(readFileSync('tool-results/web-pine-inventory.json', 'utf8'));

// every v4/v5 strategy/indicator without custom imports
const pool = inv.filter(
  (i) => ['4', '5'].includes(i.version) && (i.kind === 'strategy' || i.kind === 'indicator') && !i.customImport && i.bytes <= 48000,
);
console.log(`v4/v5 pool: ${pool.length} (strategies ${pool.filter(p => p.kind === 'strategy').length})`);

const { bars: btc1h } = await loadBars('BTC', '1h', 1000);
console.log(`BTC 1h: ${btc1h.length} bars`);

const out = {
  generatedAt: new Date().toISOString(),
  engineVersion: await pineEngineVersion(),
  results: [],
};

let migrated = 0;
for (const c of pool) {
  let code;
  try {
    code = readFileSync(join(ROOT, c.file), 'utf8');
  } catch {
    continue;
  }
  const mig = migratePine(code);
  if (mig.fromVersion === null || mig.fromVersion >= 6) continue;
  migrated++;
  const t0 = Date.now();
  let r;
  try {
    r = await runPine(mig.code, btc1h);
  } catch (e) {
    out.results.push({ ...c, stage: 'run', ok: false, error: String(e).slice(0, 200), migrated: true, changes: mig.changes });
    continue;
  }
  const ms = Date.now() - t0;
  if (!r.ok) {
    out.results.push({
      ...c, stage: 'compile', ok: false, migrated: true, changes: mig.changes, ms,
      error: r.error ? `line ${r.error.line}: ${String(r.error.message).slice(0, 160)}` : 'compile error',
    });
    continue;
  }
  if (r.kind === 'strategy' && r.backtest) {
    const bt = r.backtest;
    const sameBar = bt.trades.filter((t) => t.entryIdx === t.exitIdx).length;
    const openAtEnd = bt.trades.some((t) => t.reason === 'end');
    out.results.push({
      ...c, stage: 'backtest', ok: true, migrated: true, changes: mig.changes, ms,
      trades: bt.stats.trades,
      netPct: +bt.stats.netProfitPct.toFixed(2),
      wr: +bt.stats.winRate.toFixed(1),
      pf: +bt.stats.profitFactor.toFixed(2),
      sameBarRoundTrips: sameBar,
      openAtEnd,
      healthy: bt.stats.trades > 0 && sameBar === 0 && !openAtEnd,
    });
  } else {
    out.results.push({ ...c, stage: 'indicator', ok: true, migrated: true, changes: mig.changes, ms, plots: r.plots?.length ?? 0 });
  }
}

writeFileSync('tool-results/web-pine-migrated.json', JSON.stringify(out, null, 2));

const strats = out.results.filter((r) => r.stage === 'backtest');
const inds = out.results.filter((r) => r.stage === 'indicator');
console.log(`\nmigrated ${migrated}: strategies OK ${strats.length} (${strats.filter(s => s.healthy).length} healthy), indicators OK ${inds.length}`);
console.log('\nhealthy migrated strategies:');
for (const s of strats.filter((s) => s.healthy).sort((a, b) => b.netPct - a.netPct)) {
  console.log(`  ${String(s.netPct).padStart(7)}%  wr${String(s.wr).padStart(5)}%  pf${String(s.pf).padStart(5)}  ${String(s.trades).padStart(3)}t  ${s.title.slice(0,50)}  [${s.repo.slice(0, 24)}]`);
}
console.log('\ntop compile errors after migration:');
const errs = {};
for (const r of out.results) if (!r.ok) errs[r.error?.slice(0, 70)] = (errs[r.error?.slice(0, 70)] ?? 0) + 1;
for (const [e, n] of Object.entries(errs).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`  ${n}x ${e}`);
