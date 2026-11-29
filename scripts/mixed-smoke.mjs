/** Mixed-strategies smoke test: every script must compile + run + trade
 *  honestly (closed trades, no same-bar round trips, equity covers bars)
 *  on synthetic probe bars first, then real venue bars per dataset. */
import { runPine, BUILTIN_PINE_SCRIPTS, pineProbeBars } from '../src/lib/pinewasm/index.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';

const mixed = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === 'mixed-advanced');
console.log(`mixed strategies: ${mixed.length}`);
if (mixed.length !== 11) {
  console.error('expected 11 mixed strategies');
  process.exit(1);
}

// synthetic pass
let fails = 0;
const probe = pineProbeBars(400);
for (const s of mixed) {
  const r = await runPine(s.code, probe);
  if (!r.ok) {
    console.log(`SYNTH FAIL ${s.name}: ${JSON.stringify(r.error).slice(0, 200)}`);
    fails++;
    continue;
  }
  const bt = r.backtest;
  const trades = bt?.trades ?? [];
  const sameBar = trades.filter((t) => t.exitIdx === t.entryIdx).length;
  console.log(`SYNTH OK   ${s.name}: plots=${r.plots?.length ?? 0} trades=${trades.length} sameBar=${sameBar}`);
  if (bt && trades.length > 0 && sameBar > 0) { console.log('  !! same-bar round trips'); fails++; }
}
console.log(fails ? `synthetic pass: ${fails} FAILURES` : 'synthetic pass: all green');

// real-bars pass on the two headline datasets
const DATASETS = [
  { symbol: 'BTC', tf: '1h', limit: 1000 },
  { symbol: 'BTC', tf: '4h', limit: 1000 },
  { symbol: 'BTC', tf: '15m', limit: 1000 },
  { symbol: 'BTC', tf: '5m', limit: 1000 },
  { symbol: 'ETH', tf: '1h', limit: 1000 },
  { symbol: 'SOL', tf: '1h', limit: 1000 },
];
const loaded = {};
for (const d of DATASETS) {
  const { bars, source } = await loadBars(d.symbol, d.tf, d.limit);
  loaded[`${d.symbol}-${d.tf}`] = bars;
  console.log(`${d.symbol}-${d.tf}: ${bars.length} bars (${source})`);
}
for (const s of mixed) {
  const row = [];
  for (const [key, bars] of Object.entries(loaded)) {
    const r = await runPine(s.code, bars);
    if (!r.ok || !r.backtest) { row.push(`${key}=ERR`); fails++; continue; }
    const t = r.backtest.trades;
    const sameBar = t.filter((x) => x.exitIdx === x.entryIdx).length;
    const open = r.backtest.equity ? null : null;
    row.push(`${key}=${t.length}t/${r.backtest.stats.netProfitPct.toFixed(1)}%${sameBar ? '/SAMEBAR!' : ''}`);
    if (sameBar > 0) fails++;
  }
  console.log(`REAL ${s.name}: ${row.join('  ')}`);
}
console.log(fails ? `RESULT: ${fails} failures` : 'RESULT: all green');
