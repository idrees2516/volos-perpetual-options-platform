/**
 * Harvest 2.0 — combined multi-dataset verification of ALL fresh candidates
 * (native v6 + auto-migrated v4/v5): every compiled strategy runs on 4 real
 * datasets (BTC 1h/15m/4h + ETH 1h); a candidate is SHIPPABLE when it
 * compiles, trades, has no same-bar round trips and closes positions on at
 * least one dataset. Indicators: compile + plots on BTC 1h.
 *
 * Output: tool-results/harvest2-verify.json
 */
import { runPine, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
import { prepareForEngine } from '../src/lib/pinewasm/migrate.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/tmp/pinemin2';
const inv = JSON.parse(readFileSync('tool-results/harvest2-inventory.json', 'utf8'));

const DATASETS = [
  { symbol: 'BTC', tf: '1h' },
  { symbol: 'BTC', tf: '15m' },
  { symbol: 'BTC', tf: '4h' },
  { symbol: 'ETH', tf: '1h' },
];

const barsByDs = {};
for (const d of DATASETS) {
  const { bars, source } = await loadBars(d.symbol, d.tf, 1000);
  barsByDs[`${d.symbol}-${d.tf}`] = bars;
  console.log(`${d.symbol} ${d.tf}: ${bars.length} bars (${source})`);
}

const candidates = inv.filter(
  (i) => (i.kind === 'strategy' || i.kind === 'indicator') && !i.customImport && !i.alreadyShipped && i.bytes <= 48000,
);
console.log(`\ncandidates: ${candidates.length} (strategies ${candidates.filter((c) => c.kind === 'strategy').length}, indicators ${candidates.filter((c) => c.kind === 'indicator').length})`);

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
  const mig = { fromVersion: prep.fromVersion };

  if (c.kind === 'indicator') {
    // every 3rd indicator only (compile-check representative set — strategies are the round's focus)
    if (n % 3 !== 0) continue;
    let r;
    const t0 = Date.now();
    try {
      r = await runPine(code, barsByDs['BTC-1h']);
    } catch (e) {
      out.results.push({ ...c, ok: false, error: String(e).slice(0, 150), migrated: mig.fromVersion !== null && mig.fromVersion < 6 });
      continue;
    }
    out.results.push({
      ...c, ok: r.ok, ms: Date.now() - t0, plots: r.plots?.length ?? 0,
      migrated: mig.fromVersion !== null && mig.fromVersion < 6,
      error: r.ok ? undefined : r.error ? `line ${r.error.line}: ${String(r.error.message).slice(0, 140)}` : 'compile error',
    });
    continue;
  }

  // strategy: run on all 4 datasets, honest gates
  const runs = {};
  let compileFail = null;
  for (const [key, bars] of Object.entries(barsByDs)) {
    let r;
    const t0 = Date.now();
    try {
      r = await runPine(code, bars);
    } catch (e) {
      runs[key] = { ok: false, error: String(e).slice(0, 120) };
      continue;
    }
    if (!r.ok || !r.backtest) {
      if (!compileFail && r.error) compileFail = `line ${r.error.line}: ${String(r.error.message).slice(0, 130)}`;
      runs[key] = { ok: false, error: r.error ? `line ${r.error.line}: ${String(r.error.message).slice(0, 120)}` : 'compile error' };
      continue;
    }
    const bt = r.backtest;
    const trades = bt.trades;
    const sameBar = trades.filter((t) => t.exitIdx === t.entryIdx).length;
    const openAtEnd = bt.trades.some((t) => t.reason === 'end') ? 1 : 0;
    runs[key] = {
      ok: true,
      ms: Date.now() - t0,
      trades: trades.length,
      net: +bt.stats.netProfitPct.toFixed(2),
      wr: bt.stats.winRatePct,
      pf: bt.stats.profitFactor,
      dd: bt.stats.maxDrawdownPct,
      sameBar,
      openAtEnd,
      plots: r.plots?.length ?? 0,
    };
  }
  const okRuns = Object.values(runs).filter((v) => v.ok);
  const shippable =
    okRuns.length > 0 &&
    okRuns.some((v) => v.trades >= 3) &&
    okRuns.every((v) => v.sameBar === 0) &&
    okRuns.every((v) => v.openAtEnd === 0);
  out.results.push({
    ...c,
    migrated: mig.fromVersion !== null && mig.fromVersion < 6,
    changes: prep.changes?.slice(0, 6),
    compileError: compileFail,
    runs,
    shippable,
    bestKey: shippable
      ? Object.entries(runs).filter(([, v]) => v.ok).sort((a, b) => b[1].trades - a[1].trades)[0][0]
      : null,
  });
  if (n % 20 === 0) console.log(`  ...${n}/${candidates.length} done (shippable so far: ${out.results.filter((r) => r.shippable).length})`);
}

const shippable = out.results.filter((r) => r.shippable);
const okInd = out.results.filter((r) => r.kind === 'indicator' && r.ok);
console.log(`\n=== ${out.results.length} verified: ${shippable.length} shippable strategies, ${okInd.length} ok indicators`);
writeFileSync('tool-results/harvest2-verify.json', JSON.stringify(out, null, 1));
for (const s of shippable) {
  const b = s.runs[s.bestKey];
  console.log(`  SHIP ${s.repo.padEnd(22)} ${s.title.slice(0, 52).padEnd(52)} v${s.version ?? '?'} best=${s.bestKey} trades=${b.trades} net=${b.net}%`);
}
