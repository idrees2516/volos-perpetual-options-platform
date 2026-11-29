/**
 * GIF data pass for the Advanced Mixed round — deterministic: re-runs each
 * hybrid strategy on its best (most-traded) dataset from the FROZEN bar
 * snapshot inside mixed-fulltest-results.json (no re-sweep), dumping the
 * bars + trades (with prices) + equity + stats the animator needs.
 */
import { runPine, BUILTIN_PINE_SCRIPTS } from '../src/lib/pinewasm/index.ts';
import { readFileSync, writeFileSync } from 'node:fs';

const R = JSON.parse(readFileSync(new URL('./mixed-fulltest-results.json', import.meta.url), 'utf8'));
const snapshot = R.barsSnapshot;
const mixed = BUILTIN_PINE_SCRIPTS.filter((s) => s.category === 'mixed-advanced');
const byName = new Map(R.strategies.map((s) => [s.name, s]));

const data = { generatedAt: new Date().toISOString(), picks: [] };
for (const script of mixed) {
  const meta = byName.get(script.name);
  const pick = meta?.best ?? 'BTC-1h';
  const bars = snapshot[pick];
  const r = await runPine(script.code, bars);
  if (!r.ok || !r.backtest) {
    console.log(`SKIP ${script.name}: run failed`);
    continue;
  }
  const bt = r.backtest;
  data.picks.push({
    name: script.name,
    category: script.category,
    description: script.description,
    dataset: pick,
    stats: bt.stats,
    trades: bt.trades,
    equity: bt.equity,
    bars: bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })),
  });
  const s = bt.stats;
  console.log(`${script.name} → ${pick}: ${s.trades} trades, net ${s.netProfitPct.toFixed(2)}%, WR ${s.winRate.toFixed(0)}%, PF ${s.profitFactor.toFixed(2)}`);
}

writeFileSync(new URL('./mixed-gif-data.json', import.meta.url), JSON.stringify(data));
console.log(`wrote scripts/mixed-gif-data.json (${data.picks.length} picks)`);
