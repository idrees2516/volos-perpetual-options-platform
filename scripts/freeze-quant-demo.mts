// Freeze REAL numbers for the copilot demo GIF — the full video flow on a
// VOLSCRIPT strategy (the loop's engine): the editor's default EMA Cross +
// ATR Stop on BTC 15m, plan → backtest → improvement loop → Monte Carlo.
import { loadBars } from '../src/lib/quant/indicator-service';
import type { ScriptBar } from '../src/lib/scriptlang/types';
import { studioBacktest, studioMonteCarlo } from '../src/lib/ai/quant-studio';
import { startLoopOnBars, getJob, type LoopJobPublic } from '../src/lib/ai/backtest-loop';
import { defaultScript } from '../src/lib/scriptlang/library';
import { writeFileSync } from 'node:fs';

const loaded = await loadBars('BTC', '15m', 600);
const bars: ScriptBar[] = loaded.bars.map((b) => ({ ts: b.ts, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb }));
console.log('bars:', bars.length, 'source:', loaded.source);

// baseline backtest (what quant_backtest reports)
const bt = await studioBacktest(defaultScript, bars, { trainPct: 0.6 });
console.log('backtest ok:', bt.ok, 'trades:', bt.stats?.trades, 'pf:', bt.stats?.profitFactor.toFixed(3), 'wr:', bt.stats?.winRate.toFixed(1));

// the improvement loop (VolScript engine) — poll to done
const job: LoopJobPublic = await startLoopOnBars(bars, loaded.source, {
  code: defaultScript,
  symbol: 'BTC',
  tf: '15m',
  limit: 600,
  criteria: { minProfitFactor: 1.2, minWinRatePct: 40, maxDrawdownPct: 10, minTrades: 40 },
  trainPct: 0.6,
  maxAttempts: 6,
  goal: 'beat the criteria honestly — higher net profit, keep drawdown tight',
});
let final: LoopJobPublic | null = job;
for (let i = 0; i < 240; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  final = getJob(job.id);
  if (!final || final.status !== 'running') break;
  process.stdout.write(`\rloop: ${final.attempts.length} attempts · ${final.phase}   `);
}
console.log('\nloop status:', final?.status, 'attempts:', final?.attempts.length, 'best:', final?.best?.label ?? 'none');
const jobDone = final ?? job;

// Monte Carlo on the best variant (or the baseline)
const mcSource = jobDone.best ? jobDone.best : null;
const trades = mcSource
  ? (await studioBacktest(mcSource.code, bars, { inputs: mcSource.inputs, trainPct: 0.6 })).trades
  : bt.trades;
const mc = studioMonteCarlo(trades, { initialCapital: 25_000, runs: 1000, method: 'resample', ruinDdPct: 30 });
console.log('mc ok:', mc.ok, 'pProfit:', mc.result?.pProfit.toFixed(1), 'median:', mc.result?.medianNet.toFixed(2));

writeFileSync(
  '/home/z/my-project/scripts/quant-copilot-demo-results.json',
  JSON.stringify(
    {
      bars: bars.length,
      source: loaded.source,
      strategyName: 'EMA Cross + ATR Stop (VolScript)',
      backtest: bt,
      loop: jobDone,
      mc: { ...mc, result: mc.result },
    },
    null,
    2,
  ),
);
console.log('frozen to scripts/quant-copilot-demo-results.json');
