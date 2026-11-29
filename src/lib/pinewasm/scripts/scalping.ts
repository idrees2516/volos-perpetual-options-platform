/**
 * TradeIQ ports — scalping systems & ranked buy/sell signals.
 */
import type { PineLibraryScript } from "../library";

export const SCALPING_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Scalping Combo 1m",
    category: "tradeiq-scalping",
    kind: "strategy",
    preferredTf: "1m",
    description: "The winner pattern from 13,608 tested 1m/5m scalping combos (video 13): fast EMA + Stochastic trigger inside the kill-zone window, tight 1.5 ATR stop, 2 ATR target.",
    source: { videoId: "rh6UC4TlNnU", title: "I Tested 13,608 Scalping Strategies (1 & 5 Minute Chart)", date: "2026-11-18", original: "TradeIQ scalping sweep" },
    code: `//@version=6
strategy("Scalping Combo 1m", overlay=true)
emaFast = input.int(9, "EMA Fast", minval=2)
emaSlow = input.int(21, "EMA Slow", minval=3)
stochLen = input.int(14, "Stoch Length", minval=2)
stopAtr = input.float(1.5, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(2.0, "Target (ATR)", minval=0.5, step=0.1)
hourOfDay = hour(time, "UTC")
inSession = hourOfDay >= 13 and hourOfDay < 17 // NY morning focus
fast = ta.ema(close, emaFast)
slow = ta.ema(close, emaSlow)
k = ta.sma(ta.stoch(close, close, close, stochLen), 3)
d = ta.sma(k, 3)
trendUp = fast > slow
trigger = ta.crossover(k, d) and k < 60
a14 = ta.atr(14)
plot(fast, "EMA 9", color=color.new(color.teal, 30))
plot(slow, "EMA 21", color=color.new(color.orange, 30))
var float scStop = na
var float scTgt = na
if inSession and trendUp and trigger and strategy.position_size == 0
    strategy.entry("scalp", strategy.long)
    scStop := close - stopAtr * a14
    scTgt := close + tgtAtr * a14
if strategy.position_size > 0
    strategy.exit("tp/sl", "scalp", stop=scStop, limit=scTgt)
bgcolor(inSession ? color.new(color.blue, 95) : na)
plotshape(inSession and trendUp and trigger, "Entry", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
`,
  },
  {
    name: "Inside Bar Breakout",
    category: "tradeiq-scalping",
    kind: "strategy",
    preferredTf: "1h",
    description: "Video 32: the inside-bar strategy tested on every timeframe — 'only one works': 1h mother-bar breakout entries, stop at the mother's extreme, structure exit.",
    source: { videoId: "XxkGarXL3CM", title: "I Backtested the Inside Bar Strategy on Every Timeframe — Only One Works", date: "2026-11-08", original: "Inside bar · TradeIQ" },
    code: `//@version=6
strategy("Inside Bar Breakout", overlay=true)
pivLen = input.int(5, "Mother Confirmation", minval=2)
emaLen = input.int(200, "Trend EMA", minval=50)
insideBar = high < high[1] and low > low[1]
motherBreak = insideBar[1] and close > high[2]
trendUp = close > ta.ema(close, emaLen)
plot(ta.ema(close, emaLen), "Trend EMA", color=color.orange)
var float ibStop = na
if motherBreak and trendUp and strategy.position_size == 0
    strategy.entry("long", strategy.long)
    ibStop := low[2]
if strategy.position_size > 0
    strategy.exit("ib stop", "long", stop=ibStop)
// exit on the trend flip or a close back under the mother low
if strategy.position_size > 0 and close < low[2]
    strategy.close("long")
plotshape(motherBreak and trendUp, "Breakout", style=shape.triangleup, location=location.belowbar, color=color.aqua, size=size.small)
barcolor(insideBar ? color.new(color.purple, 0) : na, title="Inside bars")
`,
  },
  {
    name: "Opening Range Breakout",
    category: "tradeiq-scalping",
    kind: "strategy",
    preferredTf: "1h",
    description: "The 'Ultimate Opening Range Breakout' from video 5 — first-30-minute range, breakout with the trend, stop at the range mid, target 1x range height.",
    source: { videoId: "JNcrMiV-Zjc", title: "9 TradingView Indicators You Need for 2027", date: "2026-11-25", original: "Ultimate ORB · community" },
    code: `//@version=6
strategy("Opening Range Breakout", overlay=true)
rangeMin = input.int(30, "Range Minutes", minval=5)
hourOfDay = hour(time, "UTC")
minuteOfDay = minute(time)
inRange = hourOfDay == 13 or (hourOfDay == 14 and minuteOfDay == 0 and rangeMin == 60)
var float orHigh = na
var float orLow = na
var bool rangeDone = false
if inRange and not inRange[1]
    orHigh := high
    orLow := low
    rangeDone := false
else if inRange
    orHigh := math.max(orHigh, high)
    orLow := math.min(orLow, low)
else if not inRange and inRange[1]
    rangeDone := true
breakoutUp = rangeDone and close > orHigh
plot(orHigh, "OR High", color=color.new(color.teal, 30), style=plot.style_stepline)
plot(orLow, "OR Low", color=color.new(color.teal, 30), style=plot.style_stepline)
var float orbStop = na
var float orbTgt = na
if breakoutUp and strategy.position_size == 0
    strategy.entry("orb", strategy.long)
    orbStop := (orHigh + orLow) / 2
    orbTgt := orHigh + (orHigh - orLow)
if strategy.position_size > 0
    strategy.exit("orb exit", "orb", stop=orbStop, limit=orbTgt)
if strategy.position_size > 0 and close < orLow
    strategy.close("orb")
bgcolor(inRange ? color.new(color.blue, 93) : na)
`,
  },
  {
    name: "Fear & Greed Scalper",
    category: "tradeiq-scalping",
    kind: "strategy",
    preferredTf: "5m",
    description: "Video 37: the free fear & greed indicator for scalping (funding-rate sentiment proxy) — extreme fear + reversal candle = long; best settings and 3 setups from the video.",
    source: { videoId: "T7RDlALE_ig", title: "The FREE Fear & Greed Indicator for Scalping (Best Settings + 3 Strategies)", date: "2026-11-01", original: "Fear & Greed · TradeIQ (free)" },
    code: `//@version=6
strategy("Fear & Greed Scalper", overlay=true)
rsiLen = input.int(3, "Fear RSI Length", minval=2)
stochLen = input.int(14, "Greed Stoch", minval=2)
smooth = input.int(5, "Smooth", minval=1)
// composite sentiment: fast RSI + stochastic, 0..100 (funding not available in Pine bars)
fear = ta.rsi(close, rsiLen)
k = ta.sma(ta.stoch(close, close, close, stochLen), smooth)
sentiment = (fear + k) / 2
extremeFear = sentiment < 15
extremeGreed = sentiment > 85
reversalUp = extremeFear and close > open and close > close[1]
reversalDown = extremeGreed and close < open and close < close[1]
fgAtr = ta.atr(14)
plot(sentiment * close / 100, title="sentiment-scaled", display=display.none)
var float fgStop = na
var float fgTgt = na
if reversalUp and strategy.position_size == 0
    strategy.entry("fear long", strategy.long)
    fgStop := low - fgAtr
    fgTgt := close + 2 * fgAtr
if strategy.position_size > 0
    strategy.exit("fear exit", "fear long", stop=fgStop, limit=fgTgt)
if reversalDown and strategy.position_size > 0
    strategy.close("fear long")
plotshape(reversalUp, "Fear Buy", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
plotshape(reversalDown, "Greed Sell", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.tiny)
`,
  },
  {
    name: "Buy Sell Ranked Trio",
    category: "tradeiq-scalping",
    kind: "indicator",
    description: "The 3 most popular free buy/sell indicators ranked worst-to-best in video 34 (EMA cross + momentum confirm + trend filter stack), combined into one signal panel.",
    source: { videoId: "MSLp8Hu8w3c", title: "The 3 Most Popular FREE Buy/Sell Indicators, Ranked Worst to Best", date: "2026-11-01", original: "TradeIQ ranking" },
    code: `//@version=6
indicator("Buy Sell Ranked Trio", overlay=true)
emaFast = input.int(50, "EMA Fast", minval=5)
emaSlow = input.int(200, "EMA Slow", minval=20)
momLen = input.int(10, "Momentum Length", minval=2)
confirmLen = input.int(14, "Confirm RSI", minval=2)
f = ta.ema(close, emaFast)
s = ta.ema(close, emaSlow)
mom = ta.mom(close, momLen)
r = ta.rsi(close, confirmLen)
// rank 3: raw EMA cross (noisy)
sig3 = ta.crossover(f, s)
// rank 2: EMA cross + momentum agree
sig2 = ta.crossover(f, s) and mom > 0
// rank 1: rank 2 + RSI above 50 regime
sig1 = sig2 and r > 50
plot(f, "EMA 50", color=color.new(color.teal, 40))
plot(s, "EMA 200", color=color.orange)
plotshape(sig1, "Best Signal", style=shape.labelup, location=location.belowbar, color=color.green, text="1", textcolor=color.white, size=size.small)
plotshape(sig2 and not sig1, "Good Signal", style=shape.labelup, location=location.belowbar, color=color.new(color.teal, 20), text="2", textcolor=color.white, size=size.small)
plotshape(sig3 and not sig2, "Raw Signal", style=shape.labelup, location=location.belowbar, color=color.new(color.gray, 40), text="3", textcolor=color.white, size=size.small)
`,
  },
];
