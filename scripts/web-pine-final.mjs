/**
 * Combined multi-dataset verification of ALL web candidates (native v6 +
 * auto-migrated v4/v5): every compiled strategy runs on 4 real datasets
 * (BTC 1h/15m/4h + ETH 1h); a candidate is SHIPPABLE when it compiles, trades,
 * has no same-bar round trips and closes positions on at least one dataset.
 * Indicators: compile + plots on BTC 1h.
 *
 * Output: tool-results/web-pine-final.json
 */
import { runPine, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
import { prepareForEngine } from '../src/lib/pinewasm/migrate.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/tmp/pinemin';
const inv = JSON.parse(readFileSync('tool-results/web-pine-inventory.json', 'utf8'));

const DATASETS = [
  { symbol: 'BTC', tf: '1h' },
  { symbol: 'BTC', tf: '15m' },
  { symbol: 'BTC', tf: '4h' },
  { symbol: 'ETH', tf: '1h' },
];

const barsByDs = {};
for (const d of DATASETS) {
  const { bars } = await loadBars(d.symbol, d.tf, 1000);
  barsByDs[`${d.symbol}-${d.tf}`] = bars;
  console.log(`${d.symbol} ${d.tf}: ${bars.length} bars`);
}

const candidates = inv.filter(
  (i) => (i.kind === 'strategy' || i.kind === 'indicator') && !i.customImport && i.bytes <= 48000,
);
console.log(`\ncandidates: ${candidates.length} (strategies ${candidates.filter(c => c.kind === 'strategy').length}, indicators ${candidates.filter(c => c.kind === 'indicator').length})`);

const out = { generatedAt: new Date().toISOString(), engineVersion: await pineEngineVersion(), results: [] };

let n = 0;
for (const c of candidates) {
  n++;
  let raw;
  try {
    raw = readFileSync(join(ROOT, c.file), 'utf8');
  } catch {
    continue;
  }
  const prep = prepareForEngine(raw);
  const code = prep.code;
  const allChanges = prep.changes;
  const mig = { fromVersion: prep.fromVersion };

  if (c.kind === 'indicator') {
    // one compile+run on BTC 1h
    let r;
    const t0 = Date.now();
    try {
      r = await runPine(code, barsByDs['BTC-1h']);
    } catch (e) {
      out.results.push({ ...c, ok: false, error: String(e).slice(0, 150), migrated: mig.fromVersion !== null && mig.fromVersion < 6, changes: allChanges });
      continue;
    }
    out.results.push({
      ...c, ok: r.ok, ms: Date.now() - t0, plots: r.plots?.length ?? 0,
      migrated: mig.fromVersion !== null && mig.fromVersion < 6,
      changes: allChanges,
      error: r.ok ? undefined : r.error ? `line ${r.error.line}: ${String(r.error.message).slice(0, 140)}` : 'compile error',
    });
    continue;
  }

  // strategy: compile once on BTC 1h, then run all datasets
  const perDs = [];
  let compiled = false;
  for (const d of DATASETS) {
    const key = `${d.symbol}-${d.tf}`;
    let r;
    try {
      r = await runPine(code, barsByDs[key]);
    } catch (e) {
      perDs.push({ ds: key, ok: false, error: String(e).slice(0, 100) });
      continue;
    }
    if (!r.ok || !r.backtest) {
      perDs.push({ ds: key, ok: false, error: r.ok ? 'no backtest' : `line ${r.error?.line}: ${String(r.error?.message).slice(0, 100)}` });
      continue;
    }
    compiled = true;
    const bt = r.backtest;
    const sameBar = bt.trades.filter((t) => t.entryIdx === t.exitIdx).length;
    const openAtEnd = bt.trades.some((t) => t.reason === 'end');
    perDs.push({
      ds: key, ok: true, trades: bt.stats.trades,
      netPct: +bt.stats.netProfitPct.toFixed(2),
      wr: +bt.stats.winRate.toFixed(1),
      pf: +bt.stats.profitFactor.toFixed(2),
      sameBar, openAtEnd,
      healthy: bt.stats.trades > 0 && sameBar === 0 && !openAtEnd,
    });
  }
  const best = perDs.filter((p) => p.healthy).sort((a, b) => b.netPct - a.netPct)[0] ?? null;
  out.results.push({
    ...c,
    ok: compiled,
    migrated: mig.fromVersion !== null && mig.fromVersion < 6,
    changes: allChanges,
    perDs,
    bestDs: best?.ds ?? null,
    bestNet: best?.netPct ?? null,
    shippable: Boolean(best),
  });
  if (n % 25 === 0) console.log(`[${n}/${candidates.length}] …`);
}

writeFileSync('tool-results/web-pine-final.json', JSON.stringify(out, null, 2));

const strats = out.results.filter((r) => r.kind === 'strategy');
const ships = strats.filter((r) => r.shippable);
const indsOk = out.results.filter((r) => r.kind === 'indicator' && r.ok);
console.log(`\n=== FINAL ===`);
console.log(`strategies compiled: ${strats.filter(s => s.ok).length}/${strats.length}, shippable (healthy on ≥1 dataset): ${ships.length}`);
console.log(`indicators OK: ${indsOk.length}/${out.results.filter(r => r.kind === 'indicator').length}`);
console.log(`\nshippable strategies (best dataset):`);
for (const s of ships.sort((a, b) => (b.bestNet ?? 0) - (a.bestNet ?? 0))) {
  console.log(`  ${String(s.bestNet).padStart(7)}%  ${String(s.bestDs).padEnd(7)}  v${s.version ?? '→6'}  ${s.title.slice(0, 46).padEnd(48)} [${s.repo.slice(0, 22)}]`);
}
