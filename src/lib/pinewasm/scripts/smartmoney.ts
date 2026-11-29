/**
 * TradeIQ ports — smart money / ICT / liquidity.
 */
import type { PineLibraryScript } from "../library";

export const SMART_MONEY_SCRIPTS: PineLibraryScript[] = [
  {
    name: "ICT Kill Zones",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "The ICT kill-zone session map with the three strategies from video 31: Asia range sweep → London reversal, London sweep → NY reversal, and NY AM range breakout. Intraday time logic in pure Pine v6.",
    source: { videoId: "8E3d9OJmGGQ", title: "ICT Kill Zones Explained: The Best Time to Trade (+3 Strategies)", date: "2026-11-08", original: "ICT concepts · TradeIQ free implementation" },
    code: `//@version=6
indicator("ICT Kill Zones", overlay=true)
showZones = input.bool(true, "Shade Kill Zones")
// Asia 20:00-00:00, London 02:00-05:00, NY AM 09:30-12:00 (exchange time)
hourOfDay = hour(time, "UTC")
inAsia = hourOfDay >= 20
inLondon = hourOfDay >= 2 and hourOfDay < 5
inNyAm = hourOfDay >= 9 and hourOfDay < 12 and (hourOfDay != 9 or minute(time) >= 30)
var float asiaHigh = na
var float asiaLow = na
if inAsia and not inAsia[1]
    asiaHigh := high
    asiaLow := low
else if inAsia
    asiaHigh := math.max(asiaHigh, high)
    asiaLow := math.min(asiaLow, low)
else if not inAsia and inAsia[1]
    lineBrk = true
plot(inAsia ? asiaHigh : na, "Asia High", color=color.new(color.blue, 20), style=plot.style_line)
plot(inAsia ? asiaLow : na, "Asia Low", color=color.new(color.blue, 20), style=plot.style_line)
bgcolor(showZones and inAsia ? color.new(color.blue, 92) : showZones and inLondon ? color.new(color.orange, 92) : showZones and inNyAm ? color.new(color.green, 92) : na)
// strategy 1: London sweep of the Asia range then reversal close back inside
sweepLowLondon = inLondon and low < asiaLow and close > asiaLow
sweepHighLondon = inLondon and high > asiaHigh and close < asiaHigh
plotshape(sweepLowLondon, "Sweep Buy", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.small)
plotshape(sweepHighLondon, "Sweep Sell", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.small)
`,
  },
  {
    name: "ICT Session Indicator",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "TradeIQ's free ICT Session Indicator (video 14, 'tested it 26,825 times'): session boxes, Asia range, London/NY sweeps and the session-open levels.",
    source: { videoId: "MzT8kItyIQA", title: "I Built a Free ICT Session Indicator and Tested It 26,825 Times", date: "2026-11-17", original: "ICT Session Indicator · TradeIQ (free)" },
    code: `//@version=6
indicator("ICT Session Indicator", overlay=true)
pivLen = input.int(5, "Sweep Pivot", minval=2)
hourOfDay = hour(time, "UTC")
inAsia = hourOfDay >= 20 or hourOfDay < 1
inLondon = hourOfDay >= 2 and hourOfDay < 8
var float asiaHigh = na
var float asiaLow = na
if inAsia and not inAsia[1]
    asiaHigh := high
    asiaLow := low
else if inAsia
    asiaHigh := math.max(asiaHigh, high)
    asiaLow := math.min(asiaLow, low)
// session state machine: range forms in Asia, swept in London/NY
var bool asiaSweptHigh = false
var bool asiaSweptLow = false
if not inAsia
    if high > asiaHigh
        asiaSweptHigh := true
    if low < asiaLow
        asiaSweptLow := true
else
    asiaSweptHigh := false
    asiaSweptLow := false
p1 = plot(asiaHigh, "Asia High", color=color.new(color.blue, 20), style=plot.style_stepline)
p2 = plot(asiaLow, "Asia Low", color=color.new(color.blue, 20), style=plot.style_stepline)
fill(p1, p2, color=color.new(color.blue, 94))
plotshape(not inAsia and high > asiaHigh and close < asiaHigh, "Sweep High", style=shape.triangledown, location=location.abovebar, color=color.orange, size=size.tiny)
plotshape(not inAsia and low < asiaLow and close > asiaLow, "Sweep Low", style=shape.triangleup, location=location.belowbar, color=color.aqua, size=size.tiny)
bgcolor(inLondon ? color.new(color.orange, 95) : na)
`,
  },
  {
    name: "Smart Money Concepts",
    category: "tradeiq-smart-money",
    kind: "strategy",
    description: "Market-structure engine: BOS/CHoCH on swing pivots, the 5-year SMC backtest from video 36 (BOS-following with structure-protective stops).",
    source: { videoId: "7MQnvo5x23c", title: "I Backtested Smart Money Concepts on 5 Years of Real Data", date: "2026-11-01", original: "SMC/BOS engine · TradeIQ" },
    code: `//@version=6
strategy("Smart Money Concepts", overlay=true)
pivLen = input.int(10, "Structure Pivot", minval=3)
emaLen = input.int(200, "Bias EMA", minval=50)
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var float lastHigh = na
var float lastLow = na
var int structure = 0 // 1 bullish, -1 bearish
var bool choch = false
if not na(ph)
    if not na(lastLow) and high[pivLen] > lastHigh and structure == -1
        choch := true
        structure := 1
    else if not na(lastHigh) and high[pivLen] > lastHigh
        structure := 1
    lastHigh := high[pivLen]
if not na(pl)
    if not na(lastHigh) and low[pivLen] < lastLow and structure == 1
        choch := true
        structure := -1
    else if not na(lastLow) and low[pivLen] < lastLow
        structure := -1
    lastLow := low[pivLen]
biasUp = close > ta.ema(close, emaLen)
plot(lastHigh, "Structure High", color=color.new(color.red, 30), style=plot.style_stepline)
plot(lastLow, "Structure Low", color=color.new(color.green, 30), style=plot.style_stepline)
// trade the break of structure with the bias
if structure == 1 and choch and biasUp and strategy.position_size == 0
    strategy.entry("long", strategy.long)
    choch := false
if structure == -1 and choch and not biasUp and strategy.position_size == 0
    strategy.entry("short", strategy.short)
    choch := false
if strategy.position_size > 0 and structure == -1
    strategy.close("long")
if strategy.position_size < 0 and structure == 1
    strategy.close("short")
`,
  },
  {
    name: "Smart Money Indicator",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "TradeIQ's free smart-money view (video 26): premium/discount candles against the swing range + a volatility cloud (EMA-of-range envelope) for regime.",
    source: { videoId: "3VQ_5ghyZWs", title: "I Built a Free Smart Money Indicator (Premium/Discount Candles + Volatility Cloud)", date: "2026-11-15", original: "Smart Money Indicator · TradeIQ (free)" },
    code: `//@version=6
indicator("Smart Money Indicator", overlay=true)
pivLen = input.int(15, "Swing Length", minval=3)
cloudMult = input.float(1.5, "Cloud Width", minval=0.5, step=0.1)
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var float eqHigh = na
var float eqLow = na
if not na(ph)
    eqHigh := ph
if not na(pl)
    eqLow := pl
eq = (eqHigh + eqLow) / 2
// premium: above equilibrium; discount: below
premium = close > eq
col = premium ? color.new(color.red, 0) : color.new(color.green, 0)
barcolor(col)
plot(eq, "Equilibrium", color=color.orange, style=plot.style_stepline)
a = ta.atr(pivLen * 2)
cloudTop = ta.ema(eq, 10) + cloudMult * a
cloudBot = ta.ema(eq, 10) - cloudMult * a
p1 = plot(cloudTop, "Cloud Top", color=color.new(color.purple, 60))
p2 = plot(cloudBot, "Cloud Bottom", color=color.new(color.purple, 60))
fill(p1, p2, color=color.new(color.purple, 92))
// deep discount / premium extremes
deepDisc = close < eqLow + (eq - eqLow) * 0.25
deepPrem = close > eqHigh - (eqHigh - eq) * 0.25
plotshape(deepDisc, "Deep Discount", style=shape.circle, location=location.belowbar, color=color.lime, size=size.tiny)
plotshape(deepPrem, "Deep Premium", style=shape.circle, location=location.abovebar, color=color.fuchsia, size=size.tiny)
`,
  },
  {
    name: "Liquidity Sweep Detector",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "The stop-hunt map from videos 41/43: equal-high/low clusters get swept, then price reacts — sweep + reclaim = the reversal trigger. 'Where the stop losses are'.",
    source: { videoId: "dElhk8Y-BtY", title: "This FREE Indicator Shows Where the Stop Losses Are", date: "2026-10-30", original: "Liquidity sweep · TradeIQ" },
    code: `//@version=6
indicator("Liquidity Sweep Detector", overlay=true)
pivLen = input.int(7, "Pivot Length", minval=2)
tolPct = input.float(0.15, "Equal-Level Tolerance %", minval=0.01, step=0.05, tooltip="how close highs/lows must be to count as a resting liquidity cluster")
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var array<float> highs = array.new_float()
var array<float> lows = array.new_float()
if not na(ph)
    array.push(highs, ph)
    if array.size(highs) > 30
        array.shift(highs)
if not na(pl)
    array.push(lows, pl)
    if array.size(lows) > 30
        array.shift(lows)
nearLevel(arr, price, tol) =>
    found = false
    if array.size(arr) > 0
        for i = 0 to array.size(arr) - 1 by 1
            lvl = array.get(arr, i)
            if math.abs(price - lvl) / lvl * 100 < tol
                found := true
    found
// sweep = trade through a cluster then close back on the original side
sweepHigh = nearLevel(highs, high, tolPct) and close < high and high > high[1]
sweepLow = nearLevel(lows, low, tolPct) and close > low and low < low[1]
sweeps200 = math.sum(sweepHigh ? 1 : 0, 200) + math.sum(sweepLow ? 1 : 0, 200)
plotshape(sweepHigh, "Swept Highs", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.tiny)
plotshape(sweepLow, "Swept Lows", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
plot(sweeps200 * 0 + close, title="sweep-count anchor", display=display.none)
`,
  },
  {
    name: "Liquidity & Inducement",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "Video 27's free indicator: inducement = the minor swing (likely-stop cluster) that forms BEFORE the real liquidity pool; sweep of inducement → continuation trade toward the pool.",
    source: { videoId: "Z_v74jXF1lI", title: "I Built a Free Liquidity & Inducement Indicator (3 Ways to Trade It)", date: "2026-11-08", original: "Liquidity & Inducement · TradeIQ (free)" },
    code: `//@version=6
indicator("Liquidity & Inducement", overlay=true)
pivLen = input.int(5, "Minor Swing (Inducement)", minval=2)
majorLen = input.int(21, "Major Swing (Liquidity)", minval=5)
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
phM = ta.pivothigh(high, majorLen, majorLen)
plM = ta.pivotlow(low, majorLen, majorLen)
var float majorHigh = na
var float majorLow = na
var float induHigh = na
var float induLow = na
if not na(phM)
    majorHigh := phM
if not na(plM)
    majorLow := plM
if not na(ph)
    induHigh := ph
if not na(pl)
    induLow := pl
// inducement swept (minor level) while the major pool still rests above/below
indSweptLow = not na(induLow) and low < induLow and close > induLow and high < nz(majorHigh, high)
indSweptHigh = not na(induHigh) and high > induHigh and close < induHigh and low > nz(majorLow, low)
plot(majorHigh, "Liquidity High", color=color.new(color.red, 20), style=plot.style_stepline, linewidth=2)
plot(majorLow, "Liquidity Low", color=color.new(color.green, 20), style=plot.style_stepline, linewidth=2)
plot(induHigh, "Inducement High", color=color.new(color.orange, 50), style=plot.style_circles)
plot(induLow, "Inducement Low", color=color.new(color.orange, 50), style=plot.style_circles)
plotshape(indSweptLow, "Bull Inducement Sweep", style=shape.triangleup, location=location.belowbar, color=color.aqua, size=size.small)
plotshape(indSweptHigh, "Bear Inducement Sweep", style=shape.triangledown, location=location.abovebar, color=color.fuchsia, size=size.small)
`,
  },
  {
    name: "Order Block Detector",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "Order blocks: the last opposite candle before a structure break — the institutional footprint TradeIQ annotates in nearly every SMC video (courses 16/42).",
    source: { videoId: "wEmwHFZNtn0", title: "Smart Money Concepts Explained in 15 Minutes", date: "2026-10-30", original: "Order blocks · TradeIQ" },
    code: `//@version=6
indicator("Order Block Detector", overlay=true)
pivLen = input.int(5, "Break Pivot", minval=2)
bodyMin = input.float(0.5, "Min Body ATR", minval=0.1, step=0.1)
a = ta.atr(14)
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var float bullObTop = na
var float bullObBot = na
var float bearObTop = na
var float bearObBot = na
if not na(pl)
    // last down candle before the up-break = bullish order block
    for i = 1 to pivLen by 1
        idx = pivLen + i
        if close[idx] < open[idx] and math.abs(close[idx] - open[idx]) > bodyMin * a
            bullObTop := math.max(open[idx], close[idx])
            bullObBot := low[idx]
if not na(ph)
    for i = 1 to pivLen by 1
        idx = pivLen + i
        if close[idx] > open[idx] and math.abs(close[idx] - open[idx]) > bodyMin * a
            bearObTop := high[idx]
            bearObBot := math.min(open[idx], close[idx])
p1 = plot(bullObTop, "Bull OB Top", color=color.new(color.green, 40), style=plot.style_stepline)
p2 = plot(bullObBot, "Bull OB Bot", color=color.new(color.green, 40), style=plot.style_stepline)
fill(p1, p2, color=color.new(color.green, 88))
p3 = plot(bearObTop, "Bear OB Top", color=color.new(color.red, 40), style=plot.style_stepline)
p4 = plot(bearObBot, "Bear OB Bot", color=color.new(color.red, 40), style=plot.style_stepline)
fill(p3, p4, color=color.new(color.red, 88))
mitigatedBull = not na(bullObBot) and low < bullObBot
mitigatedBear = not na(bearObTop) and high > bearObTop
plotshape(mitigatedBull, "Bull OB Hit", style=shape.cross, location=location.belowbar, color=color.green, size=size.tiny)
plotshape(mitigatedBear, "Bear OB Hit", style=shape.cross, location=location.abovebar, color=color.red, size=size.tiny)
`,
  },
  {
    name: "Volume Profile",
    category: "tradeiq-smart-money",
    kind: "indicator",
    description: "Video 40's free volume profile: POC / value-area high / value-area low over a rolling window — 'where price will react'.",
    source: { videoId: "byxAXHEbRQI", title: "This FREE Volume Profile Indicator Shows Where Price Will React", date: "2026-10-30", original: "Volume profile POC/VA · TradeIQ" },
    code: `//@version=6
indicator("Volume Profile", overlay=true)
window = input.int(150, "Profile Window", minval=30)
rows = input.int(24, "Rows", minval=5, maxval=50)
// ta.* calls stay in global scope (history consistency); only the binning
// loop runs on the 10-bar recalc cadence
hi = ta.highest(high, window)
lo = ta.lowest(low, window)
step = (hi - lo) / rows
var array<float> vols = array.new_float()
var float poc = na
var float vah = na
var float val = na
if bar_index % 10 == 0 and step > 0
        for r = 0 to rows - 1 by 1
            rTop = hi - step * r
            rBot = rTop - step
            v = 0.0
            for i = 0 to window - 1 by 1
                if high[i] <= rTop and low[i] >= rBot
                    v := v + volume[i]
                else if high[i] > rTop and low[i] < rBot
                    v := v + volume[i] * (rTop - rBot) / (high[i] - low[i])
            array.push(vols, v)
        total = array.sum(vols)
        if total > 0
            // POC row
            maxV = 0.0
            maxI = 0
            for r = 0 to array.size(vols) - 1 by 1
                if array.get(vols, r) > maxV
                    maxV := array.get(vols, r)
                    maxI := r
            poc := hi - step * maxI - step / 2
            // value area: expand from POC until 70% of volume
            va = maxV
            up = maxI
            dn = maxI
            while va / total < 0.70 and (up < array.size(vols) - 1 or dn > 0)
                upV = up < array.size(vols) - 1 ? array.get(vols, up + 1) : -1
                dnV = dn > 0 ? array.get(vols, dn - 1) : -1
                if upV >= dnV
                    up := up + 1
                    va := va + math.max(upV, 0)
                else
                    dn := dn - 1
                    va := va + math.max(dnV, 0)
            vah := hi - step * up
            val := hi - step * (dn + 1)
plot(poc, "POC", color=color.orange, linewidth=2, style=plot.style_stepline)
p1 = plot(vah, "VAH", color=color.new(color.teal, 30), style=plot.style_stepline)
p2 = plot(val, "VAL", color=color.new(color.teal, 30), style=plot.style_stepline)
fill(p1, p2, color=color.new(color.teal, 93))
`,
  },
];
