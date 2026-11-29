// ─────────────────────────────────────────────────────────────────────────────
// Professional backtest metrics — the quant-desk layer on top of the raw
// BacktestResult. Everything a professional backtester reports beyond
// net/win-rate/PF: risk-adjusted returns (Sortino), capital-efficiency
// (Calmar, recovery factor), annualized growth (CAGR), trade-quality
// (payoff ratio, average win/loss) and behaviour (max consecutive
// wins/losses). Pure functions over equity + trades — engine-agnostic, so
// VolScript templates and Pine v6 strategies report the SAME numbers.
// ─────────────────────────────────────────────────────────────────────────────

import type { BacktestResult, ScriptBar } from './types';

export interface ProMetrics {
  /** annualized growth rate over the tested window, % */
  cagrPct: number;
  /** Sharpe with only downside deviation penalized (risk-free 0) */
  sortino: number;
  /** CAGR / max drawdown — capital efficiency */
  calmar: number;
  /** average win % / |average loss %| — trade quality */
  payoffRatio: number;
  /** net profit / max dollar drawdown — how fast the equity recovers */
  recoveryFactor: number;
  /** longest winning streak, trades */
  maxConsecWins: number;
  /** longest losing streak, trades */
  maxConsecLosses: number;
  /** average winning trade, % */
  avgWinPct: number;
  /** average losing trade, % (negative) */
  avgLossPct: number;
  /** worst peak-to-trough equity drop, currency */
  maxDollarDD: number;
  /** tested window length in days */
  spanDays: number;
}

/** Downside deviation of per-bar returns (0 above the mean — only losses hurt). */
function downsideDev(rets: number[]): number {
  if (rets.length < 2) return 0;
  const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
  const downs = rets.map((v) => Math.min(0, v - mean));
  return Math.sqrt(downs.reduce((s, v) => s + v * v, 0) / rets.length);
}

function consecRun(trades: BacktestResult['trades']): { wins: number; losses: number } {
  let wins = 0;
  let losses = 0;
  let curW = 0;
  let curL = 0;
  for (const t of trades) {
    if (t.pnl > 0) {
      curW++;
      curL = 0;
    } else {
      curL++;
      curW = 0;
    }
    wins = Math.max(wins, curW);
    losses = Math.max(losses, curL);
  }
  return { wins, losses };
}

/**
 * Derive the professional metrics. `bars` supplies the window length and bar
 * spacing (median gap — honest under session holes); degenerate inputs
 * (no trades, < 2 bars) return a zeroed record, never NaN.
 */
export function proMetrics(backtest: BacktestResult, bars: ScriptBar[]): ProMetrics {
  const { stats, equity, trades } = backtest;
  const n = bars.length;
  const zero: ProMetrics = {
    cagrPct: 0,
    sortino: 0,
    calmar: 0,
    payoffRatio: 0,
    recoveryFactor: 0,
    maxConsecWins: 0,
    maxConsecLosses: 0,
    avgWinPct: 0,
    avgLossPct: 0,
    maxDollarDD: 0,
    spanDays: 0,
  };
  if (n < 2 || equity.length < 2 || trades.length === 0) {
    if (n >= 2) zero.spanDays = (bars[n - 1].ts - bars[0].ts) / 86_400_000;
    return zero;
  }

  // window span + per-bar spacing (median gap, like the engine's Sharpe)
  const gaps: number[] = [];
  for (let i = 1; i < n; i++) gaps.push(bars[i].ts - bars[i - 1].ts);
  gaps.sort((a, b) => a - b);
  const barMs = gaps[Math.floor(gaps.length / 2)] || 3_600_000;
  const spanDays = Math.max(0.02, (bars[n - 1].ts - bars[0].ts) / 86_400_000);

  // per-bar returns for Sortino
  const rets: number[] = [];
  for (let i = 1; i < equity.length; i++) {
    if (equity[i - 1] > 0) rets.push(equity[i] / equity[i - 1] - 1);
  }
  const barsPerYear = (365.25 * 86_400_000) / barMs;
  let sortino = 0;
  const dd = downsideDev(rets);
  if (dd > 0 && rets.length > 2) {
    const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
    sortino = (mean / dd) * Math.sqrt(barsPerYear);
  }

  // CAGR — annualize the total return over the tested span
  const totalRet = stats.finalEquity / stats.initialCapital;
  let cagrPct = 0;
  if (totalRet > 0 && spanDays > 0) {
    const years = spanDays / 365.25;
    cagrPct = (Math.pow(totalRet, 1 / Math.max(0.02, years)) - 1) * 100;
  }

  // dollar drawdown from the mark-to-market equity
  let peak = equity[0];
  let maxDollarDD = 0;
  for (const e of equity) {
    if (e > peak) peak = e;
    maxDollarDD = Math.max(maxDollarDD, peak - e);
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const avgWinPct = wins.length ? wins.reduce((s, t) => s + t.pnlPct, 0) / wins.length : 0;
  const avgLossPct = losses.length ? losses.reduce((s, t) => s + t.pnlPct, 0) / losses.length : 0;
  const payoffRatio = avgLossPct !== 0 ? Math.abs(avgWinPct / avgLossPct) : avgWinPct > 0 ? 99 : 0;
  const streak = consecRun(trades);

  return {
    cagrPct,
    sortino,
    calmar: stats.maxDrawdownPct > 0 ? cagrPct / stats.maxDrawdownPct : 0,
    payoffRatio,
    recoveryFactor: maxDollarDD > 0 ? (stats.finalEquity - stats.initialCapital) / maxDollarDD : 0,
    maxConsecWins: streak.wins,
    maxConsecLosses: streak.losses,
    avgWinPct,
    avgLossPct,
    maxDollarDD,
    spanDays,
  };
}
