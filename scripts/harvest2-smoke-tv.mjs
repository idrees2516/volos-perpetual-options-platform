// harvest 2.0 — smoke the 15 fresh TradingView built-in ports on 2 real datasets
import { TRADINGVIEW_BUILTIN_SCRIPTS } from '../src/lib/pinewasm/scripts/tradingview.ts';
import { runPine } from '../src/lib/pinewasm/index.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';

const ds = [
  { symbol: 'BTC', tf: '1h' },
  { symbol: 'BTC', tf: '4h' },
];
const barsByDs = {};
for (const d of ds) {
  const { bars } = await loadBars(d.symbol, d.tf, 1000);
  barsByDs[`${d.symbol}-${d.tf}`] = bars;
}

let bad = 0;
for (const s of TRADINGVIEW_BUILTIN_SCRIPTS) {
  const line = [];
  for (const [key, bars] of Object.entries(barsByDs)) {
    let r;
    try {
      r = await runPine(s.code, bars);
    } catch (e) {
      line.push(`${key}=THROW:${String(e).slice(0, 60)}`);
      bad++;
      continue;
    }
    if (!r.ok || !r.backtest) {
      line.push(`${key}=ERR:line ${r.error?.line}:${String(r.error?.message).slice(0, 70)}`);
      bad++;
      continue;
    }
    const t = r.backtest.trades;
    const sameBar = t.filter((x) => x.exitIdx === x.entryIdx).length;
    const open = r.backtest.trades.some((x) => x.reason === 'end') ? 1 : 0;
    line.push(`${key}=${t.length}t/${sameBar}sb/${open}op/${r.backtest.stats.netProfitPct.toFixed(1)}%`);
    if (sameBar > 0 || open > 0) bad++;
  }
  console.log(`${s.name.padEnd(48)} ${line.join('  ')}`);
}
console.log(bad === 0 ? '\nALL CLEAN' : `\n${bad} PROBLEM RUNS`);
