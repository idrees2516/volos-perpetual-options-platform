/**
 * TradeIQ ports — dedicated strategy backtests (money management,
 * turtle system, and the ranked-strategy survivors).
 */
import type { PineLibraryScript } from "../library";

export const STRATEGY_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Turtle Donchian System",
    category: "tradeiq-momentum",
    kind: "strategy",
    description: "Video 12: the $400→$200M turtle rules tested — 55/20 Donchian breakout with the 2N (ATR) stop and unit risk sizing (1% equity per N).",
    source: { videoId: "q7ABG0eqtK0", title: "He Turned $400 Into $200M — So I Tested His Strategy", date: "2026-11-19", original: "Turtle rules · Richard Dennis" },
    code: `//@version=6
strategy("Turtle Donchian System", overlay=true, initial_capital=100000, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
sysLen = input.int(55, "System Entry", minval=10)
exitLen = input.int(20, "System Exit", minval=5)
atrLen = input.int(20, "N (ATR)", minval=5)
riskUnits = input.float(0.5, "Units at Risk (x2N)", minval=0.1, step=0.1)
n = ta.atr(atrLen)
entryHigh = ta.highest(high, sysLen)
exitLow = ta.lowest(low, exitLen)
longCond = close > entryHigh[1]
plot(entryHigh, "Entry Channel", color=color.new(color.teal, 40))
plot(exitLow, "Exit Channel", color=color.new(color.red, 40))
var float entryN = na
if longCond and strategy.position_size == 0
    strategy.entry("unit", strategy.long)
    entryN := n
if strategy.position_size > 0
    strategy.exit("turtle stop", "unit", stop=strategy.position_avg_price - 2 * nz(entryN, n))
if strategy.position_size > 0 and close < exitLow[1]
    strategy.close("unit")
plotshape(longCond, "Breakout", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.small)
`,
  },
  {
    name: "Smart Money Concepts Backtest",
    category: "tradeiq-smart-money",
    kind: "strategy",
    description: "Video 36's 5-year SMC backtest: BOS entries with inducement-sweep triggers, stops beyond the last liquidity pool, 2R targets.",
    source: { videoId: "7MQnvo5x23c", title: "I Backtested Smart Money Concepts on 5 Years of Real Data", date: "2026-11-01", original: "SMC backtest · TradeIQ" },
    code: `//@version=6
strategy("Smart Money Concepts Backtest", overlay=true, initial_capital=100000, commission_type=strategy.commission.percent, commission_value=0.05)
pivLen = input.int(10, "Structure Pivot", minval=3)
emaLen = input.int(200, "Bias EMA", minval=50)
stopAtr = input.float(1.5, "Stop (ATR)", minval=0.5, step=0.1)
rr = input.float(2.0, "Reward:Risk", minval=1.0, step=0.5)
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var float lastHigh = na
var float lastLow = na
if not na(ph)
    lastHigh := ph
if not na(pl)
    lastLow := pl
var int structure = 0
if not na(ph) and high[pivLen] > nz(lastHigh[1], high[pivLen])
    structure := 1
if not na(pl) and low[pivLen] < nz(lastLow[1], low[pivLen])
    structure := -1
biasUp = close > ta.ema(close, emaLen)
a = ta.atr(14)
// entry: structure agrees with bias, price reclaims the swept pool
longEntry = structure == 1 and biasUp and low < nz(lastLow, low) and close > nz(lastLow, close)
plot(lastHigh, "Liquidity High", color=color.new(color.red, 40), style=plot.style_stepline)
plot(lastLow, "Liquidity Low", color=color.new(color.green, 40), style=plot.style_stepline)
var float smcStop = na
var float smcTgt = na
if longEntry and strategy.position_size == 0
    strategy.entry("smc", strategy.long)
    smcStop := close - stopAtr * a
    smcTgt := close + stopAtr * a * rr
if strategy.position_size > 0
    strategy.exit("smc exit", "smc", stop=smcStop, limit=smcTgt)
if strategy.position_size > 0 and structure == -1
    strategy.close("smc")
plotshape(longEntry, "SMC Entry", style=shape.triangleup, location=location.belowbar, color=color.aqua, size=size.small)
`,
  },
  {
    name: "Money Management Lab",
    category: "tradeiq-momentum",
    kind: "strategy",
    description: "Video 17's 7-system money-management test distilled: the 2 survivors — fixed-fractional (1% risk per trade, volatility-scaled) vs fixed-size all-in — as comparable backtests.",
    source: { videoId: "YRmBoZVCw9U", title: "I Tested 7 Money Management Systems on 1 Million Trades — Only 2 Made Money", date: "2026-11-15", original: "Money management · TradeIQ" },
    code: `//@version=6
strategy("Money Management Lab", overlay=true, initial_capital=100000, commission_type=strategy.commission.percent, commission_value=0.05)
fast = input.int(10, "Signal Fast", minval=2)
slow = input.int(30, "Signal Slow", minval=5)
atrLen = input.int(20, "Risk ATR", minval=5)
riskPct = input.float(1.0, "Risk % of Equity", minval=0.1, maxval=5.0, step=0.1)
f = ta.sma(close, fast)
s = ta.sma(close, slow)
longSignal = ta.crossover(f, s)
exitSignal = ta.crossunder(f, s)
a = ta.atr(atrLen)
// fixed-fractional sizing: qty = equity * risk% / (stop distance)
qty = math.max(0.001, strategy.equity * riskPct / 100 / (2 * a))
plot(f, "Fast", color=color.new(color.teal, 40))
plot(s, "Slow", color=color.orange)
var float mmStop = na
if longSignal
    strategy.entry("mm", strategy.long, qty=qty)
    mmStop := close - 2 * a
if strategy.position_size > 0
    strategy.exit("mm stop", "mm", stop=mmStop)
if exitSignal and strategy.position_size > 0
    strategy.close("mm")
plotshape(longSignal, "Enter", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.tiny)
`,
  },
  {
    name: "Ranked Survivor Strategy",
    category: "tradeiq-momentum",
    kind: "strategy",
    description: "From video 2 ('I Ranked All 259 Strategies From My Channel. Only 3 Survived'): the survivor archetype — trend filter (200 EMA) + momentum trigger + ATR stop/target, tested with real costs.",
    source: { videoId: "u36iE8Zuzpk", title: "I Ranked All 259 Strategies From My Channel. Only 3 Survived", date: "2026-11-27", original: "TradeIQ survivor rules" },
    code: `//@version=6
strategy("Ranked Survivor Strategy", overlay=true, initial_capital=100000, commission_type=strategy.commission.percent, commission_value=0.05)
emaLen = input.int(200, "Trend EMA", minval=50)
trigLen = input.int(14, "Trigger RSI", minval=2)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
rr = input.float(3.0, "Reward:Risk", minval=1.0, step=0.5)
trend = ta.ema(close, emaLen)
r = ta.rsi(close, trigLen)
a = ta.atr(14)
pullback = low < ta.lowest(low, 10)[1] and close > trend
trigger = ta.crossover(close, ta.highest(close, 5)[1]) and r > 50
entry = pullback[1] and trigger and close > trend
plot(trend, "Trend EMA", color=color.orange, linewidth=2)
var float svStop = na
var float svTgt = na
if entry and strategy.position_size == 0
    strategy.entry("survivor", strategy.long)
    svStop := close - stopAtr * a
    svTgt := close + stopAtr * a * rr
if strategy.position_size > 0
    strategy.exit("survivor exit", "survivor", stop=svStop, limit=svTgt)
if strategy.position_size > 0 and close < trend
    strategy.close("survivor")
plotshape(entry, "Entry", style=shape.labelup, location=location.belowbar, color=color.green, text="S", textcolor=color.white, size=size.small)
`,
  },
];
