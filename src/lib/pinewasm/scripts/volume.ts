/**
 * TradeIQ ports — volume indicators.
 */
import type { PineLibraryScript } from "../library";

export const VOLUME_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Volume SuperTrend AI",
    category: "tradeiq-volume",
    kind: "indicator",
    description: "Zeiierman's Volume SuperTrend — supertrend keyed off volume-weighted price with adaptive confidence. Video 1's #1: 'trade only the triangles, buys above the 200 EMA, stop 2 ATR (4h)'.",
    source: { videoId: "kVUr1Itlo78", title: "The 5 Indicators You Need for 2027", date: "2026-11-28", original: "Volume SuperTrend AI · Zeiierman" },
    code: `//@version=6
indicator("Volume SuperTrend AI", overlay=true)
atrLen = input.int(10, "ATR Length", minval=2)
factor = input.float(2.0, "Factor", minval=0.5, step=0.1)
emaLen = input.int(200, "Trend EMA", minval=50)
volLook = input.int(20, "Volume Lookback", minval=5)
// volume-weighted source: heavier bars pull the anchor toward their price
vw = ta.vwap(hl2)
relVol = volume / ta.sma(volume, volLook)
src = vw
up = src - factor * ta.atr(atrLen)
dn = src + factor * ta.atr(atrLen)
var float st = na
var int dir = 1
st := na(st) ? dn : (dir == -1 and dn < st[1] ? math.max(dn, st[1]) : dir == 1 and up > st[1] ? math.min(up, st[1]) : dir == -1 ? dn : up)
dir := ta.crossover(close, st) ? 1 : ta.crossunder(close, st) ? -1 : dir
trendOk = close > ta.ema(close, emaLen)
// 'trade only the triangles': flips with volume confirmation above the trend EMA
buySignal = dir == 1 and dir[1] == -1 and relVol > 1.0 and trendOk
sellSignal = dir == -1 and dir[1] == 1
plot(st, "VST", color=dir == 1 ? color.green : color.red, linewidth=2)
plotshape(buySignal, "Buy Triangle", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.small)
plotshape(sellSignal, "Sell Triangle", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.small)
bgcolor(trendOk ? color.new(color.green, 96) : color.new(color.red, 96), title="EMA 200 regime")
`,
  },
  {
    name: "Volumatic Trend",
    category: "tradeiq-volume",
    kind: "indicator",
    description: "Volumatic Trend — volume-classified trend engine with zones; video 15's #2 volume pick ('half as many trades as UT Bot').",
    source: { videoId: "S4lSxfH_wbg", title: "Top 5 Volume Indicators on TradingView", date: "2026-11-16", original: "Volumatic Trend · LiquidTrader-Lonis" },
    code: `//@version=6
indicator("Volumatic Trend", overlay=true)
len = input.int(20, "Trend Length", minval=5)
volLen = input.int(20, "Volume Length", minval=5)
swingLen = input.int(50, "Swing Length", minval=10)
// volume pressure: share of up-volume in the window
upVol = volume * (close > open ? 1 : close < open ? 0 : 0.5)
volPressure = ta.sma(upVol, volLen) / ta.sma(volume, volLen)
ema = ta.ema(close, len)
supertrendSrc = ema
a = ta.atr(len)
upBand = supertrendSrc - 1.8 * a
dnBand = supertrendSrc + 1.8 * a
var float vt = na
var int dir = 1
vt := na(vt) ? dnBand : (dir == -1 and dnBand < vt[1] ? math.max(dnBand, vt[1]) : dir == 1 and upBand > vt[1] ? math.min(upBand, vt[1]) : dir == -1 ? dnBand : upBand)
dir := ta.crossover(close, vt) ? 1 : ta.crossunder(close, vt) ? -1 : dir
strong = dir == 1 ? volPressure > 0.55 : volPressure < 0.45
col = dir == 1 ? (strong ? color.green : color.new(color.green, 40)) : strong ? color.red : color.new(color.red, 40)
p1 = plot(vt, "Volumatic", color=col, linewidth=3)
p2 = plot(vt + (dir == 1 ? -1 : 1) * a, "Zone Edge", color=color.new(col, 70))
fill(p1, p2, color=color.new(col, 85))
plotshape(dir == 1 and dir[1] == -1, "Bull Flip", style=shape.triangleup, location=location.belowbar, color=color.green, size=size.tiny)
plotshape(dir == -1 and dir[1] == 1, "Bear Flip", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.tiny)
`,
  },
  {
    name: "UT Bot Volume Filtered",
    category: "tradeiq-volume",
    kind: "strategy",
    description: "Video 15's core finding: UT Bot alone is noisy — filtered by relative volume > 1 and the 200 EMA regime it halves the trade count. Backtest-ready strategy port.",
    source: { videoId: "S4lSxfH_wbg", title: "Top 5 Volume Indicators on TradingView (Tested With UT Bot Alerts)", date: "2026-11-16", original: "UT Bot + volume/EMA filters · TradeIQ rules" },
    code: `//@version=6
strategy("UT Bot Volume Filtered", overlay=true)
keyValue = input.float(2.0, "Sensitivity", minval=0.5, step=0.1)
atrPeriod = input.int(10, "ATR Period", minval=2)
volLen = input.int(20, "Volume MA", minval=5)
emaLen = input.int(200, "Trend EMA", minval=50)
a = ta.atr(atrPeriod)
var float trailing = na
var float prevClose = na
if na(prevClose)
    prevClose := close
    trailing := close
else
    nLoss = a * keyValue
    if close > prevClose and close[1] > prevClose[1]
        trailing := math.max(trailing, close - nLoss)
    else if close < prevClose and close[1] < prevClose[1]
        trailing := math.min(trailing, close + nLoss)
    else if close > prevClose
        trailing := close - nLoss
    else
        trailing := close + nLoss
    prevClose := close
buy = ta.crossover(close, trailing)
sell = ta.crossunder(close, trailing)
relVol = volume / ta.sma(volume, volLen)
trendUp = close > ta.ema(close, emaLen)
filteredBuy = buy and relVol > 1.0 and trendUp
plot(trailing, "UT Trailing", color=strategy.position_size > 0 ? color.green : color.red, linewidth=2)
if filteredBuy and strategy.position_size == 0
    strategy.entry("long", strategy.long)
if sell and strategy.position_size > 0
    strategy.close("long")
plotshape(filteredBuy, "Buy", style=shape.labelup, location=location.belowbar, color=color.green, text="BUY", textcolor=color.white, size=size.tiny)
`,
  },
  {
    name: "OBV Trend",
    category: "tradeiq-volume",
    kind: "indicator",
    description: "On-Balance Volume with its own trend regime — the volume course baseline (video 15) and a top-10 accurate staple (video 19).",
    source: { videoId: "tSTd_kvNFGw", title: "Top 10 Most Accurate Indicators on TradingView in 2026", date: "2026-11-14", original: "OBV (built-in)" },
    code: `//@version=6
indicator("OBV Trend", overlay=false)
fast = input.int(12, "Signal Fast", minval=2)
slow = input.int(26, "Signal Slow", minval=3)
obv = ta.obv
sig = ta.ema(obv, fast - slow > 0 ? slow : 9)
slope = sig - sig[3]
col = slope > 0 ? color.teal : slope < 0 ? color.red : color.gray
plot(obv, "OBV", color=color.new(col, 55))
plot(sig, "OBV Signal", color=col, linewidth=2)
hline(0, "Zero", color=color.gray)
plotshape(ta.crossover(sig, 0), "Bull Zero", style=shape.triangleup, location=location.bottom, color=color.teal, size=size.tiny)
plotshape(ta.crossunder(sig, 0), "Bear Zero", style=shape.triangledown, location=location.top, color=color.red, size=size.tiny)
`,
  },
  {
    name: "Money Flow Duo",
    category: "tradeiq-volume",
    kind: "indicator",
    description: "MFI + Chaikin Money Flow side by side — 'it takes RSI and the money flow' (video 9) and the CMF mention in the reversal countdown (video 1).",
    source: { videoId: "JKn9t_-nG9c", title: "Delete Your Supertrend - These 6 Indicators are 10x Better!", date: "2026-11-22", original: "MFI + CMF (built-ins)" },
    code: `//@version=6
indicator("Money Flow Duo", overlay=false)
mfiLen = input.int(14, "MFI Length", minval=2)
cmfLen = input.int(20, "CMF Length", minval=2)
mfi = ta.mfi(hlc3, mfiLen)
// Chaikin Money Flow, manual: sum(MFV)/sum(volume)
mfv = ((close - low) - (high - close)) / math.max(high - low, 1e-10) * volume
cmf = math.sum(mfv, cmfLen) / math.max(math.sum(volume, cmfLen), 1e-10)
mfiCol = mfi > 50 ? color.green : color.red
plot(mfi, "MFI", color=mfiCol, linewidth=2)
hline(50, "MFI Mid", color=color.gray)
plot(cmf * 40, "CMF (scaled)", color=color.new(color.aqua, 30), style=plot.style_area)
hline(0, "Zero", color=color.new(color.gray, 60))
bullBoth = mfi > 50 and cmf > 0
bearBoth = mfi < 50 and cmf < 0
bgcolor(bullBoth ? color.new(color.green, 92) : bearBoth ? color.new(color.red, 92) : na)
`,
  },
];
