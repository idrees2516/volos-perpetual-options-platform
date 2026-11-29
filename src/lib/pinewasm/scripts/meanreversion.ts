/**
 * TradeIQ ports — mean reversion & reversal indicators.
 */
import type { PineLibraryScript } from "../library";

export const MEAN_REVERSION_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Laguerre RSI",
    category: "tradeiq-mean-reversion",
    kind: "indicator",
    description: "KivancOzbilgic's Laguerre RSI — the Ehlers filter that kills RSI noise. Video 1's #2: 'above 0.5 you're in, below it you're out' (50 on the 0-100 scale).",
    source: { videoId: "kVUr1Itlo78", title: "The 5 Indicators You Need for 2027", date: "2026-11-28", original: "Laguerre RSI · KivancOzbilgic" },
    code: `//@version=6
indicator("Laguerre RSI", overlay=false)
gamma = input.float(0.6, "Gamma", minval=0.1, maxval=0.9, step=0.05)
src = close
var float l0 = na
var float l1 = na
var float l2 = na
var float l3 = na
if na(l0)
    l0 := src
    l1 := src
    l2 := src
    l3 := src
else
    l0 := (1 - gamma) * src + gamma * l0[1]
    l1 := (1 - gamma) * l0 + gamma * l1[1]
    l2 := (1 - gamma) * l1 + gamma * l2[1]
    l3 := (1 - gamma) * l2 + gamma * l3[1]
cu = 0.0
cd = 0.0
if l0 >= l1
    cu := l0 - l1
else
    cd := l1 - l0
if l1 >= l2
    cu := cu + l1 - l2
else
    cd := cd + l2 - l1
if l2 >= l3
    cu := cu + l2 - l3
else
    cd := cd + l3 - l2
laguerre = cu + cd == 0 ? 0 : cu / (cu + cd)
plot(laguerre * 100, "Laguerre", color=color.purple, linewidth=2)
hline(80, "Top", color=color.new(color.green, 40))
hline(50, "Zero", color=color.gray, linestyle=hline.style_dashed)
hline(20, "Bottom", color=color.new(color.red, 40))
bgcolor(laguerre * 100 > 50 ? color.new(color.green, 92) : color.new(color.red, 92))
`,
  },
  {
    name: "CM Williams Vix Fix",
    category: "tradeiq-mean-reversion",
    kind: "indicator",
    description: "ChrisMoody's Vix Fix — a fear meter that marks capitulation bars. Video 1's #4: 'the aqua candle = the panic just ended'.",
    source: { videoId: "kVUr1Itlo78", title: "This FREE Indicator Shows You Where Price Will Reverse", date: "2026-11-28", original: "CM Williams Vix Fix V3 · ChrisMoody" },
    code: `//@version=6
indicator("CM Williams Vix Fix", overlay=false)
pctRBBLen = input.int(22, "BB Length", minval=2)
bbl = input.float(1.8, "BB StdDev", minval=0.5, step=0.1)
lbLen = input.int(22, "Lookback", minval=2)
rangeHigh = input.float(0.90, "Range High", minval=0.5, maxval=0.99, step=0.01)
rangeLow = input.float(0.05, "Range Low", minval=0.01, maxval=0.5, step=0.01)
wvf = ((ta.highest(close, lbLen) - close) / ta.highest(close, lbLen)) * 100
sDev = ta.stdev(wvf, pctRBBLen)
midLine = ta.sma(wvf, pctRBBLen)
lowerBand = midLine - bbl * sDev
upperBand = midLine + bbl * sDev
rangeHighBand = ta.highest(wvf, pctRBBLen) * rangeHigh
rangeLowBand = ta.lowest(wvf, pctRBBLen) * rangeLow
col = wvf >= upperBand or wvf >= rangeHighBand ? color.aqua : wvf <= lowerBand or wvf <= rangeLowBand ? color.red : color.new(color.orange, 40)
plot(wvf, "Vix Fix", color=col, linewidth=2, style=plot.style_histogram)
plot(upperBand, "Upper", color=color.gray)
plot(rangeHighBand, "Range High", color=color.new(color.green, 30))
`,
  },
  {
    name: "VuManChu Cipher B",
    category: "tradeiq-mean-reversion",
    kind: "indicator",
    description: "Cipher B + Divergences — WaveTrend + money-flow 'green/red dots', with the rare gold dot for deep reversals. Video 1's #3.",
    source: { videoId: "kVUr1Itlo78", title: "This FREE Indicator Shows You Where Price Will Reverse", date: "2026-11-28", original: "VuManChu Cipher B + Divergences · VuManChu" },
    code: `//@version=6
indicator("VuManChu Cipher B", overlay=false)
wtChlLen = input.int(9, "WT Channel Length", minval=2)
wtAvgLen = input.int(12, "WT Average Length", minval=2)
wtMALen = input.int(3, "WT MA Length", minval=1)
hlc3 = hl2
esa = ta.ema(hlc3, wtChlLen)
d = ta.ema(math.abs(hlc3 - esa), wtChlLen)
ci = (hlc3 - esa) / (0.015 * d)
tci = ta.ema(ci, wtAvgLen)
wt1 = tci
wt2 = ta.sma(wt1, wtMALen)
mfi = ta.mfi(hlc3, 25)
mfiArea = ta.ema(mfi - 50, 3)
// the money-flow dots: green = bullish flow + wave turning up, red opposite, gold = deep oversold reversal
greenDot = mfiArea > 0 and ta.crossover(wt1, wt2) and wt1 < 0
redDot = mfiArea < 0 and ta.crossunder(wt1, wt2) and wt1 > 0
goldDot = ta.crossover(wt1, wt2) and wt1 < -53 and mfiArea > mfiArea[1]
plot(wt1, "WT1", color=color.new(color.aqua, 0))
plot(wt2, "WT2", color=color.new(color.orange, 0))
plot(mfiArea * 3, "Money Flow", color=color.new(color.gray, 60), style=plot.style_area)
plotshape(greenDot, "Green Dot", style=shape.circle, location=location.bottom, color=color.green, size=size.tiny)
plotshape(redDot, "Red Dot", style=shape.circle, location=location.top, color=color.red, size=size.tiny)
plotshape(goldDot, "Gold Dot", style=shape.diamond, location=location.bottom, color=color.yellow, size=size.small)
hline(-53, "Deep OS", color=color.new(color.green, 60))
hline(53, "Deep OB", color=color.new(color.red, 60))
`,
  },
  {
    name: "Divergence Engine",
    category: "tradeiq-mean-reversion",
    kind: "indicator",
    description: "LonesomeTheBlue's multi-indicator divergence, distilled: RSI divergences on pivots with bullish/bearish labels — video 1's #2 pick 'checks 10 indicators for divergence at once'.",
    source: { videoId: "kVUr1Itlo78", title: "This FREE Indicator Shows You Where Price Will Reverse", date: "2026-11-28", original: "Divergence for Many Indicators v4 · LonesomeTheBlue" },
    code: `//@version=6
indicator("Divergence Engine", overlay=false)
ind = input.string("RSI", "Indicator", options=["RSI", "MACD", "Stochastic"])
pivLen = input.int(5, "Pivot Length", minval=2)
[macdLine, signalLine, macdHist] = ta.macd(close, 12, 26, 9)
osc = ind == "RSI" ? ta.rsi(close, 14) : ind == "MACD" ? macdLine : ta.stoch(close, close, close, 14)
ph = ta.pivothigh(osc, pivLen, pivLen)
pl = ta.pivotlow(osc, pivLen, pivLen)
var float lastPhPrice = na
var float lastPhOsc = na
var float lastPlPrice = na
var float lastPlOsc = na
var int lastPhBar = na
var int lastPlBar = na
bearDiv = false
bullDiv = false
if not na(ph)
    if not na(lastPhOsc) and ph < lastPhOsc and high[pivLen] > lastPhPrice and lastPhBar > 0 and bar_index - lastPhBar < 60
        bearDiv := true
    lastPhPrice := high[pivLen]
    lastPhOsc := ph
    lastPhBar := bar_index
if not na(pl)
    if not na(lastPlOsc) and pl > lastPlOsc and low[pivLen] < lastPlPrice and lastPlBar > 0 and bar_index - lastPlBar < 60
        bullDiv := true
    lastPlPrice := low[pivLen]
    lastPlOsc := pl
    lastPlBar := bar_index
plot(osc, "Oscillator", color=color.aqua, linewidth=2)
hline(0, "Zero", color=color.gray)
plotshape(bearDiv, "Bearish Div", style=shape.triangledown, location=location.top, color=color.red, size=size.small)
plotshape(bullDiv, "Bullish Div", style=shape.triangleup, location=location.bottom, color=color.lime, size=size.small)
`,
  },
  {
    name: "Reversal Probability Zone",
    category: "tradeiq-mean-reversion",
    kind: "indicator",
    description: "LuxAlgo's Reversal Probability Zone & Levels — percentile bands of how FAR and how LONG swings usually run; a pullback past the 50th percentile is 'tired'. Video 1's #1: 'where and when the move usually ends'.",
    source: { videoId: "kVUr1Itlo78", title: "This FREE Indicator Shows You Where Price Will Reverse", date: "2026-11-28", original: "Reversal Probability Zone & Levels · LuxAlgo" },
    code: `//@version=6
indicator("Reversal Probability Zone", overlay=true)
lookback = input.int(250, "Swing History", minval=50)
pivLen = input.int(5, "Pivot Length", minval=2)
emaLen = input.int(200, "Trend EMA", minval=50)
// swing magnitudes: absolute retrace distance from each confirmed pivot, in %
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var array<float> swings = array.new_float()
var float lastPiv = na
var int lastPivBar = na
if not na(ph)
    if not na(lastPiv)
        array.push(swings, math.abs(high[pivLen] - lastPiv) / lastPiv * 100)
    lastPiv := high[pivLen]
    lastPivBar := bar_index - pivLen
if not na(pl)
    if not na(lastPiv)
        array.push(swings, math.abs(low[pivLen] - lastPiv) / lastPiv * 100)
    lastPiv := low[pivLen]
    lastPivBar := bar_index - pivLen
if array.size(swings) > lookback
    array.shift(swings)
pct(arr, p) =>
    if array.size(arr) < 5
        na
    else
        sorted = array.copy(arr)
        array.sort(sorted, order.ascending)
        idx = math.min(array.size(sorted) - 1, math.max(0, math.round((array.size(sorted) - 1) * p / 100)))
        array.get(sorted, idx)
trend = ta.ema(close, emaLen)
inUp = close > trend
// current pullback depth from the extreme since the trend started
var float runExtreme = na
if inUp and not inUp[1]
    runExtreme := high
else if inUp
    runExtreme := math.max(nz(runExtreme, high), high)
else
    runExtreme := na
depth = inUp and not na(runExtreme) ? (runExtreme - low) / runExtreme * 100 : na
p25 = pct(swings, 25)
p50 = pct(swings, 50)
p75 = pct(swings, 75)
// paint expected reversal zone under price in an uptrend (mirror not drawn short-side for clarity)
zoneTop = inUp and not na(runExtreme) ? runExtreme * (1 - p25 / 100) : na
zoneMid = inUp and not na(runExtreme) ? runExtreme * (1 - p50 / 100) : na
zoneBot = inUp and not na(runExtreme) ? runExtreme * (1 - p75 / 100) : na
plot(trend, "Trend EMA", color=color.orange)
p1 = plot(zoneTop, "25th", color=color.new(color.teal, 60))
p2 = plot(zoneMid, "50th", color=color.new(color.teal, 30))
p3 = plot(zoneBot, "75th", color=color.new(color.teal, 60))
fill(p1, p2, color=color.new(color.teal, 88))
fill(p2, p3, color=color.new(color.teal, 80))
tired = inUp and not na(depth) and not na(p50) and depth > p50
plotshape(tired, "Tired Pullback", style=shape.diamond, location=location.abovebar, color=color.yellow, size=size.tiny)
`,
  },
];
