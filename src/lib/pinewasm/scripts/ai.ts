/**
 * TradeIQ ports — AI-branded indicators (TradeIQ/Zeirman concepts rebuilt
 * from the videos where the originals are paywalled) + the Claude-built bot.
 */
import type { PineLibraryScript } from "../library";

export const AI_SCRIPTS: PineLibraryScript[] = [
  {
    name: "AI VWAP",
    category: "tradeiq-ai",
    kind: "indicator",
    description: "TradeIQ's AI VWAP concept: VWAP with AI-adaptive deviation bands (band width breathes with volatility regime) + 3 signal modes from video 21 (members-only original, logic rebuilt).",
    source: { videoId: "m-vrw_gwTvM", title: "AI VWAP: How to Use It, the Best Market and Timeframe + 3 Strategies", date: "2026-11-14", original: "AI VWAP · TradeIQ (premium, concept port)" },
    code: `//@version=6
indicator("AI VWAP", overlay=true)
bandMult = input.float(1.5, "Base Band Mult", minval=0.5, step=0.1)
mode = input.string("Band Touch", "Signal Mode", options=["Band Touch", "Cross", "Slope"])
vwapLen = input.int(60, "Anchoring Window", minval=10)
v = ta.vwap(hl2)
// adaptive multiplier: expands in chop (choppiness), contracts in trends
chop = ta.ema(100 * math.log10(math.sum(ta.tr, 14) / (ta.highest(high, 14) - ta.lowest(low, 14))) / math.log10(14), 5)
adaptive = bandMult * (0.7 + chop / 100)
a = ta.atr(14)
upper = v + adaptive * a
lower = v - adaptive * a
slope = v - v[5]
sig = mode == "Band Touch" ? ta.crossunder(close, lower) : mode == "Cross" ? ta.crossover(close, v) : slope > 0 and slope[1] <= 0
plot(v, "AI VWAP", color=color.new(color.purple, 0), linewidth=2)
p1 = plot(upper, "AI Upper", color=color.new(color.purple, 50))
p2 = plot(lower, "AI Lower", color=color.new(color.purple, 50))
fill(p1, p2, color=color.new(color.purple, 92))
plotshape(sig and close > v - adaptive * a, "AI Signal", style=shape.diamond, location=location.belowbar, color=color.fuchsia, size=size.tiny)
barcolor(sig ? color.fuchsia : na)
`,
  },
  {
    name: "Fibonacci AI",
    category: "tradeiq-ai",
    kind: "indicator",
    description: "TradeIQ's Fibonacci AI concept (video 18): auto-anchored fib levels from the swing range, 'AI grading' = historical touch-quality scoring of each level, 3 signal modes.",
    source: { videoId: "uBM2ooowcbY", title: "Fibonacci AI: How It Works, the AI, and the 3 Signal Modes (Backtested)", date: "2026-11-15", original: "Fibonacci AI · TradeIQ (premium, concept port)" },
    code: `//@version=6
indicator("Fibonacci AI", overlay=true)
pivLen = input.int(21, "Anchor Swing", minval=5)
gradeWin = input.int(100, "Grade Window", minval=30)
ph = ta.pivothigh(high, pivLen, pivLen)
pl = ta.pivotlow(low, pivLen, pivLen)
var float swingHigh = na
var float swingLow = na
if not na(ph)
    swingHigh := ph
if not na(pl)
    swingLow := pl
rng = swingHigh - swingLow
f0 = swingLow
f236 = swingLow + rng * 0.236
f382 = swingLow + rng * 0.382
f5 = swingLow + rng * 0.5
f618 = swingLow + rng * 0.618
f786 = swingLow + rng * 0.786
f1 = swingHigh
// AI grade: how often each level produced a reaction (rolling EMA of touches)
touch618 = math.abs(close - f618) < 0.3 * ta.atr(14) ? 1 : 0
touch5 = math.abs(close - f5) < 0.3 * ta.atr(14) ? 1 : 0
grade618 = ta.ema(touch618, gradeWin) * 100
grade5 = ta.ema(touch5, gradeWin) * 100
plot(f0, "0", color=color.new(color.gray, 50), style=plot.style_stepline)
plot(f236, "236", color=color.new(color.gray, 60), style=plot.style_stepline)
plot(f382, "382", color=color.new(color.teal, 40), style=plot.style_stepline)
plot(f5, "50", color=grade5 > grade618 ? color.orange : color.new(color.orange, 50), style=plot.style_stepline)
plot(f618, "618", color=grade618 > grade5 ? color.aqua : color.new(color.aqua, 50), style=plot.style_stepline)
plot(f786, "786", color=color.new(color.gray, 60), style=plot.style_stepline)
plot(f1, "100", color=color.new(color.gray, 50), style=plot.style_stepline)
// golden-pocket signal: bounce between 618 and 5 with the better grade
goldenLong = ta.crossover(close, f618) and close < f5
plotshape(goldenLong, "Golden Pocket", style=shape.triangleup, location=location.belowbar, color=color.aqua, size=size.small)
`,
  },
  {
    name: "Market Memory AI",
    category: "tradeiq-ai",
    kind: "indicator",
    description: "TradeIQ's free Market Memory AI (videos 25/8): pattern recurrence — today's N-bar shape is matched against history; the 'memory' signal fires when similar setups resolved the same way most of the time.",
    source: { videoId: "yrAzMWTTTD0", title: "I Built an AI Trading Indicator. Here's What AI Can See on a Chart", date: "2026-11-15", original: "Market Memory AI · TradeIQ (free)" },
    code: `//@version=6
indicator("Market Memory AI", overlay=false)
shapeLen = input.int(8, "Pattern Length (bars)", minval=3)
memWin = input.int(300, "Memory Window", minval=50)
thresh = input.float(0.9, "Match Threshold", minval=0.5, maxval=0.99, step=0.01)
// current shape: normalized close path
shapeNow = array.new_float()
for i = shapeLen - 1 to 0 by 1
    c = close[i]
    array.push(shapeNow, c)
base = array.get(shapeNow, 0)
if base != 0
    for i = 0 to array.size(shapeNow) - 1 by 1
        array.set(shapeNow, i, (array.get(shapeNow, i) - base) / base * 100)
// scan history for similar shapes and record what happened next
var array<float> outcomes = array.new_float()
var float conf = na
if bar_index > memWin + shapeLen and bar_index % 5 == 0
    matches = 0
    same = 0
    for s = shapeLen to memWin by 1
        hist = array.new_float()
        ok = true
        c0 = close[s + shapeLen - 1]
        if c0 == 0
            ok := false
        if ok
            for j = 0 to shapeLen - 1 by 1
                array.push(hist, (close[s + shapeLen - 1 - j] - c0) / c0 * 100)
            err = 0.0
            for j = 0 to shapeLen - 1 by 1
                err := err + math.abs(array.get(hist, j) - array.get(shapeNow, j))
            err := err / shapeLen
            if err < (1 - thresh) * 10
                matches := matches + 1
                fwd = close[s - 1] / close[s + shapeLen - 1] - 1
                array.push(outcomes, fwd)
                if array.size(outcomes) > 40
                    array.shift(outcomes)
    if matches > 0 and array.size(outcomes) > 5
        up = 0
        for i = 0 to array.size(outcomes) - 1 by 1
            if array.get(outcomes, i) > 0
                up := up + 1
        conf := up * 100 / array.size(outcomes)
plot(conf, "Memory Confidence %", color=color.new(color.purple, 0), linewidth=2)
hline(65, "Bull Threshold", color=color.new(color.green, 40))
hline(35, "Bear Threshold", color=color.new(color.red, 40))
plotshape(conf > 65, "Memory Bull", style=shape.diamond, location=location.bottom, color=color.lime, size=size.tiny)
plotshape(conf < 35, "Memory Bear", style=shape.diamond, location=location.top, color=color.red, size=size.tiny)
`,
  },
  {
    name: "AI Adaptive Money Flow",
    category: "tradeiq-ai",
    kind: "indicator",
    description: "Zeiierman-style AI Adaptive Money Flow (video 4): money-flow pressure with a self-adjusting lookback (length breathes with volatility) and learned divergence detection.",
    source: { videoId: "42DkVRIS-9k", title: "5 AI Indicators That Actually Work on TradingView (Tested)", date: "2026-11-26", original: "AI Adaptive Money Flow · Zeiierman (concept port)" },
    code: `//@version=6
indicator("AI Adaptive Money Flow", overlay=false)
baseLen = input.int(14, "Base Length", minval=5)
adaptMax = input.int(40, "Max Adaptive Length", minval=10)
// volatility-scaled lookback: chop -> longer memory, trend -> shorter
atrPct = ta.atr(14) / close * 100
volRank = ta.percentrank(atrPct, 100)
// engine requires int-literal (or input) ta.* lengths: precompute all four
// mfi at every candidate length, then select by regime
mfiL14 = ta.mfi(hlc3, 14)
mfiL22 = ta.mfi(hlc3, 22)
mfiL30 = ta.mfi(hlc3, 30)
mfiL40 = ta.mfi(hlc3, 40)
mfi = volRank > 75 ? mfiL40 : volRank > 50 ? mfiL30 : volRank > 25 ? mfiL22 : mfiL14
// chaikin money flow (manual) with the same adaptive pick
mfv = ((close - low) - (high - close)) / math.max(high - low, 1e-10) * volume
cmf14 = math.sum(mfv, 14) / math.max(math.sum(volume, 14), 1e-10)
cmf22 = math.sum(mfv, 22) / math.max(math.sum(volume, 22), 1e-10)
cmf30 = math.sum(mfv, 30) / math.max(math.sum(volume, 30), 1e-10)
cmf40 = math.sum(mfv, 40) / math.max(math.sum(volume, 40), 1e-10)
cmf = volRank > 75 ? cmf40 : volRank > 50 ? cmf30 : volRank > 25 ? cmf22 : cmf14
flow = (mfi - 50) / 50 + cmf * 2
flowEma = ta.ema(flow, 3)
col = flowEma > 0 ? color.teal : flowEma < 0 ? color.red : color.gray
plot(flowEma, "Adaptive Flow", color=col, linewidth=2, style=plot.style_area)
plot(0, "Zero", color=color.gray)
// learned divergence: flow fails to make a new high while price does
divBear = close > ta.highest(close, 20)[1] and flowEma < ta.highest(flowEma, 20)[1] and flowEma > 0
plotshape(divBear, "Flow Divergence", style=shape.triangledown, location=location.top, color=color.orange, size=size.tiny)
hline(0.5, "Hot", color=color.new(color.green, 70))
hline(-0.5, "Cold", color=color.new(color.red, 70))
`,
  },
  {
    name: "AI Predictive Flow",
    category: "tradeiq-ai",
    kind: "indicator",
    description: "Zeiierman-style AI Predictive Flow (video 4): a Kalman-ish adaptive filter that projects where the volume-weighted flow is heading one bar ahead — tested 'does it actually learn?'.",
    source: { videoId: "42DkVRIS-9k", title: "5 AI Indicators That Actually Work on TradingView (Tested)", date: "2026-11-26", original: "AI Predictive Flow · Zeiierman (concept port)" },
    code: `//@version=6
indicator("AI Predictive Flow", overlay=true)
q = input.float(0.2, "Process Noise (adapt speed)", minval=0.01, maxval=1.0, step=0.05)
src = ta.vwap(hl2)
// 1-pole Kalman filter with adaptive gain
var float est = na
var float err = na
if na(est)
    est := src
    err := ta.atr(14)
else
    predErr = math.abs(src - est)
    gain = math.min(1, q + predErr / (err * 10 + 1e-10) * q)
    est := est + gain * (src - est)
    err := ta.ema(predErr, 10)
projected = est + (est - est[1]) * 1.5
p1 = plot(src, "VWAP Flow", color=color.new(color.aqua, 40))
p2 = plot(projected, "AI Projection", color=color.fuchsia, linewidth=2, style=plot.style_line)
fill(p1, p2, color=color.new(color.fuchsia, 90))
signalUp = ta.crossover(projected, src) and projected > projected[1]
signalDn = ta.crossunder(projected, src) and projected < projected[1]
plotshape(signalUp, "Predict Up", style=shape.triangleup, location=location.belowbar, color=color.fuchsia, size=size.tiny)
plotshape(signalDn, "Predict Down", style=shape.triangledown, location=location.abovebar, color=color.orange, size=size.tiny)
`,
  },
  {
    name: "Impulse Breakout Bot",
    category: "tradeiq-ai",
    kind: "strategy",
    preferredTf: "15m",
    description: "The bot Claude AI built on the channel (video 7, 15m/1h/4h): impulse candle + EMA regime + volume surge entry, ATR stop — replayed here as a strategy backtest.",
    source: { videoId: "MCdzTYIyOJM", title: "Claude AI Built This Trading Bot (15m, 1h, 4h) - Free Strategy", date: "2026-11-24", original: "Impulse Breakout · Claude AI + TradeIQ" },
    code: `//@version=6
strategy("Impulse Breakout Bot", overlay=true)
emaLen = input.int(50, "Regime EMA", minval=10)
bodyMult = input.float(1.2, "Impulse Body (ATR)", minval=0.5, step=0.1)
volMult = input.float(1.5, "Volume Surge", minval=1.0, step=0.1)
stopAtr = input.float(1.5, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.1)
a = ta.atr(14)
body = math.abs(close - open)
impulse = body > bodyMult * a and close > open
trendUp = close > ta.ema(close, emaLen)
volSurge = volume > volMult * ta.sma(volume, 20)
entry = impulse and trendUp and volSurge
plot(ta.ema(close, emaLen), "Regime EMA", color=color.orange)
barcolor(impulse ? color.new(color.lime, 0) : na, title="Impulse candles")
var float impStop = na
var float impTgt = na
if entry and strategy.position_size == 0
    strategy.entry("impulse", strategy.long)
    impStop := close - stopAtr * a
    impTgt := close + tgtAtr * a
if strategy.position_size > 0
    strategy.exit("imp exit", "impulse", stop=impStop, limit=impTgt)
plotshape(entry, "Bot Entry", style=shape.labelup, location=location.belowbar, color=color.green, text="AI", textcolor=color.white, size=size.small)
`,
  },
];
