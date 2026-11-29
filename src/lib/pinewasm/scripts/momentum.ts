/**
 * TradeIQ ports — momentum & trend indicators.
 * Sources: TradeIQ YouTube channel, last-month videos (2026-10-30..2026-11-28).
 */
import type { PineLibraryScript } from "../library";

export const MOMENTUM_SCRIPTS: PineLibraryScript[] = [
  {
    name: "AlphaTrend",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "KivancOzbilgic's AlphaTrend — RSI/MFI-driven trend with multiplier bands and flip signals. TradeIQ ranked it above RSI (video 3) and among the most accurate (video 19).",
    source: { videoId: "rS9bd2S96kk", title: "These 4 Indicators Are Better Than RSI", date: "2026-11-27", original: "AlphaTrend · KivancOzbilgic" },
    code: `//@version=6
indicator("AlphaTrend", overlay=true)
coeff = input.float(1.0, "Coefficient", minval=0.1, step=0.1)
pivot = input.int(6, "Pivot Lookback", minval=2)
mfi = ta.mfi(hlc3, pivot)
rsi = ta.rsi(close, pivot)
up = (rsi + mfi) / 2 + 50
down = 100 - up
src = close
var float trend = na
var int dir = 1
mfiBased = mfi < 50 ? down : up
alphaTrend = 0.0
alphaTrend := na(trend) ? src - ta.atr(pivot) * 2 / coeff : (mfi < 50 ? (up < trend ? trend : math.max(src - ta.atr(pivot) * 2 / coeff, trend)) : (down > trend ? trend : math.min(src + ta.atr(pivot) * 2 / coeff, trend)))
trend := alphaTrend
dir := ta.crossover(close, alphaTrend) ? 1 : ta.crossunder(close, alphaTrend) ? -1 : dir
col = dir == 1 ? color.green : color.red
plot(alphaTrend, "AlphaTrend", color=col, linewidth=2)
plot(dir == 1 ? alphaTrend - ta.atr(pivot) * 2 / coeff : alphaTrend + ta.atr(pivot) * 2 / coeff, "Band", color=color.new(col, 60))
plotshape(dir == 1 and dir[1] == -1, "Buy", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
plotshape(dir == -1 and dir[1] == 1, "Sell", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.tiny)
`,
  },
  {
    name: "UT Bot Alerts",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "The famous ATR trailing-stop buy/sell bot signal (QuantNomad's port of HPotter's code). TradeIQ tested it 5,000 times (video 33) and with volume filters (video 15).",
    source: { videoId: "2j8aqrzj8sI", title: "Best Scalping Indicator on TradingView? I Tested It 5,000 Times", date: "2026-11-08", original: "UT Bot Alerts · QuantNomad/HPotter" },
    code: `//@version=6
indicator("UT Bot Alerts", overlay=true)
keyValue = input.float(2.0, "Sensitivity (Key Value)", minval=0.5, step=0.1)
atrPeriod = input.int(10, "ATR Period", minval=2)
a = ta.atr(atrPeriod)
x = ta.tr
var float trailing = na
var int pos = 0
var float buyStop = na
var float sellStop = na
buyStop := ta.highest(x, atrPeriod) * keyValue / a
sellStop := ta.highest(x, atrPeriod) * keyValue / a
var float prevClose = na
nLoss = buyStop
if na(prevClose)
    prevClose := close
    trailing := close
else
    if close > prevClose and close[1] > prevClose[1]
        trailing := math.max(trailing, close - nLoss)
    else if close < prevClose and close[1] < prevClose[1]
        trailing := math.min(trailing, close + nLoss)
    else if close > prevClose
        trailing := close - nLoss
    else
        trailing := close + nLoss
    prevClose := close
above = ta.crossover(ta.sma(close, 3), trailing[1])
below = ta.crossunder(ta.sma(close, 3), trailing[1])
buy = below and close[1] < trailing[1]
sell = above and close[1] > trailing[1]
plot(trailing, "UT Bot Trailing", color=pos == 1 ? color.green : color.red, linewidth=2, style=plot.style_line)
plotshape(buy, "Buy", style=shape.labelup, location=location.belowbar, color=color.green, text="BUY", textcolor=color.white, size=size.tiny)
plotshape(sell, "Sell", style=shape.labeldown, location=location.abovebar, color=color.red, text="SELL", textcolor=color.white, size=size.tiny)
`,
  },
  {
    name: "Supertrend AI",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "Supertrend with a volatility-adaptive multiplier (ADX-scaled) — the 'AI' supertrend variants TradeIQ tested against the classic in videos 9/19.",
    source: { videoId: "JKn9t_-nG9c", title: "Delete Your Supertrend - These 6 Indicators are 10x Better!", date: "2026-11-22", original: "Supertrend AI · Zeiierman (concept)" },
    code: `//@version=6
indicator("Supertrend AI", overlay=true)
atrLen = input.int(10, "ATR Length", minval=2)
baseMult = input.float(3.0, "Base Multiplier", minval=0.5, step=0.1)
adxLen = input.int(14, "ADX Regime Length", minval=2)
[diplus, diminus, adx] = ta.dmi(adxLen, adxLen)
// adaptive multiplier: quiet regime -> wider bands, trending -> tighter
mult = baseMult * (1.6 - math.min(1.0, adx / 50))
src = hl2
upBand = src - mult * ta.atr(atrLen)
dnBand = src + mult * ta.atr(atrLen)
var float st = na
var int dir = 1
st := na(st) ? dnBand : (dir == -1 and dnBand < st[1] ? math.max(dnBand, st[1]) : dir == 1 and upBand > st[1] ? math.min(upBand, st[1]) : dir == -1 ? dnBand : upBand)
dir := ta.crossover(src, st) ? 1 : ta.crossunder(src, st) ? -1 : dir
plot(st, "Supertrend AI", color=dir == 1 ? color.teal : color.red, linewidth=2)
plotshape(dir == 1 and dir[1] == -1, "Buy", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.tiny)
plotshape(dir == -1 and dir[1] == 1, "Sell", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.tiny)
bgcolor(dir == 1 ? color.new(color.teal, 95) : color.new(color.red, 95))
`,
  },
  {
    name: "Pivot Point SuperTrend",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "ChartPrime's Pivot Point SuperTrend — supertrend computed on pivot-anchored PP/price ratios instead of raw close. TradeIQ course staple (videos 8/9/11).",
    source: { videoId: "DmR5BWGczvM", title: "The ONLY TradingView Indicator Course You'll EVER Need", date: "2026-11-23", original: "Pivot Point SuperTrend · ChartPrime" },
    code: `//@version=6
indicator("Pivot Point SuperTrend", overlay=true)
pr = input.int(10, "Pivot Period", minval=2)
factor = input.float(2.0, "Factor", minval=0.5, step=0.1)
ph = ta.pivothigh(high, pr, pr)
pl = ta.pivotlow(low, pr, pr)
var float lastPh = na
var float lastPl = na
if not na(ph)
    lastPh := ph
if not na(pl)
    lastPl := pl
// pivot-anchored center: average of last confirmed swing levels
center = (lastPh + lastPl) / 2
pp = na(center) ? hl2 : (high + low + close + math.max(center, close)) / 4
up = pp - factor * ta.atr(pr)
dn = pp + factor * ta.atr(pr)
var float st = na
var int dir = 1
st := na(st) ? dn : (dir == -1 and dn < st[1] ? math.max(dn, st[1]) : dir == 1 and up > st[1] ? math.min(up, st[1]) : dir == -1 ? dn : up)
dir := ta.crossover(close, st) ? 1 : ta.crossunder(close, st) ? -1 : dir
plot(st, "PP Supertrend", color=dir == 1 ? color.blue : color.orange, linewidth=2)
barcolor(dir == 1 ? color.new(color.blue, 0) : color.new(color.orange, 0))
`,
  },
  {
    name: "HalfTrend",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "HalfTrend (everget's port of Alex Orekhov's original) — amplitude-scaled channel trend. Ranked in TradeIQ's Top 15 buy/sell indicators (video 11).",
    source: { videoId: "tqLlyUUkuEY", title: "Top 15 Most Profitable Buy/Sell Indicators on TradingView", date: "2026-11-20", original: "HalfTrend · everget/AlexO" },
    code: `//@version=6
indicator("HalfTrend", overlay=true)
amplitude = input.int(2, "Amplitude", minval=1)
channelDeviation = input.float(2.0, "Channel Deviation", minval=0.5, step=0.1)
h = ta.highest(high, amplitude * 2 + 1)
l = ta.lowest(low, amplitude * 2 + 1)
midpoint = (h + l) / 2
dev = channelDeviation * ta.atr(amplitude * 2 + 1)
var int trend = 0
var float nextTrend = 0
var float maxLow = na
var float minHigh = na
var float up = na
var float down = na
if na(maxLow)
    maxLow := l
    minHigh := h
    up := midpoint
    down := midpoint
if trend == 0 and midpoint < down[1]
    trend := 1
    nextTrend := 0
    maxLow := l
    up := midpoint
if trend == 1 and midpoint > up[1]
    trend := 0
    nextTrend := 1
    minHigh := h
    down := midpoint
if trend == 0
    if nextTrend == 1 and midpoint < down
        maxLow := math.max(l, maxLow[1])
        up := midpoint - dev
    else
        minHigh := math.min(h, minHigh[1])
        down := midpoint + dev
else
    if nextTrend == 0 and midpoint > up
        minHigh := math.min(h, minHigh[1])
        down := midpoint + dev
    else
        maxLow := math.max(l, maxLow[1])
        up := midpoint - dev
ht = trend == 0 ? up : down
plot(ht, "HalfTrend", color=trend == 0 ? color.green : color.red, linewidth=2)
plot(trend == 0 ? ht + dev : ht - dev, "High", color=color.new(color.gray, 50))
plot(trend == 0 ? ht - dev : ht + dev, "Low", color=color.new(color.gray, 50))
`,
  },
  {
    name: "RMI Trend",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "Relative Momentum Index with trend coloring — the 'it takes RSI and the money flow' indicator TradeIQ promoted in videos 9/11 as a supertrend replacement.",
    source: { videoId: "JKn9t_-nG9c", title: "Delete Your Supertrend - These 6 Indicators are 10x Better!", date: "2026-11-22", original: "RMI Trend (community)" },
    code: `//@version=6
indicator("RMI Trend", overlay=false)
length = input.int(20, "RMI Length", minval=2)
mom = input.int(5, "Momentum", minval=1)
smooth = input.int(5, "Smoothing", minval=1)
src = close
change = src - src[mom]
up = math.max(change, 0)
dn = -math.min(change, 0)
uAvg = ta.rma(up, length)
dAvg = ta.rma(dn, length)
rmi = dAvg == 0 ? 100 : 100 - 100 / (1 + uAvg / dAvg)
sig = ta.ema(rmi, smooth)
trendUp = rmi > 50
col = trendUp ? color.green : color.red
plot(rmi, "RMI", color=col, linewidth=2)
plot(sig, "Signal", color=color.orange)
hline(50, "Mid", color=color.gray, linestyle=hline.style_dotted)
hline(70, "OB", color=color.new(color.red, 40))
hline(30, "OS", color=color.new(color.green, 40))
bgcolor(trendUp and not trendUp[1] ? color.new(color.green, 88) : not trendUp and trendUp[1] ? color.new(color.red, 88) : na)
`,
  },
  {
    name: "Zero Lag Trend",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "LuxAlgo Zero Lag Trend — error-correcting moving average that leads the classic MA. TradeIQ's pick over moving averages (video 22) and top-10 accurate (video 19).",
    source: { videoId: "cN3nX3JSj1I", title: "These 3 Indicators Are Better Than a Moving Average", date: "2026-11-15", original: "Zero Lag Trend · LuxAlgo" },
    code: `//@version=6
indicator("Zero Lag Trend", overlay=true)
length = input.int(50, "Length", minval=2)
gain = input.float(200.0, "Gain Limit", minval=1, step=10)
src = close
ema1 = ta.ema(src, length)
ema2 = ta.ema(ema1, length)
noise = math.abs(ema1 - ema2)
signal = math.abs(src - ema2)
best = 0.0
ec = 0.0
zlema = 0.0
var float bestGain = na
gainStep = gain / 10
bestErr = 1e10
for i = 0 to 10 by 1
    alpha = math.min(gainStep * i / 100, 1)
    ec := alpha * src + (1 - alpha) * nz(ec[1], src)
    err = src - ec
    if math.abs(err) < bestErr
        bestErr := math.abs(err)
        best := alpha
zlema := best * src + (1 - best) * nz(zlema[1], src)
slope = zlema - zlema[3]
col = slope > 0 ? color.teal : slope < 0 ? color.red : color.gray
plot(zlema, "Zero Lag Trend", color=col, linewidth=2)
plot(slope > 0 ? zlema - noise : zlema + noise, "Band", color=color.new(col, 70))
`,
  },
  {
    name: "Donchian Trend System",
    category: "tradeiq-momentum",
    kind: "strategy",
    description: "Video 1's rule #5: Donchian Channels — daily close above the 20-candle high, only above the 200 EMA; exit on the 10-candle low. Also the backbone of the $400→$200M turtle test (video 12).",
    source: { videoId: "kVUr1Itlo78", title: "This FREE Indicator Shows You Where Price Will Reverse", date: "2026-11-28", original: "Donchian Channels (built-in), TradeIQ rules" },
    code: `//@version=6
strategy("Donchian Trend System", overlay=true)
entryLen = input.int(20, "Entry Channel", minval=5)
exitLen = input.int(10, "Exit Channel", minval=3)
emaLen = input.int(200, "Trend EMA", minval=50)
upper = ta.highest(high, entryLen)
lower = ta.lowest(low, entryLen)
mid = (upper + lower) / 2
exitLow = ta.lowest(low, exitLen)
trendEma = ta.ema(close, emaLen)
plot(upper, "Entry High", color=color.new(color.teal, 40))
plot(lower, "Entry Low", color=color.new(color.teal, 40))
plot(mid, "Mid", color=color.new(color.gray, 60))
plot(trendEma, "Trend EMA", color=color.orange, linewidth=2)
longCond = close > upper[1] and close > trendEma
if longCond and strategy.position_size == 0
    strategy.entry("long", strategy.long)
if strategy.position_size > 0 and close < exitLow[1]
    strategy.close("long")
plotshape(longCond, "Breakout", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.tiny)
`,
  },
  {
    name: "Heikin Ashi Trend",
    category: "tradeiq-momentum",
    kind: "indicator",
    description: "Heikin Ashi smoothed trend filter — video 5's pick for 2027: trade only when HA candles agree with the EMA trend (no counter-trend entries).",
    source: { videoId: "JNcrMiV-Zjc", title: "9 TradingView Indicators You Need for 2027", date: "2026-11-25", original: "Heikin Ashi Trend (concept)" },
    code: `//@version=6
indicator("Heikin Ashi Trend", overlay=true)
emaLen = input.int(100, "Trend EMA", minval=20)
var float o = na
var float h = na
var float l = na
var float c = na
c := (open + high + low + close) / 4
o := na(o[1]) ? (open + close) / 2 : (o[1] + c[1]) / 2
h := math.max(high, math.max(o, c))
l := math.min(low, math.min(o, c))
trendEma = ta.ema(close, emaLen)
bullish = c > o and close > trendEma
bearish = c < o and close < trendEma
plot(o, "HA Open", color=color.new(color.gray, 30))
plot(c, "HA Close", color=bullish ? color.green : bearish ? color.red : color.gray, linewidth=2)
plot(trendEma, "Trend EMA", color=color.orange)
barcolor(bullish ? color.new(color.green, 20) : bearish ? color.new(color.red, 20) : color.new(color.gray, 40))
`,
  },
];
