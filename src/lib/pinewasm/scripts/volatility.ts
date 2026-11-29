/**
 * TradeIQ ports — volatility, bands & squeeze indicators.
 */
import type { PineLibraryScript } from "../library";

export const VOLATILITY_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Squeeze Momentum",
    category: "tradeiq-volatility",
    kind: "indicator",
    description: "LazyBear's Squeeze Momentum — Bollinger inside Keltner = the squeeze; histogram is the linear-regression momentum of the release. Video 23's top MACD replacement.",
    source: { videoId: "rXebrXU8FsY", title: "These 5 Indicators Are Better Than MACD", date: "2026-11-15", original: "Squeeze Momentum Indicator · LazyBear" },
    code: `//@version=6
indicator("Squeeze Momentum", overlay=false)
bbLen = input.int(20, "BB Length", minval=2)
bbMult = input.float(2.0, "BB Mult", minval=0.5, step=0.1)
kcLen = input.int(20, "KC Length", minval=2)
kcMult = input.float(1.5, "KC Mult", minval=0.5, step=0.1)
src = close
basis = ta.sma(src, bbLen)
dev = bbMult * ta.stdev(src, bbLen)
bbUp = basis + dev
bbDn = basis - dev
ma = ta.sma(src, kcLen)
rangeMa = ta.sma(ta.tr, kcLen)
kcUp = ma + rangeMa * kcMult
kcDn = ma - rangeMa * kcMult
squeezeOn = bbUp < kcUp and bbDn > kcDn
// momentum: linear regression of (close - avg(avg(highest,lowest),sma))
highest = ta.highest(high, kcLen)
lowest = ta.lowest(low, kcLen)
m = (highest + lowest) / 2
val = ta.linreg(src - math.avg(math.avg(highest, lowest), ta.sma(src, kcLen)), kcLen, 0)
col = val > 0 ? (val > val[1] ? color.lime : color.green) : val < val[1] ? color.red : color.maroon
plot(val, "Momentum", color=col, linewidth=2, style=plot.style_histogram)
plot(0, "Zero", color=color.gray)
// squeeze dots at the zero line
plot(squeezeOn ? 0 : na, "Squeeze", style=plot.style_circles, color=squeezeOn ? (squeezeOn[1] ? color.black : color.orange) : color.gray, linewidth=3)
`,
  },
  {
    name: "Coil Breakout",
    category: "tradeiq-volatility",
    kind: "indicator",
    description: "TradeIQ's Coil Breakout AI concept, ported: coil grade = where current true range sits inside its own 100-bar percentile ladder; A/B grades fire the breakout signals (members-only original, logic rebuilt from the video).",
    source: { videoId: "KED2M1CWJ_U", title: "Coil Breakout AI: How to Use It, the Grades and the Filters", date: "2026-11-25", original: "Coil Breakout AI · TradeIQ (premium, concept port)" },
    code: `//@version=6
indicator("Coil Breakout", overlay=true)
atrLen = input.int(14, "ATR Length", minval=2)
pctLen = input.int(100, "Percentile Window", minval=30)
bbLen = input.int(20, "Coil BB Length", minval=2)
bbWidth = input.float(2.0, "BB Width", minval=0.5, step=0.1)
a = ta.atr(atrLen)
atrPct = a / close * 100
// coil grade: percentile of current normalized range
pRank = ta.percentrank(atrPct, pctLen)
grade = pRank < 20 ? "A" : pRank < 40 ? "B" : pRank < 70 ? "C" : "D"
basis = ta.sma(close, bbLen)
dev = bbWidth * ta.stdev(close, bbLen)
upper = basis + dev
lower = basis - dev
coil = upper - lower
tightCoil = coil < ta.lowest(coil, pctLen) * 1.15
gradeA = pRank <= 20
gradeB = pRank > 20 and pRank <= 40
col = gradeA ? color.yellow : gradeB ? color.orange : color.gray
p1 = plot(upper, "Upper", color=col)
p2 = plot(lower, "Lower", color=col)
fill(p1, p2, color=color.new(col, 88))
plotshape(tightCoil and ta.crossover(close, upper), "Coil Break Up", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.small)
plotshape(tightCoil and ta.crossunder(close, lower), "Coil Break Down", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.small)
bgcolor(gradeA ? color.new(color.yellow, 94) : na, title="Grade A coil")
`,
  },
  {
    name: "ATR Trailing Stop",
    category: "tradeiq-volatility",
    kind: "indicator",
    description: "Classic ATR trailing stop with flip signals — the 'stop 2 ATR' exit rule TradeIQ applies to almost every strategy on the channel.",
    source: { videoId: "kVUr1Itlo78", title: "The 5 Indicators You Need for 2027", date: "2026-11-28", original: "ATR trailing stop (canonical)" },
    code: `//@version=6
indicator("ATR Trailing Stop", overlay=true)
atrLen = input.int(14, "ATR Length", minval=2)
factor = input.float(2.0, "Multiplier", minval=0.5, step=0.1)
a = ta.atr(atrLen)
var int dir = 1
var float stop = na
stop := na(stop) ? close - factor * a : close > stop and close[1] > stop[1] ? math.max(stop, close - factor * a) : close < stop and close[1] < stop[1] ? math.min(stop, close + factor * a) : close > stop ? close - factor * a : stop + factor * a * 0
flip = ta.crossover(close, stop) or ta.crossunder(close, stop)
dir := close > stop ? 1 : -1
plot(stop, "ATR Stop", color=dir == 1 ? color.green : color.red, linewidth=2, style=plot.style_line)
plotshape(ta.crossover(close, stop), "Flip Up", style=shape.triangleup, location=location.belowbar, color=color.green, size=size.tiny)
plotshape(ta.crossunder(close, stop), "Flip Down", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.tiny)
`,
  },
  {
    name: "Choppiness Filter",
    category: "tradeiq-volatility",
    kind: "indicator",
    description: "Choppiness Index — TradeIQ's indicator course filter for 'when NOT to trade' (video 8): above 61.8 = chop, below 38.2 = trend.",
    source: { videoId: "DmR5BWGczvM", title: "The ONLY TradingView Indicator Course You'll EVER Need", date: "2026-11-23", original: "Choppiness Index (built-in)" },
    code: `//@version=6
indicator("Choppiness Filter", overlay=false)
length = input.int(14, "Length", minval=2)
hh = ta.highest(high, length)
ll = ta.lowest(low, length)
trSum = math.sum(ta.tr, length)
chop = 100 * math.log10(math.sum(ta.tr, length) / (hh - ll)) / math.log10(length)
plot(chop, "Choppiness", color=color.new(color.orange, 0), linewidth=2)
hline(61.8, "Chop Zone", color=color.new(color.red, 30))
hline(38.2, "Trend Zone", color=color.new(color.green, 30))
bgcolor(chop > 61.8 ? color.new(color.red, 92) : chop < 38.2 ? color.new(color.green, 92) : na)
`,
  },
  {
    name: "Support Resistance Power Channel",
    category: "tradeiq-volatility",
    kind: "indicator",
    description: "ChartPrime's S/R Power Channel — video 1's #4: price falls well below the dotted mid line, then closes back above it (4h). Ported as a median-channel snapback system.",
    source: { videoId: "kVUr1Itlo78", title: "The 5 Indicators You Need for 2027", date: "2026-11-28", original: "Support and Resistance Power Channel · ChartPrime" },
    code: `//@version=6
indicator("S/R Power Channel", overlay=true)
len = input.int(32, "Channel Length", minval=10)
mult = input.float(1.6, "Width Mult", minval=0.5, step=0.1)
mid = ta.median(close, len)
dev = mult * ta.atr(14)
upper = mid + dev
lower = mid - dev
setup = low < lower and close > lower
plot(mid, "Mid", color=color.orange, style=plot.style_circles)
p1 = plot(upper, "Upper", color=color.new(color.teal, 40))
p2 = plot(lower, "Lower", color=color.new(color.teal, 40))
fill(p1, p2, color=color.new(color.teal, 94))
plotshape(setup, "Snapback", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
barcolor(setup ? color.lime : na)
`,
  },
];
