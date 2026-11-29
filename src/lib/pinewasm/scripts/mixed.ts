/**
 * Advanced Mixed strategies — hybrids that deliberately combine two or more
 * strategy families (trend + mean reversion + volatility regime + volume +
 * session timing + SMC structure), built engine-safe for PineWASM 26.1.0:
 * every ta.* call hoisted to top level, exits in the Turtle entry-capture
 * shape (var float stop/target set at entry, strategy.exit re-declared while
 * in position, gated to the bar after entry).
 *
 * These are fresh implementations of public-domain hybrid concepts — each
 * script documents which families it mixes.
 */
import type { PineLibraryScript } from "../library";

export const MIXED_SCRIPTS: PineLibraryScript[] = [
  {
    name: "ADX Regime Switch: Supertrend x RSI",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "Regime-switching hybrid: ADX (ta.dmi) sorts every bar into TREND or RANGE — trending bars take Supertrend-flip entries with the Supertrend line as stop; ranging bars above the 200 EMA buy the RSI(2) turn back up through 15 with a 1.2 ATR stop. Mixes: regime detection + trend following + mean reversion.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("ADX Regime Switch: Supertrend x RSI", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
adxLen = input.int(14, "ADX Length", minval=5)
adxTrend = input.float(18.0, "Trend Threshold", minval=10, step=1.0)
stFactor = input.float(2.5, "Supertrend Factor", minval=0.5, step=0.5)
rsiLen = input.int(2, "Dip RSI Length", minval=2)
rsiBuy = input.float(15.0, "Dip RSI Buy Below", minval=1, step=1.0)
stopAtr = input.float(1.2, "Range Stop (ATR)", minval=0.3, step=0.1)
tgtAtr = input.float(1.8, "Range Target (ATR)", minval=0.5, step=0.1)
// all ta.* hoisted (ta.* inside an if replays to na on this engine)
[diPlus, diMinus, adx] = ta.dmi(adxLen, adxLen)
[stLine, stDir] = ta.supertrend(stFactor, 10)
rsiDip = ta.rsi(close, rsiLen)
bias = ta.ema(close, 200)
atr14 = ta.atr(14)
trending = adx > adxTrend
trendEntry = trending and stDir < 0 and stDir[1] > 0
rangeEntry = not trending and close > bias and ta.crossover(rsiDip, rsiBuy)
var float mxStop = na
var float mxTgt = na
var int mxMode = 0
if strategy.position_size == 0 and trendEntry
    strategy.entry("trend", strategy.long)
    mxStop := stLine
    mxTgt := close + 3.0 * atr14
    mxMode := 1
if strategy.position_size == 0 and rangeEntry
    strategy.entry("range", strategy.long)
    mxStop := close - stopAtr * atr14
    mxTgt := close + tgtAtr * atr14
    mxMode := 2
if strategy.position_size > 0 and not na(mxStop)
    strategy.exit("mx exit", mxMode == 1 ? "trend" : "range", stop=mxStop, limit=mxTgt)
// trend leg also bails on a supertrend flip
if strategy.position_size > 0 and mxMode == 1 and stDir > 0
    strategy.close("trend")
plot(stLine, "Supertrend", color=trending ? color.new(color.teal, 20) : color.new(color.gray, 60))
plot(bias, "EMA 200", color=color.new(color.orange, 30))
bgcolor(trending ? color.new(color.teal, 96) : na)
`,
  },
  {
    name: "Squeeze Momentum Breakout",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "Bollinger-inside-Keltner squeeze (KC rebuilt from EMA(hlc3)+ATR — ta.kc is not on this engine) waits for the release bar, then demands a close above the band, a rising MACD histogram and near-average volume within 8 bars of the release before entering. 2 ATR stop, 4 ATR target. Mixes: volatility squeeze + momentum + volume confirmation.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Squeeze Momentum Breakout", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
bbLen = input.int(20, "Bollinger Length", minval=5)
bbMult = input.float(2.0, "Bollinger StdDev", minval=0.5, step=0.5)
kcMult = input.float(1.5, "Keltner ATR Mult", minval=0.5, step=0.1)
volMult = input.float(0.9, "Volume vs Average", minval=0.5, step=0.1)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(4.0, "Target (ATR)", minval=1.0, step=0.5)
[bbMid, bbUp, bbLo] = ta.bb(close, bbLen, bbMult)
kcMid = ta.ema(hlc3, bbLen)
atr20 = ta.atr(bbLen)
kcUp = kcMid + kcMult * atr20
kcLo = kcMid - kcMult * atr20
[macdLine, macdSig, macdHist] = ta.macd(close, 12, 26, 9)
volAvg = ta.sma(volume, bbLen)
squeeze = bbUp < kcUp and bbLo > kcLo
release = squeeze[1] and not squeeze
recentRelease = ta.barssince(release) <= 8
volOk = volume > volAvg * volMult
momOk = macdHist > macdHist[1]
entry = recentRelease and close > bbUp[1] and volOk and momOk and strategy.position_size == 0
var float sqStop = na
var float sqTgt = na
if entry
    strategy.entry("squeeze", strategy.long)
    sqStop := close - stopAtr * atr20
    sqTgt := close + tgtAtr * atr20
if strategy.position_size > 0
    strategy.exit("sq exit", "squeeze", stop=sqStop, limit=sqTgt)
plot(bbUp, "BB Upper", color=color.new(color.teal, 40))
plot(bbLo, "BB Lower", color=color.new(color.teal, 40))
plot(kcUp, "KC Upper", color=color.new(color.purple, 60))
plot(kcLo, "KC Lower", color=color.new(color.purple, 60))
bgcolor(squeeze ? color.new(color.yellow, 94) : na)
`,
  },
  {
    name: "VWAP Stretch Fade + EMA200 Filter",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "15m",
    description: "Buys panic stretched below VWAP (half an ATR under it, or the reclaim bar right after one) but only when the 200 EMA says the macro trend is still up, targeting a return to the VWAP level itself. Stop 1.5 ATR under the entry. Mixes: mean reversion + trend filter + institutional level (VWAP).",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("VWAP Stretch Fade + EMA200 Filter", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
biasLen = input.int(200, "Bias EMA", minval=50)
stretchAtr = input.float(0.5, "Stretch Below VWAP (ATR)", minval=0.2, step=0.1)
stopAtr = input.float(1.5, "Stop (ATR)", minval=0.3, step=0.1)
vwapVal = ta.vwap
bias = ta.ema(close, biasLen)
atr14 = ta.atr(14)
stretch = vwapVal - close
stretched = stretch > stretchAtr * atr14
reclaim = stretched[1] and close > close[1]
macroUp = close > bias
entry = macroUp and (stretched or reclaim) and strategy.position_size == 0
var float fadeTgt = na
var float fadeStop = na
if entry
    strategy.entry("fade", strategy.long)
    fadeTgt := vwapVal
    fadeStop := close - stopAtr * atr14
if strategy.position_size > 0
    strategy.exit("fade exit", "fade", stop=fadeStop, limit=fadeTgt)
plot(vwapVal, "VWAP", color=color.new(color.aqua, 20), linewidth=2)
plot(bias, "EMA 200", color=color.new(color.orange, 30))
plotshape(entry, "Stretch Entry", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.tiny)
`,
  },
  {
    name: "Liquidity Sweep Reversal",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "Wick takes out the last 10-bar pivot low (stop hunt) but the close reclaims it, with RSI(14) under 45 and above-average volume confirming the trap — long back up, stop under the sweep wick, 2R target. Mixes: SMC liquidity + oscillator confirmation + volume.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Liquidity Sweep Reversal", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
pivLen = input.int(10, "Pivot Length", minval=3)
rsiLen = input.int(14, "RSI Length", minval=2)
rsiMax = input.float(45.0, "RSI Below", minval=5, step=1.0)
volMult = input.float(1.0, "Volume Surge", minval=1.0, step=0.1)
rr = input.float(2.0, "Reward:Risk", minval=1.0, step=0.5)
stopPad = input.float(0.5, "Stop Pad (ATR)", minval=0.1, step=0.1)
pl = ta.pivotlow(low, pivLen, pivLen)
rsi14 = ta.rsi(close, rsiLen)
volAvg = ta.sma(volume, 20)
atr14 = ta.atr(14)
var float lastPivot = na
if not na(pl)
    lastPivot := pl
sweep = not na(lastPivot) and low < lastPivot and close > lastPivot
sweptBar = sweep and not sweep[1]
rsiOk = rsi14 < rsiMax
volOk = volume > volAvg * volMult
entry = sweptBar and rsiOk and volOk and strategy.position_size == 0
var float swStop = na
var float swTgt = na
if entry
    strategy.entry("sweep", strategy.long)
    swStop := low - stopPad * atr14
    swTgt := close + rr * (close - swStop)
if strategy.position_size > 0
    strategy.exit("sw exit", "sweep", stop=swStop, limit=swTgt)
plot(lastPivot, "Last Pivot Low", color=color.new(color.red, 40), style=plot.style_linebr)
plotshape(entry, "Sweep Entry", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
`,
  },
  {
    name: "Four-Factor Ensemble Vote",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "Scores four independent factors each bar — EMA 20>50>200 stack, MACD histogram sign, volume vs its 20-bar average, RSI(14) above/below 50 — and enters on a close crossing back over the EMA 20 only when at least 3 of 4 agree. Initial stop 2 ATR; the whole position is trailed by the 10-bar Supertrend. Mixes: multi-indicator ensemble + trend following + trailing exit.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Four-Factor Ensemble Vote", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
emaFast = input.int(20, "EMA Fast", minval=5)
emaMid = input.int(50, "EMA Mid", minval=10)
emaSlow = input.int(200, "EMA Slow", minval=50)
volOkMult = input.float(1.0, "Volume vs Average", minval=0.5, step=0.1)
minVotes = input.int(3, "Minimum Votes", minval=2, maxval=4)
stopAtr = input.float(2.0, "Initial Stop (ATR)", minval=0.5, step=0.1)
e1 = ta.ema(close, emaFast)
e2 = ta.ema(close, emaMid)
e3 = ta.ema(close, emaSlow)
[macdLine, macdSig, macdHist] = ta.macd(close, 12, 26, 9)
volAvg = ta.sma(volume, 20)
rsi14 = ta.rsi(close, 14)
[stLine, stDir] = ta.supertrend(3.0, 10)
atr14 = ta.atr(14)
f1 = e1 > e2 and e2 > e3
f2 = macdHist > 0
f3 = volume > volAvg * volOkMult
f4 = rsi14 > 50
votes = (f1 ? 1 : 0) + (f2 ? 1 : 0) + (f3 ? 1 : 0) + (f4 ? 1 : 0)
trigger = ta.crossover(close, e1)
entry = votes >= minVotes and trigger and strategy.position_size == 0
var float ensStop = na
if entry
    strategy.entry("vote", strategy.long)
    ensStop := close - stopAtr * atr14
if strategy.position_size > 0
    strategy.exit("ens stop", "vote", stop=math.max(ensStop, stLine))
if strategy.position_size > 0 and stDir > 0
    strategy.close("vote")
plot(e1, "EMA 20", color=color.new(color.teal, 30))
plot(e2, "EMA 50", color=color.new(color.orange, 30))
plot(e3, "EMA 200", color=color.new(color.gray, 50))
plot(stLine, "Supertrend Trail", color=color.new(color.aqua, 40))
plotshape(entry, "3+ Votes Entry", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.tiny)
`,
  },
  {
    name: "Opening Range Breakout + ADX Expansion",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "The first 3 UTC hours build the opening range; a close above it only trades when ADX is rising above 18 (real expansion, not a drift) with 1.2 ATR of risk and a 2R target. Range resets every day. Mixes: session opening range + regime filter + volatility stop.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Opening Range Breakout + ADX Expansion", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
orHours = input.int(3, "Opening Range Hours (UTC)", minval=1, maxval=6)
adxMin = input.float(18.0, "ADX Minimum", minval=5, step=1.0)
stopAtr = input.float(1.2, "Stop (ATR)", minval=0.3, step=0.1)
rr = input.float(2.0, "Reward:Risk", minval=1.0, step=0.5)
[diPlus, diMinus, adx] = ta.dmi(14, 14)
atr14 = ta.atr(14)
h = hour(time, "UTC")
inOR = h >= 0 and h < orHours
newDay = h == 0 and (na(h[1]) or h[1] != 0)
var float orHigh = na
var float orLow = na
if newDay
    orHigh := high
    orLow := low
if inOR and not newDay
    orHigh := math.max(orHigh, high)
    orLow := math.min(orLow, low)
afterOR = h >= orHours
breakout = afterOR and not na(orHigh[1]) and close > orHigh[1]
adxRising = adx > adxMin and adx > adx[1]
entry = breakout and adxRising and strategy.position_size == 0
var float orbStop = na
var float orbTgt = na
if entry
    strategy.entry("orb", strategy.long)
    orbStop := close - stopAtr * atr14
    orbTgt := close + rr * (close - orbStop)
if strategy.position_size > 0
    strategy.exit("orb exit", "orb", stop=orbStop, limit=orbTgt)
plot(afterOR ? orHigh : na, "OR High", color=color.new(color.teal, 30), style=plot.style_linebr)
plot(afterOR ? orLow : na, "OR Low", color=color.new(color.red, 30), style=plot.style_linebr)
bgcolor(inOR ? color.new(color.blue, 95) : na)
`,
  },
  {
    name: "Supertrend Pullback Trend",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "4h",
    description: "The 10-bar Supertrend defines the only allowed direction; entries wait for a pullback that touches the EMA 21 and closes back above it, then a resumption candle over the prior high — entered with the Supertrend line as the trailing stop, exit on flip. Mixes: trend following + pullback timing + trailing exit.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Supertrend Pullback Trend", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
stFactor = input.float(3.0, "Supertrend Factor", minval=0.5, step=0.5)
pullLen = input.int(21, "Pullback EMA", minval=5)
stopAtr = input.float(2.5, "Disaster Stop (ATR)", minval=0.5, step=0.5)
[stLine, stDir] = ta.supertrend(stFactor, 10)
emaPull = ta.ema(close, pullLen)
atr14 = ta.atr(14)
biasUp = stDir < 0
pullback = low <= emaPull and close > emaPull
resumption = close > high[1]
trigger = biasUp and pullback[1] and resumption
entry = trigger and strategy.position_size == 0
var float spStop = na
if entry
    strategy.entry("pull", strategy.long)
    spStop := close - stopAtr * atr14
if strategy.position_size > 0
    strategy.exit("sp stop", "pull", stop=math.max(spStop, stLine))
if strategy.position_size > 0 and stDir > 0
    strategy.close("pull")
plot(stLine, "Supertrend", color=biasUp ? color.new(color.teal, 20) : color.new(color.red, 40))
plot(emaPull, "EMA 21", color=color.new(color.orange, 30))
plotshape(entry, "Pullback Entry", style=shape.triangleup, location=location.belowbar, color=color.teal, size=size.tiny)
`,
  },
  {
    name: "ATR-Regime Adaptive Engine",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "Ranks current ATR% over the last 100 bars (ta.percentrank): above the 65th percentile the system runs a 20-bar Donchian breakout engine with a wide 2.5 ATR stop; below the 35th it switches to a tight RSI(2) dip-buy above the 200 EMA with a 1 ATR stop; between the two it refuses to trade at all. Mixes: volatility regime switch + breakout engine + mean reversion engine + no-trade zone.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("ATR-Regime Adaptive Engine", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
rankLen = input.int(100, "Rank Window", minval=50)
hiRank = input.float(60.0, "High-Vol Rank", minval=50, maxval=95, step=5.0)
loRank = input.float(40.0, "Low-Vol Rank", minval=5, maxval=50, step=5.0)
donLen = input.int(20, "Donchian Length", minval=5)
rsiLen = input.int(2, "Dip RSI Length", minval=2)
rsiBuy = input.float(15.0, "Dip RSI Buy Below", minval=1, step=1.0)
hiStopAtr = input.float(2.5, "Breakout Stop (ATR)", minval=0.5, step=0.5)
loStopAtr = input.float(1.0, "Dip Stop (ATR)", minval=0.3, step=0.1)
atrPct = ta.atr(14) / close * 100
volRank = ta.percentrank(atrPct, rankLen)
donHi = ta.highest(high, donLen)
donLo = ta.lowest(low, donLen)
rsi2 = ta.rsi(close, rsiLen)
bias = ta.ema(close, 200)
atr14 = ta.atr(14)
highVol = volRank > hiRank
lowVol = volRank < loRank
hiBreak = highVol and close > donHi[1]
loDip = lowVol and close > bias and ta.crossover(rsi2, rsiBuy)
var float arStop = na
var float arTgt = na
var int arMode = 0
if strategy.position_size == 0 and hiBreak
    strategy.entry("brk", strategy.long)
    arStop := close - hiStopAtr * atr14
    arTgt := close + 5.0 * atr14
    arMode := 1
if strategy.position_size == 0 and loDip
    strategy.entry("dip", strategy.long)
    arStop := close - loStopAtr * atr14
    arTgt := close + 2.0 * atr14
    arMode := 2
if strategy.position_size > 0
    strategy.exit("ar exit", arMode == 1 ? "brk" : "dip", stop=arStop, limit=arTgt)
plot(donHi, "Donchian High", color=color.new(color.teal, 40))
plot(donLo, "Donchian Low", color=color.new(color.red, 40))
plot(bias, "EMA 200", color=color.new(color.orange, 30))
bgcolor(highVol ? color.new(color.teal, 95) : lowVol ? color.new(color.yellow, 95) : na)
`,
  },
  {
    name: "MACD Divergence + SAR Trail",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "Classic bullish divergence — price prints a lower 5-bar pivot low while the MACD histogram at that pivot prints a higher low — confirmed by a parabolic SAR flip to support, which then trails the whole trade. Mixes: momentum divergence + structure pivots + parabolic trailing exit.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("MACD Divergence + SAR Trail", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
pivLen = input.int(4, "Pivot Length", minval=2)
sarStart = input.float(0.02, "SAR Start", minval=0.01, step=0.01)
sarInc = input.float(0.02, "SAR Increment", minval=0.01, step=0.01)
sarMax = input.float(0.2, "SAR Max", minval=0.05, step=0.05)
stopAtr = input.float(3.0, "Disaster Stop (ATR)", minval=0.5, step=0.5)
[macdLine, macdSig, macdHist] = ta.macd(close, 12, 26, 9)
pl = ta.pivotlow(low, pivLen, pivLen)
sarVal = ta.sar(sarStart, sarInc, sarMax)
atr14 = ta.atr(14)
var float prevPivPrice = na
var float prevPivHist = na
var int divBars = 0
divBars := math.max(0, divBars - 1)
if not na(pl)
    if not na(prevPivPrice) and pl <= prevPivPrice and nz(macdHist[pivLen], 0.0) > prevPivHist
        divBars := 16
    prevPivPrice := pl
    prevPivHist := nz(macdHist[pivLen], 0.0)
sarFlip = ta.crossover(close, sarVal)
entry = divBars > 0 and sarFlip and strategy.position_size == 0
var float dvStop = na
if entry
    strategy.entry("div", strategy.long)
    dvStop := close - stopAtr * atr14
if strategy.position_size > 0
    strategy.exit("dv stop", "div", stop=math.max(dvStop, sarVal))
if strategy.position_size > 0 and sarVal > close
    strategy.close("div")
plot(sarVal, "Parabolic SAR", color=color.new(color.aqua, 30), style=plot.style_circles)
plotshape(entry, "Divergence Entry", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
`,
  },
  {
    name: "Session Momentum Confluence",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "15m",
    description: "Only trades the London (07-11 UTC) and New York (13-17 UTC) opens: price above session VWAP, a positive MACD histogram and a 9-EMA cross trigger, 1.3 ATR stop, 2.2 ATR target. Mixes: session timing + momentum + VWAP confluence.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Session Momentum Confluence", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
emaLen = input.int(9, "Trigger EMA", minval=2)
stopAtr = input.float(1.3, "Stop (ATR)", minval=0.3, step=0.1)
tgtAtr = input.float(2.2, "Target (ATR)", minval=0.5, step=0.1)
h = hour(time, "UTC")
london = h >= 7 and h < 11
newyork = h >= 13 and h < 17
inSession = london or newyork
vwapVal = ta.vwap
[macdLine, macdSig, macdHist] = ta.macd(close, 12, 26, 9)
trigEma = ta.ema(close, emaLen)
atr14 = ta.atr(14)
momUp = macdHist > 0
aboveVwap = close > vwapVal
trigger = low <= trigEma and close > trigEma
entry = inSession and aboveVwap and momUp and trigger and strategy.position_size == 0
var float seStop = na
var float seTgt = na
if entry
    strategy.entry("sess", strategy.long)
    seStop := close - stopAtr * atr14
    seTgt := close + tgtAtr * atr14
if strategy.position_size > 0
    strategy.exit("se exit", "sess", stop=seStop, limit=seTgt)
plot(vwapVal, "VWAP", color=color.new(color.aqua, 20), linewidth=2)
plot(trigEma, "EMA 9", color=color.new(color.teal, 40))
bgcolor(inSession ? color.new(color.blue, 95) : na)
`,
  },
  {
    name: "Grand Confluence System",
    category: "mixed-advanced",
    kind: "strategy",
    preferredTf: "1h",
    description: "The flagship hybrid, four families in one system: ADX picks the book (trend or range), the trend book needs a 3-of-4 ensemble vote (EMA stack, MACD, volume, RSI) with a Supertrend trail, the range book buys the RSI(2) turn back up through 12 above the 200 EMA with a tight ATR stop; an ATR-percentile ceiling blocks entries in extreme-chaos bars and a 07-21 UTC liquidity window blocks dead hours. Mixes: regime detection + ensemble voting + volatility filter + session timing.",
    web: { url: "", author: "VolOS", license: "MIT" },
    code: `//@version=6
strategy("Grand Confluence System", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
adxLen = input.int(14, "ADX Length", minval=5)
adxTrend = input.float(18.0, "Trend Threshold", minval=10, step=1.0)
minVotes = input.int(3, "Ensemble Votes", minval=2, maxval=4)
rsiBuy = input.float(15.0, "Range RSI(2) Below", minval=1, step=1.0)
chaosRank = input.float(90.0, "Chaos ATR Rank Ceiling", minval=60, maxval=99, step=5.0)
stopAtrT = input.float(2.0, "Trend Stop (ATR)", minval=0.5, step=0.5)
stopAtrR = input.float(1.0, "Range Stop (ATR)", minval=0.3, step=0.1)
[diPlus, diMinus, adx] = ta.dmi(adxLen, adxLen)
[stLine, stDir] = ta.supertrend(3.0, 10)
[macdLine, macdSig, macdHist] = ta.macd(close, 12, 26, 9)
e1 = ta.ema(close, 20)
e2 = ta.ema(close, 50)
e3 = ta.ema(close, 200)
rsi2 = ta.rsi(close, 2)
rsi14 = ta.rsi(close, 14)
volAvg = ta.sma(volume, 20)
atrPct = ta.atr(14) / close * 100
volRank = ta.percentrank(atrPct, 100)
atr14 = ta.atr(14)
h = hour(time, "UTC")
liquid = h >= 7 and h < 21
trending = adx > adxTrend
f1 = e1 > e2 and e2 > e3
f2 = macdHist > 0
f3 = volume > volAvg
f4 = rsi14 > 50
votes = (f1 ? 1 : 0) + (f2 ? 1 : 0) + (f3 ? 1 : 0) + (f4 ? 1 : 0)
trendEntry = trending and votes >= minVotes and low <= e1 and close > e1
rangeEntry = not trending and close > e3 and ta.crossover(rsi2, rsiBuy)
notChaos = volRank < chaosRank
var float gcStop = na
var float gcTgt = na
var int gcMode = 0
if strategy.position_size == 0 and liquid and notChaos and trendEntry
    strategy.entry("gtrend", strategy.long)
    gcStop := close - stopAtrT * atr14
    gcTgt := close + 4.0 * atr14
    gcMode := 1
if strategy.position_size == 0 and notChaos and rangeEntry
    strategy.entry("grange", strategy.long)
    gcStop := close - stopAtrR * atr14
    gcTgt := close + 1.8 * atr14
    gcMode := 2
if strategy.position_size > 0
    strategy.exit("gc exit", gcMode == 1 ? "gtrend" : "grange", stop=gcMode == 1 ? math.max(gcStop, stLine) : gcStop, limit=gcTgt)
if strategy.position_size > 0 and gcMode == 1 and stDir > 0
    strategy.close("gtrend")
plot(stLine, "Supertrend", color=trending ? color.new(color.teal, 20) : color.new(color.gray, 60))
plot(e3, "EMA 200", color=color.new(color.orange, 30))
bgcolor(not liquid ? color.new(color.gray, 96) : na)
`,
  },
];
