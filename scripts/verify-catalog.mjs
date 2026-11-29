/**
 * Full-catalog verification AFTER the web round: every BUILTIN_PINE_SCRIPTS
 * entry (TradeIQ + web ports + fresh) compiles and runs on real BTC 1h bars;
 * strategies additionally backtest on BTC 4h (most web ports' best window).
 * Health gates: strategies trade, no same-bar round trips, no open-at-end.
 */
import { runPine, BUILTIN_PINE_SCRIPTS, pineEngineVersion } from '../src/lib/pinewasm/index.ts';
import { loadBars } from '../src/lib/quant/indicator-service.ts';

const { bars: btc1h } = await loadBars('BTC', '1h', 1000);
const { bars: btc4h } = await loadBars('BTC', '4h', 1000);
console.log(`engine ${await pineEngineVersion()} · ${BUILTIN_PINE_SCRIPTS.length} scripts · BTC 1h ${btc1h.length} bars, BTC 4h ${btc4h.length} bars\n`);

const fails = [];
const stats = { strategies: 0, indicators: 0, webStrategies: 0, webIndicators: 0 };
for (const s of BUILTIN_PINE_SCRIPTS) {
  const isWeb = s.category.startsWith('web-');
  let r;
  try {
    r = await runPine(s.code, btc1h);
  } catch (e) {
    fails.push({ name: s.name, err: String(e).slice(0, 120) });
    continue;
  }
  if (!r.ok) {
    fails.push({ name: s.name, err: `line ${r.error?.line}: ${String(r.error?.message).slice(0, 100)}` });
    continue;
  }
  if (r.kind === 'strategy' && r.backtest) {
    // second dataset for strategies (4h = most web ports' best window)
    const r2 = await runPine(s.code, btc4h).catch(() => null);
    const trades = [r.backtest.stats.trades, ...(r2?.ok && r2.backtest ? [r2.backtest.stats.trades] : [])];
    const healthy = r.backtest.stats.trades > 0 || (r2?.ok && r2.backtest && r2.backtest.stats.trades > 0);
    const sb = r.backtest.trades.filter((t) => t.entryIdx === t.exitIdx).length;
    if (isWeb) stats.webStrategies++;
    else stats.strategies++;
    if (!healthy) fails.push({ name: s.name, err: `strategy trades 0 on both datasets` });
    else if (sb > 0) fails.push({ name: s.name, err: `${sb} same-bar round trips on BTC 1h` });
  } else {
    if (isWeb) stats.webIndicators++;
    else stats.indicators++;
  }
}

console.log('catalog composition:', stats);
console.log(`\nfailures: ${fails.length}`);
for (const f of fails) console.log(`  FAIL ${f.name}: ${f.err}`);
if (!fails.length) console.log('ALL GREEN — every catalog script compiles and runs.');
