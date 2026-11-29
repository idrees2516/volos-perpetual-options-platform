/**
 * GIF data pass: for each of the 13 library strategies, run it on every
 * dataset (BTC 1h/4h/15m, ETH 1h, SOL 1h), keep the dataset where it trades
 * the most (tie-break: higher |net|) and dump bars+trades+equity+stats for
 * the animation. Also records the BTC-15m column for the report.
 */
import { runPine, BUILTIN_PINE_SCRIPTS } from '../src/lib/pinewasm/index.ts';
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

const data = { generatedAt: new Date().toISOString(), datasets: {}, picks: [] };

const loaded = {};
for (const d of DATASETS) {
  const { bars, source } = await loadBars(d.symbol, d.tf, d.limit);
  loaded[`${d.symbol}-${d.tf}`] = bars;
  data.datasets[`${d.symbol}-${d.tf}`] = { n: bars.length, source, from: new Date(bars[0].ts).toISOString(), to: new Date(bars[bars.length - 1].ts).toISOString() };
  console.log(`${d.symbol}-${d.tf}: ${bars.length} bars`);
}

const strategies = BUILTIN_PINE_SCRIPTS.filter((s) => s.kind === 'strategy');
let i = 0;
for (const script of strategies) {
  i++;
  const runs = {};
  let best = null;
  for (const [key, bars] of Object.entries(loaded)) {
    const r = await runPine(script.code, bars);
    if (!r.ok || !r.backtest) continue;
    const bt = r.backtest;
    runs[key] = { stats: bt.stats, trades: bt.trades.length };
    const score = bt.stats.trades * 100 + Math.abs(bt.stats.netProfitPct);
    if (!best || score > best.score) best = { key, score };
  }
  const pick = best?.key ?? 'BTC-1h';
  const bars = loaded[pick];
  const r = await runPine(script.code, bars);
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
    runs: Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, { trades: v.trades, net: +v.stats.netProfitPct.toFixed(2), wr: +v.stats.winRate.toFixed(1), pf: +v.stats.profitFactor.toFixed(2) }])),
  });
  const s = bt.stats;
  console.log(`${i}/${strategies.length} ${script.name} → ${pick}: ${s.trades} trades, net ${s.netProfitPct.toFixed(2)}%, WR ${s.winRate.toFixed(0)}%, PF ${s.profitFactor.toFixed(2)}`);
}

writeFileSync(new URL('./pine-gif-data.json', import.meta.url), JSON.stringify(data));
console.log('wrote pine-gif-data.json');
