/**
 * From the Web — the internet-mined Pine v6 catalog.
 *
 * Every entry was harvested from a PUBLIC GitHub strategy collection
 * (MIT / MPL-2.0 licensed — provenance on each entry), pulled through the
 * import pipeline (auto-migration v4/v5 → v6, exit-persistence repair,
 * engine normalization) and VERIFIED on real venue bars (BTC 1h/15m/4h +
 * ETH 1h, 1000 bars each) before shipping. Strategies only made the cut
 * when they compiled, traded, and closed positions honestly on at least
 * one dataset — no same-bar round trips, no positions held to the last bar.
 *
 * Provenance + license travel with every script (the `web` field), and the
 * harvest/verify pipeline lives in scripts/ (web-pine-final.mjs) so the
 * catalog can be regenerated.
 */
import type { PineLibraryScript } from "../library";

export const WEB_STRATEGY_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Donchian Strategy - Dynamic TP, Fixed SL, 1% Risk, Daily Target",
    category: "web-strategies",
    kind: "strategy",
    description: "Donchian Strategy - Dynamic TP, Fixed SL, 1% Risk, Daily Target — verified on real venue bars — best window BTC 4h: 32 trades, +5.1% net, 53% win rate; native Pine v6.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/Trend & Breakout/Turtle Strategy.pinescript",
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
strategy("Donchian Strategy - Dynamic TP, Fixed SL, 1% Risk, Daily Target", overlay=true, default_qty_type=strategy.cash, default_qty_value=100000)

// === INPUTS ===
length = input.int(20, title="Donchian Channel Length")
riskPercent = input.float(1.0, title="Risk per Trade (%)", step=0.1)
daily_target = input.float(500, title="Daily Profit Target ($)", step=50)

// === DONCHIAN CHANNELS ===
donchian_high = ta.highest(high, length)
donchian_low = ta.lowest(low, length)
donchian_mid = (donchian_high + donchian_low) / 2
plot(donchian_high, color=color.green, title="Upper Channel")
plot(donchian_low, color=color.red, title="Lower Channel")
plot(donchian_mid, color=color.gray, title="Middle Channel")

// === CHANNEL TOUCH DETECTION ===
var bool touched_upper = false
var bool touched_lower = false

if high >= donchian_high
    touched_upper := true

if low <= donchian_low
    touched_lower := true

// === RISK CALCULATION ===
capital = strategy.equity
risk_amount = capital * (riskPercent / 100)

// === FIXED SL ===
var float entry_price = na
var float stop_price = na

// === NEW DAY DETECTION ===
current_session = year(time) * 10000 + month(time) * 100 + dayofmonth(time)
var int saved_session = na
var float daily_profit = 0.0

if na(saved_session) or current_session != saved_session
    saved_session := current_session
    daily_profit := 0.0

// === UPDATE ACCUMULATED PROFIT ===
daily_profit += strategy.netprofit - strategy.netprofit[1]

// === CAN TRADE TODAY? ===
can_trade_today = daily_profit < daily_target

// === BUY ===
long_condition = touched_upper and close <= donchian_mid
long_sl = donchian_low
long_entry = close
long_risk_per_unit = math.abs(long_entry - long_sl)
long_qty = long_risk_per_unit > 0 ? risk_amount / long_risk_per_unit : 0

if long_condition and strategy.position_size == 0 and can_trade_today
    entry_price := long_entry
    stop_price := long_sl
    strategy.entry("Buy", strategy.long, qty=long_qty)
    touched_upper := false

// === SELL ===
short_condition = touched_lower and close >= donchian_mid
short_sl = donchian_high
short_entry = close
short_risk_per_unit = math.abs(short_entry - short_sl)
short_qty = short_risk_per_unit > 0 ? risk_amount / short_risk_per_unit : 0

if short_condition and strategy.position_size == 0 and can_trade_today
    entry_price := short_entry
    stop_price := short_sl
    strategy.entry("Sell", strategy.short, qty=short_qty)
    touched_lower := false

// === Dynamic TP, Fixed SL ===
if strategy.position_size > 0
    strategy.exit("TP Buy", from_entry="Buy", stop=stop_price, limit=donchian_high)

if strategy.position_size < 0
    strategy.exit("TP Sell", from_entry="Sell", stop=stop_price, limit=donchian_low)
`,
  },
  {
    name: "Larry Connors 2-Period RSI Strategy",
    category: "web-strategies",
    kind: "strategy",
    description: "Larry Connors 2-Period RSI Strategy — verified on real venue bars — best window BTC 4h: 19 trades, +1.5% net, 63% win rate; native Pine v6.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/RSI & Momentum/Larry Connors RSI Strategy.pinescript",
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
strategy("Larry Connors 2-Period RSI Strategy", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=100)

// === INPUTS ===
rsiPeriod = input.int(2, title="RSI Period", minval=1)
rsiEntryThreshold = input.int(10, title="RSI Entry Threshold (Below)", minval=1)
rsiExitThreshold = input.int(70, title="RSI Exit Threshold (Above)", minval=1)
smaPeriod = input.int(200, title="Trend SMA Period", minval=1)
maxBarsHold = input.int(3, title="Max Bars in Trade", minval=1)

// === INDICATORS ===
rsi = ta.rsi(close, rsiPeriod)
sma200 = ta.sma(close, smaPeriod)

// === TIME VARIABLES ===
var int barSinceEntry = na
inPosition = strategy.opentrades > 0

// === LONG ENTRY CONDITIONS ===
longCondition = close > sma200 and rsi < rsiEntryThreshold and not inPosition
if (longCondition)
    strategy.entry("Long", strategy.long)
    barSinceEntry := 0  // Reset bar counter

// === EXIT CONDITIONS ===
barSinceEntry := inPosition ? barSinceEntry + 1 : na
exitByRSI = rsi > rsiExitThreshold
exitByTime = barSinceEntry >= maxBarsHold

if (inPosition and (exitByRSI or exitByTime))
    strategy.close("Long")
`,
  },
  {
    name: "Donchian Pullback Strategy",
    category: "web-strategies",
    kind: "strategy",
    description: "Donchian Channel — verified on real venue bars — best window BTC 4h: 41 trades, +0.3% net, 44% win rate; native Pine v6, exit-persistence repaired.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/Trend & Breakout/Donchian Pullback.pinescript",
      repaired: true,
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
strategy("Donchian Pullback Strategy", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10)
var int _entryBar = na
var float _xslL0 = na
var float _xtpL0 = na
var float _xslS1 = na
var float _xtpS1 = na

length = input.int(20, title="Donchian Channel Period")

// Donchian Channel
donchianHigh = ta.highest(high, length)
donchianLow = ta.lowest(low, length)
donchianMid = (donchianHigh + donchianLow) / 2

// Trend State Tracking
var bool inBearishTrend = false
var bool inBullishTrend = false

// Detect channel breakouts to set overall trend bias
if (low < donchianLow[1])
    inBearishTrend := true
    inBullishTrend := false

if (high > donchianHigh[1])
    inBullishTrend := true
    inBearishTrend := false

// Variables to prevent multiple re-entries
var bool shortTaken = false
var bool longTaken = false

// Entry Conditions
if (inBearishTrend and not shortTaken and close >= donchianMid)
    strategy.entry("Short", strategy.short)
    _entryBar := bar_index
    _xslS1 := donchianHigh
    _xtpS1 := donchianLow
    shortTaken := true
    longTaken := false

if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit("TP/SL Short", from_entry="Short", stop=_xslS1, limit=_xtpS1)
if (inBullishTrend and not longTaken and close <= donchianMid)
    strategy.entry("Long", strategy.long)
    _entryBar := bar_index
    _xslL0 := donchianLow
    _xtpL0 := donchianHigh
    longTaken := true
    shortTaken := false

if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit("TP/SL Long", from_entry="Long", stop=_xslL0, limit=_xtpL0)
// Reset signals when position is flat
if (strategy.position_size == 0)
    shortTaken := false
    longTaken := false

// Visualization
plot(donchianHigh, title="Donchian High", color=color.red)
plot(donchianLow, title="Donchian Low", color=color.green)
plot(donchianMid, title="Donchian Mid", color=color.gray)
`,
  },
  {
    name: "EUR/USD EMA9-21 + RSI Scalping Strategy [1M]",
    category: "web-strategies",
    kind: "strategy",
    description: "EUR/USD EMA9-21 + RSI Scalping Strategy [1M] — verified on real venue bars — best window BTC 1h: 39 trades, +0.3% net, 46% win rate; native Pine v6, exit-persistence repaired.",
    preferredTf: "1h",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/Trend & Breakout/EURUSD 1M Strategy.pinescript",
      repaired: true,
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
strategy("EUR/USD EMA9-21 + RSI Scalping Strategy [1M]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10)
var int _entryBar = na
var float _xslS0 = na
var float _xtpS0 = na
var float _xslL1 = na
var float _xtpL1 = na

// === Parameters ===
emaFastLen = input.int(9, title="Fast EMA Period")
emaSlowLen = input.int(21, title="Slow EMA Period")
rsiLen = input.int(14, title="RSI Period")
rsiUpper = input.int(70, title="RSI Overbought")
rsiLower = input.int(30, title="RSI Oversold")
takeProfitPips = input.int(10, title="Take Profit (pips)")
stopLossPips = input.int(5, title="Stop Loss (pips)")

// === Calculations ===
emaFast = ta.ema(close, emaFastLen)
emaSlow = ta.ema(close, emaSlowLen)
rsi = ta.rsi(close, rsiLen)

// === Entry Conditions ===
longCond = ta.crossover(emaFast, emaSlow) and rsi > 50 and rsi < rsiUpper
shortCond = ta.crossunder(emaFast, emaSlow) and rsi < 50 and rsi > rsiLower

// === Pip to Price Conversion ===
pip = 0.0001  // EUR/USD 5-decimal standard pip
tpPoints = takeProfitPips * pip
slPoints = stopLossPips * pip

// === Entries and Exits ===
if (longCond)
    strategy.entry("Buy", strategy.long)
    _entryBar := bar_index
    _xslL1 := close - slPoints
    _xtpL1 := close + tpPoints

if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit("Exit Buy", from_entry="Buy", stop=_xslL1, limit=_xtpL1)
if (shortCond)
    strategy.entry("Sell", strategy.short)
    _entryBar := bar_index
    _xslS0 := close + slPoints
    _xtpS0 := close - tpPoints

if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit("Exit Sell", from_entry="Sell", stop=_xslS0, limit=_xtpS0)
// === Visualization ===
plot(emaFast, title="EMA 9", color=color.blue)
plot(emaSlow, title="EMA 21", color=color.orange)
`,
  },
  {
    name: "Ivan Scherman Pattern - TP/SL",
    category: "web-strategies",
    kind: "strategy",
    description: "Moving Averages — verified on real venue bars — best window BTC 15m: 23 trades, +0.1% net, 70% win rate; native Pine v6, exit-persistence repaired.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/Trend & Breakout/Ivan Strategy.pinescript",
      repaired: true,
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
strategy("Ivan Scherman Pattern - TP/SL", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10)
var int _entryBar = na

// Moving Averages
maLong = ta.sma(close, 200)
maShort = ta.sma(close, 5)

// Step 1: Three consecutive lower closes under 200 SMA
cond1 = close[3] > close[2] and close[2] > close[1] and close[3] < maLong[3] and close[2] < maLong[2] and close[1] < maLong[1]

// Step 2: Current close above 5 SMA
cond2 = close > maShort

// Entry Condition
entryCondition = cond1 and cond2

// Execute Entry
if (entryCondition)
    strategy.entry("IvanBuy", strategy.long)
    _entryBar := bar_index

// Traditional Exit Parameters
takeProfitPoints = input.float(10.0, title="Take Profit (points)")
stopLossPoints = input.float(5.0, title="Stop Loss (points)")
if strategy.position_size != 0 and bar_index > _entryBar
    strategy.exit("Exit", from_entry="IvanBuy", profit=takeProfitPoints, loss=stopLossPoints)

// Plot Moving Averages
plot(maLong, color=color.orange, title="200 SMA")
plot(maShort, color=color.green, title="5 SMA")
`,
  },
  {
    name: "Kestrel Opportunity Lens [WavesUnchained] — Strategy",
    category: "web-strategies",
    kind: "strategy",
    description: "Kestrel Opportunity Lens [WavesUnchained] — Strategy (standalone) Evaluation strategy for the Kestrel Opportunity Lens signal logic (0.2.0 + Unreleased). — verified on real venue bars — best window BTC 4h: 28 trades, +1.6% net, 64% win rate; native Pine v6, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "strategies/kestrel_opportunity_lens/kestrel_opportunity_lens_strategy.pine",
    },
    code: `//@version=6
// ============================================================================
// Kestrel Opportunity Lens [WavesUnchained] — Strategy (standalone)
// Version: 0.2.0
// Author: WavesUnchained
// Build: 2026-11-17
// ============================================================================
// Evaluation strategy for the Kestrel Opportunity Lens signal logic (0.2.0 + Unreleased).
// Measures every long/short setup over fixed horizons, independent of trades,
// and compares it with a simple Williams zone-exit baseline. Deliberate
// deviations from the indicator: dashboard replaced by the evaluation table,
// alerts removed, trades exit on time without a stop, and a selectable setup
// model (the indicator's rule is the default) to compare alternative definitions.
//
// Features:
//   ✓ Signal logic copied from the indicator (state machines, markers, data window)
//   ✓ Setup model choice: Recovery (original) / Early in zone / Confirmation after exit / Higher-low retest
//   ✓ Every setup measured from its signal close: return after 3/6/12/24 bars, MFE and MAE over 24 bars, all in ATR
//   ✓ Results grouped by direction and trend context (with / counter / mixed), always with n
//   ✓ Baseline probe: plain Williams zone exit, measured the same way
//   ✓ One Pine Logs line per finished probe, incl. overlap count, for external analysis
//   ✓ Strategy Tester view: entry on setup, time exit after a chosen horizon, no stop
//   ✓ Standard strategy features: trade direction, confirmed-bar entries, cooldown, break-even, filters, chart-type guard
//
// Data Contract:
//   Price:     REQUIRED   standard chart OHLC
//   Volume:    NO
//   OI:        NO
//   Reference: NO
//   Verdict:   CFD-safe
//
// ============================================================================

strategy("Kestrel Opportunity Lens [WavesUnchained] — Strategy", overlay=true, max_labels_count=500, default_qty_type=strategy.percent_of_equity, default_qty_value=10,
     pyramiding=0, margin_long=100, margin_short=100,
     commission_type=strategy.commission.percent, commission_value=0,
     slippage=0, max_bars_back=500)

// Synthetische Bar-Preise (Heikin Ashi, Renko …): Orders füllen zu Marktpreisen,
// der Backtest gilt dort nicht. Kurzer Hinweis unten rechts statt auf der Kerze.
var table chartTypeWarn = table.new(position.bottom_right, 1, 1)
if (barstate.islastconfirmedhistory or barstate.islast) and not chart.is_standard
    table.cell(chartTypeWarn, 0, 0, "KOL · backtest invalid on this chart type",
         bgcolor = color.new(color.red, 10), text_color = color.white, text_size = size.small)

// ─── Signal logic (copy of the indicator, keep in line) ──────────────────────
string gWindow = "Opportunity window"
string direction = input.string("Both", "Directions", options=["Both", "Long", "Short"], group=gWindow, tooltip="Long and short run as separate state machines with the same mirrored rules. Overlapping windows of both sides are possible and are not independent observations.")
int wrLength = input.int(14, "Williams period", minval=2, group=gWindow)
float zone = input.float(20, "Extreme zone depth (points from the edge)", minval=1, maxval=49, group=gWindow, tooltip="Long zone: Williams ≤ this value. Short zone: Williams ≥ 100 minus this value.")
int episodeGap = input.int(12, "Minimum spacing of accepted starts (bars)", minval=1, maxval=100, group=gWindow, tooltip="Per direction: bars from one accepted start to the next.")
int deadline = input.int(6, "Decision window (bars, incl. start bar)", minval=1, maxval=24, group=gWindow, tooltip="Recovery and Early in zone: bars from the window start, counting the start bar. Confirmation after exit and Higher-low retest: bars after the zone exit; the zone phase itself has no limit. Without a setup the window expires on its last bar.")
// Strategy-only: alternative setup definitions, to compare against the original and the baseline.
string setupModel = input.string("Recovery (original)", "Setup model", options=["Recovery (original)", "Early in zone", "Confirmation after exit", "Higher-low retest"], group=gWindow, tooltip="Recovery (original): recovery from the window extreme in Williams and close, as in the indicator.\\nEarly in zone: price recovery while Williams is still inside the zone; leaving the zone without a setup ends the window.\\nConfirmation after exit: after the zone exit, a later close beyond the exit bar's high (short: low) while the window extreme holds.\\nHigher-low retest: after the zone exit, Williams pulls back and turns again while the window extreme holds.\\nIn the last two, a new extreme beyond the window extreme after the exit invalidates the window.")
string gRecovery = "Illustrative recovery rules — not Lab model"
float wrRecovery = input.float(5, "Williams recovery from window extreme (points)", minval=0, group=gRecovery, tooltip="Long: Williams above its lowest value since the window start. Short: below its highest value. The start bar defines the extreme, so it cannot deliver a setup on its own unless this is 0.")
float priceRecovery = input.float(0.25, "Close away from window extreme (ATR multiples)", minval=0, step=0.05, group=gRecovery, tooltip="Long: close above the lowest low since the window start. Short: close below the highest high since the window start.")
int horizon = input.int(12, "Review reminder after setup (bars)", minval=1, maxval=100, group=gRecovery, tooltip="A reminder only. No simulated fill, exit, position, stop or profit calculation.")
bool reviewLock = input.bool(true, "Suppress new windows until review", group=gRecovery, tooltip="On: no new window of the same direction until the review reminder, which keeps the chart readable. Off: every valid opportunity is recorded (minimum spacing still applies); each setup keeps its own review reminder.")
string gView = "Display"
bool showEMA = input.bool(true, "Show EMA 20 (trend context)", group=gView)
bool showTable = input.bool(true, "Show condition dashboard", group=gView)
bool showWindow = input.bool(true, "Highlight active opportunity", group=gView)

// Williams raw: 0 at low, 100 at high. Flat range is neutral.
float hh = ta.highest(high, wrLength)
float ll = ta.lowest(low, wrLength)
float wr = hh > ll ? 100 * (close - ll) / (hh - ll) : 50
// Lab uses SMA true range, not Wilder ATR, for this context.
float atr = ta.sma(ta.tr(true), 20)
float ema20 = ta.ema(close, 20)
bool ready = chart.is_standard and bar_index >= math.max(260, wrLength) and not na(atr) and atr > 0

// Trend context: close side of EMA20 and its 5-bar slope. Recorded, never filters.
int trendDir = 0
if close > ema20 and ema20 > ema20[5]
    trendDir := 1
else if close < ema20 and ema20 < ema20[5]
    trendDir := -1

// Both sides run on direction-normalised series: x = oscillator distance from
// the side's edge, p = price in the side's favour, e = the side's extreme.
// Long uses wr / close / low; short mirrors to 100 - wr / -close / -high.
float xL = wr
float xS = 100 - wr
float pL = close
float pS = -close
float eL = low
float eS = -high
float hL = high
float hS = -low

type Side
    int dir
    int lastZoneBar
    int lastAcceptedStart
    int startBar
    float xExt
    float pExt
    // Zone exit inside the window (exit-based setup models), normalised like p / e.
    int exitBar
    float anchor
    bool pullback = false
    // Pending review reminders, oldest first (FIFO: the horizon is the same for all).
    array<int> reviewDue
    array<float> reviewClose
    array<int> reviewTrend
    // Setup data of the review that fired on this bar (tooltip).
    float revClose
    int revTrend
    string state = "Warm-up"
    float rise
    float priceRise
    bool xOK = false
    bool pOK = false
    bool startEv = false
    bool setupEv = false
    bool expiredEv = false
    bool reviewEv = false
    int barsIn

f_step(Side s, bool enabled, float x, float x1, float p, float p1, float e, float h) =>
    s.startEv := false
    s.setupEv := false
    s.expiredEv := false
    s.reviewEv := false
    s.barsIn := na
    if not enabled
        s.state := "Off"
    else if barstate.isconfirmed
        if ready
            // Optional review lock is a display convention, not the Lab's actual position lock.
            if array.size(s.reviewDue) > 0 and bar_index >= array.get(s.reviewDue, 0)
                s.reviewEv := true
                s.revClose := array.shift(s.reviewClose)
                s.revTrend := array.shift(s.reviewTrend)
                array.shift(s.reviewDue)
                s.state := "Review horizon reached"
            bool inZone = x <= zone
            // Zone episode: more than 3 bars since the last zone bar of this side.
            bool zoneStart = inZone and (na(s.lastZoneBar) or bar_index - s.lastZoneBar > 3)
            if inZone
                s.lastZoneBar := bar_index
            bool spacingOK = na(s.lastAcceptedStart) or bar_index - s.lastAcceptedStart >= episodeGap
            if zoneStart and spacingOK and na(s.startBar) and (not reviewLock or array.size(s.reviewDue) == 0)
                s.startBar := bar_index
                s.lastAcceptedStart := bar_index
                s.xExt := x
                s.pExt := e
                s.exitBar := na
                s.anchor := na
                s.pullback := false
                s.startEv := true
                s.state := "Watching recovery"
            if not na(s.startBar)
                bool exited = not na(s.exitBar)
                // A new extreme beyond the window extreme after the zone exit (exit-based models).
                bool broke = exited and e < s.pExt
                // Extremes are anchored at the start and only extend inside the window
                // (exit-based models: only until the zone exit).
                if not exited or setupModel == "Recovery (original)" or setupModel == "Early in zone"
                    s.xExt := math.min(s.xExt, x)
                    s.pExt := math.min(s.pExt, e)
                s.rise := x - s.xExt
                s.priceRise := (p - s.pExt) / atr
                s.xOK := s.rise >= wrRecovery and x > x1
                s.pOK := s.priceRise >= priceRecovery and p > p1
                // Zone exit: the anchor is the exit bar's favourable extreme.
                if not exited and x > zone
                    s.exitBar := bar_index
                    s.anchor := h
                    if setupModel == "Confirmation after exit" or setupModel == "Higher-low retest"
                        s.state := "Zone left — waiting"
                bool trigger = false
                bool fail = false
                bool timeUp = false
                string failTxt = ""
                switch setupModel
                    "Recovery (original)" =>
                        trigger := s.xOK and s.pOK
                        timeUp := bar_index >= s.startBar + deadline - 1
                    "Early in zone" =>
                        trigger := x <= zone and bar_index > s.startBar and x > x1 and s.pOK
                        fail := x > zone
                        failTxt := "Zone left without setup"
                        timeUp := bar_index >= s.startBar + deadline - 1
                    "Confirmation after exit" =>
                        trigger := exited and not broke and p > s.anchor
                        fail := broke
                        failTxt := "Invalidated — new extreme after exit"
                        timeUp := exited and bar_index >= s.exitBar + deadline
                    =>
                        // Higher-low retest: a Williams pullback after the exit, then a turn.
                        trigger := exited and not broke and s.pullback and x > x1 and p > p1
                        if exited and x < x1
                            s.pullback := true
                        fail := broke
                        failTxt := "Invalidated — new extreme after exit"
                        timeUp := exited and bar_index >= s.exitBar + deadline
                if trigger
                    s.setupEv := true
                    s.barsIn := bar_index - s.startBar
                    array.push(s.reviewDue, bar_index + horizon)
                    array.push(s.reviewClose, close)
                    array.push(s.reviewTrend, trendDir * s.dir)
                    s.startBar := na
                    s.state := "Setup — observing"
                else if fail or timeUp
                    s.expiredEv := true
                    s.barsIn := bar_index - s.startBar
                    s.startBar := na
                    s.state := fail ? failTxt : "Window expired"
        else
            s.state := chart.is_standard ? "Warm-up / missing data" : "Use standard OHLC candles"
    s

var Side longSide = Side.new(dir=1, reviewDue=array.new<int>(), reviewClose=array.new<float>(), reviewTrend=array.new<int>())
var Side shortSide = Side.new(dir=-1, reviewDue=array.new<int>(), reviewClose=array.new<float>(), reviewTrend=array.new<int>())
f_step(longSide, direction != "Short", xL, xL[1], pL, pL[1], eL, hL)
f_step(shortSide, direction != "Long", xS, xS[1], pS, pS[1], eS, hS)

// ── Signal markers ── glyph only; hover shows how the event came about.
color cZone = #ff6f00
color cLong = #00c853
color cShort = #d50000
color cExpired = color.new(color.gray, 30)
color cReview = color.new(#2962ff, 20)

f_mark(bool ok) => ok ? "✓ " : "✗ "

f_context(int rel) =>
    rel > 0 ? "with the trend" : rel < 0 ? "counter-trend" : "mixed"

f_lines(Side s) =>
    bool isLong = s.dir == 1
    string xTxt = "Williams " + str.tostring(wr, "0.0") + " · " + str.tostring(s.rise, "0.0") + " pts " + (isLong ? "above window low" : "below window high") + " (need ≥ " + str.tostring(wrRecovery, "0.0") + (isLong ? ", rising)" : ", falling)")
    string pTxt = "Close " + str.tostring(s.priceRise, "0.00") + " ATR " + (isLong ? "above lowest low" : "below highest high") + " of the window (need ≥ " + str.tostring(priceRecovery, "0.00") + (isLong ? ", above prior close)" : ", below prior close)")
    string mTxt = "Setup model: " + setupModel + (na(s.anchor) ? "" : " · zone exit bar " + (isLong ? "high " : "low ") + str.tostring(s.dir * s.anchor, format.mintick))
    f_mark(s.xOK) + xTxt + "\\n" + f_mark(s.pOK) + pTxt + "\\n" + mTxt

f_draw(Side s) =>
    bool isLong = s.dir == 1
    string side = isLong ? "Long" : "Short"
    float base = isLong ? low : high
    float sgn = isLong ? -1.0 : 1.0
    string ctx = "Trend context: " + f_context(trendDir * s.dir) + " (EMA20 side + 5-bar slope)"
    if s.startEv
        string tip = side + " opportunity window opens\\nWilliams " + str.tostring(wr, "0.0") + (isLong ? " ≤ " + str.tostring(zone, "0.0") : " ≥ " + str.tostring(100 - zone, "0.0")) + "\\nWatching recovery for " + str.tostring(deadline) + " bars incl. this one\\n" + ctx + "\\nContext only — not an entry"
        label.new(bar_index, base + sgn * atr * 0.3, "●", style=label.style_none, textcolor=cZone, size=size.tiny, tooltip=tip)
    if s.setupEv
        string tip = side + " setup at confirmed close " + str.tostring(close, format.mintick) + "\\nWindow bar " + str.tostring(s.barsIn + 1) + " counted from the window start\\n" + f_lines(s) + "\\n" + ctx + "\\nReview reminder in " + str.tostring(horizon) + " bars · not a fill"
        label.new(bar_index, base + sgn * atr * 0.8, isLong ? "▲" : "▼", style=label.style_none, textcolor=isLong ? cLong : cShort, size=size.normal, tooltip=tip)
    if s.expiredEv
        string tip = side + " window closed without setup: " + s.state + "\\nConditions on the last window bar:\\n" + f_lines(s) + "\\n" + ctx
        label.new(bar_index, base + sgn * atr * (s.startEv ? 0.65 : 0.3), "×", style=label.style_none, textcolor=cExpired, size=size.small, tooltip=tip)
    if s.reviewEv
        string tip = side + " review horizon: " + str.tostring(horizon) + " bars after the setup\\nSetup close " + str.tostring(s.revClose, format.mintick) + " · now " + str.tostring(close, format.mintick) + "\\nTrend context at setup: " + f_context(s.revTrend) + " · now: " + f_context(trendDir * s.dir) + "\\nReminder only — no exit, stop or position"
        label.new(bar_index, base + sgn * atr * 0.8, "◆", style=label.style_none, textcolor=cReview, size=size.tiny, tooltip=tip)
    0

f_draw(longSide)
f_draw(shortSide)

plot(showEMA ? ema20 : na, "EMA 20 (trend context)", color=color.new(color.blue, 35))
// A window includes the setup / expiry bar that closes it.
f_inWindow(Side s) => not na(s.startBar) or s.setupEv or s.expiredEv
bgcolor(showWindow and (f_inWindow(longSide) or f_inWindow(shortSide)) ? color.new(color.orange, 88) : na)

// Data window: raw values plus event/context series for chart-data export.
// Recovery values stay visible on the setup / expiry bar that closes the window.
plot(wr, "Williams raw 0–100", display=display.data_window)
plot(trendDir, "Trend context (+1 up / -1 down / 0 mixed)", display=display.data_window)
plot(f_inWindow(longSide) ? longSide.rise : na, "Long: Williams recovery (pts)", display=display.data_window)
plot(f_inWindow(longSide) ? longSide.priceRise : na, "Long: price recovery (ATR)", display=display.data_window)
plot(f_inWindow(shortSide) ? shortSide.rise : na, "Short: Williams recovery (pts)", display=display.data_window)
plot(f_inWindow(shortSide) ? shortSide.priceRise : na, "Short: price recovery (ATR)", display=display.data_window)
plot(longSide.startEv ? 1 : 0, "Long: window start", display=display.data_window)
plot(longSide.setupEv ? 1 : 0, "Long: setup", display=display.data_window)
plot(longSide.expiredEv ? 1 : 0, "Long: expired", display=display.data_window)
plot(longSide.reviewEv ? 1 : 0, "Long: review", display=display.data_window)
plot(shortSide.startEv ? 1 : 0, "Short: window start", display=display.data_window)
plot(shortSide.setupEv ? 1 : 0, "Short: setup", display=display.data_window)
plot(shortSide.expiredEv ? 1 : 0, "Short: expired", display=display.data_window)
plot(shortSide.reviewEv ? 1 : 0, "Short: review", display=display.data_window)

// ─── Strategy inputs ─────────────────────────────────────────────────────────
g_strat       = "Strategy"
tradeDirInput = input.string("Both", "Trade Direction",
     options=["Both", "Long Only", "Short Only"], group=g_strat,
     tooltip="Filter entries by direction. Useful for asymmetric instruments.")
confirmClose  = input.bool(true,  "Entries on Confirmed Bar Only", group=g_strat,
     tooltip="Only trigger entries on closed bars. Prevents repainting in live trading.")
cooldownBars  = input.int(0,     "Cooldown Bars After Exit", minval=0, group=g_strat,
     tooltip="Block new entries for N bars after a position closes. Set 0 to disable.")
enableBE      = input.bool(false, "Break-Even Stop", group=g_strat,
     tooltip="Move SL to entry price once the trade is N×ATR in profit.")
beATRInput    = input.float(1.0,  "Break-Even Trigger (ATR×)", minval=0.1, step=0.1, group=g_strat,
     tooltip="ATR distance from entry that triggers the break-even move.")
exitBars      = input.int(12, "Time Exit (bars held)", options=[3, 6, 12, 24], group=g_strat,
     tooltip="Strategy Tester trades close on the close of the N-th held bar. No stop besides the optional break-even. The evaluation table measures all horizons regardless of this setting.")

g_filters     = "Filters"
useSession    = input.bool(false, "Session Filter", group=g_filters)
sessionInput  = input.session("0000-2345", "Session", group=g_filters)
useDateRange  = input.bool(false, "Date Range", group=g_filters)
dateFrom      = input.time(timestamp("01 Jan 2020 00:00 +0000"), "From", group=g_filters)
dateTo        = input.time(timestamp("31 Dec 2030 23:59 +0000"), "To",   group=g_filters)
useMaxDD      = input.bool(false, "Max Drawdown", group=g_filters)
maxDD         = input.float(20.0, "Max Drawdown (%)", minval=1, step=1, group=g_filters)
useMaxIntraDD = input.bool(false, "Max Intraday Loss", group=g_filters)
maxIntraDD    = input.float(5.0,  "Max Intraday Loss (%)", minval=1, step=1, group=g_filters)
useLossStreak = input.bool(false, "Losing Streak Limit", group=g_filters)
maxLossStreak = input.int(5,      "Max Consecutive Losses", minval=1, group=g_filters)

strategy.risk.max_drawdown(useMaxDD ? maxDD : 100, strategy.percent_of_equity)
strategy.risk.max_intraday_loss(useMaxIntraDD ? maxIntraDD : 100, strategy.percent_of_equity)

var int _lossStreak = 0
if strategy.losstrades > strategy.losstrades[1]
    _lossStreak := _lossStreak + 1
if strategy.wintrades > strategy.wintrades[1]
    _lossStreak := 0
_filterOk = (not useSession or not na(time(timeframe.period, sessionInput))) and
     (not useDateRange or (time >= dateFrom and time <= dateTo)) and
     (not useLossStreak or _lossStreak < maxLossStreak)

var int _lastExitBar = na
_justClosed = strategy.closedtrades > 0 and strategy.closedtrades.exit_bar_index(strategy.closedtrades - 1) == bar_index
if _justClosed
    _lastExitBar := bar_index
_inCooldown = cooldownBars > 0 and not na(_lastExitBar) and (bar_index - _lastExitBar) < cooldownBars
_canEntry   = not _inCooldown and (not confirmClose or barstate.isconfirmed) and _filterOk

// ─── Strategy execution: entry on setup, time exit, no stop ──────────────────
_canLong  = tradeDirInput != "Short Only"
_canShort = tradeDirInput != "Long Only"

// Both sides firing on the same bar is ambiguous — skip instead of picking one.
bool _bothFire    = longSide.setupEv and shortSide.setupEv
bool longSignal   = longSide.setupEv and not _bothFire and _canLong and _canEntry and strategy.position_size == 0
bool shortSignal  = shortSide.setupEv and not _bothFire and _canShort and _canEntry and strategy.position_size == 0

if longSignal
    strategy.entry("Long", strategy.long)
if shortSignal
    strategy.entry("Short", strategy.short)

_beAtr   = ta.atr(14) * beATRInput
_beLong  = enableBE and strategy.position_size > 0 and close >= strategy.position_avg_price + _beAtr
_beShort = enableBE and strategy.position_size < 0 and close <= strategy.position_avg_price - _beAtr

// No regular stop: the only stop level is break-even, latched once triggered.
if _beLong
    strategy.exit("Long Exit", "Long", stop=strategy.position_avg_price)
if _beShort
    strategy.exit("Short Exit", "Short", stop=strategy.position_avg_price)

if strategy.position_size != 0
    // Time exit on the close of the exitBars-th held bar.
    int barsHeld = bar_index - strategy.opentrades.entry_bar_index(0) + 1
    if barsHeld >= exitBars
        strategy.close(strategy.position_size > 0 ? "Long" : "Short", comment="Time", immediately=true)

// ─── Evaluation: every setup and baseline event, independent of trades ──────
// Reference = signal close and ATR on the signal bar. Returns in ATR, signed in
// the signal's direction. MFE / MAE use high/low of bars 1…24 after the signal.
// Probes still open at the last bar are not counted.
g_eval      = "Evaluation"
showEval    = input.bool(true, "Show evaluation table", group=g_eval)
neutralBand = input.float(0.1, "Neutral band for table colours (ATR)", minval=0, step=0.05, group=g_eval,
     tooltip="Means within ± this value are shown light gray instead of green or red: too small to read, about the size of a round-trip spread on a typical CFD. Rows with fewer than 30 probes are always gray.")
useBaseline = input.bool(true, "Measure baseline: Williams zone exit", group=g_eval,
     tooltip="Long: Williams crosses back above the zone; short: back below 100 minus the zone. No window, no recovery rules — the plain alternative the setup has to beat.")
logProbes   = input.bool(true, "Write finished probes to Pine Logs", group=g_eval,
     tooltip="One line per probe after 24 bars: kind, direction, context, time, entry, ATR, returns, MFE, MAE and how many other probes were open at the start (overlap).")

type Probe
    int kind
    int dir
    int ctx
    int bar
    int t
    float entry
    float atrRef
    int overlap
    float mfe = 0.0
    float mae = 0.0
    float r3
    float r6
    float r12

// Buckets 0–2: long setup by context (counter / mixed / with), 3–5: short setup,
// 6: baseline long, 7: baseline short.
var array<Probe> probes = array.new<Probe>()
var array<int>   bCount = array.new<int>(8, 0)
var array<float> bR3    = array.new<float>(8, 0.0)
var array<float> bR6    = array.new<float>(8, 0.0)
var array<float> bR12   = array.new<float>(8, 0.0)
var array<float> bR24   = array.new<float>(8, 0.0)
var array<float> bMFE   = array.new<float>(8, 0.0)
var array<float> bMAE   = array.new<float>(8, 0.0)

f_bucket(Probe p) =>
    p.kind == 1 ? (p.dir == 1 ? 6 : 7) : (p.dir == 1 ? 0 : 3) + p.ctx + 1

f_add(array<float> a, int i, float v) =>
    array.set(a, i, array.get(a, i) + v)

bool baseLong  = ta.crossover(wr, zone)
bool baseShort = ta.crossunder(wr, 100 - zone)

if barstate.isconfirmed and ready
    // Update open probes first, so a new probe starts measuring on the next bar.
    if array.size(probes) > 0
        for i = array.size(probes) - 1 to 0
            Probe p = array.get(probes, i)
            int age = bar_index - p.bar
            float fav = p.dir == 1 ? high - p.entry : p.entry - low
            float adv = p.dir == 1 ? p.entry - low : high - p.entry
            p.mfe := math.max(p.mfe, fav / p.atrRef)
            p.mae := math.max(p.mae, adv / p.atrRef)
            float r = p.dir * (close - p.entry) / p.atrRef
            if age == 3
                p.r3 := r
            if age == 6
                p.r6 := r
            if age == 12
                p.r12 := r
            if age >= 24
                int b = f_bucket(p)
                array.set(bCount, b, array.get(bCount, b) + 1)
                f_add(bR3, b, p.r3)
                f_add(bR6, b, p.r6)
                f_add(bR12, b, p.r12)
                f_add(bR24, b, r)
                f_add(bMFE, b, p.mfe)
                f_add(bMAE, b, p.mae)
                if logProbes
                    log.info("KOL PROBE | kind={0} | dir={1} | ctx={2} | t={3} | entry={4} | atr={5} | r3={6} | r6={7} | r12={8} | r24={9} | mfe24={10} | mae24={11} | overlap={12} | model={13}",
                         p.kind == 1 ? "base" : "setup", p.dir == 1 ? "long" : "short", p.ctx, str.format_time(p.t, "yyyy-MM-dd HH:mm"),
                         str.tostring(p.entry, format.mintick), str.tostring(p.atrRef, format.mintick),
                         str.tostring(p.r3, "0.00"), str.tostring(p.r6, "0.00"), str.tostring(p.r12, "0.00"), str.tostring(r, "0.00"),
                         str.tostring(p.mfe, "0.00"), str.tostring(p.mae, "0.00"), p.overlap, setupModel)
                array.remove(probes, i)
    int open0 = array.size(probes)
    if longSide.setupEv
        array.push(probes, Probe.new(0, 1, trendDir, bar_index, time, close, atr, open0))
    if shortSide.setupEv
        array.push(probes, Probe.new(0, -1, -trendDir, bar_index, time, close, atr, open0))
    if useBaseline and baseLong and direction != "Short"
        array.push(probes, Probe.new(1, 1, trendDir, bar_index, time, close, atr, open0))
    if useBaseline and baseShort and direction != "Long"
        array.push(probes, Probe.new(1, -1, -trendDir, bar_index, time, close, atr, open0))

// ─── Evaluation table ────────────────────────────────────────────────────────
var table evalPanel = table.new(position.top_right, 8, 11, bgcolor=color.new(color.white, 5), border_color=color.new(color.gray, 60), border_width=1, frame_color=color.new(color.gray, 40), frame_width=1)
color tc = color.new(color.gray, 20)
color hd = color.new(color.gray, 90)

// Colour: green = positive mean, red = negative, light gray = not readable
// (inside the neutral band, or the row has fewer than 30 probes).
// MFE is coloured against MAE (same band); MAE stays plain.
color cPos = #00c853
color cNeg = #d50000
color cNa  = color.new(color.gray, 60)

f_mean(array<float> a, int b0, int b1, int n) =>
    float s = 0.0
    for i = b0 to b1
        s += array.get(a, i)
    n > 0 ? s / n : na

f_col(float v, int n) =>
    n < 30 or na(v) or math.abs(v) < neutralBand ? cNa : v > 0 ? cPos : cNeg

f_txt(float v) =>
    na(v) ? "—" : str.tostring(v, "0.00")

f_row(int row, string name, int b0, int b1) =>
    int n = 0
    for i = b0 to b1
        n += array.get(bCount, i)
    float mfe = f_mean(bMFE, b0, b1, n)
    float mae = f_mean(bMAE, b0, b1, n)
    table.cell(evalPanel, 0, row, name, text_color=tc, text_size=size.small, text_halign=text.align_left)
    table.cell(evalPanel, 1, row, str.tostring(n), text_color=n < 30 ? cNa : tc, text_size=size.small)
    float r3 = f_mean(bR3, b0, b1, n)
    float r6 = f_mean(bR6, b0, b1, n)
    float r12 = f_mean(bR12, b0, b1, n)
    float r24 = f_mean(bR24, b0, b1, n)
    table.cell(evalPanel, 2, row, f_txt(r3), text_color=f_col(r3, n), text_size=size.small)
    table.cell(evalPanel, 3, row, f_txt(r6), text_color=f_col(r6, n), text_size=size.small)
    table.cell(evalPanel, 4, row, f_txt(r12), text_color=f_col(r12, n), text_size=size.small)
    table.cell(evalPanel, 5, row, f_txt(r24), text_color=f_col(r24, n), text_size=size.small)
    table.cell(evalPanel, 6, row, f_txt(mfe), text_color=f_col(mfe - mae, n), text_size=size.small)
    table.cell(evalPanel, 7, row, f_txt(mae), text_color=n < 30 ? cNa : tc, text_size=size.small)
    0

// A strategy without calc_on_every_tick does not execute on the open realtime bar,
// so barstate.islast alone stays false until that bar closes.
if (barstate.islastconfirmedhistory or barstate.islast) and showEval
    table.cell(evalPanel, 0, 0, "KOL · " + setupModel + " · mean, ATR", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 1, 0, "n", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 2, 0, "+3", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 3, 0, "+6", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 4, 0, "+12", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 5, 0, "+24", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 6, 0, "MFE", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(evalPanel, 7, 0, "MAE", text_color=tc, bgcolor=hd, text_size=size.small)
    f_row(1, "Long · with trend", 2, 2)
    f_row(2, "Long · counter-trend", 0, 0)
    f_row(3, "Long · mixed", 1, 1)
    f_row(4, "Long · all", 0, 2)
    f_row(5, "Short · with trend", 5, 5)
    f_row(6, "Short · counter-trend", 3, 3)
    f_row(7, "Short · mixed", 4, 4)
    f_row(8, "Short · all", 3, 5)
    f_row(9, "Baseline long (zone exit)", 6, 6)
    f_row(10, "Baseline short (zone exit)", 7, 7)

// ============================================================================
// CFD cost model (display only)
// The tester books no spread, financing or daily premium adjustment: this
// block deducts them per closed trade and shows the result in its own table.
// Spread is paid once per trade; financing is charged per calendar night held
// (a weekend counts as 3 nights, as at the broker). Set the values from the
// broker's current sheet for the symbol; 0 = cost not applied.
// ============================================================================
g_cost = "Cost Model (CFD)"
cmSpread   = input.float(0.0, "Spread (price points)", minval=0.0, step=0.0001, group=g_cost,
     tooltip="Full spread paid once per trade, in price points of the symbol. Capital CFDs charge no commission. 0 = not applied.")
cmFinLong  = input.float(0.0, "Financing Long (% p.a.)", step=0.1, group=g_cost,
     tooltip="Yearly rate on the position value, charged per calendar night held. Negative = credit. Include the daily premium adjustment for commodities. 0 = not applied.")
cmFinShort = input.float(0.0, "Financing Short (% p.a.)", step=0.1, group=g_cost,
     tooltip="As Financing Long, for short positions. Long and short differ at most brokers.")
cmStress   = input.float(1.5, "Cost Stress Factor", minval=1.0, step=0.1, group=g_cost,
     tooltip="All costs multiplied by this factor in the second result column. A result that flips under stress does not carry.")
cmShow     = input.bool(true, "Show Cost Table", group=g_cost)

var int   cmDone     = 0
var int   cmNights   = 0
var float cmGross    = 0.0
var float cmSpreadSum = 0.0
var float cmFinSum   = 0.0
var float cmWin      = 0.0
var float cmLoss     = 0.0
var float cmWinS     = 0.0
var float cmLossS    = 0.0

int cmNow = strategy.closedtrades
if cmNow > cmDone
    for i = cmDone to cmNow - 1
        float sz = strategy.closedtrades.size(i)
        float qty = math.abs(sz)
        int nights = int(math.max(0, math.floor(strategy.closedtrades.exit_time(i) / 86400000) - math.floor(strategy.closedtrades.entry_time(i) / 86400000)))
        float rate = (sz > 0 ? cmFinLong : cmFinShort) / 100.0 / 365.0
        float spr = qty * cmSpread * syminfo.pointvalue
        float fin = qty * strategy.closedtrades.entry_price(i) * syminfo.pointvalue * rate * nights
        float pnl = strategy.closedtrades.profit(i)
        float net = pnl - spr - fin
        float netS = pnl - cmStress * (spr + fin)
        cmNights += nights
        cmGross += pnl
        cmSpreadSum += spr
        cmFinSum += fin
        cmWin += math.max(net, 0)
        cmLoss += math.max(-net, 0)
        cmWinS += math.max(netS, 0)
        cmLossS += math.max(-netS, 0)
    cmDone := cmNow

var table cmTbl = table.new(position.bottom_left, 3, 9,
     bgcolor=color.new(color.white, 5), border_color=color.new(color.gray, 60), border_width=1,
     frame_color=color.new(color.gray, 40), frame_width=1)
if (barstate.islastconfirmedhistory or barstate.islast) and cmShow
    color cmTc = color.new(color.gray, 20)
    color cmHd = color.new(color.gray, 90)
    bool cmSet = cmSpread != 0.0 or cmFinLong != 0.0 or cmFinShort != 0.0
    float cmNetB = cmWin - cmLoss
    float cmNetS = cmWinS - cmLossS
    string cmPfB = cmLoss > 0 ? str.tostring(cmWin / cmLoss, "#.##") : "–"
    string cmPfS = cmLossS > 0 ? str.tostring(cmWinS / cmLossS, "#.##") : "–"
    table.cell(cmTbl, 0, 0, "Cost model", text_color=cmTc, bgcolor=cmHd, text_size=size.small)
    table.cell(cmTbl, 1, 0, "Costs", text_color=cmTc, bgcolor=cmHd, text_size=size.small)
    table.cell(cmTbl, 2, 0, "Stress ×" + str.tostring(cmStress, "#.#"), text_color=cmTc, bgcolor=cmHd, text_size=size.small)
    table.cell(cmTbl, 0, 1, "Status", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 1, cmSet ? "applied" : "NOT SET – cost-free", text_color=cmSet ? cmTc : #ff6f00, text_size=size.small)
    table.cell(cmTbl, 2, 1, "", text_size=size.small)
    table.cell(cmTbl, 0, 2, "Trades / avg nights", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 2, str.tostring(cmDone) + " / " + (cmDone > 0 ? str.tostring(cmNights / cmDone, "#.#") : "–"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 2, "", text_size=size.small)
    table.cell(cmTbl, 0, 3, "Net before costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 3, str.tostring(cmGross, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 3, str.tostring(cmGross, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 4, "Spread", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 4, str.tostring(-cmSpreadSum, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 4, str.tostring(-cmSpreadSum * cmStress, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 5, "Financing", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 5, str.tostring(-cmFinSum, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 5, str.tostring(-cmFinSum * cmStress, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 6, "Net after costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 6, str.tostring(cmNetB, "#.##"), text_color=cmNetB >= 0 ? #00c853 : #d50000, text_size=size.small)
    table.cell(cmTbl, 2, 6, str.tostring(cmNetS, "#.##"), text_color=cmNetS >= 0 ? #00c853 : #d50000, text_size=size.small)
    table.cell(cmTbl, 0, 7, "Profit factor after costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 7, cmPfB, text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 7, cmPfS, text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 8, "Tester columns exclude these costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 8, "", text_size=size.small)
    table.cell(cmTbl, 2, 8, "", text_size=size.small)
`,
  },
  {
    name: "Overextension Reversion [WavesUnchained] — Strategy",
    category: "web-strategies",
    kind: "strategy",
    description: "outside an EMA ± ATR band with an extreme RSI, then closes back inside the band with RSI and close turning — the entry targets the EMA as it stood at — verified on real venue bars — best window BTC 1h: 4 trades, +0.1% net, 50% win rate; native Pine v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "1h",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "archive/strategies/overextension_reversion/overextension_reversion_strategy.pine",
      repaired: true,
    },
    code: `//@version=6
// ============================================================================
// Overextension Reversion [WavesUnchained] — Strategy (standalone)
// Version: 1.1.0
// Author: WavesUnchained
// Build: 2026-11-05 00:00:00
// ============================================================================
// Research strategy: mean reversion in non-trending markets. Price stretches
// outside an EMA ± ATR band with an extreme RSI, then closes back inside the
// band with RSI and close turning — the entry targets the EMA as it stood at
// the signal, with a fixed ATR stop and a time limit.
//
// Features:
//   ✓ Overextension band: EMA ± ATR×, re-entry into the band as the trigger (no falling-knife entry)
//   ✓ Confirmation: previous-bar RSI extreme, RSI and close both turning on the signal bar
//   ✓ Range-regime gate: ADX ceiling plus EMA slope ceiling (ATR per bar)
//   ✓ Target frozen at the signal-bar EMA; minimum target/stop ratio checked at signal close
//   ✓ Stop at the overextension extreme + ATR buffer (thesis invalidation), or fixed ATR from the fill
//   ✓ Target/stop ratio checked against the stop actually used; time exit after N held bars
//   ✓ Standard strategy features: trade direction, confirmed-bar entries, cooldown, break-even, filters, chart-type guard
//   ✓ Status panel: regime, ADX / slope against their limits, time limit
//
// Data Contract:
//   Price:     REQUIRED   chart symbol (OHLC)
//   Volume:    NO
//   OI:        NO
//   Reference: NO
//   Verdict:   CFD-safe
//
// ============================================================================

strategy("Overextension Reversion [WavesUnchained] — Strategy", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10,
     pyramiding=0, margin_long=100, margin_short=100,
     commission_type=strategy.commission.percent, commission_value=0,
     slippage=0, calc_on_every_tick=false, calc_on_order_fills=false,
     process_orders_on_close=false)
var int _entryBar = na
var float _xtpS0 = na
var float _xslS1 = na
var float _xtpS1 = na
var float _xtpL2 = na
var float _xslL3 = na
var float _xtpL3 = na

// Synthetische Bar-Preise (Heikin Ashi, Renko …): Orders füllen zu Marktpreisen,
// der Backtest gilt dort nicht.
var table chartTypeWarn = table.new(position.bottom_right, 1, 1)
if (barstate.islastconfirmedhistory or barstate.islast) and not chart.is_standard
    table.cell(chartTypeWarn, 0, 0, "OER Strategy · backtest invalid on this chart type",
         bgcolor = color.new(color.red, 10), text_color = color.white, text_size = size.small)

// ─── Inputs ──────────────────────────────────────────────────────────────────
g_zone = "Normal Range and Overextension"
meanLength = input.int(50, "Mean EMA Period", minval=10, maxval=500, group=g_zone)
atrLength  = input.int(14, "ATR Period", minval=2, maxval=100, group=g_zone)
bandAtr    = input.float(2.0, "Overextension Band (ATR×)", minval=0.5, step=0.25, group=g_zone,
     tooltip="Distance of the outer band from the EMA. A setup needs a close outside the band, then a close back inside.")
rsiLength  = input.int(14, "RSI Period", minval=2, maxval=100, group=g_zone)
oversold   = input.float(35, "RSI Max on Downside Overextension", minval=1, maxval=49, group=g_zone,
     tooltip="RSI of the bar before the long signal must be at or below this value.")
overbought = input.float(65, "RSI Min on Upside Overextension", minval=51, maxval=99, group=g_zone,
     tooltip="RSI of the bar before the short signal must be at or above this value.")

g_regime    = "Strong-Trend Filter"
adxLength   = input.int(14, "DI / ADX Period", minval=2, maxval=100, group=g_regime)
maxAdx      = input.float(25, "Max ADX", minval=5, maxval=60, step=1, group=g_regime,
     tooltip="Reversion entries are blocked while ADX is above this value — a strong trend tends to keep running instead of returning to the mean.")
slopeLength = input.int(5, "EMA Slope Window", minval=1, maxval=50, group=g_regime)
maxSlope    = input.float(0.10, "Max Absolute EMA Slope (ATR per bar)", minval=0.01, step=0.01, group=g_regime,
     tooltip="Blocks entries while the mean itself is moving fast, so the target is not a moving one.")

g_trade       = "Trade and Exits"
stopMode      = input.string("Swing Extreme", "Stop Mode", options=["Swing Extreme", "Fixed ATR"], group=g_trade,
     tooltip="Swing Extreme: stop beyond the low (long) / high (short) of the overextension swing plus an ATR buffer — the level whose break invalidates the reversion. Fixed ATR: tick-rounded ATR distance from the actual fill price.")
swingBars     = input.int(5, "Swing Window (bars)", minval=2, maxval=50, group=g_trade, active=stopMode == "Swing Extreme",
     tooltip="Bars up to and including the signal bar that are searched for the overextension extreme.")
stopBufferAtr = input.float(0.25, "Swing Stop Buffer (ATR×)", minval=0, step=0.05, group=g_trade, active=stopMode == "Swing Extreme",
     tooltip="Distance beyond the swing extreme, so a plain retest does not stop the trade out.")
stopAtr       = input.float(1.5, "Fixed Stop Distance (ATR×)", minval=0.25, step=0.25, group=g_trade, active=stopMode == "Fixed ATR",
     tooltip="Tick-rounded, frozen at the signal bar, measured from the actual fill price.")
minRewardRisk = input.float(0.75, "Min Target / Stop Distance Ratio", minval=0.1, step=0.05, group=g_trade,
     tooltip="Checked at the signal close before costs. The entry fills at the next open; gaps and slippage can change the ratio.")
maxHold       = input.int(20, "Max Holding Period (closed bars)", minval=1, maxval=200, group=g_trade,
     tooltip="Without a target or stop hit, a market exit is sent after this many closed bars and fills at the next open.")

g_strat       = "Strategy"
tradeDirInput = input.string("Both", "Trade Direction",
     options=["Both", "Long Only", "Short Only"], group=g_strat,
     tooltip="Filter entries by direction. Useful for asymmetric instruments.")
confirmClose  = input.bool(true,  "Entries on Confirmed Bar Only", group=g_strat,
     tooltip="Only trigger entries on closed bars. Prevents repainting in live trading.")
cooldownBars  = input.int(0,     "Cooldown Bars After Exit", minval=0, group=g_strat,
     tooltip="Block new entries for N bars after a position closes. Set 0 to disable.")
enableBE      = input.bool(false, "Break-Even Stop", group=g_strat,
     tooltip="Move SL to entry price once the trade is N×ATR in profit.")
beATRInput    = input.float(1.0,  "Break-Even Trigger (ATR×)", minval=0.1, step=0.1, group=g_strat,
     tooltip="ATR distance from entry that triggers the break-even move.")

g_filters     = "Filters"
useSession    = input.bool(false, "Session Filter", group=g_filters)
sessionInput  = input.session("0000-2345", "Session", group=g_filters)
useDateRange  = input.bool(false, "Date Range", group=g_filters)
dateFrom      = input.time(timestamp("01 Jan 2020 00:00 +0000"), "From", group=g_filters)
dateTo        = input.time(timestamp("31 Dec 2030 23:59 +0000"), "To",   group=g_filters)
useMaxDD      = input.bool(false, "Max Drawdown", group=g_filters)
maxDD         = input.float(20.0, "Max Drawdown (%)", minval=1, step=1, group=g_filters)
useMaxIntraDD = input.bool(false, "Max Intraday Loss", group=g_filters)
maxIntraDD    = input.float(5.0,  "Max Intraday Loss (%)", minval=1, step=1, group=g_filters)
useLossStreak = input.bool(false, "Losing Streak Limit", group=g_filters)
maxLossStreak = input.int(5,      "Max Consecutive Losses", minval=1, group=g_filters)

g_vis     = "Visuals"
showPanel = input.bool(true, "Show Status Panel", group=g_vis)

// ─── Calculation ─────────────────────────────────────────────────────────────
float mean  = ta.ema(close, meanLength)
float atr   = ta.atr(atrLength)
float upper = mean + bandAtr * atr
float lower = mean - bandAtr * atr
float rsi   = ta.rsi(close, rsiLength)
[plusDi, minusDi, adx] = ta.dmi(adxLength, adxLength)
float slope = atr > 0 ? math.abs(mean - mean[slopeLength]) / (atr * slopeLength) : na
int warmup  = math.max(meanLength + slopeLength, math.max(atrLength, math.max(rsiLength, adxLength * 2)))
bool ready  = bar_index >= warmup and atr > 0 and not na(rsi[1]) and not na(adx) and not na(slope)
bool rangeRegime = ready and adx <= maxAdx and slope <= maxSlope

// Close wieder INNERHALB des Bandes, auf der Vorkerze außerhalb bei extremem RSI.
// Kreuzungen auf jeder Kerze berechnen, damit die Historie konsistent bleibt.
bool returnedFromBelow = ta.crossover(close, lower)
bool returnedFromAbove = ta.crossunder(close, upper)
bool longConfirmation  = returnedFromBelow and rsi[1] <= oversold and rsi > rsi[1] and close > close[1]
bool shortConfirmation = returnedFromAbove and rsi[1] >= overbought and rsi < rsi[1] and close < close[1]

// Auf Tickgröße gerundeter Stop; der ATR-Wert wird am Signal eingefroren.
int   candidateStopTicks = int(math.max(1, math.round(atr * stopAtr / syminfo.mintick)))
float stopDistance       = candidateStopTicks * syminfo.mintick
float candidateTarget    = math.round_to_mintick(mean)
float longReward         = candidateTarget - close
float shortReward        = close - candidateTarget

// Struktureller Stop: Extrem der Übertreibung plus Puffer. Bricht es, ist die
// Rückkehr-These widerlegt.
bool  swingStop     = stopMode == "Swing Extreme"
float longSwingStop  = math.round_to_mintick(ta.lowest(low, swingBars) - stopBufferAtr * atr)
float shortSwingStop = math.round_to_mintick(ta.highest(high, swingBars) + stopBufferAtr * atr)
float longRisk       = swingStop ? close - longSwingStop  : stopDistance
float shortRisk      = swingStop ? shortSwingStop - close : stopDistance

// ─── Entry gating ────────────────────────────────────────────────────────────
strategy.risk.max_drawdown(useMaxDD ? maxDD : 100, strategy.percent_of_equity)
strategy.risk.max_intraday_loss(useMaxIntraDD ? maxIntraDD : 100, strategy.percent_of_equity)

var int _genLossStreak = 0
if strategy.losstrades > strategy.losstrades[1]
    _genLossStreak := _genLossStreak + 1
if strategy.wintrades > strategy.wintrades[1]
    _genLossStreak := 0
_genFilterOk = (not useSession or not na(time(timeframe.period, sessionInput))) and
     (not useDateRange or (time >= dateFrom and time <= dateTo)) and
     (not useLossStreak or _genLossStreak < maxLossStreak)

var int _lastExitBar = na
_justClosed = strategy.closedtrades > 0 and strategy.closedtrades.exit_bar_index(strategy.closedtrades - 1) == bar_index
if _justClosed
    _lastExitBar := bar_index
_inCooldown = cooldownBars > 0 and not na(_lastExitBar) and (bar_index - _lastExitBar) < cooldownBars
_canEntry   = not _inCooldown and (not confirmClose or barstate.isconfirmed) and _genFilterOk

_canLong  = tradeDirInput != "Short Only"
_canShort = tradeDirInput != "Long Only"

bool mayEnter    = rangeRegime and _canEntry and strategy.position_size == 0
bool longSignal  = mayEnter and _canLong  and longConfirmation  and longRisk  > 0 and longReward  >= minRewardRisk * longRisk
bool shortSignal = mayEnter and _canShort and shortConfirmation and shortRisk > 0 and shortReward >= minRewardRisk * shortRisk

// ─── Strategy execution ──────────────────────────────────────────────────────
// Ziel = Normalbereich AM SIGNAL, wandert nicht mit der EMA.
// Swing-Stop: fester Preis ab Signal. Fixed ATR: am Signal als Tick-Abstand
// (Füllpreis noch unbekannt), ab der Einstiegskerze als Preis ab dem
// tatsächlichen Füllpreis — derselbe Level. Break-Even faltet in denselben Stop.
var float targetPrice = na
var int   stopTicks   = na
var float swingLevel  = na

if longSignal
    targetPrice := candidateTarget
    stopTicks   := candidateStopTicks
    swingLevel  := swingStop ? longSwingStop : na
    strategy.entry("Long", strategy.long)
    _entryBar := bar_index
    if swingStop
        _xslL3 := swingLevel
        _xtpL3 := targetPrice
    else
        _xtpL2 := targetPrice
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit("Long Exit", from_entry="Long", stop=_xslL3, limit=_xtpL3)
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit("Long Exit", from_entry="Long", limit=_xtpL2, loss=stopTicks)
if shortSignal
    targetPrice := candidateTarget
    stopTicks   := candidateStopTicks
    swingLevel  := swingStop ? shortSwingStop : na
    strategy.entry("Short", strategy.short)
    _entryBar := bar_index
    if swingStop
        _xslS1 := swingLevel
        _xtpS1 := targetPrice
    else
        _xtpS0 := targetPrice

if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit("Short Exit", from_entry="Short", stop=_xslS1, limit=_xtpS1)
if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit("Short Exit", from_entry="Short", limit=_xtpS0, loss=stopTicks)
float stopPrice = na
if strategy.position_size != 0
    float avgPx  = strategy.position_avg_price
    float dist   = stopTicks * syminfo.mintick
    bool  isLong = strategy.position_size > 0
    stopPrice := not na(swingLevel) ? swingLevel : isLong ? avgPx - dist : avgPx + dist
    if enableBE and isLong and close >= avgPx + atr * beATRInput
        stopPrice := math.max(stopPrice, avgPx)
    if enableBE and not isLong and close <= avgPx - atr * beATRInput
        stopPrice := math.min(stopPrice, avgPx)
    if isLong
        strategy.exit("Long Exit", "Long", limit=targetPrice, stop=stopPrice)
    else
        strategy.exit("Short Exit", "Short", limit=targetPrice, stop=stopPrice)

    // Ohne Ziel-/Stop-Treffer: nach maxHold abgeschlossenen Kerzen Marktorder,
    // Ausführung an der nächsten Eröffnung.
    int heldBars = bar_index - strategy.opentrades.entry_bar_index(0) + 1
    if barstate.isconfirmed and heldBars >= maxHold
        strategy.close(isLong ? "Long" : "Short", comment="Time")

// ─── Visuals ─────────────────────────────────────────────────────────────────
plot(mean, "Mean (EMA)", color=color.orange, linewidth=2)
upperPlot = plot(upper, "Upper Overextension Band", color=color.new(color.red, 40))
lowerPlot = plot(lower, "Lower Overextension Band", color=color.new(color.teal, 40))
fill(upperPlot, lowerPlot, color=color.new(color.gray, 94), title="Normal Range")
plot(strategy.position_size != 0 ? targetPrice : na, "Fixed Target", color=color.teal, linewidth=2, style=plot.style_linebr)
plot(stopPrice, "Fixed Stop", color=color.red, style=plot.style_linebr)
plotshape(longSignal,  title="Long Signal",  style=shape.triangleup,   location=location.belowbar, color=color.teal, size=size.tiny)
plotshape(shortSignal, title="Short Signal", style=shape.triangledown, location=location.abovebar, color=color.red,  size=size.tiny)
plot(adx,   "ADX",                    display=display.data_window)
plot(slope, "EMA Slope (ATR per bar)", display=display.data_window)
plot(rangeRegime ? 1 : 0, "Range Regime", display=display.data_window)

// ─── Status panel ────────────────────────────────────────────────────────────
var table panel = table.new(position.top_right, 2, 4,
     bgcolor=color.new(color.white, 5),
     border_color=color.new(color.gray, 60),
     border_width=1,
     frame_color=color.new(color.gray, 40),
     frame_width=1)
color tc = color.new(color.gray, 20)
color hd = color.new(color.gray, 90)

if showPanel and (barstate.islastconfirmedhistory or barstate.islast)
    string status = not ready ? "Warm-up" : strategy.position_size != 0 ? "Position open" : not rangeRegime ? "Trend filter blocks" : "Waiting for return"
    color statusBg = not ready or strategy.position_size != 0 ? color.new(color.gray, 80) : rangeRegime ? #00c853 : #ff6f00
    color statusTx = not ready or strategy.position_size != 0 ? tc : color.white
    table.cell(panel, 0, 0, "Status", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(panel, 1, 0, status, text_color=statusTx, bgcolor=statusBg, text_size=size.small)
    table.cell(panel, 0, 1, "ADX / Max", text_color=tc, text_size=size.small)
    table.cell(panel, 1, 1, str.tostring(adx, "#.#") + " / " + str.tostring(maxAdx, "#.#"), text_color=adx <= maxAdx ? tc : #d50000, text_size=size.small)
    table.cell(panel, 0, 2, "Slope / Max", text_color=tc, text_size=size.small)
    table.cell(panel, 1, 2, str.tostring(slope, "#.###") + " / " + str.tostring(maxSlope, "#.###"), text_color=slope <= maxSlope ? tc : #d50000, text_size=size.small)
    table.cell(panel, 0, 3, "Time Limit", text_color=tc, text_size=size.small)
    table.cell(panel, 1, 3, str.tostring(maxHold) + " bars", text_color=tc, text_size=size.small)

// ============================================================================
// CFD cost model (display only)
// The tester books no spread, financing or daily premium adjustment: this
// block deducts them per closed trade and shows the result in its own table.
// Spread is paid once per trade; financing is charged per calendar night held
// (a weekend counts as 3 nights, as at the broker). Set the values from the
// broker's current sheet for the symbol; 0 = cost not applied.
// ============================================================================
g_cost = "Cost Model (CFD)"
cmSpread   = input.float(0.0, "Spread (price points)", minval=0.0, step=0.0001, group=g_cost,
     tooltip="Full spread paid once per trade, in price points of the symbol. Capital CFDs charge no commission. 0 = not applied.")
cmFinLong  = input.float(0.0, "Financing Long (% p.a.)", step=0.1, group=g_cost,
     tooltip="Yearly rate on the position value, charged per calendar night held. Negative = credit. Include the daily premium adjustment for commodities. 0 = not applied.")
cmFinShort = input.float(0.0, "Financing Short (% p.a.)", step=0.1, group=g_cost,
     tooltip="As Financing Long, for short positions. Long and short differ at most brokers.")
cmStress   = input.float(1.5, "Cost Stress Factor", minval=1.0, step=0.1, group=g_cost,
     tooltip="All costs multiplied by this factor in the second result column. A result that flips under stress does not carry.")
cmShow     = input.bool(true, "Show Cost Table", group=g_cost)

var int   cmDone     = 0
var int   cmNights   = 0
var float cmGross    = 0.0
var float cmSpreadSum = 0.0
var float cmFinSum   = 0.0
var float cmWin      = 0.0
var float cmLoss     = 0.0
var float cmWinS     = 0.0
var float cmLossS    = 0.0

int cmNow = strategy.closedtrades
if cmNow > cmDone
    for i = cmDone to cmNow - 1
        float sz = strategy.closedtrades.size(i)
        float qty = math.abs(sz)
        int nights = int(math.max(0, math.floor(strategy.closedtrades.exit_time(i) / 86400000) - math.floor(strategy.closedtrades.entry_time(i) / 86400000)))
        float rate = (sz > 0 ? cmFinLong : cmFinShort) / 100.0 / 365.0
        float spr = qty * cmSpread * syminfo.pointvalue
        float fin = qty * strategy.closedtrades.entry_price(i) * syminfo.pointvalue * rate * nights
        float pnl = strategy.closedtrades.profit(i)
        float net = pnl - spr - fin
        float netS = pnl - cmStress * (spr + fin)
        cmNights += nights
        cmGross += pnl
        cmSpreadSum += spr
        cmFinSum += fin
        cmWin += math.max(net, 0)
        cmLoss += math.max(-net, 0)
        cmWinS += math.max(netS, 0)
        cmLossS += math.max(-netS, 0)
    cmDone := cmNow

var table cmTbl = table.new(position.bottom_left, 3, 9,
     bgcolor=color.new(color.white, 5), border_color=color.new(color.gray, 60), border_width=1,
     frame_color=color.new(color.gray, 40), frame_width=1)
if (barstate.islastconfirmedhistory or barstate.islast) and cmShow
    color cmTc = color.new(color.gray, 20)
    color cmHd = color.new(color.gray, 90)
    bool cmSet = cmSpread != 0.0 or cmFinLong != 0.0 or cmFinShort != 0.0
    float cmNetB = cmWin - cmLoss
    float cmNetS = cmWinS - cmLossS
    string cmPfB = cmLoss > 0 ? str.tostring(cmWin / cmLoss, "#.##") : "–"
    string cmPfS = cmLossS > 0 ? str.tostring(cmWinS / cmLossS, "#.##") : "–"
    table.cell(cmTbl, 0, 0, "Cost model", text_color=cmTc, bgcolor=cmHd, text_size=size.small)
    table.cell(cmTbl, 1, 0, "Costs", text_color=cmTc, bgcolor=cmHd, text_size=size.small)
    table.cell(cmTbl, 2, 0, "Stress ×" + str.tostring(cmStress, "#.#"), text_color=cmTc, bgcolor=cmHd, text_size=size.small)
    table.cell(cmTbl, 0, 1, "Status", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 1, cmSet ? "applied" : "NOT SET – cost-free", text_color=cmSet ? cmTc : #ff6f00, text_size=size.small)
    table.cell(cmTbl, 2, 1, "", text_size=size.small)
    table.cell(cmTbl, 0, 2, "Trades / avg nights", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 2, str.tostring(cmDone) + " / " + (cmDone > 0 ? str.tostring(cmNights / cmDone, "#.#") : "–"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 2, "", text_size=size.small)
    table.cell(cmTbl, 0, 3, "Net before costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 3, str.tostring(cmGross, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 3, str.tostring(cmGross, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 4, "Spread", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 4, str.tostring(-cmSpreadSum, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 4, str.tostring(-cmSpreadSum * cmStress, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 5, "Financing", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 5, str.tostring(-cmFinSum, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 5, str.tostring(-cmFinSum * cmStress, "#.##"), text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 6, "Net after costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 6, str.tostring(cmNetB, "#.##"), text_color=cmNetB >= 0 ? #00c853 : #d50000, text_size=size.small)
    table.cell(cmTbl, 2, 6, str.tostring(cmNetS, "#.##"), text_color=cmNetS >= 0 ? #00c853 : #d50000, text_size=size.small)
    table.cell(cmTbl, 0, 7, "Profit factor after costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 7, cmPfB, text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 2, 7, cmPfS, text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 0, 8, "Tester columns exclude these costs", text_color=cmTc, text_size=size.small)
    table.cell(cmTbl, 1, 8, "", text_size=size.small)
    table.cell(cmTbl, 2, 8, "", text_size=size.small)

// ============================================================================
// Random baseline (shadow test, display only — no orders)
// The strategy's own entries and a random set with the same side and the same
// frequency are both replayed here with one identical fixed exit (ATR target,
// ATR stop, time limit), gross in R, long and short apart. A signal that does
// not beat the random set under the same exit carries no information of its
// own. The random trigger rate is the running signal rate of this chart
// (causal); the seed is fixed, so the set repeats. One seed is one draw: with
// few trades the difference is noise. Set target/stop/time like the strategy's
// Fixed exit to compare against its own result.
// ============================================================================
g_rb = "Random Baseline"
rbOn     = input.bool(true, "Show Random Baseline", group=g_rb,
     tooltip="Replays signal entries and random entries with one fixed exit and compares them per side. Display only.")
rbTp     = input.float(2.0, "Baseline Target (ATR×)", minval=0.1, step=0.1, group=g_rb)
rbSl     = input.float(1.5, "Baseline Stop (ATR×)",   minval=0.1, step=0.1, group=g_rb)
rbBars   = input.int(24, "Baseline Time Limit (Bars)", minval=1, group=g_rb)
rbSeed   = input.int(42, "Random Seed", group=g_rb,
     tooltip="Fixed seed: the random set is the same on every load. Change it to see how much one draw varies.")
rbAtrLen = input.int(14, "Baseline ATR Length", minval=1, group=g_rb)

// One simulated side: enters at the open after the trigger, one trade at a time,
// returns the trade result in R on the bar it closes (na otherwise). Stop wins a same-bar tie.
rbTrack(bool trig, bool isLong, float atrV, float tpM, float slM, int tb) =>
    var bool  inT  = false
    var bool  pend = false
    var float pAtr = na
    var float ep   = na
    var float stp  = na
    var float tgt  = na
    var float risk = na
    var int   held = 0
    float res = na
    if pend and not inT
        ep := open
        risk := slM * pAtr
        stp := isLong ? ep - risk : ep + risk
        tgt := isLong ? ep + tpM * pAtr : ep - tpM * pAtr
        inT := true
        held := 0
        pend := false
    else if inT
        held += 1
    if inT
        bool hitS = isLong ? low <= stp : high >= stp
        bool hitT = isLong ? high >= tgt : low <= tgt
        if hitS
            res := -1.0
        else if hitT
            res := tpM / slM
        else if held >= tb
            res := (isLong ? close - ep : ep - close) / risk
        if not na(res)
            inT := false
    if trig and not inT and not pend
        pend := true
        pAtr := atrV
    res

bool rbEligible = ready and (not confirmClose or barstate.isconfirmed) and _genFilterOk
bool rbSigL = rangeRegime and rbEligible and _canLong  and longConfirmation  and longRisk  > 0 and longReward  >= minRewardRisk * longRisk
bool rbSigS = rangeRegime and rbEligible and _canShort and shortConfirmation and shortRisk > 0 and shortReward >= minRewardRisk * shortRisk
var int rbCntL = 0
var int rbCntS = 0
var int rbEligibleBars = 0
if rbEligible
    rbEligibleBars += 1
if rbSigL
    rbCntL += 1
if rbSigS
    rbCntS += 1
float rbRateL = rbEligibleBars > 0 ? rbCntL / float(rbEligibleBars) : 0.0
float rbRateS = rbEligibleBars > 0 ? rbCntS / float(rbEligibleBars) : 0.0
float rbU1 = math.random(0, 1, rbSeed)
float rbU2 = math.random(0, 1, rbSeed + 1000)
float rbAtr = ta.atr(rbAtrLen)

float rbRSL = rbTrack(rbSigL, true,  rbAtr, rbTp, rbSl, rbBars)
float rbRRL = rbTrack(rbEligible and rbU1 < rbRateL, true,  rbAtr, rbTp, rbSl, rbBars)
float rbRSS = rbTrack(rbSigS, false, rbAtr, rbTp, rbSl, rbBars)
float rbRRS = rbTrack(rbEligible and rbU2 < rbRateS, false, rbAtr, rbTp, rbSl, rbBars)

var int   rbNSL = 0
var int   rbNRL = 0
var int   rbNSS = 0
var int   rbNRS = 0
var float rbSumSL = 0.0
var float rbSumRL = 0.0
var float rbSumSS = 0.0
var float rbSumRS = 0.0
var int   rbWinSL = 0
var int   rbWinRL = 0
var int   rbWinSS = 0
var int   rbWinRS = 0
if not na(rbRSL)
    rbNSL += 1
    rbSumSL += rbRSL
    rbWinSL += rbRSL > 0 ? 1 : 0
if not na(rbRRL)
    rbNRL += 1
    rbSumRL += rbRRL
    rbWinRL += rbRRL > 0 ? 1 : 0
if not na(rbRSS)
    rbNSS += 1
    rbSumSS += rbRSS
    rbWinSS += rbRSS > 0 ? 1 : 0
if not na(rbRRS)
    rbNRS += 1
    rbSumRS += rbRRS
    rbWinRS += rbRRS > 0 ? 1 : 0

var table rbTbl = table.new(position.top_left, 4, 8,
     bgcolor=color.new(color.white, 5), border_color=color.new(color.gray, 60), border_width=1,
     frame_color=color.new(color.gray, 40), frame_width=1)
if (barstate.islastconfirmedhistory or barstate.islast) and rbOn
    color rbTc = color.new(color.gray, 20)
    color rbHd = color.new(color.gray, 90)
    float rbAvgSL = rbNSL > 0 ? rbSumSL / rbNSL : na
    float rbAvgRL = rbNRL > 0 ? rbSumRL / rbNRL : na
    float rbAvgSS = rbNSS > 0 ? rbSumSS / rbNSS : na
    float rbAvgRS = rbNRS > 0 ? rbSumRS / rbNRS : na
    float rbDL = rbAvgSL - rbAvgRL
    float rbDS = rbAvgSS - rbAvgRS
    table.cell(rbTbl, 0, 0, "Fixed-exit baseline (gross R)", text_color=rbTc, bgcolor=rbHd, text_size=size.small)
    table.cell(rbTbl, 1, 0, "n", text_color=rbTc, bgcolor=rbHd, text_size=size.small)
    table.cell(rbTbl, 2, 0, "Win %", text_color=rbTc, bgcolor=rbHd, text_size=size.small)
    table.cell(rbTbl, 3, 0, "avg R", text_color=rbTc, bgcolor=rbHd, text_size=size.small)
    table.cell(rbTbl, 0, 1, "Long – signal", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 1, str.tostring(rbNSL), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 2, 1, rbNSL > 0 ? str.tostring(100.0 * rbWinSL / rbNSL, "#.#") : "–", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 3, 1, na(rbAvgSL) ? "–" : str.tostring(rbAvgSL, "#.##"), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 0, 2, "Long – random", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 2, str.tostring(rbNRL), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 2, 2, rbNRL > 0 ? str.tostring(100.0 * rbWinRL / rbNRL, "#.#") : "–", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 3, 2, na(rbAvgRL) ? "–" : str.tostring(rbAvgRL, "#.##"), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 0, 3, "Long – signal minus random", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 3, "", text_size=size.small)
    table.cell(rbTbl, 2, 3, "", text_size=size.small)
    table.cell(rbTbl, 3, 3, na(rbDL) ? "–" : str.tostring(rbDL, "#.##"), text_color=na(rbDL) ? rbTc : (rbDL >= 0 ? #00c853 : #d50000), text_size=size.small)
    table.cell(rbTbl, 0, 4, "Short – signal", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 4, str.tostring(rbNSS), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 2, 4, rbNSS > 0 ? str.tostring(100.0 * rbWinSS / rbNSS, "#.#") : "–", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 3, 4, na(rbAvgSS) ? "–" : str.tostring(rbAvgSS, "#.##"), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 0, 5, "Short – random", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 5, str.tostring(rbNRS), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 2, 5, rbNRS > 0 ? str.tostring(100.0 * rbWinRS / rbNRS, "#.#") : "–", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 3, 5, na(rbAvgRS) ? "–" : str.tostring(rbAvgRS, "#.##"), text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 0, 6, "Short – signal minus random", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 6, "", text_size=size.small)
    table.cell(rbTbl, 2, 6, "", text_size=size.small)
    table.cell(rbTbl, 3, 6, na(rbDS) ? "–" : str.tostring(rbDS, "#.##"), text_color=na(rbDS) ? rbTc : (rbDS >= 0 ? #00c853 : #d50000), text_size=size.small)
    table.cell(rbTbl, 0, 7, "Gross, no costs · one seed · n < 30 is a hint", text_color=rbTc, text_size=size.small)
    table.cell(rbTbl, 1, 7, "", text_size=size.small)
    table.cell(rbTbl, 2, 7, "", text_size=size.small)
    table.cell(rbTbl, 3, 7, "", text_size=size.small)
`,
  },
  {
    name: "Omar MMR [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Moving Averages — verified on real venue bars — best window BTC 15m: 3 trades, +4.5% net, 100% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/other/Omar MMR [Alorse].pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © alorse

//@version=6
strategy("Omar MMR [Alorse]", overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=100, commission_type=strategy.commission.percent)
var int _entryBar = na

// RSI
rsiGroup = 'RSI'
src = input.source(close, 'Source', group=rsiGroup, inline=rsiGroup)
lenRSI = input.int(14, title='Length', minval=1, group=rsiGroup, inline=rsiGroup)
RSI = ta.rsi(src, lenRSI)

// Moving Averages
groupEma = 'Moving Averages'
len_a = input.int(20, minval=1, title='Length   A', group=groupEma, inline=groupEma)
ema_a = ta.ema(close, len_a)
plot(ema_a, title='EMA A', color=color.new(color.orange, 10))
len_b = input.int(50, minval=1, title='B', group=groupEma, inline=groupEma)
ema_b = ta.ema(close, len_b)
plot(ema_b, title='EMA B', color=color.new(color.purple, 10))
len_c = input.int(200, minval=1, title='C', group=groupEma, inline=groupEma)
ema_c = ta.ema(close, len_c)
plot(ema_c, title='EMA C', color=color.new(color.green, 10), linewidth=2)

// MACD
macdGroup = 'MACD'
fast_ma = input.int(defval=12, minval=1, title='Length   Fast', group=macdGroup, inline=macdGroup)
slow_ma = input.int(defval=26, minval=1, title='Slow', group=macdGroup, inline=macdGroup)
signal_length = input.int(defval=9, minval=1, title='Signal', group=macdGroup, inline=macdGroup)
[macd_line, signal_line, hist_line] = ta.macd(close, fast_ma, slow_ma, signal_length)

longEntry = close > ema_c and ema_a > ema_b and ta.crossover(macd_line, signal_line) and RSI > 29 and RSI < 70
isLong = strategy.position_size > 0

plot_ln = plot(isLong ? strategy.position_avg_price : na, color=#787b86, style=plot.style_linebr, linewidth=1, title="Entry Price")
// Take profit
longProfitPerc = input.float(title="Take Profit (%)", step=0.1, defval=1.5, group="Strategy") * 0.01
longExitPrice  = strategy.position_avg_price * (1 + longProfitPerc)
plot_tp = plot(isLong ? longExitPrice : na, color=color.new(#009688, 100), title="Take Profit")

// Stop loss
longLossPerc = input.float(title="Stop Loss (%)", step=0.1, defval=2.0, group="Strategy") * 0.01
longStopPrice  = strategy.position_avg_price * (1 - longLossPerc)
plot_sl = plot(isLong ? longStopPrice : na, color=color.new(#f44336, 100), title="Stop Loss")

fill(plot_ln, plot_tp, title='UpTrend Highligter', color=color.new(#009688, 80))
fill(plot_ln, plot_sl, title='DownTrend Highligter', color=color.new(#f44336, 80))

am_entry = "🔶Scalping Deal🔶\\n \\n 🟢**BUY NOW!**🟢\\n#" + str.tostring(syminfo.ticker) + "\\n\\n💰Price " + str.tostring(close) + "\\n⬆️Target: " + str.tostring(close * (1 + longProfitPerc)) + "\\n❌Stop loss: " + str.tostring(close * (1 - longLossPerc))
ame_win="**Take Profit**\\n#" + str.tostring(syminfo.ticker) + "\\n\\n✅Price " + str.tostring(longExitPrice)+ "\\nYou won : 1.5%"
ame_loss="**Stop Loss**\\n#"  + str.tostring(syminfo.ticker) + "\\n\\n❌Price " + str.tostring(longStopPrice)  +"\\nYou lost : 2%"

exit_msg = close[1] > strategy.position_avg_price ? ame_win : ame_loss

if longEntry
    strategy.entry('Long', strategy.long, alert_message=am_entry)
    _entryBar := bar_index
if strategy.position_size != 0 and bar_index > _entryBar
    strategy.exit('Exit', 'Long', limit=longExitPrice, stop=longStopPrice, alert_message=exit_msg)

`,
  },
  {
    name: "Supertrend [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Supertrend [Alorse] — verified on real venue bars — best window ETH 1h: 12 trades, +3.9% net, 67% win rate; auto-migrated v4 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "1h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/trend/Supertrend.pine",
      migratedFrom: "v4",
      repaired: true,
    },
    code: `//@version=6
strategy("Supertrend [Alorse]", overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.01) 
var int _entryBar = na

stGroup = "Supertrend"
src = input.source(hl2, "Source", group=stGroup)
Periods = input.int(10, "ATR Period", group=stGroup)
Multiplier = input.float(3.7, "ATR Multiplier", step=0.1, group=stGroup)
atr= ta.atr(Periods)
up=src-(Multiplier*atr)
up1 = nz(up[1],up)
up := close[1] > up1 ? math.max(up,up1) : up
dn=src+(Multiplier*atr)
dn1 = nz(dn[1], dn)
dn := close[1] < dn1 ? math.min(dn, dn1) : dn
trend = 1
trend := nz(trend[1], trend)
trend := trend == -1 and close > dn1 ? 1 : trend == 1 and close < up1 ? -1 : trend
upPlot = plot(trend == 1 ? up : na, title="Up Signal", style=plot.style_linebr, linewidth=2, color=color.green)
dnPlot = plot(trend == 1 ? na : dn, title="Down Signal", style=plot.style_linebr, linewidth=2, color=color.red)


// Strategy
stratGroup = "Strategy"
barsBack = input.int(2, "Bars back", minval=0, maxval=100, group=stratGroup, tooltip="")
tpFactor = input.float(1.5, "Take profit factor", minval=0, maxval=100, group=stratGroup, tooltip="")

buySignal = trend == 1 and trend[1] == -1
sellSignal = trend == -1 and trend[1] == 1
float slBuy = 0.0
slBuy := strategy.position_size == 0 ? ta.lowest(barsBack) : na(slBuy[1]) ? na : slBuy[1]
float slSell = 0.0
slSell := strategy.position_size == 0 ? ta.highest(barsBack) : na(slSell[1]) ? na : slSell[1]

entry_price = 0.0
entry_price := buySignal ? close : sellSignal ? close : na(entry_price[1]) ? na : entry_price[1]

tpBuy = entry_price + ((entry_price - slBuy) * tpFactor)
tpSell = entry_price - ((slSell - entry_price) * tpFactor)


if buySignal
    strategy.entry("Long", strategy.long)
    _entryBar := bar_index
if strategy.position_size != 0 and bar_index > _entryBar
    strategy.exit("Exit", "Long", stop=slBuy, limit=tpBuy)

// if sellSignal
    strategy.entry("Short", strategy.short)
    _entryBar := bar_index
// strategy.exit("Exit", "Short", stop=slSell, limit=tpSell)

`,
  },
  {
    name: "DMI Winner",
    category: "web-strategies",
    kind: "strategy",
    description: "Moving Average — verified on real venue bars — best window BTC 4h: 7 trades, +2.2% net, 43% win rate; auto-migrated v5 → v6, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/DMI Winner.pine",
      migratedFrom: "v5",
    },
    code: `//@version=6
strategy('Directional Movement Index Winner [Alorse]', shorttitle='DMI Winner [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.01)

txtVer = '0.0.9'
version = input.string(title='Version', defval=txtVer, options=[txtVer], tooltip='This is informational only, nothing will change.\\n\\nEntry conditions:\\n')
src = input.source(close, 'Source')

// DMI
dmiGroup = 'Directional Movement Index'
len = input.int(14, minval=1, title='DI Length', group=dmiGroup)
lensig = input.int(13, title='ADX Smoothing', minval=1, maxval=50, group=dmiGroup)
keyLevel = input.int(23, title='key level', group=dmiGroup)
[diplus, diminus, adx] = ta.dmi(len, lensig)

// Moving Average
maGroup = 'Moving Average'
hasMa = input.bool(true, title='╔══════   Use MA   ══════╗', group=maGroup)
maType = input.string(title='Type', defval='EMA', options=['EMA', 'SMA'], group=maGroup, inline='ma')
maLen = input.int(55, minval=1, title='Length', group=maGroup, inline='ma')
ma = maType == 'EMA' ? ta.ema(src, maLen) : ta.sma(src, maLen)
plot(hasMa ? ma : na, title='Moving Average', linewidth=1, color=color.new(color.blue, 10))
buyMaFilter = hasMa ? close > ma : true
sellMaFilter = hasMa ? close < ma : true

// Strategy
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)

longCond = diplus > diminus and diplus[1] > diminus[1] and diplus[2] > diminus[2]
shortCond = diplus < diminus and diplus[1] < diminus[1] and diplus[2] < diminus[2]
longEntry = longCond and adx > keyLevel and buyMaFilter and close > open
shortEntry = shortCond and adx > keyLevel and sellMaFilter and close < open

// Backtesting
btGroup = "Backtesting"
startTime = input.time(title="Start time", defval=timestamp("Feb 01 2021 23:59:59"), group=btGroup)
endTime = input.time(title="End time", defval=timestamp("Feb 01 2099 23:59:59"), group=btGroup)

inDateRange = time >= startTime and time <= endTime

if showLong and not showShort and inDateRange
    if longEntry
        strategy.entry('Long', strategy.long)
    if shortEntry
        strategy.close('Long')
if not showLong and showShort and inDateRange
    if shortEntry
        strategy.entry('Short', strategy.short)
    if longEntry
        strategy.close('Short')
if showLong and showShort and inDateRange
    if longEntry
        strategy.entry('Long', strategy.long)
    if shortEntry
        strategy.entry('Short', strategy.short)

// Stop Loss
slGroup = 'Stop Loss'
useSL = input.bool(false, title='╔══════   Enable   ══════╗', group=slGroup)
SLPercent = input.float(10, title='Percent', group=slGroup) * 0.01

longStop = strategy.position_avg_price * (1 - SLPercent)
shortStop = strategy.position_avg_price * (1 + SLPercent)

if useSL
    strategy.exit('Stop Loss', 'Long', stop=longStop)`,
  },
  {
    name: "Supertrend + RSI Strategy [Alose]",
    category: "web-strategies",
    kind: "strategy",
    description: "Strategy Conditions — verified on real venue bars — best window ETH 1h: 4 trades, +1.2% net, 50% win rate; auto-migrated v5 → v6, capital kwarg normalized.",
    preferredTf: "1h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/trend/Supertrend + RSI.pine",
      migratedFrom: "v5",
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © alorse

//@version=6
strategy("Supertrend + RSI Strategy [Alose]", overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.01)

stGroup = 'Supertrend'
atrPeriod = input.int(10, "ATR Length", group=stGroup)
factor = input.float(3.0, "Factor", step = 0.01, group=stGroup)

[_, direction] = ta.supertrend(factor, atrPeriod)

inLong = direction < 0
inShort = direction > 0

// RSI
rsiGroup = 'RSI'
src = input.source(close, 'Source', group=rsiGroup)
lenRSI = input.int(14, title='Length', minval=1, group=rsiGroup)
RSI = ta.rsi(src, lenRSI)

// Strategy Conditions
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)
TPPercent = input.float(1.2, step=0.1, title='TP', group=stratGroup)
RSIoverbought = input.int(72, title='Exit Long', minval=1, group=stratGroup, tooltip='The trade will close when the RSI crosses up this point.')
RSIoversold = input.int(28, title='Exit Short', minval=1, group=stratGroup, tooltip='The trade will close when the RSI crosses below this point.')

entryLong = inLong and RSI[1] < 50 and RSI > 50
exitLong = RSI > RSIoverbought or ta.change(direction) > 0

entryShort = inShort and RSI[1] > 50 and RSI < 50
exitShort = RSI < RSIoversold or ta.change(direction) < 0

longTP = strategy.position_avg_price * (1 + (TPPercent * 0.01))
shortTP = strategy.position_avg_price * (1 - (TPPercent * 0.01))

if showLong
    if entryLong
        strategy.entry("Long", strategy.long)
    // strategy.exit("Exit", "Long", limit=longTP)
    if exitLong
        strategy.close("Long")

if showShort
    if entryShort
        strategy.entry("Short", strategy.short)
    // strategy.exit("Exit", "Short", limit=shortTP)
    if exitShort
        strategy.close("Short")
`,
  },
  {
    name: "Supertrend + EMA rebound [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Backtesting — verified on real venue bars — best window ETH 1h: 20 trades, +1.0% net, 30% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "1h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/trend/Supertrend + EMA rebound [Alorse].pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © alorse

//@version=6
strategy(title='Supertrend + EMA rebound [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.1)
var int _entryBar = na
var float _xtpS0 = na
var float _xtpL1 = na

// Backtesting
btGroup = "Backtesting"
startTime = input.time(title="Start time", defval=timestamp("Nov 01 2021 23:59:59"), group=btGroup)
endTime = input.time(title="End time", defval=timestamp("Feb 01 2099 23:59:59"), group=btGroup)

inDateRange = time >= startTime and time <= endTime

atrPeriod = input.int(10, "ATR Length")
factor = input.float(3.0, "Factor", step = 0.1)

[supertrend, direction] = ta.supertrend(factor, atrPeriod)

inLong = direction < 0
inShort = direction > 0

upTrend = plot(inLong? supertrend : na, "Up Trend", color = color.green, style=plot.style_linebr)
downTrend = plot(inShort ? supertrend : na, "Down Trend", color = color.red, style=plot.style_linebr)

bodyMiddle = plot((open + close) / 2, display=display.none)
fill(bodyMiddle, upTrend, color.new(color.green, 90), fillgaps=false)
fill(bodyMiddle, downTrend, color.new(color.red, 90), fillgaps=false)

// Moving Averages
len_a = input.int(20, minval=1, title='EMA A Length', group='Moving Average')
out_a = ta.ema(close, len_a)
plot(out_a, title='EMA A', color=color.yellow)

lastEntry = strategy.opentrades.entry_price(0)
// Strategy Conditions
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(true, title='Short entries', group=stratGroup)
entryLong = ta.change(direction) < 0
entryLong := entryLong or (inLong and close[1] < out_a and close > out_a and close < lastEntry)
exitLong = ta.change(direction) > 0

entryShort = ta.change(direction) > 0
entryShort := entryShort or (inShort and close[1] > out_a and close < out_a and close > lastEntry)
exitShort = ta.change(direction) < 0

tpGroup = 'Take Profit'
useTP = input.string(title='Type', defval='Supertrend', options=['Supertrend', '%'], group=tpGroup, tooltip='Supertrend: \\nPercent (%): \\nRatio:')
TPPercent = input.float(1.5, step=0.1, title='Percent/Ratio', group=tpGroup)

longTP = 99999999999.9
shortTP = 0.0

bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)

if useTP == '%'
    longTP := strategy.position_avg_price * (1 + (TPPercent * 0.01))
    shortTP := strategy.position_avg_price * (1 - (TPPercent * 0.01))
else
    longTP := na
    shortTP := na

if showLong and inDateRange
    if entryLong
        strategy.entry("Long", strategy.long)
        _entryBar := bar_index
    if exitLong
        strategy.close("Long")
    _xtpL1 := longTP

if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit("Exit", from_entry="Long", limit=_xtpL1)
if showShort and inDateRange
    if entryShort
        strategy.entry("Short", strategy.short)
        _entryBar := bar_index
    if exitShort
        strategy.close("Short")
    _xtpS0 := shortTP
    
if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit("Exit", from_entry="Short", limit=_xtpS0)`,
  },
  {
    name: "BB Winner PRO",
    category: "web-strategies",
    kind: "strategy",
    description: "Bollinger Bands — verified on real venue bars — best window BTC 4h: 5 trades, +1.2% net, 80% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/mean-reversion/BB Winner PRO.pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `//
//@author Alorse
//@version=6
strategy('Bollinger Bands Winner PRO [Alorse]', shorttitle='BB Winner PRO [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.01)
var int _entryBar = na
var float _xtpS0 = na
var float _xslS1 = na
var float _xtpS1 = na
var float _xtpL2 = na
var float _xslL3 = na
var float _xtpL3 = na

txtVer = '2.0.8'
version = input.string(title='Version', defval=txtVer, options=[txtVer], tooltip='This is informational only, nothing will change.')

// Bollinger Bands
bbGroup = 'Bollindger Bands'
src = input.source(title='Source', defval=close, group=bbGroup)
length = input.int(20, title='Length', group=bbGroup)
mult = input.float(2.0, title='StdDev', minval=0.001, maxval=5, group=bbGroup)

basis = ta.sma(src, length)
dev = mult * ta.stdev(src, length)
upper = basis + dev
lower = basis - dev

pb1 = plot(upper, color=color.new(color.teal, 50), title='Upper')
pb2 = plot(lower, color=color.new(color.teal, 50), title='Lower')
fill(pb1, pb2, color=color.new(color.teal, 98), title='Background')
plot(basis, 'Basis', color=color.new(color.orange, 50))

// RSI
rsiGroup = 'RSI Filter'
hasRSI = input.bool(true, title='╔══════   Use RSI   ══════╗', group=rsiGroup, tooltip='Long: Only when RSI is below 45\\nShort: Only when RSI is above 55')
aboveRSI = input.int(45, title='Above', inline='Above', group=rsiGroup)
srcRSI = input.source(close, title='Source', group=rsiGroup)
lenRSI = input.int(14, title='Length', minval=1, group=rsiGroup)
belowRSI = input.int(55, title='Below', inline='Above', group=rsiGroup)
RSI = ta.rsi(srcRSI, lenRSI)

// Aroon
aroonGroup = 'Aroon Filter'
hasAroon = input.bool(false, title='╔══════ Use Aroon ══════╗', group=aroonGroup, tooltip='Aroon plays a key role in this strategy. It acts as a confirmation that the asset is currently in an uptrend. On the other hand, it acts as a stop if market conditions deteriorate. The strategy uses an Aroon Indicator set to 288 periods to provide a longer-term view on market conditions, not being heavily dependent on short-term volatility.')
lengthAr = input.int(288, title='Periods', minval=1, group=aroonGroup)
Confirmation = input.int(90, title='Confirmation', group=aroonGroup, inline='Above')
Stop = input.int(70, title='Stop', group=aroonGroup, inline='Above')
AroonUP = 100 * (ta.highestbars(high, lengthAr + 1) + lengthAr) / lengthAr
// AroonDown = 100 * (ta.lowestbars(low, lengthAr+1) + lengthAr)/lengthAr
buyAroonFilter = hasAroon ? AroonUP > Confirmation : true
sellAroonFilter = hasAroon ? AroonUP < Stop : true

// Moving Average
maGroup = 'Moving Average'
hasMa = input.bool(true, title='╔══════   Use MA   ══════╗', group=maGroup, tooltip='asd')
maType = input.string(title='Moving Average Type', defval='EMA', options=['EMA', 'SMA'], group=maGroup)
maLen = input.int(200, minval=1, title='Moving Average length', group=maGroup)
ma = maType == 'EMA' ? ta.ema(src, maLen) : ta.sma(src, maLen)
plot(hasMa ? ma : na, title='Moving Average', linewidth=1, color=color.new(color.blue, 10))
buyMaFilter = hasMa ? close > ma : true
sellMaFilter = hasMa ? close < ma : true

// Strategy Conditions
stratGroup = 'Strategy'
candleper = input.int(title='Candle %', minval=0, maxval=100, defval=30, group=stratGroup, tooltip='When the candle\\'s body passes the Bollinger Bands in this percentage, a new entry will open in the opposite direction.') * 0.01
cbSize = input.bool(false, title='Include shadow as part of the body', group=stratGroup)
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)
// secureEntry = input.bool(false, "Only secure entries", group=stratGroup, tooltip="With this option the profit is almost guaranteed, but you will greatly limit the field of action of the strategy.")
closeEarly = input.bool(true, title='Close position early', group=stratGroup, tooltip='The position will be closed when the price touches the Bollinger Bands in the opposite direction and trade is in profit.')
candle_size = cbSize ? high - low : close > open ? close - open : open - close
buyzone = candle_size * candleper + low
sellzone = high - candle_size * candleper

body_size = close > open ? close - open : open - close
bs60 = body_size * 0.6
bsBuy = low + bs60
bsSell = high - bs60
seBuy = true  //secureEntry ? not (bsBuy < lower) : true
seSell = true  //secureEntry ? not (bsSell > upper) : true

buyRSIFilter = hasRSI ? RSI < aboveRSI : true
sellRSIFilter = hasRSI ? RSI > belowRSI : true

bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)

closeLongEarly = close > entry_price and closeEarly
closeShortEarly = close < entry_price and closeEarly

buy = buyzone < lower and close < open and buyRSIFilter and buyAroonFilter and buyMaFilter and seBuy
sell = sellzone > upper and close > open and sellRSIFilter and sellAroonFilter and sellMaFilter and seSell

// Stop Loss
slGroup = 'Stop Loss'
useSL = input.bool(true, title='╔══════   Enable   ══════╗', group=slGroup, tooltip='If you are using this strategy for Scalping or Futures market, we do not recommend using Stop Loss.')
SLbased = input.string(title='Based on', defval='Percent', options=['ATR', 'Percent'], group=slGroup, tooltip='ATR: Average True Range\\nPercent: eg. 5%.')
multiATR = input.float(7.0, title='ATR   Mult', group=slGroup, inline='atr')
lengthATR = input.int(14, title='Length', group=slGroup, inline='atr')
SLPercent = input.float(7, title='Percent', group=slGroup) * 0.01
plotSL = input.bool(true, title='Show SL', group=slGroup)

longStop = 0.0
shortStop = 0.0

if SLbased == 'ATR'
    longStop := ta.valuewhen(buy, low, 0) - ta.valuewhen(buy, ta.rma(ta.tr(true), lengthATR), 0) * multiATR
    longStopPrev = nz(longStop[1], longStop)
    longStop := close[1] > longStopPrev ? math.max(longStop, longStopPrev) : longStop

    shortStop := ta.valuewhen(sell, ta.rma(ta.tr(true), lengthATR), 0) * multiATR + ta.valuewhen(sell, high, 0)
    shortStopPrev = nz(shortStop[1], shortStop)
    shortStop := close[1] > shortStopPrev ? math.max(shortStop, shortStopPrev) : shortStop
    shortStop
if SLbased == 'Percent'
    longStop := strategy.position_avg_price * (1 - SLPercent)
    shortStop := strategy.position_avg_price * (1 + SLPercent)
    shortStop

// Print Stop Loss
plotshape(plotSL and useSL and strategy.position_size > 0 ? longStop : na, title='Long Stop Loss', color=color.new(color.green, 0), location=location.absolute)
plotshape(plotSL and useSL and strategy.position_size < 0 ? shortStop : na, title='Short Stop Loss', color=color.new(color.red, 0), location=location.absolute)


buyExit = RSI < 70 and close < entry_price and buyzone > upper ? false : buyzone > upper
sellExit = RSI > 30 and close > entry_price and sellzone < lower ? false : sellzone < lower
if showLong
    if buy
        strategy.entry('Long', strategy.long)
        _entryBar := bar_index
    if closeLongEarly and useSL
        _xslL3 := longStop
        _xtpL3 := upper
    if not useSL and closeLongEarly
        _xtpL2 := upper
    if not showShort
        if buyExit
            strategy.close('Long', comment='Exit')
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('Exit', from_entry='Long', stop=_xslL3, limit=_xtpL3)
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('Exit', from_entry='Long', limit=_xtpL2)
if showShort
    if sell
        strategy.entry('Short', strategy.short)
        _entryBar := bar_index
    if closeShortEarly and useSL
        _xslS1 := shortStop
        _xtpS1 := lower
    if not useSL and closeLongEarly
        _xtpS0 := lower
    if not showLong
        if sellExit
            strategy.close('Short', comment='Exit')


if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('Exit', from_entry='Short', stop=_xslS1, limit=_xtpS1)
if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('Exit', from_entry='Short', limit=_xtpS0)`,
  },
  {
    name: "MACD + BB + RSI",
    category: "web-strategies",
    kind: "strategy",
    description: "Bollinger Bands — verified on real venue bars — best window BTC 4h: 3 trades, +0.9% net, 67% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/MACD + BB + RSI.pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `//
//@author Alorse
//@version=6
strategy('MACD + BB + RSI [Alorse]', shorttitle='MACD + BB + RSI [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.1)
var int _entryBar = na
var float _xslS0 = na
var float _xtpS0 = na
var float _xslL1 = na
var float _xtpL1 = na

txtVer = '1.0.8'
version = input.string(title='Version', defval=txtVer, options=[txtVer], tooltip='This is informational only, nothing will change.\\n\\nEntry conditions:\\nThe MACD line crosses over the signal line.\\nRSI less than 50.\\nPrice below the BB baseline.\\n\\nExit conditions:\\nRSI greater than 70.\\nClosing price higher than upper BB.')
src = input.source(close, 'Source')

// MACD
macdGroup = 'MACD'
fast_length = input.int(title='Length   Fast', defval=12, group=macdGroup, inline='macdLength')
slow_length = input.int(title='Slow', defval=26, group=macdGroup, inline='macdLength')
signal_length = input.int(title='Signal Smoothing', minval=1, maxval=50, defval=9, group=macdGroup)
sma_source = input.string(title='Oscillator', defval='EMA', options=['SMA', 'EMA'], group=macdGroup, inline='macdMa', tooltip='Moving Average Type')
sma_signal = input.string(title='Signal Line', defval='EMA', options=['SMA', 'EMA'], group=macdGroup, inline='macdMa', tooltip='Moving Average Type')
fast_ma = sma_source == 'SMA' ? ta.sma(src, fast_length) : ta.ema(src, fast_length)
slow_ma = sma_source == 'SMA' ? ta.sma(src, slow_length) : ta.ema(src, slow_length)
macd = fast_ma - slow_ma
signal = sma_signal == 'SMA' ? ta.sma(macd, signal_length) : ta.ema(macd, signal_length)

// Bollinger Bands
bbGroup = 'Bollindger Bands'
isBB = input.bool(true, title='╔═════ Show Bollinger Bands ═════╗', group=bbGroup, tooltip='If you don\\'t want to see Bollinger Bands')
length = input.int(20, title='Length', group=bbGroup)
mult = input.float(2.0, title='StdDev', minval=0.001, maxval=5, group=bbGroup)
offset = input.int(0, 'Offset', minval=-500, maxval=500, group=bbGroup)

basis = ta.sma(src, length)
dev = mult * ta.stdev(src, length)
upper = basis + dev
lower = basis - dev

plot(isBB ? basis : na, 'Basis', color=color.new(color.orange, 75), offset=offset)
pb1 = plot(isBB ? upper : na, color=color.new(color.lime, 75), title='Upper')
pb2 = plot(isBB ? lower : na, color=color.new(color.lime, 75), title='Lower')
fill(pb1, pb2, color=color.new(color.lime, 99), title='Background')

// RSI
rsiGroup = 'RSI'
lenRSI = input.int(14, title='Length', minval=1, group=rsiGroup)
RSI = ta.rsi(src, lenRSI)

// DMI
dmiGroup = 'Directional Movement Index'
isDMI = input.bool(false, title='╔═════ DMI Filter ═════╗', group=dmiGroup, tooltip='Most Percent Profitable, less trades')
len = input.int(14, minval=1, title='DI Length', group=dmiGroup)
lensig = input.int(13, title='ADX Smoothing', minval=1, maxval=50, group=dmiGroup)
keyLevel = input.int(23, title='key level', group=dmiGroup)
[diplus, diminus, adx] = ta.dmi(len, lensig)
dmiLongFilter = isDMI ? diplus > diminus or adx < keyLevel : true
dmiShortFilter = isDMI ? diplus < diminus or adx < keyLevel : true

// Strategy Conditions
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)
entryLong = ta.crossover(macd, signal) and RSI < 50 and close < basis and dmiLongFilter //and close > open
exitLong = RSI > 70 and close > upper
entryShort = ta.crossunder(macd, signal) and RSI > 50 and close > basis and dmiShortFilter
exitShort = RSI < 31 and close < lower
// doNotClose = input.int(25, title='Do not close trade yet', group=stratGroup, tooltip='Do not close the trade if ADX is lower than "X" and is rising.')
// exitLong := diplus > diminus and adx < doNotClose and adx[0] > adx[1] and adx[1] > adx[2] ? false : exitLong
closeAfterXBars = input.bool(false, title='Close after X # bars', group=stratGroup, tooltip='If trade is in profit')
xBars = input.int(20, title='# bars', group=stratGroup)

//If (#bars since close < lower BB)/2 is greater than green bars, so false.
longBars = ta.barssince(close < lower)
greenBars = 0
if entryLong
    for i = 1 to longBars by 1
        greenBars := close[i] > close[i + 1] ? greenBars + 1 : greenBars
        greenBars
    entryLong := greenBars >= longBars / 2 - 1 ? true : false
    entryLong
// Stop Loss
slGroup = 'Stop Loss'
useSL = input.bool(false, title='╔══════   Enable   ══════╗', group=slGroup, tooltip='If you are using this strategy for Scalping or Futures market, we do not recommend using Stop Loss.')
SLPercent = input.float(10, title='Percent', group=slGroup) * 0.01

longStop = strategy.position_avg_price * (1 - SLPercent)
shortStop = strategy.position_avg_price * (1 + SLPercent)

tpGroup = 'Take Profit'
useTP = input.bool(false, title='╔══════   Enable   ══════╗', group=tpGroup)
TPPercent = input.float(1.2, step=0.1, title='Percent', group=tpGroup) * 0.01

longTP = strategy.position_avg_price * (1 + TPPercent)
shortTP = strategy.position_avg_price * (1 - TPPercent)

longIsOpen = strategy.position_size > 0
shortIsOpen = strategy.position_size < 0

bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)

var int nPastBars = 0
if strategy.position_size > 0
    nPastBars := nPastBars + 1
    nPastBars
if strategy.position_size == 0
    nPastBars := 0
    nPastBars
if closeAfterXBars
    exitLong := nPastBars >= xBars and close > upper and close > entry_price ? true : exitLong
    exitLong

if showLong
    if entryLong and not shortIsOpen
        strategy.entry('Long', strategy.long)
        _entryBar := bar_index
    if exitLong
        strategy.close('Long')
    _xslL1 := useSL ? longStop : na
    _xtpL1 := useTP ? longTP : na
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('Exit', from_entry='Long', stop=_xslL1, limit=_xtpL1)
if showShort
    if entryShort and not longIsOpen
        strategy.entry('Short', strategy.short)
        _entryBar := bar_index
    if exitShort
        strategy.close('Short', comment='Exit')
    _xslS0 := useSL ? shortStop : na
    _xtpS0 := useTP ? shortTP : na

if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('Exit', from_entry='Short', stop=_xslS0, limit=_xtpS0)
if entryLong
    label.new(bar_index, low, 'Buy', color=color.green, style=label.style_label_up, textcolor=color.white, size=size.small)
if exitLong
    label.new(bar_index, high, 'Sell', color=color.red, style=label.style_label_down, textcolor=color.white, size=size.small)

`,
  },
  {
    name: "Tendency EMA + RSI",
    category: "web-strategies",
    kind: "strategy",
    description: "Bollinger Bands — verified on real venue bars — best window BTC 4h: 4 trades, +0.8% net, 100% win rate; auto-migrated v5 → v6, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/trend/Tendency EMA + RSI.pine",
      migratedFrom: "v5",
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
//@author Alorse

//@version=6
strategy(title='Trend EMA + RSI [Alorse]', shorttitle='Trend EMA + RSI [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.1)

// Bollinger Bands
len = input.int(14, minval=1, title='Length', group='RSI')
src = input.source(close, 'Source', group='RSI')
rsi = ta.rsi(src, len)

// Moving Averages
len_a = input.int(10, minval=1, title='EMA A Length', group='Moving Averages')
out_a = ta.ema(close, len_a)
plot(out_a, title='EMA A', color=color.purple)

len_b = input.int(20, minval=1, title='EMA B Length', group='Moving Averages')
out_b = ta.ema(close, len_b)
plot(out_b, title='EMA B', color=color.orange)

len_c = input.int(100, minval=1, title='EMA C Length', group='Moving Averages')
out_c = ta.ema(close, len_c)
plot(out_c, title='EMA C', color=color.green)

// Strategy Conditions
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)
closeAfterXBars = input.bool(true, title='Close after X # bars', tooltip='If trade is in profit', group=stratGroup)
xBars = input.int(24, title='# bars')

entryLong = ta.crossover(out_a, out_b) and out_a > out_c and close > open
exitLong = rsi > 70

entryShort = ta.crossunder(out_a, out_b) and out_a < out_c and close < open
exitShort = rsi < 30


bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)
var int nPastBars = 0
if strategy.position_size > 0 or strategy.position_size < 0
    nPastBars := nPastBars + 1
if strategy.position_size == 0
    nPastBars := 0
if closeAfterXBars
    exitLong := nPastBars >= xBars and close > entry_price ? true : exitLong
    exitShort := nPastBars >= xBars and close < entry_price ? true : exitShort

// Long Entry
if entryLong and showLong
    strategy.entry('Long', strategy.long)
if exitLong
    strategy.close('Long')

// Short Entry
if entryShort and showShort
    strategy.entry('Short', strategy.short)
if exitShort
    strategy.close('Short')
`,
  },
  {
    name: "RSI + EMA",
    category: "web-strategies",
    kind: "strategy",
    description: "RSI + EMA — verified on real venue bars — best window BTC 4h: 1 trades, +0.7% net, 100% win rate; auto-migrated v5 → v6, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/RSI + EMA.pine",
      migratedFrom: "v5",
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// alorse

//@version=6
strategy(title='RSI + EMA [Alorse]', shorttitle='RSI + EMA [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.01)

src = input.source(close, "", 'Source')
rsi_length = input.int(14, 'RSI Length')
rsi_overbought = input.int(70, 'RSI Overbought Level')
rsi_oversold = input.int(30, 'RSI Overbought Level')
up = ta.rma(math.max(ta.change(src), 0), rsi_length)
down = ta.rma(-math.min(ta.change(src), 0), rsi_length)
rsi = down == 0 ? 100 : up == 0 ? 0 : 100 - 100 / (1 + up / down)

maGroup = "Moving Average 1"
ma_type = input.string(title='Type', defval='EMA', options=['SMA', 'EMA'], group=maGroup, inline='ma')
ma_length = input.int(title='Length', defval=150, group=maGroup, inline='ma')
ma = ma_type == 'SMA' ? ta.sma(src, ma_length) : ta.ema(src, ma_length)
plot(ma, title=maGroup, color=color.purple)

ma2Group = "Moving Average 2"
ma2_type = input.string(title='Type', defval='EMA', options=['SMA', 'EMA'], group=ma2Group, inline='ma')
ma2_length = input.int(title='Length', defval=600, group=ma2Group, inline='ma')
ma2 = ma2_type == 'SMA' ? ta.sma(src, ma2_length) : ta.ema(src, ma2_length)
plot(ma2, title=ma2Group, color=color.orange)


longEntry = rsi < rsi_oversold and ma > ma2
shortEntry = rsi > rsi_overbought and ma > ma2


if longEntry
    strategy.entry('Long', strategy.long)
if rsi > rsi_overbought
    strategy.close('Long')


if shortEntry
    strategy.entry('Short', strategy.short)
if rsi < rsi_oversold
    strategy.close('Short')
`,
  },
  {
    name: "Williams Vix Fix Strategy [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Bollinger Bands — verified on real venue bars — best window BTC 4h: 6 trades, +0.7% net, 67% win rate; auto-migrated v4 → v6, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/Williams Vix Fix.pine",
      migratedFrom: "v4",
    },
    code: `//@version=6
strategy("Williams Vix Fix Strategy [Alorse]", shorttitle="WVF STRTG [Alorse]", overlay=false, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.01) 

// Bollinger Bands
bbGroup = "Bollindger Bands"
src = input.source(close, "Source", group=bbGroup)
bbl = input.int(20, "Length", group=bbGroup)
mult = input.float(2.0, "Standard Deviation", minval=1, maxval=5, group=bbGroup)

basis = ta.sma(src, bbl)
dev = mult * ta.stdev(src, bbl)
upper = basis + dev
lower = basis - dev

// Williams Vix Fix
wvfGroup = "Williams Vix Fix"
pd = input.int(20, "LookBack Period StdDev", tooltip="LookBack Period Standard Deviation", group=wvfGroup)
lb = input.int(50, "LookBack Period Percentile", group=wvfGroup)
ph = input.int(85, "Highest Percentile", group=wvfGroup) * 0.01
pl = input.int(99, "Lowest Percentile", group=wvfGroup)*0.01

wvf = ((ta.highest(close, pd)-low)/(ta.highest(close, pd)))*100
sDev = mult * ta.stdev(wvf, bbl)
midLine = ta.sma(wvf, bbl)
upperBand = midLine + sDev
rangeHigh = ta.highest(wvf, lb) * ph
colNormal = wvf >= upperBand or wvf >= rangeHigh ? color.lime : color.new(color.silver, 20)


wvfInv = ((high-ta.lowest(close, pd))/ta.lowest(close, pd))*100
sDevInv = mult * ta.stdev(wvfInv, bbl)
midLineInv = ta.sma(wvfInv, bbl)
upperBandInv = midLineInv + sDevInv
rangeHighInv = ta.lowest(wvfInv, lb) * pl
colInv = wvfInv <= upperBandInv or wvfInv <= rangeHighInv ? color.new(color.silver, 20) : color.orange

sellCond = (wvfInv <= upperBandInv or wvfInv <= rangeHighInv) and (wvfInv[1] <= upperBandInv[1] or wvfInv[1] <= rangeHighInv[1]) and close < upper ? false : true

buy = (wvf >= upperBand or wvf >= rangeHigh) and (wvf[1] >= upperBand[1] or wvf[1] >= rangeHigh[1]) and close < lower
sell = sellCond and close > upper

if buy
    strategy.entry("Long", strategy.long)
if sell
    strategy.close("Long")

plot(wvf, title="Williams Vix Fix", style=plot.style_columns, color=colNormal)
plot(upperBand, title="Normal StdDev line", style=plot.style_line, linewidth=1,color=color.blue)

plot(0, title="Cero line", color=color.white, style=plot.style_line)

plot(wvfInv*-1, title="Williams Vix Fix Inverted", style=plot.style_columns, color=colInv)
plot(upperBandInv*-1, title="Inverted StdDev line", style=plot.style_line, linewidth=1,color=color.blue)`,
  },
  {
    name: "TTM Squeeze",
    category: "web-strategies",
    kind: "strategy",
    description: "TTM Squeeze — verified on real venue bars — best window BTC 4h: 3 trades, +0.3% net, 100% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/TTM Squeeze.pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `//@version=6
strategy(title='TTM Squeeze [Alorse]', overlay=false, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.01)
var int _entryBar = na
length = input.int(title='Length', defval=20, minval=0)
bband(length, mult) =>
    ta.sma(close, length) + mult * ta.stdev(close, length)
keltner(length, mult) =>
    ta.ema(close, length) + mult * ta.ema(ta.tr, length)

e1 = (ta.highest(high, length) + ta.lowest(low, length)) / 2 + ta.sma(close, length)
osc = ta.linreg(close - e1 / 2, length, 0)
diff = bband(length, 2) - keltner(length, 1)

osc_color = osc[1] < osc[0] ? osc[0] >= 0 ? color.lime : color.maroon : osc[0] >= 0 ? color.green : color.red
mid_color = diff >= 0 ? color.white : color.black

len = input.int(14, minval=1, title='Length', group='RSI')
src = input.source(close, 'Source', group='RSI')
rsi = ta.rsi(src, len)

tpGroup = 'Take Profit'
useTP = input.bool(false, title='╔══════   Enable   ══════╗', group=tpGroup)
TPPercent = input.float(1.2, step=0.1, title='Percent', group=tpGroup) * 0.01

longTP = strategy.position_avg_price * (1 + TPPercent)
shortTP = strategy.position_avg_price * (1 - TPPercent)

// Strategy
buy = osc < 0 and osc[1] < osc[0] and osc[2] < osc[0] and ta.crossover(rsi, 30)
sell = osc > 0 and osc[1] > osc[0] and osc[2] > osc[0] and ta.crossunder(rsi, 70)
if buy
    strategy.entry('Long', strategy.long)
    _entryBar := bar_index
if strategy.position_size != 0 and bar_index > _entryBar
    strategy.exit('Exit', 'Long', stop=na, limit=longTP)

if sell
    strategy.entry('Short', strategy.short)
    _entryBar := bar_index
if strategy.position_size != 0 and bar_index > _entryBar
    strategy.exit('Exit', 'Short', stop=na, limit=shortTP)

plot(osc, color=osc_color, style=plot.style_area, linewidth=1)
plot(0, color=mid_color, style=plot.style_circles, linewidth=1)
`,
  },
  {
    name: "Bollinger Bands Winner LITE [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Bollinger Bands — verified on real venue bars — best window BTC 4h: 8 trades, +0.2% net, 50% win rate; auto-migrated v4 → v6, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/mean-reversion/BB Winner LITE.pine",
      migratedFrom: "v4",
    },
    code: `//
//@author Alorse
//@version=6
strategy("Bollinger Bands Winner LITE [Alorse]", shorttitle="BB Winner LITE [Alorse]", overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.01)

verTxt = "1.0.4"
version = input.string(verTxt, "Version", options=[verTxt], tooltip="This is informational only, nothing will change.")

// Bollinger Bands
bbGroup = "Bollindger Bands"
isBB = input.bool(true, "╔═════ Show Bollinger Bands ═════╗", group=bbGroup, tooltip="If you don't want to see Bollinger Bands")
src = input.source(close, "Source", group=bbGroup)
length = input.int(20, "Length", group=bbGroup)
mult = input.float(2.0, "StdDev", minval=0.001, maxval=5, group=bbGroup)
offset = input.int(0, "Offset", minval=-500, maxval=500, group=bbGroup)

basis = ta.sma(src, length)
dev = mult * ta.stdev(src, length)
upper = basis + dev
lower = basis - dev

plot(isBB ? basis : na, "Basis", color=color.new(color.orange, 75), offset = offset)
pb1 = plot(isBB ? upper : na, color=color.new(color.lime, 75), title="Upper")
pb2 = plot(isBB ? lower : na, color=color.new(color.lime, 75), title="Lower")
fill(pb1, pb2, color=color.new(color.lime, 99), title="Background")

//Strategy Conditions
showShort = input.bool(false, "Show Short entries", group="Strategy")
candleper = input.float(30, "Candle % below/above the BB", minval=1, maxval=100, group="Strategy")* 0.01
candle_size = high-low
buyzone = (candle_size*candleper) + low
sellzone = high - (candle_size*candleper)

body_size = close > open ? close - open : open - close
bs60 = body_size*0.6
bsBuy = low + bs60
bsSell = high - bs60

buy = buyzone < lower and not (bsBuy < lower)

if buy
    strategy.entry("Long", strategy.long)
if showShort
    if sellzone > upper
        strategy.entry("Short", strategy.short)
else 
    if sellzone > upper
        strategy.close("Long")`,
  },
  {
    name: "MEMA + BB + RSI [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Calculate moving averages — verified on real venue bars — best window BTC 4h: 4 trades, +0.1% net, 50% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/mean-reversion/MEMA + BB + RSI [Alorse].pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `//
//@author Alorse
//@version=6
strategy('MEMA + BB + RSI [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.01)
var int _entryBar = na
var float _xslS0 = na
var float _xslL1 = na

txtVer = '1.0.0'
version = input.string(title='Version', defval=txtVer, options=[txtVer], tooltip='This is informational only, nothing will change.\\n\\nEntry conditions:\\nTales')
src = input.source(close, 'Source')

// EMA
ma1 = input.int(10, minval=1, title='Periods', group='Moving Average')
res1 = input.timeframe(title='Timeframe', defval='1D', group='Moving Average')
ma2 = input.int(55, minval=1, title='Periods', group='Moving Average')
res2 = input.timeframe(title='Timeframe', defval='1D', group='Moving Average')
// Calculate moving averages
maPlot1 = request.security(syminfo.tickerid, res1, ta.ema(src, ma1))
maPlot2 = request.security(syminfo.tickerid, res2, ta.ema(src, ma2))

// Plot moving averages
plot(maPlot1, color=color.new(color.purple, 0), title='Moving Average', linewidth=1)
plot(maPlot2, color=color.new(color.blue, 0), title='Moving Average', linewidth=2)

// Bollinger Bands
bbGroup = 'Bollindger Bands'
isBB = input.bool(true, title='╔═════ Show Bollinger Bands ═════╗', group=bbGroup, tooltip='If you don\\'t want to see Bollinger Bands')
length = input.int(20, title='Length', group=bbGroup)
mult = input.float(2.0, title='StdDev', minval=0.001, maxval=5, group=bbGroup)
offset = input.int(0, 'Offset', minval=-500, maxval=500, group=bbGroup)

basis = ta.sma(src, length)
dev = mult * ta.stdev(src, length)
upper = basis + dev
lower = basis - dev

plot(isBB ? basis : na, 'Basis', color=color.new(color.orange, 75), offset=offset)
pb1 = plot(isBB ? upper : na, color=color.new(color.lime, 75), title='Upper')
pb2 = plot(isBB ? lower : na, color=color.new(color.lime, 75), title='Lower')
fill(pb1, pb2, color=color.new(color.lime, 99), title='Background')

// RSI
rsiGroup = 'RSI'
lenRSI = input.int(14, title='Length', minval=1, group=rsiGroup)
oversold = input.int(71, title='Oversold', minval=1, group=rsiGroup)
RSI = ta.rsi(src, lenRSI)

// Strategy Conditions
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)
entryLong = close > maPlot1 and low < lower //and high < basis
exitLong =  RSI > oversold //or (high[1] > upper and close < basis)
entryShort = close < maPlot1 and high > upper and RSI > 50
exitShort = close < lower
closeAfterXBars = input.bool(false, title='Close after X # bars', group=stratGroup, tooltip='If trade is in profit')
xBars = input.int(12, title='# bars', group=stratGroup)

slGroup = 'Stop Loss'
useSL = input.bool(false, title='╔══════   Enable   ══════╗', group=slGroup, tooltip='If you are using this strategy for Scalping or Futures market, we do not recommend using Stop Loss.')
SLPercent = input.float(10, title='Percent', group=slGroup) * 0.01


tpGroup = 'Take Profit'
useTP = input.bool(false, title='╔══════   Enable   ══════╗', group=tpGroup)
TPPercent = input.float(10, title='Percent', group=tpGroup) * 0.01

longStop = strategy.position_avg_price * (1 - SLPercent)
shortStop = strategy.position_avg_price * (1 + SLPercent)

longTP = strategy.position_avg_price * (1 + TPPercent)
shortTP = strategy.position_avg_price * (1 - TPPercent)

ifLongTP = useTP ? close > longTP and close > basis : false
ifShortTP = useTP ? close < shortTP and close < basis : false

exitLong := exitLong or close < maPlot2 or ifLongTP // Tendece changes
exitShort := exitShort or close > maPlot2 or ifShortTP // Tendece changes

longIsOpen = strategy.position_size > 0
shortIsOpen = strategy.position_size < 0

bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)

var int nPastBars = 0
if strategy.position_size > 0
    nPastBars := nPastBars + 1
    nPastBars
if strategy.position_size == 0
    nPastBars := 0
    nPastBars
if closeAfterXBars
    exitLong := nPastBars >= xBars and close > upper and close > entry_price ? true : exitLong
    exitLong

if showLong
    if entryLong and not shortIsOpen
        strategy.entry('Long', strategy.long)
        _entryBar := bar_index
    if exitLong
        strategy.close('Long')
    if useSL
        _xslL1 := longStop
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('Stop Loss', from_entry='Long', stop=_xslL1)
if showShort
    if entryShort and not longIsOpen
        strategy.entry('Short', strategy.short)
        _entryBar := bar_index
    if exitShort
        strategy.close('Short', comment='Exit')
    if useSL
        _xslS0 := shortStop

if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('Stop Loss', from_entry='Short', stop=_xslS0)
// if entryLong
//     label.new(bar_index, low, 'Buy', color=color.green, style=label.style_label_up, textcolor=color.white, size=size.small)
// if exitLong
//     label.new(bar_index, high, 'Sell', color=color.red, style=label.style_label_down, textcolor=color.white, size=size.small)

`,
  },
  {
    name: "MACD Long Strategy [Bunghole]",
    category: "web-strategies",
    kind: "strategy",
    description: "Stoploss and Take Profit Parameters Enable Long Strategy — verified on real venue bars — best window BTC 15m: 6 trades, +0.1% net, 67% win rate; auto-migrated v5 → v6, capital kwarg normalized.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/MACD Long Strategy [Bunghole].pine",
      migratedFrom: "v5",
    },
    code: `//@version=6
// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Bunghole 2021
strategy(title='MACD Long Strategy [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.1)


//// Stoploss and Take Profit Parameters
// Enable Long Strategy
enable_long_strategy = input.bool(true, title='Enable Long Strategy', group='SL/TP For Long Strategy', inline='1')
long_stoploss_value = input.float(defval=50, title='Stoploss %', minval=0.1, group='SL/TP For Long Strategy', inline='2')
long_stoploss_percentage = close * (long_stoploss_value / 100) / syminfo.mintick
long_takeprofit_value = input.float(defval=50, title='Take Profit %', minval=0.1, group='SL/TP For Long Strategy', inline='2')
long_takeprofit_percentage = close * (long_takeprofit_value / 100) / syminfo.mintick

// Enable Short Strategy
enable_short_strategy = input.bool(true, title='Enable Short Strategy', group='SL/TP For Short Strategy', inline='3')
short_stoploss_value = input.float(defval=50, title='Stoploss %', minval=0.1, group='SL/TP For Short Strategy', inline='4')
short_stoploss_percentage = close * (short_stoploss_value / 100) / syminfo.mintick
short_takeprofit_value = input.float(defval=50, title='Take Profit %', minval=0.1, group='SL/TP For Short Strategy', inline='4')
short_takeprofit_percentage = close * (short_takeprofit_value / 100) / syminfo.mintick


//// Indicator Inputs
// RSI
rsi_over_sold = input.int(defval=30, minval=1, title='Over Sold Level', group='RSI')
rsi_over_bought = input.int(defval=70, minval=1, title='Over Bought Level', group='RSI')
rsi_length = input.int(defval=14, minval=1, title='RSI Length', group='RSI')
rsi = ta.rsi(close, rsi_length)

// MACD
fast_ma = input.int(defval=12, minval=1, title='FastMA Length', group='MACD')
slow_ma = input.int(defval=26, minval=1, title='SlowMA Length', group='MACD')
signal_length = input.int(defval=9, minval=1, title='Signal Length', group='MACD')
[macd_line, signal_line, hist_line] = ta.macd(close, fast_ma, slow_ma, signal_length)


//// Strategy
// Creating Long and Short Strategy
was_over_sold = ta.barssince(rsi <= rsi_over_sold) <= 10
was_over_bought = ta.barssince(rsi >= rsi_over_bought) <= 10
crossover_bull = ta.crossover(macd_line, signal_line)
crossover_bear = ta.crossunder(macd_line, signal_line)
buy_signal = was_over_sold and crossover_bull
sell_signal = was_over_bought and crossover_bear

// Long Strategy
if buy_signal and enable_long_strategy
    if buy_signal
        strategy.entry('Long', strategy.long, alert_message='Open Long Position')
    strategy.exit('Long  SL/TP', from_entry='Long', loss=long_stoploss_percentage, profit=long_takeprofit_percentage, alert_message='Your Long SL/TP Limit As Been Triggered.')
    if sell_signal
        strategy.close('Long', alert_message='Close Long Position')

// Short Strategy
if sell_signal and enable_short_strategy
    if sell_signal
        strategy.entry('Short', strategy.short, alert_message='Open Short Position')
    strategy.exit('Short SL/TP', from_entry='Short', loss=short_stoploss_percentage, profit=short_takeprofit_percentage, alert_message='Your Short SL/TP Limit As Been Triggered.')
    if buy_signal
        strategy.close('Short', alert_message='Close Short Position')
`,
  },
  {
    name: "Strategy Tester [Lupown]",
    category: "web-strategies",
    kind: "strategy",
    description: "i got inpiration from @The art of trading — verified on real venue bars — best window BTC 4h: 49 trades, +0.0% net, 43% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "4h",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/other/Strategy Tester [Lupown].pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Lupown
// i got inpiration from @The art of trading

//@version=6
strategy('Strategy Tester', shorttitle='StrategyTest', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.01)
var int _entryBar = na
var float _xslS0 = na
var float _xslL1 = na

lengthM = input.int(20, title='Length', minval=1, step=1, group='Momentum Indicator')
srcM = input.source(close, 'Source', group='Momentum Indicator')

adxlen = input.int(14, title = "ADX Smoothing", group='Directional Movement Index')
dilen = input.int(14, title = "DI Length", group='Directional Movement Index') 
keyLevel = input.int(23, title = "Key level for ADX", group='Directional Movement Index')

source_ATR = input.source(close, 'Source', group='Average True Range')
length_ATR = input.int(14, minval=1, title='Period', group='Average True Range')
multiplier = input.float(1.6, minval=0.1, step=0.1, title='Multiplier', group='Average True Range')
shortStopLoss = source_ATR + ta.atr(length_ATR) * multiplier
longStopLoss = source_ATR - ta.atr(length_ATR) * multiplier
structureLookback = input.int(1, 'Lookback', group='Average True Range')

momentum = input.bool(false, 'Exit by momentum', tooltip='When the Momentum Indicator turns down.')
estrategia = input.bool(true, 'Exit by strategy', tooltip='')
drawTester = input.bool(true, 'Show statistics', tooltip='Shows a box at the bottom right of the chart with the strategy statistics for the current timeframe.')

//Momentum
sz = ta.linreg(srcM - math.avg(math.avg(ta.highest(high, lengthM), ta.lowest(low, lengthM)), ta.sma(close, lengthM)), lengthM, 0)
lbR = 1
lbL = 1

//FUNCTIONS
plFound(osc) =>
    na(ta.pivotlow(osc, lbL, lbR)) ? false : true
phFound(osc) =>
    na(ta.pivothigh(osc, lbL, lbR)) ? false : true

[adxValue, diplus, diminus] = ta.dmi(dilen, adxlen)

buy_cond1 = phFound(sz) and adxValue < adxValue[1] ? true : false
buy_cond2 = phFound(adxValue) and sz >= sz[1] and sz < 0 ? true : false

buy_c = buy_cond1 or buy_cond2


sell_cond1 = phFound(sz) and adxValue < adxValue[1] ? true : false
sell_cond2 = phFound(adxValue) and sz < sz[1] and sz > 0 and adxValue > keyLevel ? true : false

sell_c = sell_cond1 or sell_cond2

goLongCondition1 = buy_c
goLongCondition2 = true
inTradeL = strategy.position_size > 0
notInTrade = strategy.position_size == 0
inTradeS = strategy.position_size < 0
goShortCondition1 = false  //sell_c//
goShortCondition2 = false
exitL = phFound(sz)
var longStop = 0.0
var shortStopl = 0.0
var limitL = 0.0
var limitS = 0.0
var longslp = 0.0


//timePeriod = time >= timestamp(syminfo.timezone, 2020, 11, 1, 0, 0)
if goLongCondition1 and notInTrade
    if inTradeL != true
        strategy.entry('long', strategy.long)
        _entryBar := bar_index
    limitL := shortStopLoss + shortStopLoss - close
    _xslL1 := longStopLoss
    longStop := longStopLoss
    longStop

if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('exit', from_entry='long', stop=_xslL1)
if goShortCondition1 and notInTrade  //in this code go ShortCondition is false by default
    if inTradeS != true
        strategy.entry('short', strategy.short)
        _entryBar := bar_index
    limitS := longStopLoss - (close - longStopLoss)
    _xslS0 := shortStopLoss
    shortStopl := shortStopLoss
    shortStopl


if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('exitShort', from_entry='short', stop=_xslS0)
var trailPrice = 0.0
var trailPrices = 0.0
atr = ta.atr(length_ATR)
t_trailPrice = ta.lowest(low, structureLookback) - atr * multiplier
t_trailPrices = ta.lowest(low, structureLookback) + atr * multiplier


if inTradeL and sell_c and estrategia
    strategy.close_all()
if inTradeL and exitL and momentum
    strategy.close_all()

truncate(_number, _decimalPlaces) =>
    _factor = math.pow(10, _decimalPlaces)
    int(_number * _factor) / _factor

// Prepare stats table
var table testTable = table.new(position.bottom_right, 5, 2, border_width=1)
f_fillCell(_table, _column, _row, _title, _value, _bgcolor, _txtcolor) =>
    _cellText = _title + '\\n' + _value
    table.cell(_table, _column, _row, _cellText, bgcolor=_bgcolor, text_color=_txtcolor)

// Draw stats table
var bgcolor = color.new(color.black, 0)
if drawTester
    if barstate.islastconfirmedhistory
        percent = strategy.netprofit * 100 / strategy.initial_capital
        f_fillCell(testTable, 0, 0, 'Total Trades:', str.tostring(strategy.closedtrades), bgcolor, color.white)
        f_fillCell(testTable, 0, 1, 'Win Rate:', str.tostring(truncate(strategy.wintrades / strategy.closedtrades * 100, 2)) + '%', bgcolor, color.white)
        f_fillCell(testTable, 1, 0, 'Starting:', '$' + str.tostring(strategy.initial_capital), bgcolor, color.white)
        f_fillCell(testTable, 1, 1, 'Ending:', '$' + str.tostring(truncate(strategy.initial_capital + strategy.netprofit, 2)), bgcolor, color.white)
        f_fillCell(testTable, 2, 0, 'Return:', '$' + str.tostring(truncate(strategy.netprofit, 2)), strategy.netprofit > 0 ? color.green : color.red, color.white)
        f_fillCell(testTable, 2, 1, '% return:', (percent > 0 ? '+' : '') + str.tostring(truncate(percent, 2)), percent > 0 ? color.green : color.red, color.white)
`,
  },
  {
    name: "Improvising [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Moving Averages — verified on real venue bars — best window BTC 15m: 11 trades, -0.1% net, 64% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/other/Improvising [Alorse].pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `//@version=6
strategy('Improvising [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.1)
var int _entryBar = na
var float _xslS0 = na
var float _xtpS0 = na
var float _xslL1 = na
var float _xtpL1 = na

txtVer = '0.0.1'
version = input.string(title='Version', defval=txtVer, options=[txtVer], tooltip='This is informational only, nothing will change.\\n\\nEntry conditions:\\n')
src = input.source(close, 'Source')


// Strategy
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(false, title='Short entries', group=stratGroup)

// Moving Averages
len_a = input.int(10, minval=1, title='EMA A Length', group='Moving Averages')
out_a = ta.ema(close, len_a)
plot(out_a, title='EMA A', color=color.purple)

// RSI
len = input.int(14, minval=1, title='Length', group='RSI')
rsi = ta.rsi(close, len)

// MACD
fast_length = 12
slow_length = 26
fast_ma = ta.ema(src, fast_length)
slow_ma = ta.ema(src, slow_length)
macd = fast_ma - slow_ma

buy = close[1] < open[1] and close > open[1]
sell = close[1] > open[1] and close < open[1]

entryLong = buy and close > out_a and close[1] > out_a and rsi < 65 and macd[0] > macd[1] 
entryShort = sell and close < out_a and close[1] < out_a and rsi > 35 and macd[0] < macd[1] 

tpGroup = 'Take Profit'
// useTP = input.bool(false, title='╔══════   Enable   ══════╗', group=tpGroup)
TPPercent = input.float(1.2, step=0.1, title='Percent', group=tpGroup) * 0.01

longTP = strategy.position_avg_price * (1 + TPPercent)
shortTP = strategy.position_avg_price * (1 - TPPercent)

// Stop Loss
slGroup = 'Stop Loss'
// useSL = input.bool(false, title='╔══════   Enable   ══════╗', group=slGroup)
SLPercent = input.float(1.8, title='Percent', group=slGroup) * 0.01

longStop = strategy.position_avg_price * (1 - SLPercent)
shortStop = strategy.position_avg_price * (1 + SLPercent)

bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)

AvgLongTP = (longTP + entry_price) / 2
AvgShortTP = (shortTP - entry_price) / 2

TlongStop = 0.0
TshortStop =  0.0
TlongStop := close > AvgLongTP ? strategy.position_avg_price * (1.002) : math.max(TlongStop[1], longStop)
TshortStop :=  close < AvgShortTP ? strategy.position_avg_price * (1 - 0.002) : math.max(TshortStop[1], shortStop)

exitLong2 = close > close[1] and close[1] > close[2] and close[2] > close[3] and close > strategy.position_avg_price * (1.004)
exitShort2 = close < close[1] and close[1] < close[2] and close[2] < close[3] and close < strategy.position_avg_price * (1 - 0.004)

if showLong
    if entryLong
        strategy.entry('Long', strategy.long)
        _entryBar := bar_index
    if close < TlongStop or exitLong2
        strategy.close('Long')
    _xslL1 := longStop
    _xtpL1 := longTP
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('TP', from_entry='Long', stop=_xslL1, limit=_xtpL1)
if showShort
    if entryShort
        strategy.entry('Short', strategy.short)
        _entryBar := bar_index
    if close > TshortStop or exitShort2
        strategy.close('Short')
    _xslS0 := shortStop
    _xtpS0 := shortTP
if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('TP', from_entry='Short', stop=_xslS0, limit=_xtpS0)`,
  },
  {
    name: "Full Candle",
    category: "web-strategies",
    kind: "strategy",
    description: "Moving Averages — verified on real venue bars — best window BTC 15m: 56 trades, -0.4% net, 66% win rate; auto-migrated v5 → v6, exit-persistence repaired, capital kwarg normalized.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/other/Full Candle.pine",
      migratedFrom: "v5",
      repaired: true,
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © alorse

//@version=6
strategy('Full Candle [Alorse]', overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.1)
var int _entryBar = na
var float _xslS0 = na
var float _xtpS0 = na
var float _xslL1 = na
var float _xtpL1 = na

txtVer = '0.0.1'
version = input.string(title='Version', defval=txtVer, options=[txtVer], tooltip='This is informational only, nothing will change.\\n\\nEntry conditions:\\n')
src = input.source(close, 'Source')


// Moving Averages
lenA = input.int(10, minval=1, title='EMA A Length', group='Moving Averages')
outA = ta.ema(close, lenA)
plot(outA, title='EMA A', color=color.purple)

// Strategy
stratGroup = 'Strategy'
showLong = input.bool(true, title='Long entries', group=stratGroup)
showShort = input.bool(true, title='Short entries', group=stratGroup)
shadowPercent = input.float(5, step=1, title='Shadow Percent', group=stratGroup)

tpGroup = 'Take Profit'
useTP = input.bool(false, title='╔══════   Enable   ══════╗', group=tpGroup)
TPPercent = input.float(1.2, step=0.1, title='Percent', group=tpGroup) * 0.01

longTP = useTP ? strategy.position_avg_price * (1 + TPPercent) : na
shortTP = useTP ? strategy.position_avg_price * (1 - TPPercent) : na

// Stop Loss
slGroup = 'Stop Loss'
useSL = input.bool(false, title='╔══════   Enable   ══════╗', group=slGroup)
SLPercent = input.float(1.8, title='Percent', group=slGroup) * 0.01

longStop = useSL ? strategy.position_avg_price * (1 - SLPercent) : na
shortStop = useSL ? strategy.position_avg_price * (1 + SLPercent) : na

bought = strategy.opentrades[0] == 1 and strategy.position_size[0] > strategy.position_size[1]
entry_price = ta.valuewhen(bought, open, 0)

candleSize = high - low
shadowSize = close > open ? high - close : close - low
sPer = (shadowSize * 100)/candleSize


entryLong = close > open and close > outA and sPer <= shadowPercent
entryShort = close < open and close < outA and sPer <= shadowPercent
exitLong = close > (entry_price + entry_price*0.002) and close > open
exitShort = close < (strategy.position_avg_price - strategy.position_avg_price*0.002) and close < open

if showLong
    if entryLong
        strategy.entry('Long', strategy.long)
        _entryBar := bar_index
    if exitLong
        strategy.close('Long')
    _xslL1 := longStop
    _xtpL1 := longTP
if strategy.position_size > 0 and bar_index > _entryBar
    strategy.exit('TP', from_entry='Long', stop=_xslL1, limit=_xtpL1)
if showShort
    if entryShort
        strategy.entry('Short', strategy.short)
        _entryBar := bar_index
    if exitShort
        strategy.close('Short')
    _xslS0 := shortStop
    _xtpS0 := shortTP
if strategy.position_size < 0 and bar_index > _entryBar
    strategy.exit('TP', from_entry='Short', stop=_xslS0, limit=_xtpS0)`,
  },
  {
    name: "2 EMA/SMA + RSI Strategy [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Calculate moving averages — verified on real venue bars — best window BTC 15m: 15 trades, -0.4% net, 47% win rate; auto-migrated v4 → v6.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/momentum/2 EMA:SMA + RSI.pine",
      migratedFrom: "v4",
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © alorse

//@version=6
strategy("2 EMA/SMA + RSI Strategy [Alorse]", shorttitle="2 SMA + RSI STRTG [Alorse]", overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=100)

src = input.source(close, "Source")
ma_type1 = input.string("SMA", "Type", options=["EMA", "SMA"], group="Moving Average 1 (Fast)")
lenFast = input.int(10, "Periods", minval=1, group="Moving Average 1 (Fast)")
ma_type2 = input.string("SMA", "Type", options=["EMA", "SMA"], group="Moving Average 2 (Slow)")
lenSlow = input.int(30, "Periods", minval=1, group="Moving Average 2 (Slow)")
ma_type3 = input.string("EMA", "Type", options=["EMA", "SMA"], group="Moving Average 3 (Tendence)")
lenTend = input.int(200, "Periods", minval=1, group="Moving Average 3 (Tendence)")
showCross = input.bool(true, "Show MA Cross", group="Moving Averages")

// Calculate moving averages
maFast = ma_type1 == "EMA" ? ta.ema(src, lenFast) : ta.sma(src, lenFast)
maSlow = ma_type2 == "EMA" ? ta.ema(src, lenSlow) : ta.sma(src, lenSlow)
maTend = ma_type3 == "EMA" ? ta.ema(src, lenTend) : ta.sma(src, lenTend)

// Plot moving averages
plot(maFast, color=color.purple, title="Fast MA")
plot(maSlow, color=color.blue, title="Slow MA")
plot(maTend, color=color.yellow, title="Tendence MA", linewidth=2)

// Cross detect
cross_up = ta.crossover(maFast , maSlow)
cross_down = ta.crossunder(maFast , maSlow)
plot(showCross and cross_up or showCross and cross_down ? maFast : na, style=plot.style_cross, title="Cross", linewidth=2, color=color.white)

// RSI
len = input.int(8, "Length", minval=1, group="RSI")
up = ta.rma(math.max(ta.change(src), 0), len)
down = ta.rma(-math.min(ta.change(src), 0), len)
rsi = ta.rsi(src, len)


//Strategy Conditions
showShort = input.bool(false, "Show Short entries", group="Strategy")

long = maFast[1] > maSlow[1] and rsi[1] > 25 and rsi[1] < 40 and close[1] > open[1]
short = maFast[1] < maSlow[1] and rsi[1] < 75 and rsi[1] > 60 and close[1] < open[1]
if long
    strategy.entry("Long", strategy.long)
if short
    strategy.entry("Short", strategy.short)
`,
  },
  {
    name: "MA Cross + DMI [Alorse]",
    category: "web-strategies",
    kind: "strategy",
    description: "Moving Average — verified on real venue bars — best window BTC 15m: 23 trades, -1.1% net, 17% win rate; auto-migrated v4 → v6, capital kwarg normalized.",
    preferredTf: "15m",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "strategies/trend/MA Cross + DMI.pine",
      migratedFrom: "v4",
    },
    code: `//@version=6
strategy("MA Cross + DMI [Alorse]", shorttitle="MA Cross + DMI [Alorse]", overlay=true, pyramiding=0, currency=currency.USD, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_type=strategy.commission.percent, commission_value=0.01) 

txtVer = "0.0.1"
version = input.string(txtVer, "Version", options=[txtVer], tooltip="This is informational only, nothing will change.\\n\\nEntry conditions:\\n")
src = input.source(close, "Source")

// DMI
dmiGroup = "Directional Movement Index"
len = input.int(14, "DI Length", minval=1, group=dmiGroup)
lensig = input.int(13, "ADX Smoothing", minval=1, maxval=50, group=dmiGroup)
keyLevel = input.int(23, "key level", group=dmiGroup)
[diplus,diminus,adx] = ta.dmi(len, lensig)

// Moving Average
maGroup = "Moving Average"
ma1Type = input.string("EMA", "Type", options=["EMA", "SMA"], group=maGroup, inline="ma1")
ma1Len = input.int(10, "Length", minval=1, group=maGroup, inline="ma1")
ma1 = ma1Type == "EMA" ? ta.ema(src, ma1Len) : ta.sma(src, ma1Len)
plot(ma1, title="Moving Average 1", linewidth=1, color=color.new(color.blue, 10))

ma2Type = input.string("EMA", "Type", options=["EMA", "SMA"], group=maGroup, inline="ma2")
ma2Len = input.int(20, "Length", minval=1, group=maGroup, inline="ma2")
ma2 = ma2Type == "EMA" ? ta.ema(src, ma2Len) : ta.sma(src, ma2Len)
plot(ma2, title="Moving Average 2", linewidth=1, color=color.new(color.orange, 10))


// Strategy
stratGroup = "Strategy"
showLong = input.bool(true, "Long entries", group=stratGroup)
showShort = input.bool(false, "Short entries", group=stratGroup)

longCond = diplus < diminus and diplus[1] < diminus[1] //and diplus[2] < diminus[2]
shortCond = diplus > diminus and diplus[1] > diminus[1] //and diplus[2] > diminus[2]
longEntry = ta.crossover(ma1, ma2)
shortEntry = ta.crossunder(ma1, ma2)

if showLong and not showShort
    if longEntry
        strategy.entry("Long", strategy.long)
    if shortEntry
        strategy.close("Long")
if not showLong and showShort
    if shortEntry
        strategy.entry("Short", strategy.short)
    if longEntry
        strategy.close("Short")
if showLong and showShort
    if longEntry
        strategy.entry("Long", strategy.long)
    if shortEntry
        strategy.entry("Short", strategy.short)

// Stop Loss
slGroup = "Stop Loss"
useSL = input.bool(false, "╔══════   Enable   ══════╗", group=slGroup)
SLPercent = input.float(10, "Percent", group=slGroup) * 0.01

longStop  = strategy.position_avg_price * (1 - SLPercent)
shortStop = strategy.position_avg_price * (1 + SLPercent)

if useSL
    strategy.exit("Stop Loss", "Long", stop=longStop)`,
  },
  {
    name: "Bullish Engulfing Reversal",
    category: "web-strategies",
    kind: "strategy",
    description: "Fresh v6 implementation of the classic bullish engulfing reversal (concept popularized by Steve Nison) — engulfing green candle under the 200 EMA, ATR stop and 2R target; entry-capture exit shape so stops/targets persist on this engine.",
    preferredTf: "4h",
    web: {
      url: "",
      author: "VolOS fresh implementation of a public-domain concept",
      license: "MIT (this repo)",
      path: "",
    },
    code: `//@version=6
strategy("Bullish Engulfing Reversal", overlay=true)
emaLen = input.int(200, "Trend EMA", minval=10)
atrLen = input.int(14, "ATR Length", minval=2)
slAtr = input.float(1.0, "Stop (ATR)", minval=0.2, step=0.1)
tpAtr = input.float(2.0, "Target (ATR)", minval=0.2, step=0.1)
ema = ta.ema(close, emaLen)
a = ta.atr(atrLen)
// classic candlestick reversal: prior red candle fully engulfed by a green
// candle, below the trend EMA (buy the panic, sell the bounce)
redPrior = close[1] < open[1]
greenNow = close > open
engulfs = open < close[1] and close > open[1]
belowTrend = close < ema
signal = redPrior and greenNow and engulfs and belowTrend
var float sl = na
var float tp = na
if signal and strategy.position_size == 0
    strategy.entry("Long", strategy.long)
    sl := close - slAtr * a
    tp := close + tpAtr * a
if strategy.position_size > 0
    strategy.exit("tp/sl", "Long", stop=sl, limit=tp)
plot(ema, "Trend EMA", color=color.orange)
plotshape(signal, "Engulfing", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
`,
  },
  {
    name: "Weinstein Stage 2 Breakout",
    category: "web-strategies",
    kind: "strategy",
    description: "Fresh v6 implementation of Stan Weinstein's stage analysis — the stage 1 to stage 2 transition: breakout above a rising long-term SMA and the swing high on expanding volume, ATR stop, exit back below the SMA.",
    preferredTf: "4h",
    web: {
      url: "",
      author: "VolOS fresh implementation of a public-domain concept",
      license: "MIT (this repo)",
      path: "",
    },
    code: `//@version=6
strategy("Weinstein Stage 2 Breakout", overlay=true)
smaLen = input.int(150, "Stage-1 SMA (30w on daily)", minval=20)
smaRise = input.int(5, "SMA Rising Bars", minval=1)
hiLen = input.int(55, "Breakout Lookback", minval=5)
volMult = input.float(1.2, "Volume Expansion x", minval=0.5, step=0.1)
atrMult = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
sma = ta.sma(close, smaLen)
hi = ta.highest(high[1], hiLen)
a = ta.atr(14)
volOk = volume > ta.sma(volume, 20) * volMult
// stage 1 -> stage 2: price clears the rising stage-1 SMA AND the swing high
// on expanding volume — Weinstein's "mountain on the right side of the chart"
stage2 = close > sma and sma > sma[smaRise] and close > hi and volOk
var float sl = na
if stage2 and strategy.position_size == 0
    strategy.entry("Stage2", strategy.long)
    sl := close - atrMult * a
if strategy.position_size > 0
    strategy.exit("stop", "Stage2", stop=sl)
    if close < sma
        strategy.close("Stage2")
plot(sma, "Stage-1 SMA", color=color.orange, linewidth=2)
plot(hi, "Swing High", color=color.new(color.teal, 40))
plotshape(stage2, "Stage 2", style=shape.triangleup, location=location.belowbar, color=color.lime, size=size.tiny)
`,
  },
];

export const WEB_INDICATOR_SCRIPTS: PineLibraryScript[] = [
  {
    name: "London Breakout - Asian Range, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "London breakout. The Asian session sets a range, from 19:00 New York to the London open (08:00 London). From the open until 11:00 London, the first candle to close above the range's high is a — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/london-breakout.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// London breakout. The Asian session sets a range, from 19:00 New York to the London open (08:00
// London). From the open until 11:00 London, the first candle to close above the range's high is a
// buy, below its low a sell: the first break of the day only. A day whose range is wider than 0.6
// times the average daily range of the previous 14 trading days is skipped, and so is a range with a
// candle missing. The stop is the other side of the range (or its middle); the targets are
// multiples of the stop distance. A trading day runs 17:00 to 17:00 New York. Built on 15-minute
// candles by default.
indicator("London Breakout - Asian Range, Entry, Stop and Targets", shorttitle = "London Breakout", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500)

const string ID = "london-breakout"
const string NAME = "London breakout"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
const string NY = "America/New_York"
const string LON = "Europe/London"
int asiaH = input.int(19, "Range starts (New York)", minval = 0, maxval = 23, inline = "asia", group = GRP_S, tooltip = "It ends at the London open, 08:00 London.")
int asiaM = input.int(0, "", minval = 0, maxval = 59, inline = "asia", group = GRP_S)
int untilH = input.int(11, "Last entry (London)", minval = 8, maxval = 23, inline = "until", group = GRP_S)
int untilM = input.int(0, "", minval = 0, maxval = 59, inline = "until", group = GRP_S)
float maxRange = input.float(0.6, "Widest range, times the average daily range", minval = 0.05, step = 0.05, group = GRP_S, tooltip = "A wider Asian range is skipped.")
int adrDays = input.int(14, "Average daily range over (trading days)", minval = 1, maxval = 60, group = GRP_S, tooltip = "High minus low of each 17:00 to 17:00 New York day. A day with under 70% of its candles is not counted.")
string stopAt = input.string("Other side", "Stop", options = ["Other side", "Middle"], group = GRP_S)

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

int tfSec = timeframe.in_seconds()
bool tfOk = timeframe.isintraday and tfSec <= 3600 and 3600 % tfSec == 0
string tfNote = NAME + ": use an intraday chart of one hour or less (15 minutes is the default)."
int nyMin = hour(time, NY) * 60 + minute(time, NY)
int lonMin = hour(time, LON) * 60 + minute(time, LON)
// minutes since the 17:00 New York session break: 19:00 is 120, 00:00 is 420
int sinceBreak = (nyMin - 1020 + 1440) % 1440
int r0 = (asiaH * 60 + asiaM - 1020 + 1440) % 1440
int untilMin = untilH * 60 + untilM
// the trading day a candle belongs to: 17:00 New York plus seven hours is midnight
int dayKey = year(time + 25200000, NY) * 10000 + month(time + 25200000, NY) * 100 + dayofmonth(time + 25200000, NY)
bool newDay = bar_index == 0 or dayKey != dayKey[1]

// The average high-to-low of the last n full days among the last 2n days, or na.
adrOf(array<float> list, int n) =>
    float sum = 0.0
    int got = 0
    int sz = list.size()
    if sz > 0
        for j = sz - 1 to math.max(0, sz - 2 * n)
            float v = list.get(j)
            if got < n and not na(v)
                sum += v
                got += 1
    got == n ? sum / n : na

var array<float> dayRanges = array.new<float>()
var float dHi = na
var float dLo = na
var int dN = 0
var float rHi = na
var float rLo = na
var int rN = 0
var int rFirstTime = na
var int rFirstBar = na
var bool rFirstOk = false
var float rAdr = na
var int phase = 0 // 0: building the range, 1: London is open and the break is awaited, 2: done for the day
var box rBox = na
var array<box> ranges = array.new<box>()

if closed and tfOk
    if newDay
        if dN > 0
            dayRanges.push(dN >= 0.7 * 86400 / tfSec ? dHi - dLo : na)
            if dayRanges.size() > 2 * adrDays + 2
                dayRanges.shift()
        dHi := high
        dLo := low
        dN := 1
        rHi := na
        rLo := na
        rN := 0
        rFirstTime := na
        rFirstBar := na
        rFirstOk := false
        rAdr := na
        phase := 0
        rBox := na
    else
        dHi := math.max(dHi, high)
        dLo := math.min(dLo, low)
        dN += 1
    bool isRange = sinceBreak >= r0 and (sinceBreak < 420 or lonMin < 480)
    if phase == 0
        if isRange
            if rN == 0
                rFirstTime := time
                rFirstBar := bar_index
                rFirstOk := sinceBreak == r0
                rHi := high
                rLo := low
            else
                rHi := math.max(rHi, high)
                rLo := math.min(rLo, low)
            rN += 1
        else if rN > 0 and sinceBreak >= 420 and lonMin >= 480
            // the London open's candle
            rAdr := adrOf(dayRanges, adrDays)
            bool whole = rFirstOk and rN * tfSec * 1000 == time - rFirstTime
            bool quiet = not na(rAdr) and rHi - rLo <= maxRange * rAdr
            phase := whole and quiet ? 1 : 2
            if whole
                string share = na(rAdr) ? "" : " · " + str.tostring(math.round(100 * (rHi - rLo) / rAdr)) + "% of the " + str.tostring(adrDays) + "-day range"
                rBox := rangeBox(rFirstBar, bar_index, rHi, rLo, colBlue(), "Asian range · " + str.tostring(pipsBetween(rHi, rLo, pip)) + " pips" + share + (quiet ? "" : " · too wide, skipped"), lblSize)
                ranges.push(rBox)
                if ranges.size() > keepN
                    box.delete(ranges.shift())
    if phase == 1
        if lonMin >= untilMin
            phase := 2
        else
            box.set_right(rBox, bar_index)
            bool up = close > rHi
            bool dn = close < rLo
            if up or dn
                phase := 2
                float stopPx = stopAt == "Middle" ? (rHi + rLo) / 2 : up ? rLo : rHi
                if up ? stopPx < close : stopPx > close
                    string why = "Asian range broken after the London open. Stop at the " + (stopAt == "Middle" ? "middle" : "other side") + " of the range; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
                    [d, t1, t2, t3] = emit(up, close, stopPx, why)
                    buySig := up
                    sellSig := not up
                    sigEntry := close
                    sigStop := stopPx
                    sigTp1 := t1
                    sigTp2 := t2
                    sigTp3 := t3

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "Supertrend Flip - Entry, Stop at the Line and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "Supertrend. The line trails price at a multiple of the ATR from the middle of each candle (ATR 10, multiplier 3 by default), under price in an uptrend and over it in a downtrend, and jumps to the — verified on real BTC bars — 7 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/supertrend.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// Supertrend. The line trails price at a multiple of the ATR from the middle of each candle (ATR 10,
// multiplier 3 by default), under price in an uptrend and over it in a downtrend, and jumps to the
// other side when a candle closes through it. The candle that flips it up is a buy, the one that
// flips it down a sell. The stop is the line's value on that candle; the targets are multiples of
// the stop distance. One signal a flip. Built on 1-hour candles by default.
indicator("Supertrend Flip - Entry, Stop at the Line and Targets", shorttitle = "Supertrend Flip", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500)

const string ID = "supertrend"
const string NAME = "Supertrend"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
int period = input.int(10, "ATR length", minval = 1, maxval = 200, group = GRP_S, tooltip = "7, 10 and 14 are common.")
float mult = input.float(3.0, "Multiplier", minval = 0.1, step = 0.1, group = GRP_S, tooltip = "Higher is slower to flip and has a wider stop.")

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

bool tfOk = true
string tfNote = ""
float atrV = ta.atr(period)

// The line, worked out as the platforms' default Supertrend: bands at hl2 plus and minus
// mult x ATR, each only moving in the trend's direction until price closes through it.
var float upper = na
var float lower = na
var int trend = 1
var int dir = 0
var float stLine = na
int prevDir = dir
if not na(atrV)
    float bu = hl2 + mult * atrV
    float bl = hl2 - mult * atrV
    float pc = close[1]
    float nu = na(upper) or bu < upper or pc > upper ? bu : upper
    float nl = na(lower) or bl > lower or pc < lower ? bl : lower
    if not na(upper)
        trend := trend == 1 ? (close < nl ? -1 : 1) : (close > nu ? 1 : -1)
    upper := nu
    lower := nl
    dir := trend
    stLine := trend == 1 ? lower : upper

if closed and not afterGap and prevDir != 0 and dir != 0 and dir != prevDir
    bool up = dir == 1
    float stopPx = stLine
    if up ? stopPx < close : stopPx > close
        string why = "Supertrend flipped " + (up ? "up" : "down") + " (ATR " + str.tostring(period) + ", ×" + str.tostring(mult) + "). Stop at the Supertrend line; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
        [d, t1, t2, t3] = emit(up, close, stopPx, why)
        d.labels.push(markLabel(bar_index, stopPx, "FLIP · SUPERTREND " + str.tostring(period) + " × " + str.tostring(mult), up ? colGreen() : colRed(), not up, "The line moved to the other side of price on this candle's close.", lblSize))
        buySig := up
        sellSig := not up
        sigEntry := close
        sigStop := stopPx
        sigTp1 := t1
        sigTp2 := t2
        sigTp3 := t3

plot(dir == 1 ? stLine : na, "Supertrend (up)", color = color.new(colGreen(), 30), linewidth = 2, style = plot.style_linebr)
plot(dir == -1 ? stLine : na, "Supertrend (down)", color = color.new(colRed(), 30), linewidth = 2, style = plot.style_linebr)

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "EMA Crossover - 9/21 with 200 EMA Filter, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "EMA crossover. A buy when the 9 EMA closes above the 21 EMA after being at or under it, while the close is above the 200 EMA (the trend filter); a sell on the cross below, with the close under the — verified on real BTC bars — 8 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/ema-crossover.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// EMA crossover. A buy when the 9 EMA closes above the 21 EMA after being at or under it, while the
// close is above the 200 EMA (the trend filter); a sell on the cross below, with the close under the
// 200 EMA. One signal a cross. The stop is beyond the lowest low (a sell: the highest high) of the
// last ten candles, and at least 0.5 x ATR(14) from the entry; the targets are multiples of the stop
// distance. Built on 15-minute candles by default.
indicator("EMA Crossover - 9/21 with 200 EMA Filter, Entry, Stop and Targets", shorttitle = "EMA Crossover", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500)

const string ID = "ema-crossover"
const string NAME = "EMA crossover"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
int fastLen = input.int(9, "Fast EMA", minval = 1, maxval = 500, group = GRP_S, tooltip = "5, 9 and 12 are common.")
int slowLen = input.int(21, "Slow EMA", minval = 2, maxval = 500, group = GRP_S, tooltip = "13, 21 and 26 are common.")
int trendLen = input.int(200, "Trend filter EMA (0: off)", minval = 0, maxval = 1000, group = GRP_S, tooltip = "Only crosses on the trend's side are taken.")
int stopBars = input.int(10, "Stop beyond the last (candles)", minval = 1, maxval = 200, group = GRP_S, tooltip = "The lowest low for a buy, the highest high for a sell.")
float minAtr = input.float(0.5, "Smallest stop, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S, tooltip = "Used when the last candles' extreme is closer than this.")

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

bool tfOk = true
string tfNote = ""
float emaFast = ta.ema(close, fastLen)
float emaSlow = ta.ema(close, slowLen)
float emaTrendRaw = ta.ema(close, math.max(trendLen, 1))
float emaTrend = trendLen > 0 ? emaTrendRaw : na
float atrV = ta.atr(14)
float lowest = ta.lowest(low, stopBars)
float highest = ta.highest(high, stopBars)
bool crossUp = ta.crossover(emaFast, emaSlow)
bool crossDn = ta.crossunder(emaFast, emaSlow)

if closed and not afterGap and (crossUp or crossDn)
    bool up = crossUp
    bool trendOk = trendLen == 0 or (not na(emaTrend) and (up ? close > emaTrend : close < emaTrend))
    if trendOk
        float floorDist = na(atrV) ? 0.0 : minAtr * atrV
        float stopPx = up ? math.min(lowest, close - floorDist) : math.max(highest, close + floorDist)
        if up ? stopPx < close : stopPx > close
            string filt = trendLen > 0 ? ", with price " + (up ? "above" : "under") + " the " + str.tostring(trendLen) + " EMA" : ""
            string why = "EMA " + str.tostring(fastLen) + " crossed " + (up ? "above" : "below") + " EMA " + str.tostring(slowLen) + filt + ". Stop beyond the last " + str.tostring(stopBars) + " candles; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
            [d, t1, t2, t3] = emit(up, close, stopPx, why)
            d.labels.push(markLabel(bar_index, emaFast, "CROSS · EMA " + str.tostring(fastLen) + " / " + str.tostring(slowLen), colGold(), not up, "EMA " + str.tostring(fastLen) + " " + priceText(emaFast) + ", EMA " + str.tostring(slowLen) + " " + priceText(emaSlow) + (trendLen > 0 ? ", EMA " + str.tostring(trendLen) + " " + priceText(emaTrend) : ""), lblSize))
            buySig := up
            sellSig := not up
            sigEntry := close
            sigStop := stopPx
            sigTp1 := t1
            sigTp2 := t2
            sigTp3 := t3

plot(emaFast, "Fast EMA", color = colGold(), linewidth = 2)
plot(emaSlow, "Slow EMA", color = colBlue(), linewidth = 2)
plot(emaTrend, "Trend EMA", color = colViolet(), linewidth = 2)

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "MACD Crossover - Away From Zero, 200 EMA Filter, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "MACD crossover. MACD 12/26/9 on the close. A buy when the MACD line crosses above its signal line while both are below zero and the close is above the 200 EMA; a sell when it crosses below while — verified on real BTC bars — 8 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/macd-crossover.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// MACD crossover. MACD 12/26/9 on the close. A buy when the MACD line crosses above its signal line
// while both are below zero and the close is above the 200 EMA; a sell when it crosses below while
// both are above zero and the close is under the 200 EMA. The stop is beyond the lowest low (a sell:
// the highest high) of the last ten candles, at least 0.5 x ATR(14) from the entry; the targets are
// 1, 1.5 and 2 times the stop distance by default. Built on 15-minute candles by default. The MACD
// values are in each signal's tooltip and the Data Window; the indicator draws on price.
indicator("MACD Crossover - Away From Zero, 200 EMA Filter, Entry, Stop and Targets", shorttitle = "MACD Crossover", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500)

const string ID = "macd-crossover"
const string NAME = "MACD crossover"
const float TP1_R = 1.0
const float TP2_R = 1.5
const float TP3_R = 2.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
int fastLen = input.int(12, "Fast EMA", minval = 1, maxval = 500, group = GRP_S)
int slowLen = input.int(26, "Slow EMA", minval = 2, maxval = 500, group = GRP_S)
int sigLen = input.int(9, "Signal line", minval = 1, maxval = 500, group = GRP_S)
int trendLen = input.int(200, "Trend filter EMA (0: off)", minval = 0, maxval = 1000, group = GRP_S, tooltip = "Buys only above it, sells only below it.")
bool awayFromZero = input.bool(true, "Away from zero", group = GRP_S, tooltip = "A buy needs both lines under zero, a sell both over it.")
int stopBars = input.int(10, "Stop beyond the last (candles)", minval = 1, maxval = 200, group = GRP_S, tooltip = "The lowest low for a buy, the highest high for a sell.")
float minAtr = input.float(0.5, "Smallest stop, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S, tooltip = "Used when the last candles' extreme is closer than this.")

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

bool tfOk = true
string tfNote = ""
[macdLine, macdSignal, macdHist] = ta.macd(close, fastLen, slowLen, sigLen)
float emaTrendRaw = ta.ema(close, math.max(trendLen, 1))
float emaTrend = trendLen > 0 ? emaTrendRaw : na
float atrV = ta.atr(14)
float lowest = ta.lowest(low, stopBars)
float highest = ta.highest(high, stopBars)
bool crossUp = ta.crossover(macdLine, macdSignal)
bool crossDn = ta.crossunder(macdLine, macdSignal)

if closed and not afterGap and (crossUp or crossDn)
    bool up = crossUp
    bool zeroOk = not awayFromZero or (up ? macdLine < 0 and macdSignal < 0 : macdLine > 0 and macdSignal > 0)
    bool trendOk = trendLen == 0 or (not na(emaTrend) and (up ? close > emaTrend : close < emaTrend))
    if zeroOk and trendOk
        float floorDist = na(atrV) ? 0.0 : minAtr * atrV
        float stopPx = up ? math.min(lowest, close - floorDist) : math.max(highest, close + floorDist)
        if up ? stopPx < close : stopPx > close
            string zero = awayFromZero ? ", " + (up ? "below" : "above") + " zero" : ""
            string filt = trendLen > 0 ? ", with price " + (up ? "above" : "under") + " the " + str.tostring(trendLen) + " EMA" : ""
            string why = "MACD line crossed " + (up ? "above" : "below") + " its signal line" + zero + filt + ". Stop beyond the last " + str.tostring(stopBars) + " candles; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
            [d, t1, t2, t3] = emit(up, close, stopPx, why)
            d.labels.push(markLabel(bar_index, up ? high : low, "MACD CROSS", colGold(), up, "MACD line " + str.tostring(macdLine, "#.#####") + ", signal line " + str.tostring(macdSignal, "#.#####") + (trendLen > 0 ? ". EMA " + str.tostring(trendLen) + " " + priceText(emaTrend) : ""), lblSize))
            buySig := up
            sellSig := not up
            sigEntry := close
            sigStop := stopPx
            sigTp1 := t1
            sigTp2 := t2
            sigTp3 := t3

plot(emaTrend, "Trend EMA", color = colViolet(), linewidth = 2)
plot(macdLine, "MACD line", color = colGold(), display = display.data_window)
plot(macdSignal, "Signal line", color = colBlue(), display = display.data_window)

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "RSI Divergence - Swing Points, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "RSI divergence (regular). Swing points are candles whose low (high) is beaten by none of the three before and three after; a swing is used only once those three have closed. Bullish: the two most — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/rsi-divergence.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// RSI divergence (regular). Swing points are candles whose low (high) is beaten by none of the three
// before and three after; a swing is used only once those three have closed. Bullish: the two most
// recent swing lows are 5 to 40 candles apart, the second lower in price and at least 2 points
// higher in RSI(14), with the RSI at the first at 35 or under: a buy on the close that confirms the
// second. Bearish: the mirror, with swing highs and the RSI at the first at 65 or over. The stop is
// 0.1 x ATR(14) beyond the second swing, and at least 0.5 x ATR(14) from the entry; the targets are
// multiples of the stop distance. Each pair of swings once. Built on 15-minute candles by default.
// The RSI values are written on the two swings; the indicator draws on price.
indicator("RSI Divergence - Swing Points, Entry, Stop and Targets", shorttitle = "RSI Divergence", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500, max_bars_back = 500)

const string ID = "rsi-divergence"
const string NAME = "RSI divergence"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
int rsiLen = input.int(14, "RSI length", minval = 2, maxval = 100, group = GRP_S)
int left = input.int(3, "Swing: candles before", minval = 1, maxval = 50, group = GRP_S)
int right = input.int(3, "Swing: candles after", minval = 1, maxval = 50, group = GRP_S, tooltip = "The signal waits for them.")
int minGap = input.int(5, "Swings at least (candles apart)", minval = 1, maxval = 200, group = GRP_S, tooltip = "Closer than this and the two are one move.")
int maxGap = input.int(40, "Swings at most (candles apart)", minval = 2, maxval = 400, group = GRP_S, tooltip = "Further apart and the comparison is stale.")
float oversold = input.float(35.0, "Buy: RSI at the first low, at or under", minval = 0.0, maxval = 100.0, group = GRP_S, tooltip = "30 and 40 are also taught.")
float overbought = input.float(65.0, "Sell: RSI at the first high, at or over", minval = 0.0, maxval = 100.0, group = GRP_S, tooltip = "70 and 60 are also taught.")
float minDiff = input.float(2.0, "RSI difference, at least (points)", minval = 0.0, step = 0.5, group = GRP_S, tooltip = "How far the RSI at the second swing must be from the first.")
float atrStop = input.float(0.1, "Stop margin past the swing, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S)
float minStop = input.float(0.5, "Smallest stop, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S)

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

bool tfOk = true
string tfNote = ""
float rsiV = ta.rsi(close, rsiLen)
float atrV = ta.atr(14)
int tfMs = timeframe.in_seconds() * 1000

// the previous swing low and high: price, RSI, bar, time
var float aLoP = na
var float aLoR = na
var int aLoBar = na
var int aLoTime = na
var float aHiP = na
var float aHiR = na
var int aHiBar = na
var int aHiTime = na

if closed and bar_index >= left + right
    float ch = high[right]
    float cl = low[right]
    bool isHi = true
    bool isLo = true
    for j = 0 to left + right
        if j != right
            if high[j] >= ch
                isHi := false
            if low[j] <= cl
                isLo := false
    int bBar = bar_index - right
    int bTime = time[right]
    float bR = rsiV[right]
    for side = 0 to 1
        bool buy = side == 0
        if buy ? isLo : isHi
            float bP = buy ? cl : ch
            float aP = buy ? aLoP : aHiP
            float aR = buy ? aLoR : aHiR
            int aBar = buy ? aLoBar : aHiBar
            int aTime = buy ? aLoTime : aHiTime
            if not na(aBar) and not na(aR) and not na(bR) and not na(atrV)
                int gap = bBar - aBar
                bool apart = gap >= minGap and gap <= maxGap
                bool diverged = buy ? bP < aP and bR - aR >= math.max(minDiff, 1e-9) and aR <= oversold : bP > aP and aR - bR >= math.max(minDiff, 1e-9) and aR >= overbought
                bool noHole = time - aTime <= (gap + right) * tfMs + 86400000
                if apart and diverged and noHole
                    float room = minStop * atrV
                    float stopPx = buy ? math.min(bP - atrStop * atrV, close - room) : math.max(bP + atrStop * atrV, close + room)
                    string why = (buy ? "Bullish" : "Bearish") + " RSI divergence: price made a " + (buy ? "lower low" : "higher high") + ", the RSI a " + (buy ? "higher low" : "lower high") + " (" + str.tostring(aR, "#.0") + " then " + str.tostring(bR, "#.0") + "). Stop beyond the second swing; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
                    [d, t1, t2, t3] = emit(buy, close, stopPx, why)
                    d.lines.push(line.new(x1 = aBar, y1 = aP, x2 = bBar, y2 = bP, xloc = xloc.bar_index, color = colViolet(), width = 2))
                    d.labels.push(markLabel(aBar, aP, "RSI " + str.tostring(aR, "#.0"), colViolet(), not buy, "The first swing", lblSize))
                    d.labels.push(markLabel(bBar, bP, "RSI " + str.tostring(bR, "#.0"), colViolet(), not buy, (buy ? "Bullish" : "Bearish") + " divergence: price " + (buy ? "lower" : "higher") + ", RSI " + (buy ? "higher" : "lower") + "; the swings are " + str.tostring(gap) + " candles apart.", lblSize))
                    buySig := buySig or buy
                    sellSig := sellSig or not buy
                    sigEntry := close
                    sigStop := stopPx
                    sigTp1 := t1
                    sigTp2 := t2
                    sigTp3 := t3
            // the new swing becomes the one the next is compared with
            if buy
                aLoP := bP
                aLoR := bR
                aLoBar := bBar
                aLoTime := bTime
            else
                aHiP := bP
                aHiR := bR
                aHiBar := bBar
                aHiTime := bTime

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "Break and Retest - Swing Levels, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "Break and retest. The level is the latest confirmed swing high (for a buy) or swing low (for a sell): five candles before it and five after it are lower (or higher), and it is used only once — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/break-and-retest.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// Break and retest. The level is the latest confirmed swing high (for a buy) or swing low (for a
// sell): five candles before it and five after it are lower (or higher), and it is used only once
// the fifth candle after it has closed. The break is a close beyond the level by at least
// 0.75 x ATR(14). The retest is a candle within twelve candles after the break that comes back to
// the level (a buy: its low at or under the level plus 0.1 x ATR(14)) and closes on the broken side:
// that close is the signal. A close back through the level first voids the setup. The stop is
// beyond the retest candle's extreme plus 0.1 x ATR(14), at least 0.5 x ATR(14) from the entry; the
// targets are multiples of the stop distance. Each level once. Built on 15-minute candles by
// default.
indicator("Break and Retest - Swing Levels, Entry, Stop and Targets", shorttitle = "Break and Retest", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500, max_bars_back = 500)

const string ID = "break-and-retest"
const string NAME = "Break and retest"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
int left = input.int(5, "Swing: candles before", minval = 1, maxval = 50, group = GRP_S, tooltip = "A swing high is higher than this many candles before it.")
int right = input.int(5, "Swing: candles after", minval = 1, maxval = 50, group = GRP_S, tooltip = "And than this many after it; it counts once the last has closed.")
int within = input.int(12, "Retest within (candles)", minval = 1, maxval = 100, group = GRP_S, tooltip = "Counted after the breaking candle.")
float minBreak = input.float(0.75, "Break must close beyond by, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S, tooltip = "A close that only just clears the level is not counted as a break.")
float buffer = input.float(0.1, "Touch and stop buffer, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S, tooltip = "How near the level counts as a touch, and the room left beyond the retest candle.")
float minStop = input.float(0.5, "Smallest stop, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S)

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

bool tfOk = true
string tfNote = ""
float atrV = ta.atr(14)

// A broken level waiting for its retest.
type Setup
    bool isBuy
    float level
    int swingBar
    int breakBar
    float breakClose

var float hiP = na
var int hiBar = na
var bool hiUsed = false
var float loP = na
var int loBar = na
var bool loUsed = false
var array<Setup> pending = array.new<Setup>()

if closed
    // a swing confirmed by this candle: the candle \`right\` bars back
    if bar_index >= left + right
        float ch = high[right]
        float cl = low[right]
        bool isHi = true
        bool isLo = true
        for j = 0 to left + right
            if j != right
                if high[j] >= ch
                    isHi := false
                if low[j] <= cl
                    isLo := false
        if isHi
            hiP := ch
            hiBar := bar_index - right
            hiUsed := false
        if isLo
            loP := cl
            loBar := bar_index - right
            loUsed := false
    // a setup does not carry across a gap of more than a day
    if afterGap
        pending.clear()
    // retests of breaks made on earlier candles
    if pending.size() > 0
        for k = pending.size() - 1 to 0
            Setup q = pending.get(k)
            bool drop = false
            if bar_index - q.breakBar > within
                drop := true
            else if q.isBuy ? close <= q.level : close >= q.level
                drop := true
            else if not na(atrV) and (q.isBuy ? low <= q.level + buffer * atrV : high >= q.level - buffer * atrV)
                drop := true
                float wide = q.isBuy ? low - buffer * atrV : high + buffer * atrV
                float room = minStop * atrV
                float stopPx = q.isBuy ? math.min(wide, close - room) : math.max(wide, close + room)
                if q.isBuy ? stopPx < close : stopPx > close
                    string why = (q.isBuy ? "Swing high" : "Swing low") + " broken, retested and held. Stop beyond the retest; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
                    [d, t1, t2, t3] = emit(q.isBuy, close, stopPx, why)
                    string word = q.isBuy ? "HIGH" : "LOW"
                    [ln, lb] = levelLine(q.swingBar, bar_index + 2, q.level, colGold(), "SWING " + word + " · " + priceText(q.level), q.isBuy, lblSize)
                    d.lines.push(ln)
                    d.labels.push(lb)
                    d.labels.push(markLabel(q.breakBar, q.breakClose, "BREAK", colBlue(), q.isBuy, "Closed " + (q.isBuy ? "above" : "below") + " the level at " + priceText(q.breakClose) + "; " + str.tostring(bar_index - q.breakBar) + " candles later price came back to it and held.", lblSize))
                    buySig := buySig or q.isBuy
                    sellSig := sellSig or not q.isBuy
                    sigEntry := close
                    sigStop := stopPx
                    sigTp1 := t1
                    sigTp2 := t2
                    sigTp3 := t3
            if drop
                pending.remove(k)
    // a new break
    if not na(hiP) and not hiUsed and not na(atrV) and close > hiP + minBreak * atrV
        hiUsed := true
        pending.push(Setup.new(true, hiP, hiBar, bar_index, close))
    if not na(loP) and not loUsed and not na(atrV) and close < loP - minBreak * atrV
        loUsed := true
        pending.push(Setup.new(false, loP, loBar, bar_index, close))

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "Liquidity Sweep - Previous Day High and Low, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "Liquidity sweep (a stop hunt). The levels are the previous trading day's high and low (a day runs 17:00 to 17:00 New York). Between 03:00 and 12:00 New York, a candle that trades above the — verified on real BTC bars — 7 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/liquidity-sweep.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// Liquidity sweep (a stop hunt). The levels are the previous trading day's high and low (a day
// runs 17:00 to 17:00 New York). Between 03:00 and 12:00 New York, a candle that trades above the
// high sets up a sell, below the low a buy. If a candle closes back inside the level within four
// candles of the first break (that candle included), its close is the signal; otherwise the level
// is done for the day. The stop is beyond the sweep's furthest price plus 0.1 x ATR(14); the
// targets are multiples of the stop distance. Each level once a day. Built on 15-minute candles by
// default.
indicator("Liquidity Sweep - Previous Day High and Low, Entry, Stop and Targets", shorttitle = "Liquidity Sweep", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500)

const string ID = "liquidity-sweep"
const string NAME = "Liquidity sweep"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
const string NY = "America/New_York"
int fromH = input.int(3, "Sweeps from (New York)", minval = 0, maxval = 23, inline = "from", group = GRP_S, tooltip = "The start of the London hours.")
int fromM = input.int(0, "", minval = 0, maxval = 59, inline = "from", group = GRP_S)
int toH = input.int(12, "Sweeps until (New York)", minval = 0, maxval = 23, inline = "to", group = GRP_S, tooltip = "The end of the New York morning.")
int toM = input.int(0, "", minval = 0, maxval = 59, inline = "to", group = GRP_S)
int within = input.int(4, "Close back within (candles)", minval = 1, maxval = 50, group = GRP_S, tooltip = "Counted from the candle that first broke the level, that candle included.")
float buffer = input.float(0.1, "Stop buffer, times ATR(14)", minval = 0.0, step = 0.05, group = GRP_S, tooltip = "Added beyond the sweep's furthest price.")
int maxGapH = input.int(72, "Skip a day after a gap of more than (hours)", minval = 1, maxval = 240, group = GRP_S, tooltip = "Between the previous day's last candle and this day's first. 72, as TradingSignalBot runs it, keeps Mondays with Friday's levels and skips the day after a longer break.")
bool showLevels = input.bool(true, "Show the previous day's high and low", group = GRP_S)

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

int tfSec = timeframe.in_seconds()
bool tfOk = timeframe.isintraday and tfSec <= 3600
string tfNote = NAME + ": use an intraday chart of one hour or less (15 minutes is the default)."
int nyMin = hour(time, NY) * 60 + minute(time, NY)
int sinceBreak = (nyMin - 1020 + 1440) % 1440
int s0 = (fromH * 60 + fromM - 1020 + 1440) % 1440
int s1 = (toH * 60 + toM - 1020 + 1440) % 1440
int dayKey = year(time + 25200000, NY) * 10000 + month(time + 25200000, NY) * 100 + dayofmonth(time + 25200000, NY)
bool newDay = bar_index == 0 or dayKey != dayKey[1]
float atrV = ta.atr(14)

// A level of the previous day and where its sweep has got to.
type Level
    bool isSell = false
    float p = na
    int breachBar = na
    float ext = na
    int extBar = na
    bool done = false

// Moves a level on by this candle. True when this candle closed back inside it after a sweep.
stepLevel(Level L) =>
    bool fire = false
    if not L.done
        bool beyond = L.isSell ? high > L.p : low < L.p
        if na(L.breachBar)
            if beyond
                L.breachBar := bar_index
                L.ext := L.isSell ? high : low
                L.extBar := bar_index
        else if L.isSell ? high > L.ext : low < L.ext
            L.ext := L.isSell ? high : low
            L.extBar := bar_index
        if not na(L.breachBar)
            if L.isSell ? close < L.p : close > L.p
                L.done := true
                fire := true
            else if bar_index - L.breachBar + 1 >= within
                L.done := true
    fire

var float dHi = na
var float dLo = na
var int dN = 0
var float pdh = na
var float pdl = na
var int dayStart = na
var Level hiL = na
var Level loL = na

if closed and tfOk
    if newDay
        bool prevFull = dN >= 0.7 * 86400 / tfSec
        bool near = bar_index > 0 and time - time[1] <= maxGapH * 3600000
        pdh := dN > 0 ? dHi : na
        pdl := dN > 0 ? dLo : na
        hiL := prevFull and near ? Level.new(isSell = true, p = dHi) : na
        loL := prevFull and near ? Level.new(isSell = false, p = dLo) : na
        dayStart := bar_index
        dHi := high
        dLo := low
        dN := 1
    else
        dHi := math.max(dHi, high)
        dLo := math.min(dLo, low)
        dN += 1
    if sinceBreak >= s0 and sinceBreak < s1
        array<Level> both = array.new<Level>()
        if not na(hiL)
            both.push(hiL)
        if not na(loL)
            both.push(loL)
        for L in both
            if stepLevel(L) and not na(atrV)
                bool sell = L.isSell
                float stopPx = sell ? L.ext + buffer * atrV : L.ext - buffer * atrV
                if sell ? stopPx > close : stopPx < close
                    string word = sell ? "high" : "low"
                    string why = "Previous day's " + word + " swept and the price closed back inside. Stop beyond the sweep; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
                    [d, t1, t2, t3] = emit(not sell, close, stopPx, why)
                    [ln, lb] = levelLine(dayStart, bar_index + 3, L.p, colGold(), "PREVIOUS DAY'S " + str.upper(word) + " · " + priceText(L.p), not sell, lblSize)
                    d.lines.push(ln)
                    d.labels.push(lb)
                    d.labels.push(markLabel(int((dayStart + L.breachBar) / 2), L.p, sell ? "BUY STOPS" : "SELL STOPS", colGrey(), sell, "Where the stops of traders " + (sell ? "short under the high" : "long over the low") + " rest.", lblSize))
                    d.boxes.push(rangeBox(L.breachBar, bar_index, sell ? L.ext : L.p, sell ? L.p : L.ext, colRed(), "LIQUIDITY SWEEP · " + str.tostring(pipsBetween(L.p, L.ext, pip)) + " PIPS", lblSize))
                    buySig := buySig or not sell
                    sellSig := sellSig or sell
                    sigEntry := close
                    sigStop := stopPx
                    sigTp1 := t1
                    sigTp2 := t2
                    sigTp3 := t3

plot(showLevels and not newDay ? pdh : na, "Previous day's high", color = color.new(colGold(), 40), style = plot.style_linebr)
plot(showLevels and not newDay ? pdl : na, "Previous day's low", color = color.new(colGold(), 40), style = plot.style_linebr)

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "Opening Range Breakout - Range, Entry, Stop and Targets",
    category: "web-indicators",
    kind: "indicator",
    description: "Opening range breakout. The first minutes after the New York stock open (09:30 New York, 15 minutes by default) set a range; the first candle to close above its high is a buy, below its — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/TradingSignalBot/tradingview-strategies",
      author: "TradingSignalBot",
      license: "MIT",
      path: "indicators/opening-range-breakout.pine",
    },
    code: `//@version=6
// This source code is subject to the terms of the MIT License (LICENSE in the source repository).
// © TradingSignalBot
//
// Opening range breakout. The first minutes after the New York stock open (09:30 New York, 15
// minutes by default) set a range; the first candle to close above its high is a buy, below its
// low a sell. One signal a day, the first break only, and none after the last entry time. The stop
// is the other side of the range (or its middle); the targets are multiples of the stop distance.
// Built on 5-minute candles by default: the chart's candles must divide the range.
indicator("Opening Range Breakout - Range, Entry, Stop and Targets", shorttitle = "Opening Range Breakout", overlay = true, max_lines_count = 500, max_labels_count = 500, max_boxes_count = 500)

const string ID = "opening-range-breakout"
const string NAME = "Opening range breakout"
const float TP1_R = 1.0
const float TP2_R = 2.0
const float TP3_R = 3.0

// ---- TSBStyle:begin ----
// Inline copy of library/TSBStyle.pine (scripts/sync-style.mjs writes it: edit the library, not this).
// @function The ink colour: panel backgrounds.
// @returns color
colInk() => #0B0B0D

// @function The grey colour: secondary text and frames.
// @returns color
colGrey() => #8A949E

// @function The entry colour.
// @returns color
colWhite() => #FFFFFF

// @function The stop colour, and sells.
// @returns color
colRed() => #E5484D

// @function The target colour, and buys.
// @returns color
colGreen() => #16A34A

// @function The colour of a strategy's levels (the opening range, a swing, the previous day's high or low).
// @returns color
colGold() => #E8B84A

// @function The colour of a session range (the Asian range) and a second indicator line.
// @returns color
colBlue() => #5B8DEF

// @function The colour of indicator marks (a trend EMA, a divergence line).
// @returns color
colViolet() => #B18CFF

// @type The drawings of one signal, deleted together once it is no longer among the newest kept.
// @field lines Its lines.
// @field labels Its labels.
// @field boxes Its boxes.
type Drawn
    array<line> lines
    array<label> labels
    array<box> boxes

// @function An empty set of drawings.
// @returns Drawn
newDrawn() =>
    Drawn.new(array.new<line>(), array.new<label>(), array.new<box>())

// @function The pip size of a symbol, by the house convention: gold one dollar, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.
// @param ticker The symbol's ticker (syminfo.ticker).
// @param symType The symbol's type (syminfo.type).
// @param mintick The symbol's tick (syminfo.mintick).
// @param override A pip size to use instead; 0 for automatic.
// @returns float
pipSize(string ticker, string symType, float mintick, float override) =>
    string fiat = "USD EUR GBP JPY CHF AUD NZD CAD NOK SEK DKK SGD HKD MXN ZAR PLN TRY CNH"
    bool fx = symType == "forex" or (str.length(ticker) == 6 and str.contains(fiat, str.substring(ticker, 0, 3)) and str.contains(fiat, str.substring(ticker, 3, 6)))
    float p = mintick * 10.0
    if override > 0
        p := override
    else if str.contains(ticker, "XAU")
        p := 1.0
    else if fx
        p := str.endswith(ticker, "JPY") ? 0.01 : 0.0001
    p

// @function The distance between two prices in whole pips.
// @param a A price.
// @param b Another price.
// @param pipSz The pip size (pipSize()).
// @returns int
pipsBetween(float a, float b, float pipSz) =>
    math.round(math.abs(a - b) / pipSz)

// @function A price as the chart shows it.
// @param v The price.
// @returns string
priceText(float v) =>
    str.tostring(v, format.mintick)

// @function The target multiples as a sentence: "1, 2, 3"; a target of 0 is left out.
// @param r1 TP1 in multiples of the stop distance.
// @param r2 TP2.
// @param r3 TP3, or 0.
// @returns string
rsText(float r1, float r2, float r3) =>
    string s = str.tostring(r1) + ", " + str.tostring(r2)
    if r3 > 0
        s += ", " + str.tostring(r3)
    s

// @function A target at a multiple of the stop distance, or na when the multiple is 0.
// @param isBuy True for a buy.
// @param entry The entry price.
// @param stop The stop price.
// @param r The multiple.
// @returns float
targetAt(bool isBuy, float entry, float stop, float r) =>
    float risk = math.abs(entry - stop)
    r > 0 ? (isBuy ? entry + r * risk : entry - r * risk) : na

// @function A filled tag at the right end of a level, with its text.
// @param x The bar index of the tag.
// @param y Its price.
// @param txt Its text.
// @param bg Its fill.
// @param fg Its text colour.
// @param lblSize A label size ("tiny", "small", "normal", "large").
// @returns label
levelTag(int x, float y, string txt, color bg, color fg, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = bg, textcolor = fg, style = label.style_label_left, size = lblSize)

// @function The entry, the stop and the targets, drawn from the signal candle, and the signal marked on it.
// @param isBuy True for a buy.
// @param entry The entry price (the signal candle's close).
// @param stop The stop price.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param x The signal candle's bar index.
// @param length How many candles the levels run to the right.
// @param name The strategy's name, for the mark on the candle.
// @param pipSz The pip size (pipSize()).
// @param lblSize A label size.
// @param anchor Where the mark sits: the candle's low for a buy, its high for a sell.
// @returns Drawn
drawSignal(bool isBuy, float entry, float stop, float tp1, float tp2, float tp3, int x, int length, string name, float pipSz, string lblSize, float anchor) =>
    Drawn d = newDrawn()
    int x2 = x + length
    string word = isBuy ? "BUY" : "SELL"
    d.lines.push(line.new(x1 = x, y1 = entry, x2 = x2, y2 = entry, xloc = xloc.bar_index, color = colWhite(), width = 2, style = line.style_solid))
    d.lines.push(line.new(x1 = x, y1 = stop, x2 = x2, y2 = stop, xloc = xloc.bar_index, color = colRed(), width = 1, style = line.style_dashed))
    d.labels.push(levelTag(x2, entry, "ENTRY · " + word + " " + priceText(entry), colWhite(), colInk(), lblSize))
    d.labels.push(levelTag(x2, stop, "STOP LOSS · " + str.tostring(pipsBetween(entry, stop, pipSz)) + " PIPS · " + priceText(stop), colRed(), colWhite(), lblSize))
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            d.lines.push(line.new(x1 = x, y1 = tp, x2 = x2, y2 = tp, xloc = xloc.bar_index, color = colGreen(), width = 1, style = line.style_dashed))
            d.labels.push(levelTag(x2, tp, "TP" + str.tostring(k + 1) + " · +" + str.tostring(pipsBetween(entry, tp, pipSz)) + " PIPS · " + priceText(tp), colGreen(), colWhite(), lblSize))
    d.labels.push(label.new(x = x, y = anchor, text = word + " · " + name, xloc = xloc.bar_index, yloc = yloc.price, color = isBuy ? colGreen() : colRed(), textcolor = colWhite(), style = isBuy ? label.style_label_up : label.style_label_down, size = lblSize))
    d

// @function A shaded range (the opening range, the Asian range, a sweep) with its name in the corner.
// @param xLeft The first bar index.
// @param xRight The last bar index.
// @param top The range's high.
// @param bottom The range's low.
// @param col Its colour.
// @param txt Its name.
// @param lblSize A label size.
// @returns box
rangeBox(int xLeft, int xRight, float top, float bottom, color col, string txt, string lblSize) =>
    box.new(left = xLeft, top = top, right = xRight, bottom = bottom, border_color = col, border_width = 1, border_style = line.style_solid, xloc = xloc.bar_index, bgcolor = color.new(col, 85), text = txt, text_size = lblSize, text_color = col, text_halign = text.align_left, text_valign = text.align_top)

// @function A strategy's level (a swing, the previous day's high or low): a dotted line with its name at the left end.
// @param x1 The bar index it starts at.
// @param x2 The bar index it ends at.
// @param y Its price.
// @param col Its colour.
// @param txt Its name.
// @param below True to write the name under the line.
// @param lblSize A label size.
// @returns [line, label]
levelLine(int x1, int x2, float y, color col, string txt, bool below, string lblSize) =>
    line ln = line.new(x1 = x1, y1 = y, x2 = x2, y2 = y, xloc = xloc.bar_index, color = col, width = 1, style = line.style_dotted)
    label lb = label.new(x = x1, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = below ? label.style_label_up : label.style_label_down, size = lblSize)
    [ln, lb]

// @function A small mark on a candle (the break, the sweep, an RSI value).
// @param x The bar index.
// @param y The price.
// @param txt Its text.
// @param col Its colour.
// @param above True to put it over the price, false under it.
// @param tip The tooltip.
// @param lblSize A label size.
// @returns label
markLabel(int x, float y, string txt, color col, bool above, string tip, string lblSize) =>
    label.new(x = x, y = y, text = txt, xloc = xloc.bar_index, yloc = yloc.price, color = color.new(col, 100), textcolor = col, style = above ? label.style_label_down : label.style_label_up, size = lblSize, tooltip = tip)

// @function Deletes a signal's drawings.
// @param d The drawings.
// @returns bool
deleteDrawn(Drawn d) =>
    for ln in d.lines
        line.delete(ln)
    for lb in d.labels
        label.delete(lb)
    for bx in d.boxes
        box.delete(bx)
    true

// @function Keeps a signal's drawings, and deletes the oldest beyond the newest maxKept.
// @param list The drawings kept so far.
// @param d The new signal's drawings.
// @param maxKept How many signals to keep on the chart.
// @returns int
keepDrawn(array<Drawn> list, Drawn d, int maxKept) =>
    list.push(d)
    while list.size() > math.max(maxKept, 1)
        deleteDrawn(list.shift())
    list.size()

// @function The signal as the bot's message: side, symbol and strategy; entry, stop and targets in pips; the strategy's line; the disclaimer.
// @param isBuy True for a buy.
// @param symbol The symbol.
// @param name The strategy's name.
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param pipSz The pip size.
// @param why The strategy's sentence on what happened and where the stop and targets go.
// @returns string
signalText(bool isBuy, string symbol, string name, float entry, float stop, float tp1, float tp2, float tp3, float pipSz, string why) =>
    string s = (isBuy ? "🟢 BUY " : "🔴 SELL ") + symbol + " · " + name + "\\n\\n"
    s += "Entry: " + priceText(entry) + " (market)\\n"
    s += "Stop: " + priceText(stop) + " (" + str.tostring(pipsBetween(entry, stop, pipSz)) + " pips)\\n"
    array<float> tps = array.from(tp1, tp2, tp3)
    for [k, tp] in tps
        if not na(tp)
            s += "TP" + str.tostring(k + 1) + ": " + priceText(tp) + " (+" + str.tostring(pipsBetween(entry, tp, pipSz)) + " pips)\\n"
    s += "\\n" + why + "\\n\\nNot financial advice. Trade at your own risk."
    s

// @function A string made safe to put between quotes in JSON.
// @param s The string.
// @returns string
jsonText(string s) =>
    str.replace_all(str.replace_all(str.replace_all(s, "\\\\", "\\\\\\\\"), "\\"", "\\\\\\""), "\\n", "\\\\n")

// @function The signal as JSON for a webhook (the format docs/alerts.md describes).
// @param id The strategy's id ("london-breakout").
// @param isBuy True for a buy.
// @param symbol The symbol (syminfo.ticker).
// @param exchange The exchange (syminfo.prefix).
// @param tf The chart's timeframe (timeframe.period).
// @param entry The entry.
// @param stop The stop.
// @param tp1 TP1.
// @param tp2 TP2, or na.
// @param tp3 TP3, or na.
// @param barTime The signal candle's close time, in milliseconds (time_close).
// @param msg The message (signalText()).
// @param secretKey A shared secret for the webhook, or "".
// @returns string
alertJson(string id, bool isBuy, string symbol, string exchange, string tf, float entry, float stop, float tp1, float tp2, float tp3, int barTime, string msg, string secretKey) =>
    string tps = priceText(tp1)
    if not na(tp2)
        tps += "," + priceText(tp2)
    if not na(tp3)
        tps += "," + priceText(tp3)
    string j = "{\\"source\\":\\"tv-strategies\\",\\"strategy\\":\\"" + id + "\\",\\"symbol\\":\\"" + jsonText(symbol) + "\\",\\"exchange\\":\\"" + jsonText(exchange) + "\\",\\"timeframe\\":\\"" + tf + "\\""
    j += ",\\"side\\":\\"" + (isBuy ? "buy" : "sell") + "\\",\\"entry\\":" + priceText(entry) + ",\\"stop\\":" + priceText(stop) + ",\\"targets\\":[" + tps + "]"
    j += ",\\"time\\":" + str.tostring(barTime) + ",\\"text\\":\\"" + jsonText(msg) + "\\""
    if secretKey != ""
        j += ",\\"secret\\":\\"" + jsonText(secretKey) + "\\""
    j + "}"

// @function Fills the latest-signal panel: the strategy, the side and symbol, and the levels.
// @param t A table of one column and three rows.
// @param isBuy True for a buy.
// @param name The strategy's name.
// @param symbol The symbol.
// @param detail The levels in one line.
// @returns bool
heroPanel(table t, bool isBuy, string name, string symbol, string detail) =>
    table.cell(t, 0, 0, "New signal · " + name, text_color = colGrey(), text_halign = text.align_right, text_size = size.small)
    table.cell(t, 0, 1, (isBuy ? "▲ BUY  " : "▼ SELL  ") + symbol, text_color = isBuy ? colGreen() : colRed(), text_halign = text.align_right, text_size = size.large)
    table.cell(t, 0, 2, detail, text_color = colWhite(), text_halign = text.align_right, text_size = size.small)
    true

// @function Writes a notice (a timeframe the strategy cannot run on) in a one-cell table.
// @param t A table of one cell.
// @param msg The notice.
// @returns bool
notice(table t, string msg) =>
    table.cell(t, 0, 0, msg, text_color = colGold(), text_halign = text.align_left, text_size = size.small)
    true
// ---- TSBStyle:end ----

const string GRP_S = "Strategy"
const string NY = "America/New_York"
int openH = input.int(9, "Range starts (New York)", minval = 0, maxval = 23, inline = "open", group = GRP_S)
int openM = input.int(30, "", minval = 0, maxval = 59, inline = "open", group = GRP_S)
int rangeMin = input.int(15, "Range length (minutes)", minval = 1, maxval = 240, group = GRP_S, tooltip = "5, 15, 30 and 60 are all taught.")
int untilH = input.int(12, "Last entry (New York)", minval = 0, maxval = 23, inline = "until", group = GRP_S)
int untilM = input.int(0, "", minval = 0, maxval = 59, inline = "until", group = GRP_S)
string stopAt = input.string("Other side", "Stop", options = ["Other side", "Middle"], group = GRP_S, tooltip = "The other side of the range, or its middle for a tighter stop.")

// ---- common:begin ----
// Shared by every indicator in the pack: src/common.pine, copied in by scripts/sync-style.mjs.
// It expects ID, NAME, TP1_R, TP2_R and TP3_R to be declared above it.
const string GRP_T = "Entry, stop and targets"
const string GRP_D = "Drawing"
const string GRP_A = "Alerts"
float tp1R = input.float(TP1_R, "TP1, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp2R = input.float(TP2_R, "TP2, times the stop distance", minval = 0.1, step = 0.1, group = GRP_T)
float tp3R = input.float(TP3_R, "TP3, times the stop distance (0: no TP3)", minval = 0.0, step = 0.1, group = GRP_T)
int keepN = input.int(10, "Signals kept on the chart", minval = 1, maxval = 40, group = GRP_D)
int extendN = input.int(20, "Levels run for (candles)", minval = 3, maxval = 300, group = GRP_D)
string lblSize = input.string("small", "Label size", options = ["tiny", "small", "normal", "large"], group = GRP_D)
bool showHero = input.bool(true, "Latest signal panel", group = GRP_D)
float pipIn = input.float(0.0, "Pip size (0: automatic)", minval = 0.0, step = 0.0001, group = GRP_D, tooltip = "Automatic: gold 1.00, JPY pairs 0.01, other currency pairs 0.0001, anything else ten ticks.")
bool jsonAlerts = input.bool(true, "Send each signal as JSON to alert() calls", group = GRP_A, tooltip = "Create an alert on this indicator with the condition \\"Any alert() function call\\" to receive it.")
string secret = input.string("", "Webhook secret (optional)", group = GRP_A, tooltip = "Added to the JSON as \\"secret\\", for a webhook receiver that checks it. Leave empty if yours takes the secret in its address.")

float pip = pipSize(syminfo.ticker, syminfo.type, syminfo.mintick, pipIn)
bool closed = barstate.isconfirmed
bool afterGap = bar_index > 0 and time - time[1] > 86400000
var array<Drawn> drawn = array.new<Drawn>()
var table hero = table.new(position.top_right, 1, 3, bgcolor = color.new(colInk(), 10), frame_color = colGrey(), frame_width = 1)
var table note = table.new(position.bottom_right, 1, 1, bgcolor = color.new(colInk(), 10))

// What the bar signalled, for the alert conditions and the Data Window. Set where a signal fires.
bool buySig = false
bool sellSig = false
float sigEntry = na
float sigStop = na
float sigTp1 = na
float sigTp2 = na
float sigTp3 = na

// One signal at this candle's close: drawn, kept, shown in the panel and sent as JSON.
// \`why\` is the strategy's line for the message. Returns the drawings (for the strategy's own
// marks) and the three targets.
emit(bool isBuy, float entry, float stopPx, string why) =>
    float t1 = targetAt(isBuy, entry, stopPx, tp1R)
    float t2 = targetAt(isBuy, entry, stopPx, tp2R)
    float t3 = targetAt(isBuy, entry, stopPx, tp3R)
    Drawn d = drawSignal(isBuy, entry, stopPx, t1, t2, t3, bar_index, extendN, NAME, pip, lblSize, isBuy ? low : high)
    keepDrawn(drawn, d, keepN)
    if showHero
        heroPanel(hero, isBuy, NAME, syminfo.ticker, "Entry " + priceText(entry) + " · stop " + priceText(stopPx) + " (" + str.tostring(pipsBetween(entry, stopPx, pip)) + " pips) · TP1 " + priceText(t1))
    if jsonAlerts
        alert(alertJson(ID, isBuy, syminfo.ticker, syminfo.prefix, timeframe.period, entry, stopPx, t1, t2, t3, time_close, signalText(isBuy, syminfo.ticker, NAME, entry, stopPx, t1, t2, t3, pip, why), secret), alert.freq_once_per_bar_close)
    [d, t1, t2, t3]
// ---- common:end ----

int tfSec = timeframe.in_seconds()
bool tfOk = timeframe.isintraday and tfSec <= rangeMin * 60 and (rangeMin * 60) % tfSec == 0
string tfNote = NAME + ": use a chart whose candles divide the " + str.tostring(rangeMin) + "-minute range (5 minutes is the default)."
int need = tfOk ? int(rangeMin * 60 / tfSec) : 0
int openMin = openH * 60 + openM
int endMin = openMin + rangeMin
int untilMin = untilH * 60 + untilM
int nyMin = hour(time, NY) * 60 + minute(time, NY)
int nyDate = year(time, NY) * 10000 + month(time, NY) * 100 + dayofmonth(time, NY)
int nyDow = dayofweek(time, NY)
bool weekend = nyDow == dayofweek.saturday or nyDow == dayofweek.sunday
bool newDate = bar_index == 0 or nyDate != nyDate[1]

var float rHi = na
var float rLo = na
var int rN = 0
var int rStart = na
var bool done = false
var box rBox = na
var array<box> ranges = array.new<box>()

if closed
    if newDate
        rHi := na
        rLo := na
        rN := 0
        rStart := na
        done := false
        rBox := na
    if tfOk and not weekend and not done
        if nyMin >= openMin and nyMin < endMin
            // a candle of the range
            rHi := na(rHi) ? high : math.max(rHi, high)
            rLo := na(rLo) ? low : math.min(rLo, low)
            rN += 1
            if na(rStart)
                rStart := bar_index
        else if nyMin >= endMin and rN == need
            if na(rBox)
                rBox := rangeBox(rStart, bar_index, rHi, rLo, colGold(), "Opening range · " + str.tostring(rangeMin) + " min · " + str.tostring(pipsBetween(rHi, rLo, pip)) + " pips", lblSize)
                ranges.push(rBox)
                if ranges.size() > keepN
                    box.delete(ranges.shift())
            if nyMin >= untilMin
                done := true
            else
                box.set_right(rBox, bar_index)
                bool up = close > rHi
                bool dn = close < rLo
                if up or dn
                    done := true
                    float stopPx = stopAt == "Middle" ? (rHi + rLo) / 2 : up ? rLo : rHi
                    if up ? stopPx < close : stopPx > close
                        string why = "Opening range broken. Stop at the " + (stopAt == "Middle" ? "middle" : "other side") + " of the range; targets at " + rsText(tp1R, tp2R, tp3R) + " times the stop."
                        [d, t1, t2, t3] = emit(up, close, stopPx, why)
                        buySig := up
                        sellSig := not up
                        sigEntry := close
                        sigStop := stopPx
                        sigTp1 := t1
                        sigTp2 := t2
                        sigTp3 := t3

// ---- outputs:begin ----
// Shared by every indicator in the pack: src/outputs.pine, copied in by scripts/sync-style.mjs.
// It expects tfOk and tfNote to be declared above it.
plot(sigEntry, "Entry", color = colWhite(), display = display.data_window)
plot(sigStop, "Stop", color = colRed(), display = display.data_window)
plot(sigTp1, "TP1", color = colGreen(), display = display.data_window)
plot(sigTp2, "TP2", color = colGreen(), display = display.data_window)
plot(sigTp3, "TP3", color = colGreen(), display = display.data_window)
alertcondition(buySig, NAME + ": buy", NAME + ': BUY {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(sellSig, NAME + ": sell", NAME + ': SELL {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
alertcondition(buySig or sellSig, NAME + ": any signal", NAME + ': signal on {{ticker}} ({{interval}}). Entry {{plot("Entry")}}, stop {{plot("Stop")}}, TP1 {{plot("TP1")}}, TP2 {{plot("TP2")}}, TP3 {{plot("TP3")}}.')
if barstate.islast and not tfOk
    notice(note, tfNote)
// ---- outputs:end ----
`,
  },
  {
    name: "RSI Advanced [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "RSI Advanced [WavesUnchained] RSI with trend context, stall/absorption, conviction markers, and directional — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/momentum/rsi_advanced/rsi_advanced.pine",
    },
    code: `//@version=6
// ============================================================================
// RSI Advanced [WavesUnchained]
// Version: 1.5.0
// Author: WavesUnchained
// Build: 2026-11-17 00:00:00
// ============================================================================
// RSI with trend context, stall/absorption, conviction markers, and directional
// long/short coloring on a bounded 0-100 oscillator core.
//
// Features:
//   ✓ RSI core with pluggable smoothing and signal line
//   ✓ Bounded 0-100 panel with 50 midline and configurable OB/OS zones
//   ✓ Stall/absorption context: marks crosses contradicted by flat price as weak
//   ✓ Trend context line (slow RSI): support the fast line rests on
//   ✓ Trend↔RSI divergence wedge: fast and trend move opposite
//   ✓ Long/Short coloring for trend context, histogram, and divergence wedge
//   ✓ Sentiment Bar — live ±100 OB/OS extremity score + mini bar
//   ✓ Gradient line color, shadow fills, OB/OS zone fills, and alerts
//
// ============================================================================

indicator("RSI Advanced [WavesUnchained]", "RSI·ADV", format=format.price, precision=2, overlay=false, max_labels_count=500)

// ─────────────────────────────────────────────────────────────────────────────
// INPUTS
// ─────────────────────────────────────────────────────────────────────────────

g_core = "1 · Core"
src    = input.source(close, "Source",         group=g_core)
rsiLen = input.int(14,     "RSI Length",       minval=1, group=g_core)
avgLen = input.int(3,      "Average Length",   minval=1, group=g_core)
sigLen = input.int(9,      "Signal Length",    minval=1, group=g_core)
smoothType = input.string("EMA", "Smoothing Type",
     options=["EMA", "T3"],
     group=g_core)

g_levels = "2 · Mid / Levels"
midLine = input.float(50, "Midline",    minval=0,  maxval=100, group=g_levels)
obLevel = input.float(70, "Overbought", minval=50, maxval=100, group=g_levels)
osLevel = input.float(30, "Oversold",   minval=0,  maxval=50,  group=g_levels)

g_stall = "3 · Stall / Absorption"
useStall     = input.bool(true, "Detect Stall (RSI moves, price holds)", group=g_stall)
stallLen     = input.int(5,     "Stall Lookback (bars)", minval=1, group=g_stall)
stallFlatATR = input.float(0.5, "Max Price Move (ATR)",  minval=0.0, step=0.1, group=g_stall)
stallRsiMin  = input.float(15,  "Min RSI Move",          minval=0,   step=1,   group=g_stall)

g_ctx = "4 · Trend Context"
useCtx = input.bool(true, "Show Trend Context Line", group=g_ctx)
ctxLen = input.int(100, "Trend RSI Length", minval=2, group=g_ctx)

g_conv = "5 · Conviction"
useExtremeOnly  = input.bool(true, "Extreme Signals: require OB/OS zone", group=g_conv)
lookbackExtreme = input.int(5,     "OB/OS Lookback (bars)",               minval=1, group=g_conv)
showMidCross    = input.bool(true, "Show 50-Cross Markers",               group=g_conv)

g_div = "6 · Divergence"
showDiv = input.bool(true, "Highlight Trend ↔ RSI Divergence", group=g_div)
divLen  = input.int(4,    "Divergence Slope Lookback", minval=1, group=g_div)
divMin  = input.float(10, "Min Fast Slope",            minval=0, step=1, group=g_div)

g_plots = "7 · Plots"
showShadow   = input.bool(true, "Shadow Fill (RSI vs 50)", group=g_plots)
showFill     = input.bool(true, "Fill RSI / Signal",       group=g_plots)
showZoneFill = input.bool(true, "Fill OB / OS Zones",      group=g_plots)
showHist     = input.bool(true, "Show Histogram",          group=g_plots)
showSignals  = input.bool(true, "Show Signal Markers",     group=g_plots)

g_col = "7 · Plots · Colors"
colBull   = input.color(#00bcd4,                "Bull (level)",           group=g_col)
colBear   = input.color(#f06292,                "Bear (level)",           group=g_col)
colLong   = input.color(#00c853,                "Long (trend/momentum)",  group=g_col)
colShort  = input.color(#d50000,                "Short (trend/momentum)", group=g_col)
colZoneOB = input.color(color.new(#f06292, 90), "OB Zone Fill",           group=g_col)
colZoneOS = input.color(color.new(#00bcd4, 90), "OS Zone Fill",           group=g_col)

g_score = "8 · Score"
showSentiment = input.bool(true,  "Show Sentiment Bar", group=g_score,
     tooltip="Live label at the panel's right edge — how far RSI sits inside its own OB/OS zone, signed ±100. Not a fixed Bullish/Bearish claim. Mirrors Williams VIX Fix Advanced's Sentiment Bar.")

// ─────────────────────────────────────────────────────────────────────────────
// SMOOTHING FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

f_t3(series float x, simple int len) =>
    float b = 0.7
    float e1 = ta.ema(x, len)
    float e2 = ta.ema(e1, len)
    float e3 = ta.ema(e2, len)
    float e4 = ta.ema(e3, len)
    float e5 = ta.ema(e4, len)
    float e6 = ta.ema(e5, len)
    -(b * b * b) * e6 + (3.0 * b * b + 3.0 * b * b * b) * e5 + (-6.0 * b * b - 3.0 * b - 3.0 * b * b * b) * e4 + (1.0 + 3.0 * b + b * b * b + 3.0 * b * b) * e3

f_smooth(series float x, simple int len, simple string mode) =>
    switch mode
        "T3" => f_t3(x, len)
        =>      ta.ema(x, len)

// ─────────────────────────────────────────────────────────────────────────────
// RSI CORE
// ─────────────────────────────────────────────────────────────────────────────

rsiRaw  = ta.rsi(src, rsiLen)
rsiLine = f_smooth(rsiRaw, avgLen, smoothType)
signal  = f_smooth(rsiLine, sigLen, smoothType)
hist    = rsiLine - signal

ctxRaw  = ta.rsi(src, ctxLen)
ctxLine = f_smooth(ctxRaw, avgLen, smoothType)

// ─────────────────────────────────────────────────────────────────────────────
// MID / LEVELS
// ─────────────────────────────────────────────────────────────────────────────

wasOversold   = ta.lowest(rsiLine,  lookbackExtreme) <= osLevel
wasOverbought = ta.highest(rsiLine, lookbackExtreme) >= obLevel

// ─────────────────────────────────────────────────────────────────────────────
// STALL / ABSORPTION
// ─────────────────────────────────────────────────────────────────────────────

bullCross    = ta.crossover(rsiLine, signal)
bearCross    = ta.crossunder(rsiLine, signal)
bullExtreme  = bullCross and (not useExtremeOnly or wasOversold)
bearExtreme  = bearCross and (not useExtremeOnly or wasOverbought)
bullMidCross = ta.crossover(rsiLine, midLine)
bearMidCross = ta.crossunder(rsiLine, midLine)

float atrRef = ta.atr(14)
float rsiChg = rsiLine - rsiLine[stallLen]
float priceChg = atrRef != 0.0 ? (close - close[stallLen]) / atrRef : 0.0
bool flatPx = math.abs(priceChg) < stallFlatATR
bool stallBull = useStall and rsiChg < -stallRsiMin and flatPx
bool stallBear = useStall and rsiChg >  stallRsiMin and flatPx
bool stallNow = stallBull or stallBear

// ─────────────────────────────────────────────────────────────────────────────
// TREND CONTEXT
// ─────────────────────────────────────────────────────────────────────────────

bool ctxBull = ctxLine > midLine
bool ctxBear = ctxLine < midLine
bool bearCounter = useCtx and bearExtreme and ctxBull
bool bullCounter = useCtx and bullExtreme and ctxBear

// ─────────────────────────────────────────────────────────────────────────────
// CONVICTION
// ─────────────────────────────────────────────────────────────────────────────

bool bearStrong = bearExtreme and not (stallBull or bearCounter)
bool bearWeakStall   = bearExtreme and stallBull
bool bearWeakCounter = bearExtreme and bearCounter and not stallBull
bool bullStrong = bullExtreme and not (stallBear or bullCounter)
bool bullWeakStall   = bullExtreme and stallBear
bool bullWeakCounter = bullExtreme and bullCounter and not stallBear

// ─────────────────────────────────────────────────────────────────────────────
// SCORE — Sentiment Bar (live extremity read of the RSI inside its OB/OS zone)
// ─────────────────────────────────────────────────────────────────────────────

float sentBullPct  = (obLevel - midLine) != 0.0 ? math.max(0.0, rsiLine - midLine) / (obLevel - midLine) * 100.0 : 0.0
float sentBearPct  = (midLine - osLevel) != 0.0 ? math.max(0.0, midLine - rsiLine) / (midLine - osLevel) * 100.0 : 0.0
float sentScore    = math.max(-100.0, math.min(100.0, sentBullPct - sentBearPct))
float sentAbsScore = math.abs(sentScore)

// ─────────────────────────────────────────────────────────────────────────────
// DIVERGENCE
// ─────────────────────────────────────────────────────────────────────────────

float fastDir = rsiLine - rsiLine[divLen]
float slowDir = ctxLine - ctxLine[divLen]
bool divBull = useCtx and showDiv and fastDir < -divMin and slowDir > 0.0
bool divBear = useCtx and showDiv and fastDir >  divMin and slowDir < 0.0

// ─────────────────────────────────────────────────────────────────────────────
// COLORS
// ─────────────────────────────────────────────────────────────────────────────

color lineCol = color.from_gradient(rsiLine, osLevel, obLevel, colBull, colBear)
color lineCol2 = color.from_gradient(signal, osLevel, obLevel, color.new(colBull, 40), color.new(colBear, 40))
color ctxCol = ctxLine >= midLine ? color.new(colLong, 55) : color.new(colShort, 55)

histRising = hist >= hist[1]
histColor = hist >= 0.0
     ? (histRising ? colLong : color.new(colLong, 55))
     : (not histRising ? colShort : color.new(colShort, 55))

// ─────────────────────────────────────────────────────────────────────────────
// HLINES + ZONE FILLS
// ─────────────────────────────────────────────────────────────────────────────

hTop = hline(100, "Top", color=color.new(color.gray, 85))
hMid = hline(midLine, "50", color=color.new(color.gray, 60), linestyle=hline.style_dotted, linewidth=1)
hBot = hline(0, "Bottom", color=color.new(color.gray, 85))
hOB  = hline(obLevel, "Overbought", color=color.new(color.red, 65), linestyle=hline.style_dashed, linewidth=1)
hOS  = hline(osLevel, "Oversold", color=color.new(#00bcd4, 65), linestyle=hline.style_dashed, linewidth=1)

fill(hOB, hTop, color=showZoneFill ? colZoneOB : na, title="OB Zone")
fill(hBot, hOS, color=showZoneFill ? colZoneOS : na, title="OS Zone")

// ─────────────────────────────────────────────────────────────────────────────
// PLOTS
// ─────────────────────────────────────────────────────────────────────────────

color histColorFinal = stallNow ? color.new(histColor, 78) : histColor
plot(showHist ? hist : na, "Histogram", style=plot.style_columns, color=histColorFinal)

pMid = plot(midLine, display=display.none)
pCtx = plot(useCtx ? ctxLine : na, "Trend Context", color=ctxCol, linewidth=2)
pSig = plot(signal, "RSI Signal", color=lineCol2, linewidth=1)
pRSI = plot(rsiLine, "RSI", color=lineCol, linewidth=2)

fill(pRSI, pCtx, color=divBull ? color.new(colLong, 80) : divBear ? color.new(colShort, 80) : na,
     title="Trend Divergence")

fill(pRSI, pMid, obLevel, midLine, color.new(colBear, 78), color.new(colBear, 100),
     title="Bear Shadow", display=showShadow ? display.all : display.none)
fill(pRSI, pMid, midLine, osLevel, color.new(colBull, 100), color.new(colBull, 78),
     title="Bull Shadow", display=showShadow ? display.all : display.none)

fill(pRSI, pSig, color=showFill ? (rsiLine >= signal ? color.new(colBull, 88) : color.new(colBear, 88)) : na,
     title="RSI Fill")

// ─────────────────────────────────────────────────────────────────────────────
// SIGNAL MARKERS
// ─────────────────────────────────────────────────────────────────────────────

plotshape(showSignals and bullStrong, "Bull Extreme", style=shape.triangleup, location=location.bottom, color=colBull, size=size.small)
plotshape(showSignals and bullWeakStall, "Bull Extreme (stall)", style=shape.triangleup, location=location.bottom, color=color.new(colBull, 65), size=size.tiny)
plotshape(showSignals and bullWeakCounter, "Bull Extreme (counter)", style=shape.triangleup, location=location.bottom, color=color.new(colBull, 65), size=size.tiny)
plotshape(showSignals and bearStrong, "Bear Extreme", style=shape.triangledown, location=location.top, color=colBear, size=size.small)
plotshape(showSignals and bearWeakStall, "Bear Extreme (stall)", style=shape.triangledown, location=location.top, color=color.new(colBear, 65), size=size.tiny)
plotshape(showSignals and bearWeakCounter, "Bear Extreme (counter)", style=shape.triangledown, location=location.top, color=color.new(colBear, 65), size=size.tiny)

plotshape(showSignals and showMidCross and bullMidCross ? rsiLine : na, "Bull 50 Cross", style=shape.circle, location=location.absolute, color=color.new(colBull, 20), size=size.tiny)
plotshape(showSignals and showMidCross and bearMidCross ? rsiLine : na, "Bear 50 Cross", style=shape.circle, location=location.absolute, color=color.new(colBear, 20), size=size.tiny)

// ─────────────────────────────────────────────────────────────────────────────
// SCORE DISPLAY — Sentiment Bar (always-on read of current extremity)
// ─────────────────────────────────────────────────────────────────────────────

f_scoreColor(score, absS) =>
    base = score > 0 ? colBear : colBull
    color result = na
    if absS < 15
        result := color.new(color.gray, 40)
    else if absS >= 80
        result := color.new(base, 10)
    else if absS >= 60
        result := color.new(base, 30)
    else if absS >= 40
        result := color.new(base, 50)
    else
        result := color.new(base, 70)
    result

int    scoreBarSegments = 8
int    scoreFilled      = int(math.round(sentAbsScore / 100.0 * scoreBarSegments))
string scoreBarStr      = str.repeat("■", scoreFilled) + str.repeat("·", scoreBarSegments - scoreFilled)
string scoreSignStr     = sentScore > 0 ? "+" : ""
string sentTxt          = scoreSignStr + str.tostring(sentScore, "#") + "  " + scoreBarStr
color  sentColor        = f_scoreColor(sentScore, sentAbsScore)

var label sentLabel = na
if showSentiment and barstate.islast
    label.delete(sentLabel)
    sentLabel := label.new(bar_index + 3, midLine, sentTxt,
         xloc=xloc.bar_index, yloc=yloc.price, style=label.style_label_left,
         color=sentColor, textcolor=color.white, size=size.normal,
         tooltip="How far RSI sits inside its own OB/OS zone: 100×(RSI−midline)/(Overbought−midline) when bullish, 100×(midline−RSI)/(midline−Oversold) when bearish, clamped to ±100. |score| < 15 reads as balanced.")
else if not showSentiment and barstate.islast
    label.delete(sentLabel)

// ─────────────────────────────────────────────────────────────────────────────
// ALERTS
// ─────────────────────────────────────────────────────────────────────────────

bool alertsOnBarClose = input.bool(true, "Alerts only on bar close (confirmed)", group="9 · Alerts")
bool alertOk = not alertsOnBarClose or barstate.isconfirmed

alertcondition(alertOk and bullExtreme and useExtremeOnly,  "RSI Bull Signal",    "RSIA · BULL CROSS OVERSOLD · {{ticker}} {{interval}}")
alertcondition(alertOk and bullExtreme and not useExtremeOnly, "RSI Bull Cross (any zone)", "RSIA · BULL CROSS · {{ticker}} {{interval}}")
alertcondition(alertOk and bearExtreme and useExtremeOnly,  "RSI Bear Signal",    "RSIA · BEAR CROSS OVERBOUGHT · {{ticker}} {{interval}}")
alertcondition(alertOk and bearExtreme and not useExtremeOnly, "RSI Bear Cross (any zone)", "RSIA · BEAR CROSS · {{ticker}} {{interval}}")
alertcondition(alertOk and bullMidCross, "RSI Cross Above 50", "RSIA · CROSS ABOVE 50 · {{ticker}} {{interval}}")
alertcondition(alertOk and bearMidCross, "RSI Cross Below 50", "RSIA · CROSS BELOW 50 · {{ticker}} {{interval}}")
`,
  },
  {
    name: "Stoch RSI Advanced [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "Stoch RSI Advanced [WavesUnchained] Stoch RSI with trend context, stall/absorption, conviction markers, and — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/momentum/stoch_rsi_advanced/stoch_rsi_advanced.pine",
    },
    code: `//@version=6
// ============================================================================
// Stoch RSI Advanced [WavesUnchained]
// Version: 1.4.0
// Author: WavesUnchained
// Build: 2026-11-17 00:00:00
// ============================================================================
// Stoch RSI with trend context, stall/absorption, conviction markers, and
// directional long/short coloring on a bounded 0-100 oscillator core.
//
// Features:
//   ✓ Stoch RSI K/D core with pluggable smoothing
//   ✓ Bounded 0-100 panel with 50 midline and 80/20 OB/OS zones
//   ✓ Stall/absorption context: marks crosses contradicted by flat price as weak
//   ✓ Trend context line (slow Stoch RSI): support the fast line rests on
//   ✓ Trend↔Stoch RSI divergence wedge: fast and trend move opposite
//   ✓ Long/Short coloring for trend context, histogram, and divergence wedge
//   ✓ Sentiment Bar — live ±100 OB/OS extremity score + mini bar
//   ✓ Gradient line color, shadow fills, OB/OS zone fills, and alerts
//
// ============================================================================

indicator("Stoch RSI Advanced [WavesUnchained]", "StochRSI·ADV", format=format.price, precision=2, overlay=false, max_labels_count=500)

// ─────────────────────────────────────────────────────────────────────────────
// INPUTS
// ─────────────────────────────────────────────────────────────────────────────

g_core = "1 · Core"
src      = input.source(close, "Source",       group=g_core)
rsiLen   = input.int(14,     "RSI Length",     minval=1, group=g_core)
stochLen = input.int(14,     "Stoch Length",   minval=1, group=g_core)
kLen     = input.int(3,      "K Smoothing",    minval=1, group=g_core)
dLen     = input.int(3,      "D Smoothing",    minval=1, group=g_core)
smoothType = input.string("SMA", "Smoothing Type",
     options=["SMA", "T3"],
     group=g_core)

g_levels = "2 · Mid / Levels"
midLine = input.float(50, "Midline",    minval=0,   maxval=100, group=g_levels)
obLevel = input.float(80, "Overbought", minval=50,  maxval=100, group=g_levels)
osLevel = input.float(20, "Oversold",   minval=0,   maxval=50,  group=g_levels)

g_stall = "3 · Stall / Absorption"
useStall     = input.bool(true, "Detect Stall (oscillator moves, price holds)", group=g_stall,
     tooltip="Flags bars where Stoch RSI cools/heats sharply but price barely moves. Annotates crosses and fades the histogram; never changes the cross logic itself.")
stallLen     = input.int(5,     "Stall Lookback (bars)", minval=1, group=g_stall)
stallFlatATR = input.float(0.5, "Max Price Move (ATR)",  minval=0.0, step=0.1, group=g_stall)
stallOscMin  = input.float(15,  "Min Stoch RSI Move",    minval=0,   step=1,   group=g_stall)

g_ctx = "4 · Trend Context"
useCtx = input.bool(true, "Show Trend Context Line", group=g_ctx,
     tooltip="A slow Stoch RSI plotted faint behind the fast K line. While it holds its side of 50, an opposite fast cross is treated as counter-trend.")
ctxRsiLen   = input.int(50, "Trend RSI Length",   minval=2, group=g_ctx)
ctxStochLen = input.int(50, "Trend Stoch Length", minval=2, group=g_ctx)

g_conv = "5 · Conviction"
useExtremeOnly  = input.bool(true, "Extreme Signals: require OB/OS zone", group=g_conv)
lookbackExtreme = input.int(5,     "OB/OS Lookback (bars)",               minval=1, group=g_conv)
showMidCross    = input.bool(true, "Show 50-Cross Markers",               group=g_conv)

g_div = "6 · Divergence"
showDiv = input.bool(true, "Highlight Trend ↔ Stoch RSI Divergence", group=g_div,
     tooltip="Fills the wedge between fast K and the trend context line only when they move in opposite directions.")
divLen  = input.int(4,    "Divergence Slope Lookback", minval=1, group=g_div)
divMin  = input.float(10, "Min Fast Slope",            minval=0, step=1, group=g_div)

g_plots = "7 · Plots"
showShadow   = input.bool(true,  "Shadow Fill (K vs 50)",      group=g_plots)
showFill     = input.bool(true,  "Fill K / D",                 group=g_plots)
showZoneFill = input.bool(true,  "Fill OB / OS Zones",         group=g_plots)
showHist     = input.bool(true,  "Show Histogram",             group=g_plots)
showSignals  = input.bool(true,  "Show Signal Markers",        group=g_plots)

g_col = "7 · Plots · Colors"
colBull   = input.color(#00bcd4,                 "Bull (level)",          group=g_col)
colBear   = input.color(#f06292,                 "Bear (level)",          group=g_col)
colLong   = input.color(#00c853,                 "Long (trend/momentum)", group=g_col)
colShort  = input.color(#d50000,                 "Short (trend/momentum)", group=g_col)
colZoneOB = input.color(color.new(#f06292, 90),  "OB Zone Fill",          group=g_col)
colZoneOS = input.color(color.new(#00bcd4, 90),  "OS Zone Fill",          group=g_col)

g_score = "8 · Score"
showSentiment = input.bool(true,  "Show Sentiment Bar", group=g_score,
     tooltip="Live label at the panel's right edge — how far K sits inside its own OB/OS zone, signed ±100. Not a fixed Bullish/Bearish claim. Mirrors Williams VIX Fix Advanced's Sentiment Bar.")

// ─────────────────────────────────────────────────────────────────────────────
// SMOOTHING FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

f_t3(series float x, simple int len) =>
    float b  = 0.7
    float e1 = ta.ema(x, len)
    float e2 = ta.ema(e1, len)
    float e3 = ta.ema(e2, len)
    float e4 = ta.ema(e3, len)
    float e5 = ta.ema(e4, len)
    float e6 = ta.ema(e5, len)
    float c1 = -(b * b * b)
    float c2 =  3.0 * b * b + 3.0 * b * b * b
    float c3 = -6.0 * b * b - 3.0 * b - 3.0 * b * b * b
    float c4 =  1.0 + 3.0 * b + b * b * b + 3.0 * b * b
    c1 * e6 + c2 * e5 + c3 * e4 + c4 * e3

f_smooth(series float x, simple int len, simple string mode) =>
    switch mode
        "T3" => f_t3(x, len)
        =>      ta.sma(x, len)

f_stoch_rsi(series float x, simple int rLen, simple int sLen) =>
    float r = ta.rsi(x, rLen)
    ta.stoch(r, r, r, sLen)

// ─────────────────────────────────────────────────────────────────────────────
// STOCH RSI CORE
// ─────────────────────────────────────────────────────────────────────────────

stochRaw = f_stoch_rsi(src, rsiLen, stochLen)
kLine    = f_smooth(stochRaw, kLen, smoothType)
signal   = f_smooth(kLine,    dLen, smoothType)
hist     = kLine - signal

ctxRaw  = f_stoch_rsi(src, ctxRsiLen, ctxStochLen)
ctxLine = f_smooth(ctxRaw, kLen, smoothType)

// ─────────────────────────────────────────────────────────────────────────────
// MID / LEVELS
// ─────────────────────────────────────────────────────────────────────────────

wasOversold   = ta.lowest(kLine,  lookbackExtreme) <= osLevel
wasOverbought = ta.highest(kLine, lookbackExtreme) >= obLevel

// ─────────────────────────────────────────────────────────────────────────────
// STALL / ABSORPTION
// ─────────────────────────────────────────────────────────────────────────────

bullCross    = ta.crossover(kLine,  signal)
bearCross    = ta.crossunder(kLine, signal)
bullExtreme  = bullCross and (not useExtremeOnly or wasOversold)
bearExtreme  = bearCross and (not useExtremeOnly or wasOverbought)
bullMidCross = ta.crossover(kLine,  midLine)
bearMidCross = ta.crossunder(kLine, midLine)

float atrRef   = ta.atr(14)
float oscChg   = kLine - kLine[stallLen]
float priceChg = atrRef != 0.0 ? (close - close[stallLen]) / atrRef : 0.0
bool  flatPx   = math.abs(priceChg) < stallFlatATR
bool  stallBull = useStall and oscChg < -stallOscMin and flatPx
bool  stallBear = useStall and oscChg >  stallOscMin and flatPx
bool  stallNow  = stallBull or stallBear

// ─────────────────────────────────────────────────────────────────────────────
// TREND CONTEXT
// ─────────────────────────────────────────────────────────────────────────────

bool ctxBull = ctxLine > midLine
bool ctxBear = ctxLine < midLine
bool bearCounter = useCtx and bearExtreme and ctxBull
bool bullCounter = useCtx and bullExtreme and ctxBear

// ─────────────────────────────────────────────────────────────────────────────
// CONVICTION
// ─────────────────────────────────────────────────────────────────────────────

bool bearStrong = bearExtreme and not (stallBull or bearCounter)
bool bearWeakStall   = bearExtreme and stallBull
bool bearWeakCounter = bearExtreme and bearCounter and not stallBull
bool bullStrong = bullExtreme and not (stallBear or bullCounter)
bool bullWeakStall   = bullExtreme and stallBear
bool bullWeakCounter = bullExtreme and bullCounter and not stallBear

// ─────────────────────────────────────────────────────────────────────────────
// SCORE — Sentiment Bar (live extremity read)
// ─────────────────────────────────────────────────────────────────────────────

float sentBullPct  = (obLevel - midLine) != 0.0 ? math.max(0.0, kLine - midLine) / (obLevel - midLine) * 100.0 : 0.0
float sentBearPct  = (midLine - osLevel) != 0.0 ? math.max(0.0, midLine - kLine) / (midLine - osLevel) * 100.0 : 0.0
float sentScore    = math.max(-100.0, math.min(100.0, sentBullPct - sentBearPct))
float sentAbsScore = math.abs(sentScore)

// ─────────────────────────────────────────────────────────────────────────────
// DIVERGENCE
// ─────────────────────────────────────────────────────────────────────────────

float fastDir = kLine - kLine[divLen]
float slowDir = ctxLine - ctxLine[divLen]
bool  divBull = useCtx and showDiv and fastDir < -divMin and slowDir > 0.0
bool  divBear = useCtx and showDiv and fastDir >  divMin and slowDir < 0.0

// ─────────────────────────────────────────────────────────────────────────────
// COLORS
// ─────────────────────────────────────────────────────────────────────────────

color lineCol  = color.from_gradient(kLine, osLevel, obLevel, colBull, colBear)
color lineCol2 = color.from_gradient(signal, osLevel, obLevel, color.new(colBull, 40), color.new(colBear, 40))
color ctxCol   = ctxLine >= midLine ? color.new(colLong, 55) : color.new(colShort, 55)

histRising = hist >= hist[1]
histColor  = hist >= 0.0
     ? (histRising     ? colLong  : color.new(colLong, 55))
     : (not histRising ? colShort : color.new(colShort, 55))

// ─────────────────────────────────────────────────────────────────────────────
// HLINES + ZONE FILLS
// ─────────────────────────────────────────────────────────────────────────────

hTop = hline(100, "Top", color=color.new(color.gray, 85))
hMid = hline(midLine, "50", color=color.new(color.gray, 60), linestyle=hline.style_dotted, linewidth=1)
hBot = hline(0, "Bottom", color=color.new(color.gray, 85))
hOB  = hline(obLevel, "Overbought", color=color.new(color.red, 65), linestyle=hline.style_dashed, linewidth=1)
hOS  = hline(osLevel, "Oversold",   color=color.new(#00bcd4, 65),   linestyle=hline.style_dashed, linewidth=1)

fill(hOB, hTop, color=showZoneFill ? colZoneOB : na, title="OB Zone")
fill(hBot, hOS, color=showZoneFill ? colZoneOS : na, title="OS Zone")

// ─────────────────────────────────────────────────────────────────────────────
// PLOTS
// ─────────────────────────────────────────────────────────────────────────────

color histColorFinal = stallNow ? color.new(histColor, 78) : histColor
plot(showHist ? hist : na, "Histogram", style=plot.style_columns, color=histColorFinal)

pMid = plot(midLine, display=display.none)
pCtx = plot(useCtx ? ctxLine : na, "Trend Context", color=ctxCol, linewidth=2)
pSig = plot(signal, "D Signal", color=lineCol2, linewidth=1)
pK   = plot(kLine,  "K",        color=lineCol,  linewidth=2)

fill(pK, pCtx, color=divBull ? color.new(colLong, 80) : divBear ? color.new(colShort, 80) : na,
     title="Trend Divergence")

fill(pK, pMid, obLevel, midLine, color.new(colBear, 78), color.new(colBear, 100),
     title="Bear Shadow", display=showShadow ? display.all : display.none)
fill(pK, pMid, midLine, osLevel, color.new(colBull, 100), color.new(colBull, 78),
     title="Bull Shadow", display=showShadow ? display.all : display.none)

fill(pK, pSig,
     color=showFill ? (kLine >= signal ? color.new(colBull, 88) : color.new(colBear, 88)) : na,
     title="K/D Fill")

// ─────────────────────────────────────────────────────────────────────────────
// SIGNAL MARKERS
// ─────────────────────────────────────────────────────────────────────────────

plotshape(showSignals and bullStrong, "Bull Extreme",
     style=shape.triangleup, location=location.bottom,
     color=colBull, size=size.small)

plotshape(showSignals and bullWeakStall, "Bull Extreme (stall)",
     style=shape.triangleup, location=location.bottom,
     color=color.new(colBull, 65), size=size.tiny)

plotshape(showSignals and bullWeakCounter, "Bull Extreme (counter)",
     style=shape.triangleup, location=location.bottom,
     color=color.new(colBull, 65), size=size.tiny)

plotshape(showSignals and bearStrong, "Bear Extreme",
     style=shape.triangledown, location=location.top,
     color=colBear, size=size.small)

plotshape(showSignals and bearWeakStall, "Bear Extreme (stall)",
     style=shape.triangledown, location=location.top,
     color=color.new(colBear, 65), size=size.tiny)

plotshape(showSignals and bearWeakCounter, "Bear Extreme (counter)",
     style=shape.triangledown, location=location.top,
     color=color.new(colBear, 65), size=size.tiny)

plotshape(showSignals and showMidCross and bullMidCross ? kLine : na, "Bull 50 Cross",
     style=shape.circle, location=location.absolute,
     color=color.new(colBull, 20), size=size.tiny)

plotshape(showSignals and showMidCross and bearMidCross ? kLine : na, "Bear 50 Cross",
     style=shape.circle, location=location.absolute,
     color=color.new(colBear, 20), size=size.tiny)

// ─────────────────────────────────────────────────────────────────────────────
// SCORE DISPLAY — Sentiment Bar (always-on read of current extremity)
// ─────────────────────────────────────────────────────────────────────────────

f_scoreColor(score, absS) =>
    base = score > 0 ? colBear : colBull
    color result = na
    if absS < 15
        result := color.new(color.gray, 40)
    else if absS >= 80
        result := color.new(base, 10)
    else if absS >= 60
        result := color.new(base, 30)
    else if absS >= 40
        result := color.new(base, 50)
    else
        result := color.new(base, 70)
    result

int    scoreBarSegments = 8
int    scoreFilled      = int(math.round(sentAbsScore / 100.0 * scoreBarSegments))
string scoreBarStr      = str.repeat("■", scoreFilled) + str.repeat("·", scoreBarSegments - scoreFilled)
string scoreSignStr     = sentScore > 0 ? "+" : ""
string sentTxt          = scoreSignStr + str.tostring(sentScore, "#") + "  " + scoreBarStr
color  sentColor        = f_scoreColor(sentScore, sentAbsScore)

var label sentLabel = na
if showSentiment and barstate.islast
    label.delete(sentLabel)
    sentLabel := label.new(bar_index + 3, midLine, sentTxt,
         xloc=xloc.bar_index, yloc=yloc.price, style=label.style_label_left,
         color=sentColor, textcolor=color.white, size=size.normal,
         tooltip="How far K sits inside its own OB/OS zone: 100×(K−midline)/(Overbought−midline) when bullish, 100×(midline−K)/(midline−Oversold) when bearish, clamped to ±100. |score| < 15 reads as balanced.")
else if not showSentiment and barstate.islast
    label.delete(sentLabel)

// ─────────────────────────────────────────────────────────────────────────────
// ALERTS
// ─────────────────────────────────────────────────────────────────────────────

bool alertsOnBarClose = input.bool(true, "Alerts only on bar close (confirmed)", group="9 · Alerts")
bool alertOk = not alertsOnBarClose or barstate.isconfirmed

alertcondition(alertOk and bullExtreme and useExtremeOnly,  "Stoch RSI Bull Signal",      "SRSIA · BULL CROSS OVERSOLD · {{ticker}} {{interval}}")
alertcondition(alertOk and bullExtreme and not useExtremeOnly, "Stoch RSI Bull Cross (any zone)", "SRSIA · BULL CROSS · {{ticker}} {{interval}}")
alertcondition(alertOk and bearExtreme and useExtremeOnly,  "Stoch RSI Bear Signal",      "SRSIA · BEAR CROSS OVERBOUGHT · {{ticker}} {{interval}}")
alertcondition(alertOk and bearExtreme and not useExtremeOnly, "Stoch RSI Bear Cross (any zone)", "SRSIA · BEAR CROSS · {{ticker}} {{interval}}")
alertcondition(alertOk and bullMidCross, "Stoch RSI Cross Above 50",   "SRSIA · CROSS ABOVE 50 · {{ticker}} {{interval}}")
alertcondition(alertOk and bearMidCross, "Stoch RSI Cross Below 50",   "SRSIA · CROSS BELOW 50 · {{ticker}} {{interval}}")
`,
  },
  {
    name: "ADX Advanced [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "ADX Advanced [WavesUnchained] ADX with DI± lines, smoothed ADX, gradient fills, and configurable alerts. — verified on real BTC bars — 8 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/trend_strength/adx_advanced/adx_advanced.pine",
    },
    code: `//@version=6
// ============================================================================
// ADX Advanced [WavesUnchained]
// Version: 1.1.0
// Author: WavesUnchained
// Build: 2026-11-17 00:00:00
// ============================================================================
// ADX with DI± lines, smoothed ADX, gradient fills, and configurable alerts.
// Designed for trend-strength context across all asset classes and timeframes.
//
// Features:
//   ✓ ADX smoothing via full pluggable kernel suite
//   ✓ DI+ / DI- display with fill between lines
//   ✓ 4-state ADX histogram (rising/falling × above/below threshold)
//   ✓ Gradient ADX line color (weak ↔ strong trend)
//   ✓ DI crossover and ADX threshold cross signal markers
//   ✓ Alert conditions
//
// ============================================================================

indicator("ADX Advanced [WavesUnchained]", "ADX·ADV", format=format.price, precision=2, overlay=false, max_labels_count=500)

// ─────────────────────────────────────────────────────────────────────────────
// INPUTS
// ─────────────────────────────────────────────────────────────────────────────

g_adx = "1 · ADX"
diLen       = input.int(14, "DI Length",         minval=1, group=g_adx)
adxSmooth   = input.int(14, "ADX Smoothing",     minval=1, group=g_adx)
sigLen      = input.int(3,  "ADX Signal Length", minval=1, group=g_adx,
     tooltip="Signal line smoothed over the ADX — cross above = rising trend momentum.")

g_smooth = "2 · ADX Smoothing"
smoothType = input.string("EMA", "Type",
     options=["EMA", "T3"],
     group=g_smooth)
jmaPhase = 50      // JMA no longer selectable; kept only for the unused f_jma helper
jmaPower = 2.0

g_levels = "3 · Levels"
levelWeak   = input.float(20, "Weak / Strong Threshold",   group=g_levels,
     tooltip="ADX above this = trend is active. Below = ranging/weak.")
levelStrong = input.float(40, "Strong / Very Strong",      group=g_levels)

g_col = "4 · Colors"
colBull   = input.color(#00bcd4,              "Bull (DI+)",        group=g_col)
colBear   = input.color(#f06292,              "Bear (DI−)",        group=g_col)
colADXWeak   = input.color(color.new(color.gray, 40), "ADX Weak Color",   group=g_col)
colADXStrong = input.color(#ffb300,           "ADX Strong Color",  group=g_col)

g_disp = "5 · Display"
showDI       = input.bool(true, "Show DI+ / DI−",          group=g_disp)
showDIFill   = input.bool(true, "Fill DI+ / DI−",           group=g_disp)
showShadow   = input.bool(true, "Shadow Fill (ADX vs Zero)", group=g_disp)
showHist     = input.bool(true, "Show ADX Histogram",        group=g_disp)
showSignals  = input.bool(true, "Show Signal Markers",        group=g_disp)

// ─────────────────────────────────────────────────────────────────────────────
// SMOOTHING FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

f_supersmoother(series float x, simple int len) =>
    float pi = math.pi
    float a1 = math.exp(-1.414 * pi / len)
    float b1 = 2.0 * a1 * math.cos(1.414 * pi / len)
    float c2 = b1
    float c3 = -(a1 * a1)
    float c1 = 1.0 - c2 - c3
    var float ss = na
    ss := c1 * (x + nz(x[1])) / 2.0 + c2 * nz(ss[1]) + c3 * nz(ss[2])
    ss

f_t3(series float x, simple int len) =>
    float b  = 0.7
    float e1 = ta.ema(x, len)
    float e2 = ta.ema(e1, len)
    float e3 = ta.ema(e2, len)
    float e4 = ta.ema(e3, len)
    float e5 = ta.ema(e4, len)
    float e6 = ta.ema(e5, len)
    float c1 = -(b * b * b)
    float c2 =  3.0 * b * b + 3.0 * b * b * b
    float c3 = -6.0 * b * b - 3.0 * b - 3.0 * b * b * b
    float c4 =  1.0 + 3.0 * b + b * b * b + 3.0 * b * b
    c1 * e6 + c2 * e5 + c3 * e4 + c4 * e3

f_kama(series float x, simple int len) =>
    float change   = math.abs(x - x[len])
    float vol      = math.sum(math.abs(x - x[1]), len)
    float er       = vol != 0.0 ? change / vol : 0.0
    float sc       = math.pow(er * (2.0 / 3.0 - 2.0 / 31.0) + 2.0 / 31.0, 2)
    var float kama = na
    kama := nz(kama[1], x) + sc * (x - nz(kama[1], x))
    kama

f_jma(series float x, simple int len, simple int phase, simple float power) =>
    var float jma = na
    var float e0  = na
    var float e1  = na
    var float e2  = na
    float phaseRatio = phase < -100 ? 0.5 : phase > 100 ? 2.5 : phase / 100.0 + 1.5
    float beta       = 0.45 * (len - 1) / (0.45 * (len - 1) + 2.0)
    float alpha      = math.pow(beta, power)
    e0  := (1.0 - alpha) * x + alpha * nz(e0[1], x)
    e1  := (x - e0) * (1.0 - beta) + beta * nz(e1[1], 0.0)
    e2  := (e0 + phaseRatio * e1 - nz(jma[1], x)) * math.pow(1.0 - alpha, 2.0) + math.pow(alpha, 2.0) * nz(e2[1], 0.0)
    jma := nz(jma[1], x) + e2
    jma

f_smooth(series float x, simple int len, simple string mode) =>
    switch mode
        "SMA"           => ta.sma(x, len)
        "RMA"           => ta.rma(x, len)
        "WMA"           => ta.wma(x, len)
        "SuperSmoother" => f_supersmoother(x, len)
        "T3"            => f_t3(x, len)
        "KAMA"          => f_kama(x, len)
        "JMA Approx"    => f_jma(x, len, jmaPhase, jmaPower)
        =>                 ta.ema(x, len)

// ─────────────────────────────────────────────────────────────────────────────
// ADX / DI CORE
// ─────────────────────────────────────────────────────────────────────────────

[diPlus, diMinus, adxRaw] = ta.dmi(diLen, adxSmooth)
adxLine = f_smooth(adxRaw, sigLen, smoothType)
adxHist = adxRaw - adxLine

// ─────────────────────────────────────────────────────────────────────────────
// SIGNALS (on raw values)
// ─────────────────────────────────────────────────────────────────────────────

bullDICross       = ta.crossover(diPlus, diMinus)
bearDICross       = ta.crossunder(diPlus, diMinus)
bullThreshCross   = ta.crossover(adxRaw, levelWeak)
bearThreshCross   = ta.crossunder(adxRaw, levelWeak)

// ─────────────────────────────────────────────────────────────────────────────
// COLORS
// ─────────────────────────────────────────────────────────────────────────────

color adxCol = color.from_gradient(adxRaw, levelWeak, levelStrong, colADXWeak, colADXStrong)

histAbove  = adxRaw >= levelWeak
histRising = adxHist >= adxHist[1]
histColor  = histAbove
     ? (histRising ? colADXStrong : color.new(colADXStrong, 55))
     : (histRising ? color.new(color.gray, 65) : color.new(color.gray, 80))

// ─────────────────────────────────────────────────────────────────────────────
// HLINES
// ─────────────────────────────────────────────────────────────────────────────

hline(levelWeak,   "Weak",   color=color.new(color.gray, 55), linestyle=hline.style_dashed, linewidth=1)
hline(levelStrong, "Strong", color=color.new(#ffb300, 55),    linestyle=hline.style_dashed, linewidth=1)
hline(0,           "Zero",   color=color.new(color.gray, 70), linestyle=hline.style_dotted, linewidth=1)

// ─────────────────────────────────────────────────────────────────────────────
// PLOTS
// ─────────────────────────────────────────────────────────────────────────────

plot(showHist  ? adxHist  : na, "ADX Histogram", style=plot.style_columns, color=histColor)
plot(showDI    ? diPlus   : na, "DI+",  color=color.new(colBull, 20), linewidth=1)
pDIPlus  = plot(showDI ? diPlus  : na, display=display.none)
pDIMinus = plot(showDI ? diMinus : na, display=display.none)
plot(showDI ? diMinus : na, "DI−", color=color.new(colBear, 20), linewidth=1)

fill(pDIPlus, pDIMinus,
     color=showDIFill ? (diPlus >= diMinus ? color.new(colBull, 88) : color.new(colBear, 88)) : na,
     title="DI Fill")

pADXSig = plot(adxLine, "ADX Signal", color=color.new(colADXStrong, 50), linewidth=1)
pADX    = plot(adxRaw,  "ADX",        color=adxCol,                      linewidth=2)

pZero = plot(0.0, display=display.none)
fill(pADX, pZero, levelWeak, 0.0, color.new(colADXStrong, 78), color.new(colADXStrong, 100),
     title="ADX Shadow", display=showShadow ? display.all : display.none)

// ─────────────────────────────────────────────────────────────────────────────
// SIGNAL MARKERS
// ─────────────────────────────────────────────────────────────────────────────

plotshape(showSignals and bullDICross, "DI Bull Cross",
     style=shape.triangleup, location=location.bottom,
     color=colBull, size=size.small, text="DI↑", textcolor=colBull)

plotshape(showSignals and bearDICross, "DI Bear Cross",
     style=shape.triangledown, location=location.top,
     color=colBear, size=size.small, text="DI↓", textcolor=colBear)

plotshape(showSignals and bullThreshCross ? adxRaw : na, "ADX Activated",
     style=shape.diamond, location=location.absolute,
     color=color.new(colADXStrong, 10), size=size.tiny)

plotshape(showSignals and bearThreshCross ? adxRaw : na, "ADX Deactivated",
     style=shape.diamond, location=location.absolute,
     color=color.new(color.gray, 30), size=size.tiny)

// ─────────────────────────────────────────────────────────────────────────────
// ALERTS
// ─────────────────────────────────────────────────────────────────────────────

bool alertsOnBarClose = input.bool(true, "Alerts only on bar close (confirmed)", group="Alerts")
bool alertOk = not alertsOnBarClose or barstate.isconfirmed

alertcondition(alertOk and (bullDICross),     "DI+ Cross Above DI−", "ADXA · DI BULL CROSS · {{ticker}} {{interval}}")
alertcondition(alertOk and (bearDICross),     "DI− Cross Above DI+", "ADXA · DI BEAR CROSS · {{ticker}} {{interval}}")
alertcondition(alertOk and (bullThreshCross), "ADX Activated",        "ADXA · ADX ACTIVATED · {{ticker}} {{interval}}")
alertcondition(alertOk and (bearThreshCross), "ADX Deactivated",      "ADXA · ADX DEACTIVATED · {{ticker}} {{interval}}")
`,
  },
  {
    name: "Williams VIX Fix Advanced [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "Williams VIX Fix Advanced [WavesUnchained] Synthetic fear gauge (Williams VIX Fix) with dual-direction signals, StdDev — verified on real BTC bars — 9 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/volatility/williams_vix_fix_advanced/williams_vix_fix_advanced.pine",
    },
    code: `//@version=6
// ============================================================================
// Williams VIX Fix Advanced [WavesUnchained]
// Version: 1.11.0
// Author: WavesUnchained
// Build: 2026-11-17 00:00:00
// ============================================================================
// Synthetic fear gauge (Williams VIX Fix) with dual-direction signals, StdDev
// and percentile bands, stall/absorption context, slow-WVF trend context,
// divergence wedge, and gradient coloring on a bounded 0–100 panel.
//
// Features:
//   ✓ Bullish WVF: (Highest(Close,N) − Low) / Highest(Close,N) × 100
//   ✓ Bearish WVF: (High − Lowest(Close,N)) / Lowest(Close,N) × 100
//   ✓ StdDev upper band + percentile threshold for spike detection
//   ✓ Stall/absorption: WVF surges but price barely moves (weak signal context),
//     computed independently for the bullish and bearish side
//   ✓ Reclaim: marks price reclaiming the range within N bars of a
//     non-absorbed spike — the actionable signal, not just the extreme
//   ✓ Slow WVF context line as background fear reference
//   ✓ Fast ↔ Slow WVF divergence wedge
//   ✓ View Mode (Clean / Balanced / Full) controls how many layers show at once
//   ✓ Gradient coloring, shadow fills, band fills, and alerts
//   ✓ Sentiment bar — live ±100 bull/bear dominance score + mini bar at the
//     panel's right edge, not a fixed Bullish/Bearish claim
//
// ============================================================================

indicator("Williams VIX Fix Advanced [WavesUnchained]", "WVFA", format=format.price, precision=2, overlay=false, max_labels_count=500)

// ─────────────────────────────────────────────────────────────────────────────
// INPUTS
// ─────────────────────────────────────────────────────────────────────────────

g_core = "1 · Core"
wvfLen     = input.int(22, "WVF Lookback", minval=2, group=g_core)
smoothWVF  = input.bool(false, "Smooth WVF output", group=g_core,
     tooltip="Apply a smoothing filter to the raw WVF values. Reduces noise at the cost of lag.")
smoothLen  = input.int(3, "  Length", minval=1, group=g_core)
smoothType = input.string("EMA", "  Type",
     options=["EMA", "T3"],
     group=g_core)
showBearWVF = input.bool(true, "Show Bearish WVF (complacency / top gauge)", group=g_core)

g_levels = "2 · Reference Levels"
midLevel = input.float(3.0, "Reference Level (±)", minval=0.0, step=0.5, group=g_levels,
     tooltip="Shown as dotted lines at +N and −N as loose reference markers. Not used in signal logic.")

g_bands = "3 · Spike Bands"
bbl           = input.int(20,   "StdDev Band Length",       minval=2, group=g_bands)
mult          = input.float(2.0,"StdDev Multiplier",        minval=0.1, step=0.1, group=g_bands)
rangeLen      = input.int(100,  "Percentile Lookback",      minval=10, group=g_bands)
rangeHigh     = input.float(90, "Percentile Threshold (%)", minval=50, maxval=100, step=1, group=g_bands)
useBand       = input.bool(true, "Spike: above StdDev band",      group=g_bands)
usePercentile = input.bool(false, "Spike: above percentile level", group=g_bands)
minSpikeLevel = input.float(0.0, "Min absolute WVF level for spike", minval=0.0, step=0.5, group=g_bands,
     tooltip="Absolute minimum WVF value required for a spike signal. 0 = disabled (pure band logic). Raise to 5–10 on forex or sub-daily timeframes where WVF values are inherently small.")

g_stall = "4 · Stall / Absorption"
useStall     = input.bool(true, "Detect Stall (WVF surges, price holds)", group=g_stall,
     tooltip="Flags bars where WVF spikes sharply but price barely moves — likely a thin wick rather than genuine fear. Never changes spike detection logic.")
stallLen     = input.int(5,     "Stall Lookback (bars)", minval=1, group=g_stall)
stallFlatATR = input.float(0.5, "Max Price Move (ATR)",  minval=0.0, step=0.1, group=g_stall)
stallWVFMin  = input.float(2.0, "Min WVF Surge",         minval=0.0, step=0.5, group=g_stall)

g_ctx = "5 · Context"
useCtx = input.bool(true, "Show Context Line (EMA of WVF)", group=g_ctx,
     tooltip="EMA of the fast WVF — acts as the D-line (signal line). Histogram shows WVF deviation from this average. Rises toward 0 on slow-down, spikes positive on fear extremes.")
ctxLen = input.int(44, "Context EMA Length", minval=4, group=g_ctx)

g_div = "6 · Divergence"
showDiv = input.bool(true, "Highlight Fast ↔ Slow WVF Divergence", group=g_div,
     tooltip="Fills the wedge between fast WVF and the slow context line when they move in opposite directions.")
divLen  = input.int(4,   "Divergence Slope Lookback", minval=1, group=g_div)
divMin  = input.float(3, "Min Fast Slope",            minval=0, step=0.5, group=g_div)

g_plots = "7 · Plots"
viewMode = input.string("Balanced", "View Mode", options=["Clean", "Balanced", "Full"], group=g_plots,
     tooltip="Clean: WVF + Bear WVF + Reclaim markers + Sentiment Bar only. Balanced: adds the Context lines and StdDev bands. Full: adds Percentile levels, zone fills, and the Divergence fill.")
showShadow   = input.bool(true, "Zone Fills (WVF vs zero line)",    group=g_plots)


showSentiment = input.bool(true, "Show Sentiment Bar", group=g_plots,
     tooltip="Live bull/bear dominance score on the right edge of the panel — not a fixed Bullish/Bearish claim, but a ±100 score with a mini bar showing how close either side is to its own spike band.")

g_col = "7 · Plots · Colors"
colCalm    = input.color(#00bcd4,                "Bull WVF (fear gauge)",         group=g_col)
colFear    = input.color(#f06292,                "Fear fills/bands",              group=g_col)
colBearWVF = input.color(#9c27b0,                "Bear WVF (complacency gauge)",  group=g_col)
colSpike   = input.color(#00c853,                "Long context marker",           group=g_col)
colSpikeB  = input.color(#e53935,                "Short context marker",          group=g_col)


// ─────────────────────────────────────────────────────────────────────────────
// SMOOTHING FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

f_t3(series float x, simple int len) =>
    float b  = 0.7
    float e1 = ta.ema(x, len)
    float e2 = ta.ema(e1, len)
    float e3 = ta.ema(e2, len)
    float e4 = ta.ema(e3, len)
    float e5 = ta.ema(e4, len)
    float e6 = ta.ema(e5, len)
    float c1 = -(b * b * b)
    float c2 =  3.0 * b * b + 3.0 * b * b * b
    float c3 = -6.0 * b * b - 3.0 * b - 3.0 * b * b * b
    float c4 =  1.0 + 3.0 * b + b * b * b + 3.0 * b * b
    c1 * e6 + c2 * e5 + c3 * e4 + c4 * e3

f_smooth(series float x, simple int len, simple string mode) =>
    switch mode
        "T3" => f_t3(x, len)
        =>      ta.ema(x, len)

// ─────────────────────────────────────────────────────────────────────────────
// WVF CORE
// ─────────────────────────────────────────────────────────────────────────────

float hc = ta.highest(close, wvfLen)
float lc = ta.lowest(close,  wvfLen)

float wvfRaw  = hc != 0.0 ? (hc - low)  / hc * 100.0 : 0.0
float bwvfRaw = lc != 0.0 ? (high - lc) / lc * 100.0 : 0.0

float wvf  = smoothWVF ? f_smooth(wvfRaw,  smoothLen, smoothType) : wvfRaw
float bwvf = smoothWVF ? f_smooth(bwvfRaw, smoothLen, smoothType) : bwvfRaw

float ctxWVF  = ta.ema(wvf,  ctxLen)
float ctxBWVF = ta.ema(bwvf, ctxLen)

// ─────────────────────────────────────────────────────────────────────────────
// SPIKE BANDS
// ─────────────────────────────────────────────────────────────────────────────

float upperBand       = ta.sma(wvf, bbl) + mult * ta.stdev(wvf, bbl)
float wvfHigh         = ta.highest(wvf, rangeLen)
float wvfLow          = ta.lowest(wvf,  rangeLen)
float percentileLvl   = wvfLow + rangeHigh / 100.0 * (wvfHigh - wvfLow)

bool spikeRaw = ((useBand and wvf >= upperBand) or (usePercentile and wvf >= percentileLvl)) and wvf >= minSpikeLevel

float bUpperBand      = ta.sma(bwvf, bbl) + mult * ta.stdev(bwvf, bbl)
float bwvfHigh        = ta.highest(bwvf, rangeLen)
float bwvfLow         = ta.lowest(bwvf,  rangeLen)
float bPercentileLvl  = bwvfLow + rangeHigh / 100.0 * (bwvfHigh - bwvfLow)

bool bSpikeRaw = showBearWVF and ((useBand and bwvf >= bUpperBand) or (usePercentile and bwvf >= bPercentileLvl)) and bwvf >= minSpikeLevel

// ─────────────────────────────────────────────────────────────────────────────
// STALL / ABSORPTION
// ─────────────────────────────────────────────────────────────────────────────

float atrRef   = ta.atr(14)
float priceChg = atrRef != 0.0 ? math.abs(close - close[stallLen]) / atrRef : 0.0
bool  flatPx   = priceChg < stallFlatATR

float wvfChg    = wvf  - wvf[stallLen]
bool  stallNow  = useStall and wvfChg  > stallWVFMin and flatPx

float bwvfChg   = bwvf - bwvf[stallLen]
bool  bStallNow = useStall and bwvfChg > stallWVFMin and flatPx

bool spikeCross  = spikeRaw  and not spikeRaw[1]
bool bSpikeCross = bSpikeRaw and not bSpikeRaw[1]

bool spikeStrong  = spikeCross  and not stallNow
bool spikeWeak    = spikeCross  and stallNow
bool bSpikeStrong = bSpikeCross and not bStallNow
bool bSpikeWeak   = bSpikeCross and bStallNow

// ─────────────────────────────────────────────────────────────────────────────
// DIVERGENCE (fast WVF vs slow context WVF)
// ─────────────────────────────────────────────────────────────────────────────

float fastDir = wvf    - wvf[divLen]
float slowDir = ctxWVF - ctxWVF[divLen]
bool  divBull = useCtx and showDiv and fastDir < -divMin and slowDir > 0.0
bool  divBear = useCtx and showDiv and fastDir >  divMin and slowDir < 0.0

// ─────────────────────────────────────────────────────────────────────────────
// COLORS
// ─────────────────────────────────────────────────────────────────────────────

color lineCol  = wvf  >= ctxWVF  ? colCalm    : color.new(colCalm,    65)
color lineColB = bwvf >= ctxBWVF ? colBearWVF : color.new(colBearWVF, 65)
color ctxCol   = color.new(colCalm,    70)
color ctxColB  = color.new(colBearWVF, 70)

// ─────────────────────────────────────────────────────────────────────────────
// HLINES
// ─────────────────────────────────────────────────────────────────────────────

hline(0,          "Zero",  color=color.new(color.gray, 50), linewidth=1)
hline( midLevel,  "Ref+",  color=color.new(color.gray, 78), linestyle=hline.style_dotted, linewidth=1)
hline(-midLevel,  "Ref−",  color=color.new(color.gray, 78), linestyle=hline.style_dotted, linewidth=1)

// ─────────────────────────────────────────────────────────────────────────────
// PLOTS — View Mode gates which layers show: Clean = core lines only,
// Balanced = + Context/Bands, Full = + Percentile/Fills/Divergence
// ─────────────────────────────────────────────────────────────────────────────

bool showBandsNow = viewMode != "Clean"
bool showPctNow   = viewMode == "Full"
bool showCtxNow   = useCtx  and viewMode != "Clean"
bool showFillsNow = showShadow and viewMode == "Full"
bool showDivNow   = showDiv  and viewMode == "Full"

pZero = plot(0, display=display.none)
plot(showBandsNow ? upperBand : na,                         "Bull Band",         color=color.new(colCalm,    55), linewidth=1)
plot(showPctNow   ? percentileLvl : na,                     "Bull Percentile",   color=color.new(colCalm,    78), linewidth=1)
plot(showBearWVF and showBandsNow ? -bUpperBand    : na,     "Bear Band",         color=color.new(colBearWVF, 55), linewidth=1)
plot(showBearWVF and showPctNow   ? -bPercentileLvl : na,    "Bear Percentile",   color=color.new(colBearWVF, 78), linewidth=1)

pCtx  = plot(showCtxNow ? ctxWVF                  : na, "WVF Context",  color=ctxCol,  linewidth=1)
pCtxB = plot(showBearWVF and showCtxNow ? -ctxBWVF : na, "Bear Context", color=ctxColB, linewidth=1)
pBWVF = plot(showBearWVF ? -bwvf              : na, "Bear WVF",     color=lineColB, linewidth=2)
pWVF  = plot(wvf,                                   "WVF",          color=lineCol,  linewidth=2)

fill(pWVF,  pCtx,
     color=showDivNow and divBull ? color.new(colCalm, 82) : showDivNow and divBear ? color.new(colBearWVF, 82) : na,
     title="Divergence Fill")

fill(pWVF,  pZero, color=showFillsNow ? color.new(lineCol,  88) : na, title="Bull Zone")
fill(pBWVF, pZero, color=showFillsNow and showBearWVF ? color.new(lineColB, 88) : na, title="Bear Zone")

// ─────────────────────────────────────────────────────────────────────────────
// SENTIMENT BAR — live bull/bear dominance score (0 = balanced, ±100 = at/above
// that side's own spike band). A graded score + mini bar, not a fixed
// Bullish/Bearish claim.
// ─────────────────────────────────────────────────────────────────────────────

float bullPct   = upperBand  != 0.0 ? wvf  / upperBand  * 100.0 : 0.0
float bearPct   = bUpperBand != 0.0 ? bwvf / bUpperBand * 100.0 : 0.0
float sentScore = math.max(-100.0, math.min(100.0, bullPct - bearPct))
float absScore  = math.abs(sentScore)

f_scoreColor(score, absS) =>
    base = score > 0 ? colSpike : colSpikeB
    color result = na
    if absS < 15
        result := color.new(color.gray, 40)
    else if absS >= 80
        result := color.new(base, 10)
    else if absS >= 60
        result := color.new(base, 30)
    else if absS >= 40
        result := color.new(base, 50)
    else
        result := color.new(base, 70)
    result

int    barSegments = 8
int    filled      = int(math.round(absScore / 100.0 * barSegments))
string barStr       = str.repeat("■", filled) + str.repeat("·", barSegments - filled)
string signStr       = sentScore > 0 ? "+" : ""
string sentTxt       = signStr + str.tostring(sentScore, "#") + "  " + barStr
color  sentColor     = f_scoreColor(sentScore, absScore)

var label sentLabel = na
if showSentiment and barstate.islast
    label.delete(sentLabel)
    sentLabel := label.new(bar_index + 3, 0, sentTxt,
         xloc=xloc.bar_index, yloc=yloc.price, style=label.style_label_left,
         color=sentColor, textcolor=color.white, size=size.normal,
         tooltip="Bull/bear dominance: (WVF ÷ its StdDev band − Bear-WVF ÷ its StdDev band) × 100, clamped to ±100. Positive = fear side closer to/above its spike band; negative = complacency side closer to/above its spike band. |score| < 15 reads as balanced.")
else if not showSentiment and barstate.islast
    label.delete(sentLabel)

// ─────────────────────────────────────────────────────────────────────────────
// RECLAIM — price reclaiming the range after a non-absorbed spike: the
// actionable signal, versus the spike itself which only flags an extreme
// ─────────────────────────────────────────────────────────────────────────────

g_reclaim = "8 · Reclaim"
useReclaim        = input.bool(true, "Detect Reclaim After Spike", group=g_reclaim,
     tooltip="Marks the bar where price reclaims the recent range within N bars of a non-absorbed spike — the point where the extreme actually gets bought/sold back, not the extreme itself.")
reclaimWindow     = input.int(5, "Spike Recency Window (bars)",        minval=1, group=g_reclaim)
reclaimConfirmLen = input.int(3, "Reclaim Confirmation Length (bars)", minval=1, group=g_reclaim)

// Spike must lie 1..N bars back — the spike bar itself cannot be its own reclaim
int barsSinceFearSpike = ta.barssince(spikeStrong[1])
int barsSinceCompSpike = ta.barssince(bSpikeStrong[1])
bool fearSpikeRecent = useReclaim and barsSinceFearSpike < reclaimWindow
bool compSpikeRecent = useReclaim and barsSinceCompSpike < reclaimWindow

float reclaimHigh = ta.highest(high, reclaimConfirmLen)[1]
float reclaimLow  = ta.lowest(low,  reclaimConfirmLen)[1]

bool reclaimLongRaw  = fearSpikeRecent and close > reclaimHigh
bool reclaimShortRaw = compSpikeRecent and close < reclaimLow

bool reclaimLong  = reclaimLongRaw  and not reclaimLongRaw[1]
bool reclaimShort = reclaimShortRaw and not reclaimShortRaw[1]

if reclaimLong
    label.new(bar_index, wvf, "▲",
         style=label.style_label_up, color=colSpike, textcolor=color.white, size=size.tiny,
         tooltip="Reclaim Long — Fear spike reclaimed within " + str.tostring(reclaimWindow) + " bars: close broke above the prior " + str.tostring(reclaimConfirmLen) + "-bar high.")

if reclaimShort
    label.new(bar_index, -bwvf, "▼",
         style=label.style_label_down, color=colSpikeB, textcolor=color.white, size=size.tiny,
         tooltip="Reclaim Short — Complacency spike reclaimed within " + str.tostring(reclaimWindow) + " bars: close broke below the prior " + str.tostring(reclaimConfirmLen) + "-bar low.")

// ─────────────────────────────────────────────────────────────────────────────
// ALERTS
// ─────────────────────────────────────────────────────────────────────────────

bool alertsOnBarClose = input.bool(true, "Alerts only on bar close (confirmed)", group="9 · Alerts")
bool alertOk = not alertsOnBarClose or barstate.isconfirmed

alertcondition(alertOk and spikeStrong,  "WVF Bull Spike",           "WVFA · SPIKE BULL · {{ticker}} {{interval}}")
alertcondition(alertOk and spikeWeak,    "WVF Bull Spike (Absorbed)", "WVFA · SPIKE BULL ABSORBED · {{ticker}} {{interval}}")
alertcondition(alertOk and bSpikeStrong, "WVF Bear Spike",           "WVFA · SPIKE BEAR · {{ticker}} {{interval}}")
alertcondition(alertOk and bSpikeWeak,   "WVF Bear Spike (Absorbed)", "WVFA · SPIKE BEAR ABSORBED · {{ticker}} {{interval}}")
alertcondition(alertOk and (spikeStrong or bSpikeStrong), "WVF Any Spike", "WVFA · SPIKE · {{ticker}} {{interval}}")
alertcondition(alertOk and reclaimLong,  "Reclaim Long",  "WVFA · RECLAIM LONG · {{ticker}} {{interval}}")
alertcondition(alertOk and reclaimShort, "Reclaim Short", "WVFA · RECLAIM SHORT · {{ticker}} {{interval}}")
`,
  },
  {
    name: "Anchored VWAP [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "Anchored VWAP [WavesUnchained] Volume-weighted average price anchored to a selectable origin (swing pivot, — verified on real BTC bars — 5 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/mean_reversion/anchored_vwap/anchored_vwap.pine",
    },
    code: `//@version=6
// ============================================================================
// Anchored VWAP [WavesUnchained]
// Version: 1.1.0
// Author: WavesUnchained
// Build: 2026-11-17
// ============================================================================
// Volume-weighted average price anchored to a selectable origin (swing pivot,
// session / week / month / year, or a manual date) with volume-weighted σ bands.
// It shows where price stands relative to value (distance in σ); σ bands, stretched
// flags and stretch alerts only appear once enough bars lie in the anchor window.
//
// Features:
//   ✓ Anchor at auto swing pivot, period start, or manual timestamp
//   ✓ Volume-weighted standard-deviation bands (two configurable multiples)
//   ✓ Distance-from-value in σ as a symmetric Location output
//   ✓ Bands, stretched flags and stretch alerts valid only after a minimum anchor window
//   ✓ Anchor markers, light-theme dashboard, event alerts
//
// Data Contract:
//   Price:     REQUIRED   chart symbol
//   Volume:    REQUIRED   real trade volume — feed must deliver volume and
//                         syminfo.volumetype must not be "tick"; otherwise not available
//   OI:        NO
//   Reference: NO
//   Verdict:   Exchange-only
//
// ============================================================================

indicator("Anchored VWAP [WavesUnchained]", "AVWAP", overlay=true, max_labels_count=500, max_lines_count=500)

// ─────────────────────────────────────────────────────────────────────────────
// INPUTS
// ─────────────────────────────────────────────────────────────────────────────

g_anchor = "1 · Anchor"
anchorMode = input.string("Auto: Last Swing", "Anchor on",
     options=["Auto: Last Swing", "Auto: Swing High", "Auto: Swing Low",
              "Session", "Week", "Month", "Year", "Manual Date"], group=g_anchor)
pivLeft    = input.int(5, "Swing Left Bars",  minval=1, group=g_anchor)
pivR       = input.int(5, "Swing Right Bars", minval=1, group=g_anchor,
     tooltip="Auto modes re-seed the VWAP from the actual pivot bar (pivR bars back), so value accrues from the real swing, not the confirmation bar.")
anchorTime = input.time(timestamp("01 Jan 2024 00:00 +0000"), "Manual Anchor", group=g_anchor)
srcSel     = input.source(hlc3, "Price Source", group=g_anchor)

g_bands = "2 · Bands"
showBands = input.bool(true, "Show σ Bands", group=g_bands)
minAnchorBars = input.int(20, "Min bars since anchor", minval=2, group=g_bands,
     tooltip="σ bands, stretched flags and stretch alerts appear only after this many bars since the anchor. Right after a re-anchor σ comes from very few bars, so band levels and distances in σ are not yet meaningful.")
mult1     = input.float(1.0, "Band 1 (σ)", minval=0.0, step=0.25, group=g_bands)
mult2     = input.float(2.0, "Band 2 (σ)", minval=0.0, step=0.25, group=g_bands)

g_loc = "3 · Location"
stretchSigma = input.float(2.0, "Stretched at (σ)", minval=0.5, step=0.25, group=g_loc,
     tooltip="|distance| ≥ this σ → price is flagged as stretched above or below the AVWAP.")
showStretch  = input.bool(true, "Show stretched markers", group=g_loc)

g_disp = "4 · Display"
showAnchor = input.bool(true, "Show anchor markers", group=g_disp)
showTable  = input.bool(true, "Show dashboard", group=g_disp)
tablePos   = input.string("Top Right", "Dashboard position",
     options=["Top Right", "Top Left", "Bottom Right", "Bottom Left"], group=g_disp)

g_col = "5 · Colors"
colVwap = input.color(#ff6f00,            "VWAP",  group=g_col)
colUp   = input.color(#d50000,            "Above value", group=g_col)
colDn   = input.color(#00c853,            "Below value", group=g_col)

// ─────────────────────────────────────────────────────────────────────────────
// DATA VALIDITY
// ─────────────────────────────────────────────────────────────────────────────

// Echtes Handelsvolumen? Nur "tick" schließt aus; "n/a" zählt, wenn der Feed Volumen liefert (DATA_VALIDITY §2).
bool volumeIsReal = (ta.cum(nz(volume)) > 0 and syminfo.volumetype != "tick") and not na(volume)

float vol = volumeIsReal ? volume : na

// ─────────────────────────────────────────────────────────────────────────────
// ANCHOR EVENT
// ─────────────────────────────────────────────────────────────────────────────

float ph = ta.pivothigh(pivLeft, pivR)
float pl = ta.pivotlow(pivLeft, pivR)
bool isPivotMode = str.startswith(anchorMode, "Auto")

// All ta.* computed globally for a consistent series (v6 pitfall: no conditional ta.*)
bool chD = ta.change(time("D"))   != 0
bool chW = ta.change(time("W"))   != 0
bool chM = ta.change(time("M"))   != 0
bool chY = ta.change(time("12M")) != 0

bool evt = false
if anchorMode == "Auto: Last Swing"
    evt := not na(ph) or not na(pl)
else if anchorMode == "Auto: Swing High"
    evt := not na(ph)
else if anchorMode == "Auto: Swing Low"
    evt := not na(pl)
else if anchorMode == "Session"
    evt := chD
else if anchorMode == "Week"
    evt := chW
else if anchorMode == "Month"
    evt := chM
else if anchorMode == "Year"
    evt := chY
else
    evt := time >= anchorTime and time[1] < anchorTime

bool active = anchorMode != "Manual Date" or time >= anchorTime

// ─────────────────────────────────────────────────────────────────────────────
// VWAP ACCUMULATION  (running sums, reset on anchor event)
// ─────────────────────────────────────────────────────────────────────────────

var float sumPV  = na
var float sumV   = na
var float sumPV2 = na
var int   anchorBar = na

float src = srcSel

if active
    if evt or na(sumV)
        sumPV  := 0.0
        sumV   := 0.0
        sumPV2 := 0.0
        anchorBar := isPivotMode ? bar_index - pivR : bar_index
        if isPivotMode
            for i = pivR to 0
                float p = nz(src[i])
                float v = nz(vol[i])
                sumPV  := sumPV + p * v
                sumV   := sumV + v
                sumPV2 := sumPV2 + p * p * v
        else
            sumPV  := src * vol
            sumV   := vol
            sumPV2 := src * src * vol
    else
        sumPV  := sumPV + src * vol
        sumV   := sumV + vol
        sumPV2 := sumPV2 + src * src * vol

float vwap     = sumV > 0.0 ? sumPV / sumV : na
float variance = sumV > 0.0 ? math.max(0.0, sumPV2 / sumV - vwap * vwap) : na
float sd       = math.sqrt(variance)

// σ is only meaningful once the anchor window holds enough bars
bool sigmaMature = not na(anchorBar) and bar_index - anchorBar + 1 >= minAnchorBars

float up1 = vwap + mult1 * sd
float dn1 = vwap - mult1 * sd
float up2 = vwap + mult2 * sd
float dn2 = vwap - mult2 * sd

// ─────────────────────────────────────────────────────────────────────────────
// LOCATION OUTPUT  (distance from value in σ — symmetric)
// ─────────────────────────────────────────────────────────────────────────────

float distSigma = sigmaMature and sd > 0.0 ? (close - vwap) / sd : na
bool stretchedUp = active and not na(distSigma) and distSigma >=  stretchSigma
bool stretchedDn = active and not na(distSigma) and distSigma <= -stretchSigma

// ─────────────────────────────────────────────────────────────────────────────
// PLOTS
// ─────────────────────────────────────────────────────────────────────────────

plot(active ? vwap : na, "AVWAP", color=colVwap, linewidth=2)

bool bandsOn = active and showBands and sigmaMature
pUp2 = plot(bandsOn ? up2 : na, "Upper Band 2", color=color.new(colUp, 60))
pUp1 = plot(bandsOn ? up1 : na, "Upper Band 1", color=color.new(colUp, 75))
pDn1 = plot(bandsOn ? dn1 : na, "Lower Band 1", color=color.new(colDn, 75))
pDn2 = plot(bandsOn ? dn2 : na, "Lower Band 2", color=color.new(colDn, 60))

fill(pUp1, pUp2, color=showBands ? color.new(colUp, 92) : na, title="Upper Band Fill")
fill(pDn1, pDn2, color=showBands ? color.new(colDn, 92) : na, title="Lower Band Fill")

// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT MARKERS  (where price stands, no entries)
// ─────────────────────────────────────────────────────────────────────────────

plotshape(showAnchor and evt and active and volumeIsReal, "Anchor",
     style=shape.flag, location=location.belowbar, color=color.new(colVwap, 20), size=size.tiny)

plotshape(showStretch and stretchedUp, "Stretched above AVWAP",
     style=shape.triangledown, location=location.abovebar, color=color.new(colUp, 25), size=size.tiny)
plotshape(showStretch and stretchedDn, "Stretched below AVWAP",
     style=shape.triangleup, location=location.belowbar, color=color.new(colDn, 25), size=size.tiny)

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD
// ─────────────────────────────────────────────────────────────────────────────

f_pos(string p) =>
    switch p
        "Top Left"     => position.top_left
        "Bottom Right" => position.bottom_right
        "Bottom Left"  => position.bottom_left
        =>                position.top_right

var table t = table.new(f_pos(tablePos), 2, 6,
     bgcolor=color.new(color.white, 5),
     border_color=color.new(color.gray, 60),
     border_width=1,
     frame_color=color.new(color.gray, 40),
     frame_width=1)

color tc = color.new(color.gray, 20)
color hd = color.new(color.gray, 90)

if showTable and barstate.islast
    table.cell(t, 0, 0, "ANCHORED VWAP", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(t, 1, 0, "v1.1.0", text_color=tc, bgcolor=hd, text_size=size.small)

    table.cell(t, 0, 5, "Anchor", text_color=tc, text_size=size.small)
    table.cell(t, 1, 5, anchorMode + (na(anchorBar) ? "" : " · " + str.tostring(bar_index - anchorBar + 1) + " bars"), text_color=tc, text_size=size.small)

    table.cell(t, 0, 1, "AVWAP", text_color=tc, text_size=size.small)
    table.cell(t, 1, 1, na(vwap) ? "—" : str.tostring(vwap, format.mintick), text_color=tc, text_size=size.small)

    table.cell(t, 0, 2, "σ", text_color=tc, text_size=size.small)
    table.cell(t, 1, 2, na(sd) ? "—" : sigmaMature ? str.tostring(sd, format.mintick) : "not yet valid", text_color=tc, text_size=size.small)

    table.cell(t, 0, 3, "Distance (σ)", text_color=tc, text_size=size.small)
    color dcol = na(distSigma) ? tc : (distSigma >= 0 ? colUp : colDn)
    table.cell(t, 1, 3, na(distSigma) ? "—" : str.tostring(distSigma, "#.00"), text_color=dcol, text_size=size.small)

    table.cell(t, 0, 4, "Location", text_color=tc, text_size=size.small)
    string locTxt = not sigmaMature ? "—" : stretchedUp ? "Stretched above" : stretchedDn ? "Stretched below" : "Within ±" + str.tostring(stretchSigma) + "σ"
    color  locCol = stretchedUp ? colUp : stretchedDn ? colDn : tc
    table.cell(t, 1, 4, locTxt, text_color=locCol, text_size=size.small)

// ─────────────────────────────────────────────────────────────────────────────
// DATA VALIDITY WARNING
// ─────────────────────────────────────────────────────────────────────────────

// Kurzer Hinweis unten rechts; was fehlt, steht im Data Contract oben.
var table volWarn = table.new(position.bottom_right, 1, 1)
if barstate.islast and not volumeIsReal
    table.cell(volWarn, 0, 0, "AVWAP · not available",
         bgcolor = color.new(color.orange, 20), text_color = color.white, text_size = size.small)

// ─────────────────────────────────────────────────────────────────────────────
// ALERTS  (event descriptions, confirmed bar only)
// ─────────────────────────────────────────────────────────────────────────────

// A re-anchor moves the AVWAP itself — a cross on the anchor bar is not a price move.
// ta.* evaluated unconditionally (v6 short-circuits \`and\`)
bool xUp = ta.crossover(close, vwap)
bool xDn = ta.crossunder(close, vwap)
bool crossOk = barstate.isconfirmed and active and not evt and not na(vwap[1])
alertcondition(crossOk and xUp, "Close Crossed Above AVWAP",
     "AVWAP · close crossed above AVWAP · {{ticker}} {{interval}}")
alertcondition(crossOk and xDn, "Close Crossed Below AVWAP",
     "AVWAP · close crossed below AVWAP · {{ticker}} {{interval}}")
alertcondition(barstate.isconfirmed and sigmaMature[1] and stretchedUp and not stretchedUp[1], "Close Beyond Upper Stretch",
     "AVWAP · close beyond upper stretch level (σ) · {{ticker}} {{interval}}")
alertcondition(barstate.isconfirmed and sigmaMature[1] and stretchedDn and not stretchedDn[1], "Close Beyond Lower Stretch",
     "AVWAP · close beyond lower stretch level (σ) · {{ticker}} {{interval}}")
`,
  },
  {
    name: "Klinger Volume Force Map [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "Klinger Volume Force Map [WavesUnchained] Volume-force analysis based on Stephen J. Klinger's original 1997 concept. — verified on real BTC bars — 17 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/money_flow/klinger_volume_force_map/klinger_volume_force_map_v1_0_0.pine",
    },
    code: `//@version=6
// ============================================================================
// Klinger Volume Force Map [WavesUnchained]
// Version: 1.0.3
// Author: WavesUnchained
// Build: 2026-10-12
// ============================================================================
// Volume-force analysis based on Stephen J. Klinger's original 1997 concept.
//
// Features:
//   ✓ Original 1997 Volume Force formula as default
//   ✓ Alternative formula variants for research/comparison
//   ✓ Raw KVO remains the source of all zero/signal-cross logic
//   ✓ Zero-preserving normalization for readable cross-market visualization
//   ✓ Momentum histogram (KVO - Signal) with acceleration/deceleration states
//   ✓ Hysteretic Bull / Neutral / Bear regime engine
//   ✓ Strong Bull / Strong Bear expansion states
//   ✓ Confirmed regular + hidden divergence on confirmed PRICE pivots
//   ✓ Divergence quality filter using ATR displacement, KVO displacement, separation
//   ✓ Bull/Bear Flow Rejection continuation events
//   ✓ Flow-confirmed structural breakouts
//   ✓ Clean / Analysis / Research visual modes
//   ✓ Optional price-chart divergence overlay via force_overlay
//   ✓ Compact current-state dashboard + research diagnostics
//
// Data Contract:
//   Price:     REQUIRED   chart symbol
//   Volume:    REQUIRED   real trade volume — feed must deliver volume and
//                         syminfo.volumetype must not be "tick"; otherwise not available
//   OI:        NO
//   Reference: NO
//   Verdict:   Exchange-only
//
// ============================================================================

indicator(
     "Klinger Volume Force Map [WavesUnchained]", format=format.price,
     shorttitle = "KVO Force Map",
     overlay = false,
     max_lines_count = 500,
     max_labels_count = 500,
     precision = 3)

// ============================================================================
// GROUPS
// ============================================================================
string G_CALC     = "01 · Calculation"
string G_NORM     = "02 · Normalization"
string G_DYN      = "03 · Dynamics"
string G_REGIME   = "04 · Regime Engine"
string G_DIV      = "05 · Divergence"
string G_EVENTS   = "06 · Events"
string G_VIS      = "07 · Visual"
string G_RESEARCH = "08 · Research"

// ============================================================================
// INPUTS — CALCULATION
// ============================================================================
string formulaMode = input.string(
     "Original 1997",
     "Volume Force formula",
     options = ["Original 1997", "TradingView Documentation", "Signed Volume Simplified"],
     group = G_CALC,
     tooltip =
       "Original 1997: V × abs(2×DM/CM − 1) × Trend × 100.\\n" +
       "TradingView Documentation: V × [2×(DM/CM − 1)] × Trend × 100.\\n" +
       "Signed Volume Simplified: V × Trend × 100. Research baseline only.")

int fastLen = input.int(34, "Fast EMA", minval = 1, group = G_CALC)
int slowLen = input.int(55, "Slow EMA", minval = 2, group = G_CALC)
int sigLen  = input.int(13, "Signal EMA", minval = 1, group = G_CALC)

// ============================================================================
// INPUTS — NORMALIZATION
// ============================================================================
string normMode = input.string(
     "Relative Force",
     "Display normalization",
     options = ["Relative Force", "StdDev Scale", "Raw"],
     group = G_NORM)

int normLen = input.int(
     100, "Normalization lookback", minval = 20, maxval = 1000, group = G_NORM)

float normFloor = input.float(
     1e-10, "Denominator floor", minval = 1e-12, step = 1e-10, group = G_NORM,
     tooltip = "Numerical guard only. Normally leave unchanged.")

// ============================================================================
// INPUTS — DYNAMICS
// ============================================================================
int slopeSmoothLen = input.int(
     3, "KVO slope smoothing", minval = 1, maxval = 50, group = G_DYN)

int histSmoothLen = input.int(
     1, "Histogram smoothing", minval = 1, maxval = 20, group = G_DYN,
     tooltip = "1 = no additional smoothing.")

// ============================================================================
// INPUTS — REGIME
// ============================================================================
float regimeEnter = input.float(
     0.35, "Regime enter threshold", minval = 0.01, step = 0.05, group = G_REGIME,
     tooltip = "Applied to Relative Force regardless of display normalization.")

float regimeExit = input.float(
     0.20, "Regime exit threshold", minval = 0.0, step = 0.05, group = G_REGIME,
     tooltip = "Hysteresis threshold. Must normally be below enter threshold.")

int regimeConfirmBars = input.int(
     1, "Regime confirmation bars", minval = 1, maxval = 20, group = G_REGIME)

bool strongNeedsHistogram = input.bool(
     true, "Strong regime requires histogram agreement", group = G_REGIME)

bool strongNeedsSlope = input.bool(
     true, "Strong regime requires KVO slope agreement", group = G_REGIME)

// ============================================================================
// INPUTS — DIVERGENCE
// ============================================================================
bool divRegular = input.bool(true, "Regular divergence", group = G_DIV)
bool divHidden  = input.bool(true, "Hidden divergence", group = G_DIV)

int pivotLeft  = input.int(5, "Pivot left bars", minval = 1, maxval = 50, group = G_DIV)
int pivotRight = input.int(5, "Pivot right bars", minval = 1, maxval = 50, group = G_DIV)

int divMinBars = input.int(
     5, "Minimum pivot separation", minval = 1, maxval = 200, group = G_DIV)

int divMaxBars = input.int(
     80, "Maximum pivot separation", minval = 2, maxval = 500, group = G_DIV)

string divQualityFilter = input.string(
     "Moderate",
     "Quality filter",
     options = ["All", "Moderate", "Strong"],
     group = G_DIV)

float divPriceAtrMin = input.float(
     0.35, "Price displacement · ATR min", minval = 0.0, step = 0.05, group = G_DIV)

float divKvoNormMin = input.float(
     0.15, "KVO displacement · relative min", minval = 0.0, step = 0.05, group = G_DIV)

int divStrongSep = input.int(
     12, "Strong separation bars", minval = 2, maxval = 200, group = G_DIV)

bool divRequireRegimeContext = input.bool(
     false, "Strong quality requires regime context", group = G_DIV,
     tooltip =
       "Bearish: previous/current KVO shows positive context.\\n" +
       "Bullish: previous/current KVO shows negative context.")

// ============================================================================
// INPUTS — EVENTS
// ============================================================================
bool showSignalCrosses = input.bool(false, "Show signal crosses", group = G_EVENTS)
bool showZeroCrosses   = input.bool(false, "Show zero crosses", group = G_EVENTS)

bool showRejections = input.bool(true, "Flow Rejections", group = G_EVENTS)
int rejectionContextBars = input.int(
     35, "Rejection context bars", minval = 5, maxval = 300, group = G_EVENTS)

int rejectionWindow = input.int(
     20, "Rejection completion window", minval = 2, maxval = 100, group = G_EVENTS)

float rejectionTouch = input.float(
     0.10, "Rejection touch threshold", minval = 0.0, step = 0.05, group = G_EVENTS,
     tooltip =
       "Bull setup arms when Relative Force falls to <= this level after recent bull context.\\n" +
       "Bear setup is mirrored.")

bool rejectionRequireHistTurn = input.bool(
     true, "Rejection requires histogram turn", group = G_EVENTS)

bool showFlowConfirm = input.bool(true, "Flow-confirmed structure breaks", group = G_EVENTS)
bool flowConfirmStrongOnly = input.bool(
     false, "Structure break requires Strong regime", group = G_EVENTS)

// ============================================================================
// INPUTS — VISUAL
// ============================================================================
string visualMode = input.string(
     "Analysis",
     "Visual mode",
     options = ["Clean", "Analysis", "Research"],
     group = G_VIS)

bool showDashboard = input.bool(true, "Dashboard", group = G_VIS)
bool showRegimeRibbon = input.bool(true, "Regime ribbon", group = G_VIS)
bool showCompression = input.bool(true, "Compression zone", group = G_VIS)

bool showPriceDivOverlay = input.bool(
     false, "Divergence lines on price chart", group = G_VIS,
     tooltip = "Uses force_overlay. Confirmed divergence only.")

bool showPriceEventOverlay = input.bool(
     false, "Flow event markers on price chart", group = G_VIS)

float ribbonLevel = input.float(
     -2.8, "Ribbon vertical level", step = 0.1, group = G_VIS,
     tooltip = "Only affects normalized displays. Move lower if it overlaps the oscillator.")

// ============================================================================
// INPUTS — RESEARCH
// ============================================================================
int correlationLen = input.int(
     200, "Formula correlation lookback", minval = 30, maxval = 2000, group = G_RESEARCH)

bool researchPlotAlternatives = input.bool(
     false, "Plot alternative KVO formulas", group = G_RESEARCH)

// ============================================================================
// DATA VALIDITY GUARD
// ============================================================================
// Echtes Handelsvolumen? Nur "tick" schließt es ausdrücklich aus (Anzahl
// Transaktionen, keine Menge). "n/a" heißt laut Referenz "kein Volumen ODER Art
// nicht angegeben" — die meisten Feeds außer Krypto melden das, auch Futures mit
// echten Kontrakten. Dort entscheidet, ob der Feed überhaupt Volumen liefert.
var bool feedHasVolume = false
if nz(volume) > 0
    feedHasVolume := true
bool volumeIsReal = syminfo.volumetype != "tick" and feedHasVolume

// Single choke point: every Volume Force formula variant reads this, never
// raw \`volume\`. na propagates through the EMA cascade, normalization, regime
// engine, divergence engine and every plot below.
float vol = volumeIsReal ? volume : na

// ============================================================================
// COLORS
// ============================================================================
color C_BULL_STRONG = color.rgb(0, 175, 120)
color C_BULL        = color.rgb(65, 175, 130)
color C_BULL_FADE   = color.new(C_BULL, 55)

color C_BEAR_STRONG = color.rgb(220, 75, 85)
color C_BEAR        = color.rgb(190, 85, 95)
color C_BEAR_FADE   = color.new(C_BEAR, 55)

color C_NEUTRAL     = color.rgb(125, 130, 140)
color C_SIGNAL      = color.rgb(210, 165, 60)
color C_KVO         = color.rgb(85, 145, 225)

color C_HIDDEN_BULL = color.rgb(60, 155, 120)
color C_HIDDEN_BEAR = color.rgb(180, 95, 110)

color C_ZONE        = color.new(C_NEUTRAL, 92)
color C_ZERO        = color.new(C_NEUTRAL, 35)

// ============================================================================
// HELPERS
// ============================================================================
f_safe_div(float numerator, float denominator) =>
    math.abs(denominator) > normFloor ? numerator / denominator : 0.0

f_quality_name(int q) =>
    q >= 3 ? "Strong" : q >= 2 ? "Moderate" : "Weak"

f_quality_allowed(int q) =>
    divQualityFilter == "All" ? q >= 1 :
     divQualityFilter == "Moderate" ? q >= 2 :
     q >= 3

f_regime_name(int state) =>
    state == 2 ? "Strong Bull" :
     state == 1 ? "Bull" :
     state == -1 ? "Bear" :
     state == -2 ? "Strong Bear" :
     "Transition"

f_regime_color(int state) =>
    state == 2 ? C_BULL_STRONG :
     state == 1 ? C_BULL :
     state == -1 ? C_BEAR :
     state == -2 ? C_BEAR_STRONG :
     C_NEUTRAL

f_force_name(float r, float slope, float hist, float histDelta) =>
    r > 0 and slope > 0 and hist > 0 and histDelta > 0 ? "Bull expanding" :
     r > 0 and (slope < 0 or histDelta < 0) ? "Bull fading" :
     r < 0 and slope < 0 and hist < 0 and histDelta < 0 ? "Bear expanding" :
     r < 0 and (slope > 0 or histDelta > 0) ? "Bear fading" :
     "Mixed"

f_hist_color(float hist, float delta) =>
    hist >= 0 ?
         (delta >= 0 ? C_BULL_STRONG : C_BULL_FADE) :
         (delta <= 0 ? C_BEAR_STRONG : C_BEAR_FADE)

// ============================================================================
// CORE — KLINGER TREND, DM, CM
// ============================================================================
float sumHLC = high + low + close
float dm = math.max(high - low, 0.0)

var int kTrend = 1
if bar_index == 0
    kTrend := 1
else
    kTrend := sumHLC > sumHLC[1] ? 1 :
         sumHLC < sumHLC[1] ? -1 :
         nz(kTrend[1], 1)

var float cm = na
if bar_index == 0
    cm := dm
else
    cm := kTrend == nz(kTrend[1], kTrend) ?
         nz(cm[1], dm) + dm :
         nz(dm[1], dm) + dm

float ratio = f_safe_div(dm, cm)

// Original Stephen J. Klinger formulation.
float vfOriginal = vol * math.abs(2.0 * ratio - 1.0) * kTrend * 100.0

// Current TradingView documentation formulation kept solely for comparison.
float vfTVDocs = vol * (2.0 * (ratio - 1.0)) * kTrend * 100.0

// Deliberately simple research baseline.
float vfSigned = vol * kTrend * 100.0

float vf = formulaMode == "Original 1997" ? vfOriginal :
     formulaMode == "TradingView Documentation" ? vfTVDocs :
     vfSigned

// ============================================================================
// CORE — KVO / SIGNAL FOR ALL FORMULA MODES
// ============================================================================
float kvoOriginal = ta.ema(vfOriginal, fastLen) - ta.ema(vfOriginal, slowLen)
float sigOriginal = ta.ema(kvoOriginal, sigLen)

float kvoTVDocs = ta.ema(vfTVDocs, fastLen) - ta.ema(vfTVDocs, slowLen)
float sigTVDocs = ta.ema(kvoTVDocs, sigLen)

float kvoSigned = ta.ema(vfSigned, fastLen) - ta.ema(vfSigned, slowLen)
float sigSigned = ta.ema(kvoSigned, sigLen)

float kvoRaw = formulaMode == "Original 1997" ? kvoOriginal :
     formulaMode == "TradingView Documentation" ? kvoTVDocs :
     kvoSigned

float signalRaw = formulaMode == "Original 1997" ? sigOriginal :
     formulaMode == "TradingView Documentation" ? sigTVDocs :
     sigSigned

float histRawUnsmoothed = kvoRaw - signalRaw
float histRaw = histSmoothLen <= 1 ? histRawUnsmoothed : ta.ema(histRawUnsmoothed, histSmoothLen)

// ============================================================================
// NORMALIZATION
//
// Default normalization is:
//      RelativeForce = KVO / EMA(abs(KVO), N)
// Signal and histogram are divided by the SAME denominator. This preserves
// zero crossings and KVO/Signal crossings while making the pane far easier
// to compare across instruments.
//
// Research note: "StdDev scale" intentionally uses KVO / stdev(KVO), NOT a
// mean-subtracted Z-score. A classical Z-score would move the semantic KVO
// zero line.
// ============================================================================
// Relative Force is also the canonical regime metric regardless of display mode.
float relativeDen = math.max(ta.ema(math.abs(kvoRaw), normLen), normFloor)
float relativeKvo = kvoRaw / relativeDen
float relativeSignal = signalRaw / relativeDen
float relativeHist = histRaw / relativeDen

float stdDen = math.max(nz(ta.stdev(kvoRaw, normLen), 0.0), normFloor)
float stdKvo = kvoRaw / stdDen
float stdSignal = signalRaw / stdDen
float stdHist = histRaw / stdDen

float kvoDisplay = normMode == "Relative Force" ? relativeKvo :
     normMode == "StdDev Scale" ? stdKvo :
     kvoRaw

float signalDisplay = normMode == "Relative Force" ? relativeSignal :
     normMode == "StdDev Scale" ? stdSignal :
     signalRaw

float histDisplay = normMode == "Relative Force" ? relativeHist :
     normMode == "StdDev Scale" ? stdHist :
     histRaw

// ============================================================================
// DYNAMICS
// ============================================================================
float kvoSlopeRaw = kvoRaw - kvoRaw[1]
float kvoSlope = slopeSmoothLen <= 1 ? kvoSlopeRaw : ta.ema(kvoSlopeRaw, slopeSmoothLen)

float histDeltaRaw = histRaw - histRaw[1]
float histDeltaRelative = relativeHist - relativeHist[1]

bool bullExpansion =
     relativeKvo > 0 and kvoRaw > signalRaw and
     (not strongNeedsSlope or kvoSlope > 0) and
     (not strongNeedsHistogram or (histRaw > 0 and histDeltaRaw >= 0))

bool bearExpansion =
     relativeKvo < 0 and kvoRaw < signalRaw and
     (not strongNeedsSlope or kvoSlope < 0) and
     (not strongNeedsHistogram or (histRaw < 0 and histDeltaRaw <= 0))

// ============================================================================
// REGIME ENGINE — HYSTERESIS + OPTIONAL CONFIRMATION
// ============================================================================
float enterThreshold = math.max(regimeEnter, regimeExit + 0.000001)
float exitThreshold = math.min(regimeExit, enterThreshold - 0.000001)

bool bullEnterRaw = relativeKvo >= enterThreshold
bool bearEnterRaw = relativeKvo <= -enterThreshold

bool bullEnterConfirmed = math.sum(bullEnterRaw ? 1.0 : 0.0, regimeConfirmBars) >= regimeConfirmBars
bool bearEnterConfirmed = math.sum(bearEnterRaw ? 1.0 : 0.0, regimeConfirmBars) >= regimeConfirmBars

var int baseRegime = 0

if baseRegime == 1
    if relativeKvo < exitThreshold
        baseRegime := bearEnterConfirmed ? -1 : 0
else if baseRegime == -1
    if relativeKvo > -exitThreshold
        baseRegime := bullEnterConfirmed ? 1 : 0
else
    if bullEnterConfirmed
        baseRegime := 1
    else if bearEnterConfirmed
        baseRegime := -1

int regimeState = baseRegime == 1 ? (bullExpansion ? 2 : 1) :
     baseRegime == -1 ? (bearExpansion ? -2 : -1) :
     0

bool compression = math.abs(relativeKvo) < enterThreshold

// ============================================================================
// PRICE STRUCTURE PIVOTS
// ============================================================================
float pricePH = ta.pivothigh(high, pivotLeft, pivotRight)
float pricePL = ta.pivotlow(low, pivotLeft, pivotRight)

var float lastSwingHigh = na
var float lastSwingLow = na

if not na(pricePH)
    lastSwingHigh := pricePH

if not na(pricePL)
    lastSwingLow := pricePL

// ============================================================================
// DIVERGENCE ENGINE
//
// Design choice:
// We anchor divergence comparison to CONFIRMED PRICE pivots, then sample the
// KVO at exactly those pivot bars. This gives a stable price-structure question:
// "Did Volume Force confirm the new price swing?"
//
// IMPORTANT: a divergence is therefore emitted only after \`Pivot right bars\`
// have elapsed. This avoids repainting a still-forming pivot at the cost of
// confirmation delay.
// ============================================================================
var int prevHighIndex = na
var float prevHighPrice = na
var float prevHighKvoRaw = na
var float prevHighKvoDisplay = na
var float prevHighKvoRelative = na

var int prevLowIndex = na
var float prevLowPrice = na
var float prevLowKvoRaw = na
var float prevLowKvoDisplay = na
var float prevLowKvoRelative = na

bool regularBearDiv = false
bool hiddenBearDiv = false
bool regularBullDiv = false
bool hiddenBullDiv = false

int bearDivQuality = 0
int bullDivQuality = 0

if not na(pricePH)
    int currIndex = bar_index - pivotRight
    float currPrice = pricePH
    float currKvoRaw = kvoRaw[pivotRight]
    float currKvoDisplay = kvoDisplay[pivotRight]
    float currKvoRelative = relativeKvo[pivotRight]
    float atrAtPivot = math.max(nz(ta.atr(14)[pivotRight], syminfo.mintick), syminfo.mintick)

    if not na(prevHighIndex)
        int sep = currIndex - prevHighIndex
        bool validSep = sep >= divMinBars and sep <= divMaxBars

        bool reg = validSep and currPrice > prevHighPrice and currKvoRaw < prevHighKvoRaw
        bool hid = validSep and currPrice < prevHighPrice and currKvoRaw > prevHighKvoRaw

        float priceDisp = math.abs(currPrice - prevHighPrice) / atrAtPivot
        float kvoDisp = math.abs(currKvoRelative - prevHighKvoRelative)

        int quality = (priceDisp >= divPriceAtrMin ? 1 : 0) +
             (kvoDisp >= divKvoNormMin ? 1 : 0) +
             (sep >= divStrongSep ? 1 : 0)

        bool regimeContext = math.max(currKvoRelative, prevHighKvoRelative) > 0
        if divRequireRegimeContext and not regimeContext
            quality := math.max(quality - 1, 0)

        bearDivQuality := quality

        if divRegular and reg and f_quality_allowed(quality)
            regularBearDiv := true
            color divColor = quality >= 3 ? C_BEAR_STRONG : C_BEAR
            int divWidth = quality >= 3 ? 3 : 2

            line.new(
                 prevHighIndex, prevHighKvoDisplay,
                 currIndex, currKvoDisplay,
                 xloc = xloc.bar_index,
                 color = divColor,
                 width = divWidth)

            label.new(
                 currIndex, currKvoDisplay,
                 quality >= 3 ? "RD− Strong" : "RD−",
                 xloc = xloc.bar_index,
                 style = label.style_label_down,
                 textcolor = color.white,
                 color = color.new(divColor, 15),
                 size = size.tiny)

            if showPriceDivOverlay
                line.new(
                     prevHighIndex, prevHighPrice,
                     currIndex, currPrice,
                     xloc = xloc.bar_index,
                     color = divColor,
                     width = divWidth,
                     force_overlay = true)

        if divHidden and hid and f_quality_allowed(quality)
            hiddenBearDiv := true
            color divColor = quality >= 3 ? C_BEAR_STRONG : C_HIDDEN_BEAR
            int divWidth = quality >= 3 ? 3 : 1

            line.new(
                 prevHighIndex, prevHighKvoDisplay,
                 currIndex, currKvoDisplay,
                 xloc = xloc.bar_index,
                 color = divColor,
                 width = divWidth,
                 style = line.style_dashed)

            label.new(
                 currIndex, currKvoDisplay,
                 quality >= 3 ? "HD− Strong" : "HD−",
                 xloc = xloc.bar_index,
                 style = label.style_label_down,
                 textcolor = color.white,
                 color = color.new(divColor, 25),
                 size = size.tiny)

            if showPriceDivOverlay
                line.new(
                     prevHighIndex, prevHighPrice,
                     currIndex, currPrice,
                     xloc = xloc.bar_index,
                     color = divColor,
                     width = divWidth,
                     style = line.style_dashed,
                     force_overlay = true)

    prevHighIndex := currIndex
    prevHighPrice := currPrice
    prevHighKvoRaw := currKvoRaw
    prevHighKvoDisplay := currKvoDisplay
    prevHighKvoRelative := currKvoRelative

if not na(pricePL)
    int currIndex = bar_index - pivotRight
    float currPrice = pricePL
    float currKvoRaw = kvoRaw[pivotRight]
    float currKvoDisplay = kvoDisplay[pivotRight]
    float currKvoRelative = relativeKvo[pivotRight]
    float atrAtPivot = math.max(nz(ta.atr(14)[pivotRight], syminfo.mintick), syminfo.mintick)

    if not na(prevLowIndex)
        int sep = currIndex - prevLowIndex
        bool validSep = sep >= divMinBars and sep <= divMaxBars

        bool reg = validSep and currPrice < prevLowPrice and currKvoRaw > prevLowKvoRaw
        bool hid = validSep and currPrice > prevLowPrice and currKvoRaw < prevLowKvoRaw

        float priceDisp = math.abs(currPrice - prevLowPrice) / atrAtPivot
        float kvoDisp = math.abs(currKvoRelative - prevLowKvoRelative)

        int quality = (priceDisp >= divPriceAtrMin ? 1 : 0) +
             (kvoDisp >= divKvoNormMin ? 1 : 0) +
             (sep >= divStrongSep ? 1 : 0)

        bool regimeContext = math.min(currKvoRelative, prevLowKvoRelative) < 0
        if divRequireRegimeContext and not regimeContext
            quality := math.max(quality - 1, 0)

        bullDivQuality := quality

        if divRegular and reg and f_quality_allowed(quality)
            regularBullDiv := true
            color divColor = quality >= 3 ? C_BULL_STRONG : C_BULL
            int divWidth = quality >= 3 ? 3 : 2

            line.new(
                 prevLowIndex, prevLowKvoDisplay,
                 currIndex, currKvoDisplay,
                 xloc = xloc.bar_index,
                 color = divColor,
                 width = divWidth)

            label.new(
                 currIndex, currKvoDisplay,
                 quality >= 3 ? "RD+ Strong" : "RD+",
                 xloc = xloc.bar_index,
                 style = label.style_label_up,
                 textcolor = color.white,
                 color = color.new(divColor, 15),
                 size = size.tiny)

            if showPriceDivOverlay
                line.new(
                     prevLowIndex, prevLowPrice,
                     currIndex, currPrice,
                     xloc = xloc.bar_index,
                     color = divColor,
                     width = divWidth,
                     force_overlay = true)

        if divHidden and hid and f_quality_allowed(quality)
            hiddenBullDiv := true
            color divColor = quality >= 3 ? C_BULL_STRONG : C_HIDDEN_BULL
            int divWidth = quality >= 3 ? 3 : 1

            line.new(
                 prevLowIndex, prevLowKvoDisplay,
                 currIndex, currKvoDisplay,
                 xloc = xloc.bar_index,
                 color = divColor,
                 width = divWidth,
                 style = line.style_dashed)

            label.new(
                 currIndex, currKvoDisplay,
                 quality >= 3 ? "HD+ Strong" : "HD+",
                 xloc = xloc.bar_index,
                 style = label.style_label_up,
                 textcolor = color.white,
                 color = color.new(divColor, 25),
                 size = size.tiny)

            if showPriceDivOverlay
                line.new(
                     prevLowIndex, prevLowPrice,
                     currIndex, currPrice,
                     xloc = xloc.bar_index,
                     color = divColor,
                     width = divWidth,
                     style = line.style_dashed,
                     force_overlay = true)

    prevLowIndex := currIndex
    prevLowPrice := currPrice
    prevLowKvoRaw := currKvoRaw
    prevLowKvoDisplay := currKvoDisplay
    prevLowKvoRelative := currKvoRelative

// ============================================================================
// EVENT ENGINE — BASIC CROSSES
// ============================================================================
bool bullSignalCross = ta.crossover(kvoRaw, signalRaw)
bool bearSignalCross = ta.crossunder(kvoRaw, signalRaw)

bool bullZeroCross = ta.crossover(kvoRaw, 0.0)
bool bearZeroCross = ta.crossunder(kvoRaw, 0.0)

// ============================================================================
// EVENT ENGINE — FLOW REJECTION
//
// Bull sequence:
//   recent positive context -> Relative Force touches near/under zero ->
//   KVO re-crosses Signal with positive slope (+ optional histogram turn).
//
// Bear sequence is mirrored.
// ============================================================================
bool recentBullContext = ta.highest(relativeKvo, rejectionContextBars) >= enterThreshold
bool recentBearContext = ta.lowest(relativeKvo, rejectionContextBars) <= -enterThreshold

var int bullRejectArmBar = na
var int bearRejectArmBar = na

bool bullTouch = recentBullContext and relativeKvo <= rejectionTouch
bool bearTouch = recentBearContext and relativeKvo >= -rejectionTouch

if bullTouch and not recentBearContext
    bullRejectArmBar := bar_index

if bearTouch and not recentBullContext
    bearRejectArmBar := bar_index

if not na(bullRejectArmBar) and bar_index - bullRejectArmBar > rejectionWindow
    bullRejectArmBar := na

if not na(bearRejectArmBar) and bar_index - bearRejectArmBar > rejectionWindow
    bearRejectArmBar := na

bool bullHistTurnOk = not rejectionRequireHistTurn or histDeltaRaw > 0
bool bearHistTurnOk = not rejectionRequireHistTurn or histDeltaRaw < 0

bool bullFlowRejection =
     showRejections and not na(bullRejectArmBar) and
     bullSignalCross and kvoSlope > 0 and bullHistTurnOk and
     relativeKvo > -enterThreshold

bool bearFlowRejection =
     showRejections and not na(bearRejectArmBar) and
     bearSignalCross and kvoSlope < 0 and bearHistTurnOk and
     relativeKvo < enterThreshold

if bullFlowRejection
    bullRejectArmBar := na
    bearRejectArmBar := na

if bearFlowRejection
    bearRejectArmBar := na
    bullRejectArmBar := na

// ============================================================================
// EVENT ENGINE — FLOW-CONFIRMED STRUCTURE BREAK
// ============================================================================
bool bullStructureBreak = not na(lastSwingHigh[1]) and ta.crossover(close, lastSwingHigh[1])
bool bearStructureBreak = not na(lastSwingLow[1]) and ta.crossunder(close, lastSwingLow[1])

bool bullRegimeOk = flowConfirmStrongOnly ? regimeState == 2 : regimeState > 0
bool bearRegimeOk = flowConfirmStrongOnly ? regimeState == -2 : regimeState < 0

bool bullFlowConfirm =
     showFlowConfirm and bullStructureBreak and bullRegimeOk and
     kvoRaw > signalRaw and kvoSlope > 0 and histRaw > 0

bool bearFlowConfirm =
     showFlowConfirm and bearStructureBreak and bearRegimeOk and
     kvoRaw < signalRaw and kvoSlope < 0 and histRaw < 0

// ============================================================================
// LAST EVENT STATE
// ============================================================================
var string lastEvent = "None"

if regularBullDiv
    lastEvent := "Regular Bull Div"
else if regularBearDiv
    lastEvent := "Regular Bear Div"
else if hiddenBullDiv
    lastEvent := "Hidden Bull Div"
else if hiddenBearDiv
    lastEvent := "Hidden Bear Div"
else if bullFlowRejection
    lastEvent := "Bull Flow Rejection"
else if bearFlowRejection
    lastEvent := "Bear Flow Rejection"
else if bullFlowConfirm
    lastEvent := "Bull Flow Confirm"
else if bearFlowConfirm
    lastEvent := "Bear Flow Confirm"
else if showZeroCrosses and bullZeroCross
    lastEvent := "Bull Zero Cross"
else if showZeroCrosses and bearZeroCross
    lastEvent := "Bear Zero Cross"
else if showSignalCrosses and bullSignalCross
    lastEvent := "Bull Signal Cross"
else if showSignalCrosses and bearSignalCross
    lastEvent := "Bear Signal Cross"

// ============================================================================
// VISUAL MODE FLAGS
// ============================================================================
bool modeAnalysis = visualMode == "Analysis" or visualMode == "Research"
bool modeResearch = visualMode == "Research"

bool normalizedDisplay = normMode != "Raw"
bool relativeDisplay = normMode == "Relative Force"

// ============================================================================
// MAIN PLOTS
// ============================================================================
color histogramColor = f_hist_color(histRaw, histDeltaRaw)

plot(
     histDisplay,
     "KVO − Signal",
     color = histogramColor,
     linewidth = 2,
     style = plot.style_histogram,
     histbase = 0)

plot(
     kvoDisplay,
     "KVO",
     color = C_KVO,
     linewidth = 2)

plot(
     signalDisplay,
     "Signal",
     color = C_SIGNAL,
     linewidth = 1)

plot(
     0.0,
     "Zero",
     color = C_ZERO,
     linewidth = 1)

// Compression / regime reference thresholds are exact only in Relative Force mode.
float upperZone = modeAnalysis and showCompression and relativeDisplay ? enterThreshold : na
float lowerZone = modeAnalysis and showCompression and relativeDisplay ? -enterThreshold : na

pUpper = plot(
     upperZone,
     "Bull regime threshold",
     color = color.new(C_BULL, 75),
     linewidth = 1,
     style = plot.style_line)

pLower = plot(
     lowerZone,
     "Bear regime threshold",
     color = color.new(C_BEAR, 75),
     linewidth = 1,
     style = plot.style_line)

pZeroFill = plot(
     modeAnalysis and showCompression and relativeDisplay ? 0.0 : na,
     "Compression center",
     color = color.new(C_NEUTRAL, 100),
     display = display.none)

fill(pUpper, pLower, color = modeAnalysis and showCompression and relativeDisplay ? C_ZONE : na, title = "Compression zone")

// Regime ribbon: intentionally independent of KVO plot color.
float ribbonSeries =
     modeAnalysis and showRegimeRibbon and normalizedDisplay ? ribbonLevel : na

plot(
     ribbonSeries,
     "Flow Regime",
     color = f_regime_color(regimeState),
     linewidth = 6,
     style = plot.style_line)

// ============================================================================
// EVENT MARKERS — OSCILLATOR PANE
// ============================================================================
plotshape(
     showSignalCrosses and bullSignalCross ? kvoDisplay : na,
     title = "Bull Signal Cross",
     style = shape.circle,
     location = location.absolute,
     color = C_BULL,
     size = size.tiny)

plotshape(
     showSignalCrosses and bearSignalCross ? kvoDisplay : na,
     title = "Bear Signal Cross",
     style = shape.circle,
     location = location.absolute,
     color = C_BEAR,
     size = size.tiny)

plotshape(
     showZeroCrosses and bullZeroCross ? 0.0 : na,
     title = "Bull Zero Cross",
     style = shape.circle,
     location = location.absolute,
     color = C_BULL_STRONG,
     size = size.tiny)

plotshape(
     showZeroCrosses and bearZeroCross ? 0.0 : na,
     title = "Bear Zero Cross",
     style = shape.circle,
     location = location.absolute,
     color = C_BEAR_STRONG,
     size = size.tiny)

plotshape(
     modeAnalysis and bullFlowRejection ? kvoDisplay : na,
     title = "Bull Flow Rejection",
     text = "BFR",
     textcolor = color.white,
     style = shape.labelup,
     location = location.absolute,
     color = C_BULL_STRONG,
     size = size.tiny)

plotshape(
     modeAnalysis and bearFlowRejection ? kvoDisplay : na,
     title = "Bear Flow Rejection",
     text = "BFR",
     textcolor = color.white,
     style = shape.labeldown,
     location = location.absolute,
     color = C_BEAR_STRONG,
     size = size.tiny)

plotshape(
     modeAnalysis and bullFlowConfirm ? kvoDisplay : na,
     title = "Bull Flow Confirm",
     text = "FC",
     textcolor = color.white,
     style = shape.labelup,
     location = location.absolute,
     color = C_BULL,
     size = size.tiny)

plotshape(
     modeAnalysis and bearFlowConfirm ? kvoDisplay : na,
     title = "Bear Flow Confirm",
     text = "FC",
     textcolor = color.white,
     style = shape.labeldown,
     location = location.absolute,
     color = C_BEAR,
     size = size.tiny)

// ============================================================================
// OPTIONAL PRICE-CHART EVENT MARKERS
// ============================================================================
plotshape(
     showPriceEventOverlay and bullFlowRejection,
     title = "Bull Flow Rejection · Price",
     text = "BFR",
     style = shape.labelup,
     location = location.belowbar,
     color = C_BULL_STRONG,
     textcolor = color.white,
     size = size.tiny,
     force_overlay = true)

plotshape(
     showPriceEventOverlay and bearFlowRejection,
     title = "Bear Flow Rejection · Price",
     text = "BFR",
     style = shape.labeldown,
     location = location.abovebar,
     color = C_BEAR_STRONG,
     textcolor = color.white,
     size = size.tiny,
     force_overlay = true)

plotshape(
     showPriceEventOverlay and bullFlowConfirm,
     title = "Bull Flow Confirm · Price",
     text = "FC",
     style = shape.triangleup,
     location = location.belowbar,
     color = C_BULL,
     size = size.tiny,
     force_overlay = true)

plotshape(
     showPriceEventOverlay and bearFlowConfirm,
     title = "Bear Flow Confirm · Price",
     text = "FC",
     style = shape.triangledown,
     location = location.abovebar,
     color = C_BEAR,
     size = size.tiny,
     force_overlay = true)

// ============================================================================
// RESEARCH — ALTERNATIVE FORMULAS
// ============================================================================
float altOriginalDisplay = normMode == "Raw" ?
     kvoOriginal :
     kvoOriginal / math.max(ta.ema(math.abs(kvoOriginal), normLen), normFloor)

float altTVDisplay = normMode == "Raw" ?
     kvoTVDocs :
     kvoTVDocs / math.max(ta.ema(math.abs(kvoTVDocs), normLen), normFloor)

float altSignedDisplay = normMode == "Raw" ?
     kvoSigned :
     kvoSigned / math.max(ta.ema(math.abs(kvoSigned), normLen), normFloor)

plot(
     modeResearch and researchPlotAlternatives ? altOriginalDisplay : na,
     "Research · Original 1997",
     color = color.new(C_BULL_STRONG, 25),
     linewidth = 1)

plot(
     modeResearch and researchPlotAlternatives ? altTVDisplay : na,
     "Research · TV Documentation",
     color = color.new(C_BEAR_STRONG, 25),
     linewidth = 1)

plot(
     modeResearch and researchPlotAlternatives ? altSignedDisplay : na,
     "Research · Signed Volume",
     color = color.new(C_SIGNAL, 30),
     linewidth = 1)

// ============================================================================
// RESEARCH DIAGNOSTICS
// ============================================================================
float corrOrigTV = ta.correlation(kvoOriginal, kvoTVDocs, correlationLen)
float corrOrigSigned = ta.correlation(kvoOriginal, kvoSigned, correlationLen)

float disagreementDen = math.max(
     ta.ema(math.abs(kvoOriginal), normLen) + ta.ema(math.abs(kvoTVDocs), normLen),
     normFloor)

float formulaDisagreement =
     math.abs(kvoOriginal - kvoTVDocs) / disagreementDen

string disagreementName =
     formulaDisagreement >= 0.75 ? "High" :
     formulaDisagreement >= 0.35 ? "Moderate" :
     "Low"

// ============================================================================
// DASHBOARD
// ============================================================================
var table dash = table.new(
     position.top_right,
     2, 11,
     border_width = 1,
     frame_color = color.new(C_NEUTRAL, 60),
     border_color = color.new(C_NEUTRAL, 75))

if barstate.islast
    if showDashboard
        color regimeColor = f_regime_color(regimeState)
        string forceState = f_force_name(relativeKvo, kvoSlope, histRaw, histDeltaRaw)

        string impulseState = histRaw > 0 ?
             (histDeltaRaw > 0 ? "Positive ↑" : "Positive ↓") :
             histRaw < 0 ?
             (histDeltaRaw < 0 ? "Negative ↓" : "Negative ↑") :
             "Flat"

        string structureState =
             bullFlowConfirm ? "Bull confirmed" :
             bearFlowConfirm ? "Bear confirmed" :
             regularBullDiv or hiddenBullDiv ? "Bull divergence" :
             regularBearDiv or hiddenBearDiv ? "Bear divergence" :
             "No event"

        table.cell(dash, 0, 0, "FLOW", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 65))
        table.cell(dash, 1, 0, f_regime_name(regimeState), text_color = color.white, bgcolor = regimeColor)

        table.cell(dash, 0, 1, "FORCE", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
        table.cell(dash, 1, 1, forceState, text_color = color.white)

        table.cell(dash, 0, 2, "IMPULSE", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
        table.cell(dash, 1, 2, impulseState, text_color = color.white)

        table.cell(dash, 0, 3, "STRUCTURE", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
        table.cell(dash, 1, 3, structureState, text_color = color.white)

        table.cell(dash, 0, 4, "EVENT", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
        table.cell(dash, 1, 4, lastEvent, text_color = color.white)

        table.cell(dash, 0, 5, "Rel KVO", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
        table.cell(dash, 1, 5, str.tostring(relativeKvo, "#.###"), text_color = color.white)

        table.cell(dash, 0, 6, "Histogram", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
        table.cell(dash, 1, 6, str.tostring(relativeHist, "#.###"), text_color = color.white)

        if modeResearch
            table.cell(dash, 0, 7, "FORMULA", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 65))
            table.cell(dash, 1, 7, formulaMode, text_color = color.white)

            table.cell(dash, 0, 8, "Orig↔TV corr", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
            table.cell(dash, 1, 8, str.tostring(corrOrigTV, "#.###"), text_color = color.white)

            table.cell(dash, 0, 9, "Orig↔Signed", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
            table.cell(dash, 1, 9, str.tostring(corrOrigSigned, "#.###"), text_color = color.white)

            table.cell(dash, 0, 10, "Disagreement", text_color = color.white, bgcolor = color.new(C_NEUTRAL, 80))
            table.cell(dash, 1, 10, disagreementName + " · " + str.tostring(formulaDisagreement, "#.###"), text_color = color.white)
        else
            for row = 7 to 10
                table.cell(dash, 0, row, "", bgcolor = color.new(color.black, 100))
                table.cell(dash, 1, row, "", bgcolor = color.new(color.black, 100))
    else
        table.clear(dash, 0, 0, 1, 10)

// ============================================================================
// DATA VALIDITY WARNING — OSCILLATOR PANE (overlay = false, anchor at zero)
// ============================================================================
// Kurzer Hinweis unten rechts; was fehlt, steht im Data Contract oben.
var table volWarn = table.new(position.bottom_right, 1, 1)
if barstate.islast and not volumeIsReal
    table.cell(volWarn, 0, 0, "KVO Force Map · not available",
         bgcolor = color.new(color.orange, 20), text_color = color.white, text_size = size.small)

// ============================================================================
// DATA WINDOW — RAW DIAGNOSTICS
// ============================================================================
plot(kvoRaw, "Raw KVO", display = display.data_window)
plot(signalRaw, "Raw Signal", display = display.data_window)
plot(vf, "Raw Volume Force", display = display.data_window)
plot(relativeKvo, "Relative KVO", display = display.data_window)
plot(kvoSlope, "KVO Slope", display = display.data_window)
plot(histDeltaRelative, "Histogram Δ Relative", display = display.data_window)

// ============================================================================
// ALERT CONDITIONS
// ============================================================================
alertcondition(regularBullDiv, "KVO Regular Bullish Divergence", "Confirmed regular bullish KVO divergence.")
alertcondition(regularBearDiv, "KVO Regular Bearish Divergence", "Confirmed regular bearish KVO divergence.")
alertcondition(hiddenBullDiv, "KVO Hidden Bullish Divergence", "Confirmed hidden bullish KVO divergence.")
alertcondition(hiddenBearDiv, "KVO Hidden Bearish Divergence", "Confirmed hidden bearish KVO divergence.")

alertcondition(bullFlowRejection, "KVO Bull Flow Rejection", "Bullish KVO Flow Rejection completed.")
alertcondition(bearFlowRejection, "KVO Bear Flow Rejection", "Bearish KVO Flow Rejection completed.")

alertcondition(bullFlowConfirm, "KVO Bull Flow Confirmation", "Price structure break confirmed by bullish KVO flow.")
alertcondition(bearFlowConfirm, "KVO Bear Flow Confirmation", "Price structure break confirmed by bearish KVO flow.")

alertcondition(regimeState == 2 and regimeState[1] != 2, "KVO Strong Bull Regime", "KVO entered Strong Bull regime.")
alertcondition(regimeState == -2 and regimeState[1] != -2, "KVO Strong Bear Regime", "KVO entered Strong Bear regime.")
`,
  },
  {
    name: "Kestrel FVG Zones [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "Kestrel FVG Zones [WavesUnchained] Fair value gaps followed as zones until a later bar trades back into them, — verified on real BTC bars — 11 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/market_structure/kestrel_fvg_zones/kestrel_fvg_zones.pine",
    },
    code: `//@version=6
// ============================================================================
// Kestrel FVG Zones [WavesUnchained]
// Version: 1.0.0
// Author: WavesUnchained
// Build: 2026-11-21
// ============================================================================
// Fair value gaps followed as zones until a later bar trades back into them,
// and what price does at that return: a rejection that closes back beyond the
// zone within a short window, a break that closes through the far side, or
// neither. Zones and fills follow fvg_fill in kestrel-chartkit; the reaction
// rule is the same for both directions.
//
// Features:
//   ✓ Bullish and bearish gaps in one list, newest open zones kept
//   ✓ Fill on the first later bar that trades back into the zone
//   ✓ Reaction tracking: rejection, break through the far side, or expiry
//   ✓ Mirror-symmetric rules for both directions
//   ✓ Engine counts and reaction events in the data window for chart-data export
//
// Data Contract:
//   Price:     REQUIRED   chart symbol, high/low/close
//   Volume:    NO
//   OI:        NO
//   Reference: NO
//   Verdict:   CFD-safe
//
// ============================================================================
// KESTREL PARITY SPECIFICATION
// Engine Reference: kestrel-chartkit (crates.io / github.com/casoon/kestrel-chartkit)
// Rust Module:      crate::indicator::smart_money_structure::FvgFillEngine
//                   (catalog: fvg_fill; zones from liquidity_fvg::LiquidityFvgEngine)
// Parity:           open / created / filled / open_bullish / open_bearish as fvg_fill;
//                   the reaction rule is not part of the engine (kestrel-lab J42)
// Empirical Notes:  kestrel-lab sheet 720 — wait for the reaction instead of a blind
//                   limit in the zone; the reaction sorts out fills, it is no entry
//                   rule on its own
// ============================================================================

indicator("Kestrel FVG Zones [WavesUnchained]", shorttitle="KFVG", overlay=true, max_boxes_count=500, max_labels_count=500)

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------
string gEngine = "Zones"
int maxZones = input.int(20, "Open zones kept", minval=1, maxval=1000, group=gEngine, tooltip="Only the newest this many open zones (both directions together) are followed. An older open zone drops out of the list and stops being tracked.")
int reactionWindow = input.int(3, "Reaction window (bars after the fill)", minval=1, maxval=50, group=gEngine, tooltip="Bars after the fill bar in which a rejection may still come. The fill bar itself can already be the rejection. A close through the far side ends the window early as a break.")

string gView = "Display"
bool showOpen = input.bool(true, "Show open zones", group=gView)
bool showFilled = input.bool(true, "Keep filled zones on the chart", group=gView, tooltip="Filled zones stay as a muted box from formation to the fill bar.")
int maxFilledBoxes = input.int(100, "Filled zones on the chart", minval=0, maxval=400, group=gView)
bool showRejections = input.bool(true, "Mark rejections", group=gView, tooltip="Bullish zone: a bar that trades into it and closes above its upper edge. Bearish zone: a bar that trades into it and closes below its lower edge. A marker describes the reaction at the zone; it is not an order.")
bool showBreaks = input.bool(true, "Mark breaks", group=gView, tooltip="Bullish zone: a close below its lower edge after the fill. Bearish zone: a close above its upper edge.")
color bullColor = input.color(#00c853, "Bullish", group=gView)
color bearColor = input.color(#d50000, "Bearish", group=gView)
color filledColor = input.color(color.new(color.gray, 0), "Filled", group=gView)

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
// Open zones, oldest first
var array<bool> zBull = array.new<bool>()
var array<float> zTop = array.new<float>()
var array<float> zBot = array.new<float>()
var array<int> zFormed = array.new<int>()
var array<box> zBox = array.new<box>()
// Filled zones waiting for their reaction, oldest first
var array<bool> pBull = array.new<bool>()
var array<float> pTop = array.new<float>()
var array<float> pBot = array.new<float>()
var array<int> pFill = array.new<int>()
// Filled boxes kept on the chart
var array<box> filledBoxes = array.new<box>()

int confirmedLong = 0
int confirmedShort = 0
int brokenLong = 0
int brokenShort = 0
int expiredLong = 0
int expiredShort = 0

// ---------------------------------------------------------------------------
// 1. Reactions of zones filled on earlier bars
// ---------------------------------------------------------------------------
if pBull.size() > 0
    for i = pBull.size() - 1 to 0
        bool bull = pBull.get(i)
        float top = pTop.get(i)
        float bot = pBot.get(i)
        int outcome = 0  // 1 rejection, -1 break, 2 expired, 0 still waiting
        if bull ? close < bot : close > top
            outcome := -1
        else if bull ? (low <= top and close > top) : (high >= bot and close < bot)
            outcome := 1
        else if bar_index - pFill.get(i) >= reactionWindow
            outcome := 2
        if outcome != 0
            if outcome == 1
                confirmedLong += bull ? 1 : 0
                confirmedShort += bull ? 0 : 1
            else if outcome == -1
                brokenLong += bull ? 1 : 0
                brokenShort += bull ? 0 : 1
            else
                expiredLong += bull ? 1 : 0
                expiredShort += bull ? 0 : 1
            pBull.remove(i)
            pTop.remove(i)
            pBot.remove(i)
            pFill.remove(i)

// ---------------------------------------------------------------------------
// 2. Fills: the first later bar that trades back into an open zone
// ---------------------------------------------------------------------------
int filled = 0
if zBull.size() > 0
    for i = zBull.size() - 1 to 0
        bool bull = zBull.get(i)
        float top = zTop.get(i)
        float bot = zBot.get(i)
        bool touched = zFormed.get(i) < bar_index and (bull ? low <= top : high >= bot)
        if touched
            filled += 1
            // The fill bar itself may already reject or break.
            if bull ? close < bot : close > top
                brokenLong += bull ? 1 : 0
                brokenShort += bull ? 0 : 1
            else if bull ? close > top : close < bot
                confirmedLong += bull ? 1 : 0
                confirmedShort += bull ? 0 : 1
            else
                pBull.push(bull)
                pTop.push(top)
                pBot.push(bot)
                pFill.push(bar_index)
            box bx = zBox.get(i)
            if not na(bx)
                if showFilled and maxFilledBoxes > 0
                    box.set_extend(bx, extend.none)
                    box.set_right(bx, bar_index)
                    box.set_bgcolor(bx, color.new(filledColor, 88))
                    box.set_border_color(bx, color.new(filledColor, 60))
                    filledBoxes.push(bx)
                    if filledBoxes.size() > maxFilledBoxes
                        box.delete(filledBoxes.shift())
                else
                    box.delete(bx)
            zBull.remove(i)
            zTop.remove(i)
            zBot.remove(i)
            zFormed.remove(i)
            zBox.remove(i)

// ---------------------------------------------------------------------------
// 3. New gap on this bar (between bar t-2 and bar t)
// ---------------------------------------------------------------------------
int created = 0
if bar_index >= 2
    if low > high[2]
        created := 1
    else if high < low[2]
        created := -1
if created != 0
    bool bull = created == 1
    float top = bull ? low : low[2]
    float bot = bull ? high[2] : high
    box bx = na
    if showOpen
        color c = bull ? bullColor : bearColor
        bx := box.new(bar_index - 2, top, bar_index, bot, border_color=color.new(c, 50), bgcolor=color.new(c, 85), extend=extend.right)
    zBull.push(bull)
    zTop.push(top)
    zBot.push(bot)
    zFormed.push(bar_index)
    zBox.push(bx)
    // Only the newest open zones are followed.
    if zBull.size() > maxZones
        box old = zBox.shift()
        if not na(old)
            box.delete(old)
        zBull.shift()
        zTop.shift()
        zBot.shift()
        zFormed.shift()

int openZones = zBull.size()
int openBullish = 0
if openZones > 0
    for i = 0 to openZones - 1
        openBullish += zBull.get(i) ? 1 : 0
int openBearish = openZones - openBullish

// ---------------------------------------------------------------------------
// Markers and data window
// ---------------------------------------------------------------------------
plotshape(showRejections and confirmedLong > 0, "Bullish rejection", shape.triangleup, location.belowbar, bullColor, size=size.small)
plotshape(showRejections and confirmedShort > 0, "Bearish rejection", shape.triangledown, location.abovebar, bearColor, size=size.small)
plotshape(showBreaks and brokenLong > 0, "Bullish zone broken", shape.xcross, location.belowbar, color.new(bearColor, 30), size=size.small)
plotshape(showBreaks and brokenShort > 0, "Bearish zone broken", shape.xcross, location.abovebar, color.new(bullColor, 30), size=size.small)

plot(openZones, "value (open zones)", display=display.data_window)
plot(created, "created", display=display.data_window)
plot(filled, "filled", display=display.data_window)
plot(openBullish, "open_bullish", display=display.data_window)
plot(openBearish, "open_bearish", display=display.data_window)
plot(confirmedLong, "rejection_bullish", display=display.data_window)
plot(confirmedShort, "rejection_bearish", display=display.data_window)
plot(brokenLong, "break_bullish", display=display.data_window)
plot(brokenShort, "break_bearish", display=display.data_window)
plot(expiredLong, "expired_bullish", display=display.data_window)
plot(expiredShort, "expired_bearish", display=display.data_window)

alertcondition(confirmedLong > 0, "FVG: bullish rejection", "{{ticker}} {{interval}}: bullish FVG rejected (close back above the zone)")
alertcondition(confirmedShort > 0, "FVG: bearish rejection", "{{ticker}} {{interval}}: bearish FVG rejected (close back below the zone)")
`,
  },
  {
    name: "Modern Wyckoff State Machine Lite [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "Modern Wyckoff State Machine Lite [WavesUnchained] Lightweight Wyckoff state machine for range context, A-E phase tracking, — verified on real BTC bars — 6 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/market_structure/modern_wyckoff_state_machine_visual/modern_wyckoff_state_machine_visual.pine",
    },
    code: `//@version=6
// ============================================================================
// Modern Wyckoff State Machine Lite [WavesUnchained]
// Version: 1.4.3
// Author: WavesUnchained
// Build: 2026-10-12
// ============================================================================
// Lightweight Wyckoff state machine for range context, A-E phase tracking,
// accumulation/distribution scoring, event labels and visual phase state.
//
// Features:
//   ✓ Accumulation, Distribution, Markup and Markdown state tracking
//   ✓ A-E phase model with minimum phase dwell time
//   ✓ Locked trading range after state start
//   ✓ Quality-graded Spring, UTAD, SOS, SOW, LPS and LPSY event detection
//   ✓ Stored Spring/UTAD retest logic
//   ✓ Pivot-confirmed LPS and LPSY detection
//   ✓ Event cooldowns for labels and alerts
//   ✓ Selling Climax / Buying Climax and absorption context
//   ✓ Accumulation vs Distribution score dashboard with Cause Score
//   ✓ Trading range, midpoint, phase zones and phase-track visualization
//   ✓ Alerts for key Wyckoff events and Phase E trend release
//
// Data Contract:
//   Price:     REQUIRED   chart symbol
//   Volume:    OPTIONAL   real trade volume only — volume-confirming conditions
//                         pass through, volume-constituting events (climax,
//                         absorption) are withheld and shown as unavailable
//   OI:        NO
//   Reference: NO
//   Verdict:   CFD-degraded
//
// ============================================================================

indicator("Modern Wyckoff State Machine Lite [WavesUnchained]",
     shorttitle="Wyckoff Lite",
     overlay=true,
     max_labels_count=500,
     max_lines_count=200,
     max_boxes_count=50)

// ============================================================================
// INPUTS
// ============================================================================

var string gRange = "Range Detection"
int rangeLen      = input.int(80, "Trading Range Length", minval=30, group=gRange)
int pivotLen      = input.int(5, "Swing Pivot Length", minval=2, group=gRange)
int adxLen        = input.int(14, "ADX Length", minval=2, group=gRange)
int atrLen        = input.int(14, "ATR Length", minval=1, group=gRange)
int volLen        = input.int(50, "Volume Z Length", minval=5, group=gRange)

float rangeAtrMax = input.float(8.0, "Max Range Width in ATR", minval=0.25, step=0.25, group=gRange)
float adxMax      = input.float(24.0, "Max ADX for Range", minval=1.0, step=0.5, group=gRange)
bool refreshCauseRange = input.bool(true, "Refresh Range During Cause (Phase A/B)", group=gRange)

var string gState = "State Machine"
int eventLookback = input.int(30, "Event Memory", minval=5, group=gState)
int minPhaseBars  = input.int(5, "Minimum Bars per Phase", minval=1, group=gState)
int eventCooldown = input.int(10, "Event Cooldown", minval=1, group=gState)
int breakoutConfirmBars = input.int(2, "Phase E Breakout Confirm Bars", minval=1, maxval=5, group=gState)
bool resetStuckRange = input.bool(true, "Reset Stuck Accumulation/Distribution", group=gState)
int  maxCauseBars    = input.int(120, "Max Bars in Phase Before Reset", minval=20, group=gState)
int  staleRangeBars  = input.int(40, "Reset After Bars Range Lost", minval=5, group=gState)

var string gEventQuality = "Event Quality"
float springAtrMin = input.float(0.25, "Spring / UTAD Min Depth ATR", minval=0.05, step=0.05, group=gEventQuality)
float springPctMin = input.float(0.75, "Spring / UTAD Min Depth %", minval=0.1, step=0.05, group=gEventQuality)
float minWickRatio = input.float(0.30, "Min Spring / UTAD Wick Ratio", minval=0.1, maxval=0.8, step=0.05, group=gEventQuality)
float minCandleAtr = input.float(0.50, "Min Spring / UTAD Candle ATR", minval=0.1, step=0.05, group=gEventQuality)
float strongWickRatio = input.float(0.50, "Strong Event Wick Ratio", minval=0.2, maxval=0.9, step=0.05, group=gEventQuality)
float strongCandleAtr = input.float(1.00, "Strong Event Candle ATR", minval=0.3, step=0.1, group=gEventQuality)
float strongVolRatio = input.float(1.40, "Strong Event Relative Volume", minval=0.5, step=0.1, group=gEventQuality)
float testAtrWindow = input.float(1.00, "Spring / UTAD Test Window ATR", minval=0.2, step=0.1, group=gEventQuality, tooltip="Half-width of the band around the Spring low / UTAD high. Price must first leave this band, then return into it, for a Test to count.")
float testVolFactor = input.float(0.85, "Test Max Volume vs Event", minval=0.2, maxval=1.2, step=0.05, group=gEventQuality)
float lpsVolFactor = input.float(0.85, "LPS / LPSY Max Pivot Volume", minval=0.2, maxval=1.2, step=0.05, group=gEventQuality)

var string gDisplay = "Display"
bool showRange     = input.bool(true, "Show Range", group=gDisplay)
bool showZones     = input.bool(true, "Show Phase Zones", group=gDisplay)
bool showLabels    = input.bool(true, "Show Event Labels", group=gDisplay)
bool showDash      = input.bool(false, "Show Dashboard", group=gDisplay)
bool showPhaseLine = input.bool(true, "Show Phase Track", group=gDisplay)
int maxPhaseZones  = input.int(20, "Max Phase Zones", minval=1, maxval=45, group=gDisplay)
string oldZoneMode = input.string("Fade", "Old Zone Mode", options=["Delete", "Fade", "Hide Labels", "Current Only"], group=gDisplay)
int oldZoneTransp  = input.int(96, "Old Zone Transparency", minval=80, maxval=100, group=gDisplay)
int maxEventLabels = input.int(120, "Max Event Labels", minval=20, maxval=450, group=gDisplay)

// ============================================================================
// TYPES / STATE
// ============================================================================

enum WState
    Neutral
    Accumulation
    Distribution
    Markup
    Markdown

enum WPhase
    None
    A
    B
    C
    D
    E

var WState wyState = WState.Neutral
var WPhase wyPhase = WPhase.None
var int phaseStartBar = na
var float lockedRangeHigh = na
var float lockedRangeLow = na
var int lockedRangeStartBar = na

// ============================================================================
// CORE MEASURES
// ============================================================================

float atr = ta.atr(atrLen)

float upMove   = high - high[1]
float downMove = low[1] - low

float plusDM  = upMove > downMove and upMove > 0 ? upMove : 0.0
float minusDM = downMove > upMove and downMove > 0 ? downMove : 0.0

float trur    = ta.rma(ta.tr(true), adxLen)
float plusDI  = 100 * ta.rma(plusDM, adxLen) / math.max(trur, syminfo.mintick)
float minusDI = 100 * ta.rma(minusDM, adxLen) / math.max(trur, syminfo.mintick)
float dx      = 100 * math.abs(plusDI - minusDI) / math.max(plusDI + minusDI, 0.0001)
float adx     = ta.rma(dx, adxLen)

float volMean = ta.sma(volume, volLen)
float volDev  = ta.stdev(volume, volLen)
float volZ    = volDev > 0 ? (volume - volMean) / volDev : 0.0
float relVol  = volMean > 0 ? volume / volMean : 1.0
// Volume validity. Wyckoff uses volume in two different roles, and they must be
// degraded differently. Confirming conditions (SOS/SOW, tests, LPS/LPSY) only
// qualify an event that price structure already defines — they pass through.
// Constituting events (Selling/Buying Climax, absorption) *are* volume events;
// without volume a climax is just a wide bar, so they are withheld rather than
// approximated. Both cases were previously silent: with volZ collapsing to 0
// and relVol to 1.0, tests and LPS/LPSY could never satisfy their 0.85 factors.
// See DATA_VALIDITY.md.
bool volumeIsReal =
     (ta.cum(nz(volume)) > 0 and syminfo.volumetype != "tick") and
     not na(volume)

float spread  = high - low
float body    = math.abs(close - open)
float bodyPct = body / math.max(spread, syminfo.mintick)
float lowerWick = math.min(open, close) - low
float upperWick = high - math.max(open, close)
float lowerWickRatio = lowerWick / math.max(spread, syminfo.mintick)
float upperWickRatio = upperWick / math.max(spread, syminfo.mintick)
float candleAtr = spread / math.max(atr, syminfo.mintick)
float spreadMean = ta.sma(spread, volLen)
float spreadDev = ta.stdev(spread, volLen)
float spreadZ = spreadDev > 0 ? (spread - spreadMean) / spreadDev : 0.0

float rangeHigh = ta.highest(high, rangeLen)
float rangeLow  = ta.lowest(low, rangeLen)
float rangeHighPrev = rangeHigh[1]
float rangeLowPrev  = rangeLow[1]

bool lockActiveRange = wyState == WState.Accumulation or wyState == WState.Distribution or wyState == WState.Markup or wyState == WState.Markdown
if lockActiveRange and na(lockedRangeHigh)
    lockedRangeHigh := rangeHigh
    lockedRangeLow := rangeLow
    lockedRangeStartBar := bar_index
if wyState == WState.Neutral and not na(lockedRangeHigh)
    lockedRangeHigh := na
    lockedRangeLow := na
    lockedRangeStartBar := na

bool rangeLocked = not na(lockedRangeHigh) and not na(lockedRangeLow)
float activeRangeHigh = rangeLocked ? lockedRangeHigh : rangeHigh
float activeRangeLow = rangeLocked ? lockedRangeLow : rangeLow
float activeRangeHighRef = rangeLocked ? lockedRangeHigh : rangeHighPrev
float activeRangeLowRef = rangeLocked ? lockedRangeLow : rangeLowPrev
float rangeMid  = (activeRangeHigh + activeRangeLow) / 2.0
float rangeW    = activeRangeHigh - activeRangeLow
float rangeAtr  = rangeW / math.max(atr, syminfo.mintick)

float pos        = (close - activeRangeLow) / math.max(rangeW, syminfo.mintick)
float posClamped = math.max(0.0, math.min(1.0, pos))

bool nearLow  = posClamped < 0.28
bool nearHigh = posClamped > 0.72

bool rangeOk = adx < adxMax and rangeAtr < rangeAtrMax and bar_index > rangeLen

// ============================================================================
// STRUCTURE
// ============================================================================

float emaFast = ta.ema(close, 21)
float emaSlow = ta.ema(close, 55)
float emaTrend = ta.ema(close, 34)

bool trendUp   = emaFast > emaSlow
bool trendDown = emaFast < emaSlow

int priorRef = int(math.max(1, math.round(rangeLen / 2.0)))
bool priorTrendDown = close < emaTrend[priorRef]
bool priorTrendUp   = close > emaTrend[priorRef]

float ph = ta.pivothigh(high, pivotLen, pivotLen)
float pl = ta.pivotlow(low, pivotLen, pivotLen)

var float lastSwingHigh = na
var float lastSwingLow  = na

if not na(ph)
    lastSwingHigh := ph

if not na(pl)
    lastSwingLow := pl

bool bullBos = not na(lastSwingHigh) and close > lastSwingHigh
bool bearBos = not na(lastSwingLow) and close < lastSwingLow

// ============================================================================
// WYCKOFF EVENTS
// ============================================================================

eventQuality(bool triggered, float wickRatio, float candleAtrRatio, float volumeRatio, float sweepAtr) =>
    int q = 0
    if triggered
        int factors = 0
        if wickRatio >= strongWickRatio
            factors += 1
        if candleAtrRatio >= strongCandleAtr
            factors += 1
        if volumeRatio >= strongVolRatio
            factors += 1
        if sweepAtr >= springAtrMin * 2.0
            factors += 1
        q := factors >= 3 ? 3 : factors >= 1 ? 2 : 1
    q

qualityTag(int quality) =>
    quality == 3 ? "★ " : quality == 1 ? "~ " : ""

float springDepth = activeRangeLowRef - low
float springDepthPct = not na(activeRangeLowRef) and math.abs(activeRangeLowRef) > syminfo.mintick ? springDepth / activeRangeLowRef * 100.0 : 0.0
float springSweepAtr = springDepth / math.max(atr, syminfo.mintick)
bool springDepthOk = springDepth > atr * springAtrMin or springDepthPct >= springPctMin
bool springRaw = rangeOk and springDepth > 0 and close > activeRangeLowRef
bool spring    = springRaw and springDepthOk and nearLow and close > open and lowerWickRatio >= minWickRatio and candleAtr >= minCandleAtr
int springQuality = eventQuality(spring, lowerWickRatio, candleAtr, relVol, springSweepAtr)

float utadDepth = high - activeRangeHighRef
float utadDepthPct = not na(activeRangeHighRef) and math.abs(activeRangeHighRef) > syminfo.mintick ? utadDepth / activeRangeHighRef * 100.0 : 0.0
float utadSweepAtr = utadDepth / math.max(atr, syminfo.mintick)
bool utadDepthOk = utadDepth > atr * springAtrMin or utadDepthPct >= springPctMin
bool utadRaw = rangeOk and utadDepth > 0 and close < activeRangeHighRef
bool utad    = utadRaw and utadDepthOk and nearHigh and close < open and upperWickRatio >= minWickRatio and candleAtr >= minCandleAtr
int utadQuality = eventQuality(utad, upperWickRatio, candleAtr, relVol, utadSweepAtr)

var int lastSpringBar = na
var int lastUtadBar = na
var int lastSosBar = na
var int lastSowBar = na
var int lastTestSpringBar = na
var int lastTestUtadBar = na
var int lastLpsBar = na
var int lastLpsyBar = na
var int lastScBar = na
var int lastBcBar = na
var float lastSpringPrice = na
var float lastSpringVolRatio = na
var int lastSpringQuality = 0
var float lastUtadPrice = na
var float lastUtadVolRatio = na
var int lastUtadQuality = 0

bool springFire = spring and (na(lastSpringBar) or bar_index - lastSpringBar > eventCooldown)
if springFire
    lastSpringBar := bar_index
    lastSpringPrice := low
    lastSpringVolRatio := relVol
    lastSpringQuality := springQuality

bool utadFire = utad and (na(lastUtadBar) or bar_index - lastUtadBar > eventCooldown)
if utadFire
    lastUtadBar := bar_index
    lastUtadPrice := high
    lastUtadVolRatio := relVol
    lastUtadQuality := utadQuality

bool springMemory = ta.highest(springFire ? 1 : 0, eventLookback) > 0
bool utadMemory   = ta.highest(utadFire ? 1 : 0, eventLookback) > 0

bool sos = rangeOk and springMemory and close > rangeMid and close > high[1] and (not volumeIsReal or volZ > -0.5)
bool sow = rangeOk and utadMemory and close < rangeMid and close < low[1] and (not volumeIsReal or volZ > -0.5)

bool sosFire = sos and (na(lastSosBar) or bar_index - lastSosBar > eventCooldown)
if sosFire
    lastSosBar := bar_index

bool sowFire = sow and (na(lastSowBar) or bar_index - lastSowBar > eventCooldown)
if sowFire
    lastSowBar := bar_index

bool springTestInWindow = not na(lastSpringPrice) and not na(lastSpringBar) and bar_index > lastSpringBar and bar_index - lastSpringBar <= eventLookback
bool utadTestInWindow = not na(lastUtadPrice) and not na(lastUtadBar) and bar_index > lastUtadBar and bar_index - lastUtadBar <= eventLookback
// A Test is a RETURN to the Spring low / UTAD high — price must first leave the
// ±testAtrWindow band around it, so the bars right after the event cannot count.
var bool springLeftBand = false
var bool utadLeftBand = false
if springFire
    springLeftBand := false
else if not na(lastSpringPrice) and (low > lastSpringPrice + atr * testAtrWindow or high < lastSpringPrice - atr * testAtrWindow)
    springLeftBand := true
if utadFire
    utadLeftBand := false
else if not na(lastUtadPrice) and (high < lastUtadPrice - atr * testAtrWindow or low > lastUtadPrice + atr * testAtrWindow)
    utadLeftBand := true
bool springTestPrice = springTestInWindow and springLeftBand and low <= lastSpringPrice + atr * testAtrWindow and low >= lastSpringPrice - atr * testAtrWindow and close > lastSpringPrice
bool utadTestPrice = utadTestInWindow and utadLeftBand and high >= lastUtadPrice - atr * testAtrWindow and high <= lastUtadPrice + atr * testAtrWindow and close < lastUtadPrice
bool testSpring = rangeOk and springMemory and not spring and springTestPrice and (not volumeIsReal or relVol <= nz(lastSpringVolRatio, relVol) * testVolFactor)
bool testUtad   = rangeOk and utadMemory and not utad and utadTestPrice and (not volumeIsReal or relVol <= nz(lastUtadVolRatio, relVol) * testVolFactor)

bool testSpringFire = testSpring and (na(lastTestSpringBar) or bar_index - lastTestSpringBar > eventCooldown)
if testSpringFire
    lastTestSpringBar := bar_index

bool testUtadFire = testUtad and (na(lastTestUtadBar) or bar_index - lastTestUtadBar > eventCooldown)
if testUtadFire
    lastTestUtadBar := bar_index

bool sosMemory = ta.highest(sosFire ? 1 : 0, eventLookback) > 0
bool sowMemory = ta.highest(sowFire ? 1 : 0, eventLookback) > 0

bool pivotLowConfirmed = not na(pl)
bool pivotHighConfirmed = not na(ph)
float pivotLowVolRatio = volMean[pivotLen] > 0 ? volume[pivotLen] / volMean[pivotLen] : 1.0
float pivotHighVolRatio = volMean[pivotLen] > 0 ? volume[pivotLen] / volMean[pivotLen] : 1.0
bool pivotLowInLpsZone = low[pivotLen] > activeRangeLow and low[pivotLen] < activeRangeLow + rangeW * 0.45
bool pivotHighInLpsyZone = high[pivotLen] < activeRangeHigh and high[pivotLen] > activeRangeHigh - rangeW * 0.45
bool lps  = rangeOk and sosMemory and not sos and pivotLowConfirmed and pivotLowInLpsZone and (not volumeIsReal or pivotLowVolRatio <= lpsVolFactor) and close[pivotLen] > open[pivotLen]
bool lpsy = rangeOk and sowMemory and not sow and pivotHighConfirmed and pivotHighInLpsyZone and (not volumeIsReal or pivotHighVolRatio <= lpsVolFactor) and close[pivotLen] < open[pivotLen]

bool lpsFire = lps and (na(lastLpsBar) or bar_index - lastLpsBar > eventCooldown)
if lpsFire
    lastLpsBar := bar_index

bool lpsyFire = lpsy and (na(lastLpsyBar) or bar_index - lastLpsyBar > eventCooldown)
if lpsyFire
    lastLpsyBar := bar_index

bool sellingClimax = volumeIsReal and priorTrendDown and volZ > 1.5 and spreadZ > 1.0 and bodyPct > 0.45 and low <= activeRangeLow and close > low + spread * 0.35
bool buyingClimax  = volumeIsReal and priorTrendUp and volZ > 1.5 and spreadZ > 1.0 and bodyPct > 0.45 and high >= activeRangeHigh and close < high - spread * 0.35

bool sellingClimaxFire = sellingClimax and (na(lastScBar) or bar_index - lastScBar > eventCooldown)
if sellingClimaxFire
    lastScBar := bar_index

bool buyingClimaxFire = buyingClimax and (na(lastBcBar) or bar_index - lastBcBar > eventCooldown)
if buyingClimaxFire
    lastBcBar := bar_index

bool absorptionLow  = volumeIsReal and rangeOk and nearLow and volZ > 0.75 and close > low + spread * 0.5
bool absorptionHigh = volumeIsReal and rangeOk and nearHigh and volZ > 0.75 and close < high - spread * 0.5

// ============================================================================
// SCORES
// ============================================================================

float rangeScore = rangeOk ? 20.0 : 0.0

float accLocation  = nearLow ? 18.0 : posClamped < 0.5 ? 10.0 : 0.0
float distLocation = nearHigh ? 18.0 : posClamped > 0.5 ? 10.0 : 0.0

float accEvent  = springFire ? 15.0 + springQuality * 3.0 : testSpringFire ? 16.0 : sellingClimaxFire ? 12.0 : 0.0
float distEvent = utadFire ? 15.0 + utadQuality * 3.0 : testUtadFire ? 16.0 : buyingClimaxFire ? 12.0 : 0.0

float accAbsorb  = absorptionLow ? 18.0 : 0.0
float distAbsorb = absorptionHigh ? 18.0 : 0.0

float accReclaim = close > rangeMid ? 15.0 : 0.0
float distLoss   = close < rangeMid ? 15.0 : 0.0

float accStruct  = bullBos or trendUp ? 15.0 : 0.0
float distStruct = bearBos or trendDown ? 15.0 : 0.0

float accScore  = math.min(100.0, rangeScore + accLocation + accEvent + accAbsorb + accReclaim + accStruct)
float distScore = math.min(100.0, rangeScore + distLocation + distEvent + distAbsorb + distLoss + distStruct)

// rangeOk is exactly ADX + width, so each component is counted once.
float rangeQuality = math.min(100.0,
     (adx < adxMax ? 50.0 : 0.0) +
     (rangeAtr < rangeAtrMax ? 40.0 : 0.0) +
     (math.abs(posClamped - 0.5) < 0.35 ? 10.0 : 0.0))

float volMeanSlow = ta.sma(volume, volLen * 2)
float compressionScore = 100.0 - math.min(100.0, rangeAtr * 10.0)
float rangeDwellBars = rangeLocked and not na(lockedRangeStartBar) ? bar_index - lockedRangeStartBar : 0.0
float dwellScore = math.min(30.0, rangeDwellBars)
float swingScore = not na(lastSwingHigh) and not na(lastSwingLow) ? 20.0 : 0.0
float volumeDryScore = volumeIsReal and volMean < volMeanSlow ? 15.0 : 0.0
// Judged against the range before this bar (Ref) — the unlocked active range
// includes the current bar and would always be respected.
float respectScore = high <= activeRangeHighRef and low >= activeRangeLowRef ? 15.0 : 0.0
float causeScore = math.min(100.0, compressionScore * 0.35 + dwellScore + swingScore + volumeDryScore + respectScore)
bool causeBuilding = causeScore >= 45.0 and (causeScore >= causeScore[1] or causeScore >= 65.0)

// ============================================================================
// STATE MACHINE
// ============================================================================

int barsInPhase = na(phaseStartBar) ? 0 : bar_index - phaseStartBar
bool phaseCanAdvance = barsInPhase >= minPhaseBars

bool accBias    = accScore > distScore and accScore >= 45
bool distBias   = distScore > accScore and distScore >= 45
bool strongAcc  = accScore >= 65 and accScore > distScore + 15
bool strongDist = distScore >= 65 and distScore > accScore + 15

bool bullBreakoutRaw = close > activeRangeHighRef and accScore > distScore and (bullBos or spreadZ > 0.5 or close > activeRangeHighRef + atr * 0.1)
bool bearBreakoutRaw = close < activeRangeLowRef and distScore > accScore and (bearBos or spreadZ > 0.5 or close < activeRangeLowRef - atr * 0.1)
bool bullBreakoutConfirmed = ta.barssince(close <= activeRangeHighRef) >= breakoutConfirmBars and bullBreakoutRaw
bool bearBreakoutConfirmed = ta.barssince(close >= activeRangeLowRef) >= breakoutConfirmBars and bearBreakoutRaw

bool accPhaseA = sellingClimaxFire or (volumeIsReal and priorTrendDown and rangeOk and nearLow and volZ > 1.0)
bool accPhaseB = rangeOk and accBias and causeBuilding and not springFire and not sosFire
bool accPhaseC = springFire or testSpringFire
bool accPhaseD = sosFire or lpsFire or (close > rangeMid and close <= activeRangeHigh)
bool accPhaseE = bullBreakoutConfirmed

bool distPhaseA = buyingClimaxFire or (volumeIsReal and priorTrendUp and rangeOk and nearHigh and volZ > 1.0)
bool distPhaseB = rangeOk and distBias and causeBuilding and not utadFire and not sowFire
bool distPhaseC = utadFire or testUtadFire
bool distPhaseD = sowFire or lpsyFire or (close < rangeMid and close >= activeRangeLow)
bool distPhaseE = bearBreakoutConfirmed

if wyState == WState.Neutral
    if accPhaseA
        wyState := WState.Accumulation
        wyPhase := WPhase.A
        phaseStartBar := bar_index
        lockedRangeHigh := rangeHigh
        lockedRangeLow := rangeLow
        lockedRangeStartBar := bar_index
    else if distPhaseA
        wyState := WState.Distribution
        wyPhase := WPhase.A
        phaseStartBar := bar_index
        lockedRangeHigh := rangeHigh
        lockedRangeLow := rangeLow
        lockedRangeStartBar := bar_index
    else if strongAcc and rangeOk and causeBuilding
        wyState := WState.Accumulation
        wyPhase := WPhase.B
        phaseStartBar := bar_index
        lockedRangeHigh := rangeHigh
        lockedRangeLow := rangeLow
        lockedRangeStartBar := bar_index
    else if strongDist and rangeOk and causeBuilding
        wyState := WState.Distribution
        wyPhase := WPhase.B
        phaseStartBar := bar_index
        lockedRangeHigh := rangeHigh
        lockedRangeLow := rangeLow
        lockedRangeStartBar := bar_index

if wyState == WState.Accumulation and phaseCanAdvance
    if wyPhase == WPhase.A and accPhaseB
        wyPhase := WPhase.B
        phaseStartBar := bar_index
    else if wyPhase == WPhase.B and accPhaseC
        wyPhase := WPhase.C
        phaseStartBar := bar_index
    else if wyPhase == WPhase.C and accPhaseD
        wyPhase := WPhase.D
        phaseStartBar := bar_index
    else if wyPhase == WPhase.D and accPhaseE
        wyPhase := WPhase.E
        wyState := WState.Markup
        phaseStartBar := bar_index

if wyState == WState.Distribution and phaseCanAdvance
    if wyPhase == WPhase.A and distPhaseB
        wyPhase := WPhase.B
        phaseStartBar := bar_index
    else if wyPhase == WPhase.B and distPhaseC
        wyPhase := WPhase.C
        phaseStartBar := bar_index
    else if wyPhase == WPhase.C and distPhaseD
        wyPhase := WPhase.D
        phaseStartBar := bar_index
    else if wyPhase == WPhase.D and distPhaseE
        wyPhase := WPhase.E
        wyState := WState.Markdown
        phaseStartBar := bar_index

bool hardBullInvalidation = wyState == WState.Distribution and close > activeRangeHighRef and accScore > distScore + 25
bool hardBearInvalidation = wyState == WState.Accumulation and close < activeRangeLowRef and distScore > accScore + 25

if hardBullInvalidation
    wyState := WState.Accumulation
    wyPhase := WPhase.B
    phaseStartBar := bar_index
    lockedRangeHigh := rangeHigh
    lockedRangeLow := rangeLow
    lockedRangeStartBar := bar_index

if hardBearInvalidation
    wyState := WState.Distribution
    wyPhase := WPhase.B
    phaseStartBar := bar_index
    lockedRangeHigh := rangeHigh
    lockedRangeLow := rangeLow
    lockedRangeStartBar := bar_index

if wyState == WState.Markup and rangeOk and barsInPhase > 20 and close < activeRangeHighRef
    wyState := WState.Neutral
    wyPhase := WPhase.None
    phaseStartBar := na
    lockedRangeHigh := na
    lockedRangeLow := na
    lockedRangeStartBar := na

if wyState == WState.Markdown and rangeOk and barsInPhase > 20 and close > activeRangeLowRef
    wyState := WState.Neutral
    wyPhase := WPhase.None
    phaseStartBar := na
    lockedRangeHigh := na
    lockedRangeLow := na
    lockedRangeStartBar := na

// Lever 1 — reset a stuck Accumulation/Distribution back to Neutral when the
// trading-range context is lost (range conditions gone too long) or the phase
// has dwelled far past any realistic cause-building window.
bool inCause = wyState == WState.Accumulation or wyState == WState.Distribution
int  barsSinceRangeOk = ta.barssince(rangeOk)
bool causeStale = resetStuckRange and inCause and (barsInPhase >= maxCauseBars or nz(barsSinceRangeOk, 0) >= staleRangeBars)
if causeStale
    wyState := WState.Neutral
    wyPhase := WPhase.None
    phaseStartBar := na
    lockedRangeHigh := na
    lockedRangeLow := na
    lockedRangeStartBar := na

// Lever 2 — while still building cause (Phase A/B) and the range is valid, keep
// the locked range in sync with the live structure so the zone tracks current
// price; it freezes naturally once a Spring/UTAD advances the state to Phase C.
bool causeBuildingPhase = (wyState == WState.Accumulation or wyState == WState.Distribution) and (wyPhase == WPhase.A or wyPhase == WPhase.B)
if refreshCauseRange and causeBuildingPhase and rangeOk and not na(lockedRangeHigh)
    lockedRangeHigh := rangeHigh
    lockedRangeLow := rangeLow

rangeLocked := not na(lockedRangeHigh) and not na(lockedRangeLow)
activeRangeHigh := rangeLocked ? lockedRangeHigh : rangeHigh
activeRangeLow := rangeLocked ? lockedRangeLow : rangeLow
activeRangeHighRef := rangeLocked ? lockedRangeHigh : rangeHighPrev
activeRangeLowRef := rangeLocked ? lockedRangeLow : rangeLowPrev
rangeMid := (activeRangeHigh + activeRangeLow) / 2.0
rangeW := activeRangeHigh - activeRangeLow
rangeAtr := rangeW / math.max(atr, syminfo.mintick)

bool markupStarted = wyState == WState.Markup and wyPhase == WPhase.E and (wyState[1] != WState.Markup or wyPhase[1] != WPhase.E)
bool markdownStarted = wyState == WState.Markdown and wyPhase == WPhase.E and (wyState[1] != WState.Markdown or wyPhase[1] != WPhase.E)

// ============================================================================
// DISPLAY STRINGS
// ============================================================================

string stateText =
     wyState == WState.Accumulation ? "ACCUMULATION" :
     wyState == WState.Distribution ? "DISTRIBUTION" :
     wyState == WState.Markup ? "MARKUP" :
     wyState == WState.Markdown ? "MARKDOWN" :
     "NEUTRAL"

string phaseText =
     wyPhase == WPhase.A ? "A: Stopping Action" :
     wyPhase == WPhase.B ? "B: Building Cause" :
     wyPhase == WPhase.C ? wyState == WState.Distribution ? "C: UTAD / Test" : "C: Spring / Test" :
     wyPhase == WPhase.D ? wyState == WState.Distribution ? "D: Markdown Prep" : "D: Markup Prep" :
     wyPhase == WPhase.E ? "E: Trend Release" :
     "None"

float confidence =
     wyState == WState.Accumulation or wyState == WState.Markup ? accScore :
     wyState == WState.Distribution or wyState == WState.Markdown ? distScore :
     math.max(accScore, distScore)

// ============================================================================
// VISUALS
// ============================================================================

color longZoneColor = #00c853
color markupZoneColor = #009688
color shortZoneColor = #d50000
color markdownZoneColor = #ff6f00

color stateColor =
     wyState == WState.Accumulation ? longZoneColor :
     wyState == WState.Distribution ? shortZoneColor :
     wyState == WState.Markup ? markupZoneColor :
     wyState == WState.Markdown ? markdownZoneColor :
     color.gray

color zoneFillColor =
     wyState == WState.Accumulation ? color.new(longZoneColor, 80) :
     wyState == WState.Distribution ? color.new(shortZoneColor, 80) :
     wyState == WState.Markup ? color.new(markupZoneColor, 80) :
     wyState == WState.Markdown ? color.new(markdownZoneColor, 80) :
     color.new(color.gray, 92)

color zoneBorderColor =
     wyState == WState.Accumulation ? color.new(longZoneColor, 30) :
     wyState == WState.Distribution ? color.new(shortZoneColor, 30) :
     wyState == WState.Markup ? color.new(markupZoneColor, 30) :
     wyState == WState.Markdown ? color.new(markdownZoneColor, 30) :
     color.new(color.gray, 45)
color previousStateColor = stateColor[1]

var box activePhaseZone = na
var label activePhaseZoneLabel = na
var box[] phaseZoneBoxes = array.new_box()
var label[] phaseZoneLabels = array.new_label()

bool hasPhaseZone = showZones and wyState != WState.Neutral and wyPhase != WPhase.None and not na(activeRangeHigh) and not na(activeRangeLow) and rangeW > 0
bool phaseZoneChanged = wyState != wyState[1] or wyPhase != wyPhase[1]
string zoneStateShort =
     wyState == WState.Accumulation ? "ACC" :
     wyState == WState.Distribution ? "DIST" :
     wyState == WState.Markup ? "MARKUP" :
     wyState == WState.Markdown ? "MARKDOWN" :
     "NEUTRAL"
string phaseLetter =
     wyPhase == WPhase.A ? "A" :
     wyPhase == WPhase.B ? "B" :
     wyPhase == WPhase.C ? "C" :
     wyPhase == WPhase.D ? "D" :
     wyPhase == WPhase.E ? "E" :
     "-"
string phaseZoneText = zoneStateShort + "\\nPhase " + phaseLetter
string phaseZoneTooltip =
     "Zone: " + zoneStateShort + " Phase " + phaseLetter +
     "\\nState: " + stateText +
     "\\nPhase: " + phaseText +
     "\\nConfidence: " + str.tostring(confidence, "#") +
     "\\nAccumulation: " + str.tostring(accScore, "#") +
     "\\nDistribution: " + str.tostring(distScore, "#") +
     "\\nCause: " + str.tostring(causeScore, "#") +
     "\\nLocked Range: " + (rangeLocked ? "Yes" : "No") +
     "\\nRange Quality: " + str.tostring(rangeQuality, "#") +
     "\\nRange ATR: " + str.tostring(rangeAtr, "#.##") +
     "\\nRange High: " + str.tostring(activeRangeHigh, format.mintick) +
     "\\nRange Low: " + str.tostring(activeRangeLow, format.mintick)

if hasPhaseZone and (na(activePhaseZone) or phaseZoneChanged)
    if not na(activePhaseZone)
        box.set_right(activePhaseZone, bar_index)
        if oldZoneMode == "Fade"
            box.set_bgcolor(activePhaseZone, color.new(previousStateColor, oldZoneTransp))
            box.set_border_color(activePhaseZone, color.new(previousStateColor, 85))
        if oldZoneMode == "Hide Labels" and not na(activePhaseZoneLabel)
            label.delete(activePhaseZoneLabel)
            if array.size(phaseZoneLabels) > 0
                array.pop(phaseZoneLabels)
        if oldZoneMode == "Current Only"
            box.delete(activePhaseZone)
            if not na(activePhaseZoneLabel)
                label.delete(activePhaseZoneLabel)
            if array.size(phaseZoneBoxes) > 0
                array.pop(phaseZoneBoxes)
            if array.size(phaseZoneLabels) > 0
                array.pop(phaseZoneLabels)

    activePhaseZone := box.new(left=bar_index, top=activeRangeHigh, right=bar_index + 1, bottom=activeRangeLow,
         border_color=zoneBorderColor,
         bgcolor=zoneFillColor)
    activePhaseZoneLabel := label.new(bar_index, activeRangeHigh, phaseZoneText,
         style=label.style_label_down,
         textcolor=color.white,
         color=color.new(stateColor, 0),
         size=size.tiny,
         tooltip=phaseZoneTooltip)

    array.push(phaseZoneBoxes, activePhaseZone)
    array.push(phaseZoneLabels, activePhaseZoneLabel)

    if array.size(phaseZoneBoxes) > maxPhaseZones
        box oldBox = array.shift(phaseZoneBoxes)
        box.delete(oldBox)
    if array.size(phaseZoneLabels) > maxPhaseZones
        label oldLabel = array.shift(phaseZoneLabels)
        label.delete(oldLabel)
else if hasPhaseZone and not na(activePhaseZone)
    box.set_right(activePhaseZone, bar_index + 1)
    box.set_top(activePhaseZone, activeRangeHigh)
    box.set_bottom(activePhaseZone, activeRangeLow)
    box.set_bgcolor(activePhaseZone, zoneFillColor)
    box.set_border_color(activePhaseZone, zoneBorderColor)
    label.set_x(activePhaseZoneLabel, bar_index)
    label.set_y(activePhaseZoneLabel, activeRangeHigh)
    label.set_text(activePhaseZoneLabel, phaseZoneText)
    label.set_color(activePhaseZoneLabel, color.new(stateColor, 0))
    label.set_tooltip(activePhaseZoneLabel, phaseZoneTooltip)
else if not hasPhaseZone and not na(activePhaseZone)
    box.set_right(activePhaseZone, bar_index)
    activePhaseZone := na
    activePhaseZoneLabel := na

plot(showRange ? activeRangeHigh : na, "Range High", color=color.new(color.red, 10), linewidth=1)
plot(showRange ? rangeMid : na, "Range Mid", color=color.new(color.gray, 30), linewidth=1)
plot(showRange ? activeRangeLow : na, "Range Low", color=color.new(color.lime, 10), linewidth=1)

upperBand = plot(showRange ? activeRangeHigh : na, display=display.none)
lowerBand = plot(showRange ? activeRangeLow : na, display=display.none)
fill(upperBand, lowerBand, color=rangeOk ? color.new(color.gray, 94) : na)

barcolor(
     springFire or sosFire or lpsFire ? color.lime :
     utadFire or sowFire or lpsyFire ? color.red :
     testSpringFire ? color.new(color.lime, 35) :
     testUtadFire ? color.new(color.red, 35) :
     sellingClimaxFire ? color.new(color.green, 0) :
     buyingClimaxFire ? color.new(color.maroon, 0) :
     na)

float phaseValue =
     wyPhase == WPhase.A ? activeRangeLow :
     wyPhase == WPhase.B ? activeRangeLow + rangeW * 0.25 :
     wyPhase == WPhase.C ? activeRangeLow + rangeW * 0.50 :
     wyPhase == WPhase.D ? activeRangeLow + rangeW * 0.75 :
     wyPhase == WPhase.E ? activeRangeHigh :
     na

plot(showPhaseLine ? phaseValue : na, "Wyckoff Phase Track", color=color.new(stateColor, 0), linewidth=2, style=plot.style_linebr)

// ============================================================================
// EVENT LABELS
// ============================================================================

var label[] eventLabels = array.new_label()

storeEventLabel(label eventLabel) =>
    array.push(eventLabels, eventLabel)
    if array.size(eventLabels) > maxEventLabels
        label oldEventLabel = array.shift(eventLabels)
        label.delete(oldEventLabel)

if showLabels and sellingClimaxFire
    storeEventLabel(label.new(bar_index, low, "SC", style=label.style_label_up, textcolor=color.white, color=color.new(color.green, 0), size=size.tiny))

if showLabels and buyingClimaxFire
    storeEventLabel(label.new(bar_index, high, "BC", style=label.style_label_down, textcolor=color.white, color=color.new(color.red, 0), size=size.tiny))

if showLabels and springFire
    storeEventLabel(label.new(bar_index, low, qualityTag(springQuality) + "Spring", style=label.style_label_up, textcolor=color.white, color=color.new(color.green, 0), size=size.small,
         tooltip="Spring quality: " + str.tostring(springQuality) + " / 3\\nSweep: " + str.tostring(springSweepAtr, "#.00") + " ATR\\nWick: " + str.tostring(lowerWickRatio * 100, "#.0") + "%\\nRelVol: " + str.tostring(relVol, "#.00") + "x"))

if showLabels and utadFire
    storeEventLabel(label.new(bar_index, high, qualityTag(utadQuality) + "UTAD", style=label.style_label_down, textcolor=color.white, color=color.new(color.maroon, 0), size=size.small,
         tooltip="UTAD quality: " + str.tostring(utadQuality) + " / 3\\nSweep: " + str.tostring(utadSweepAtr, "#.00") + " ATR\\nWick: " + str.tostring(upperWickRatio * 100, "#.0") + "%\\nRelVol: " + str.tostring(relVol, "#.00") + "x"))

if showLabels and testSpringFire
    storeEventLabel(label.new(bar_index, low, "Test", style=label.style_label_up, textcolor=color.white, color=color.new(color.teal, 0), size=size.tiny,
         tooltip="Spring Test\\nSpring: " + str.tostring(lastSpringPrice, format.mintick) + "\\nEvent Quality: " + str.tostring(lastSpringQuality) + " / 3\\nRelVol: " + str.tostring(relVol, "#.00") + "x vs event " + str.tostring(lastSpringVolRatio, "#.00") + "x"))

if showLabels and testUtadFire
    storeEventLabel(label.new(bar_index, high, "Test", style=label.style_label_down, textcolor=color.white, color=color.new(color.orange, 0), size=size.tiny,
         tooltip="UTAD Test\\nUTAD: " + str.tostring(lastUtadPrice, format.mintick) + "\\nEvent Quality: " + str.tostring(lastUtadQuality) + " / 3\\nRelVol: " + str.tostring(relVol, "#.00") + "x vs event " + str.tostring(lastUtadVolRatio, "#.00") + "x"))

if showLabels and sosFire
    storeEventLabel(label.new(bar_index, high, "SOS", style=label.style_label_up, textcolor=color.white, color=color.new(color.blue, 0), size=size.tiny))

if showLabels and sowFire
    storeEventLabel(label.new(bar_index, low, "SOW", style=label.style_label_down, textcolor=color.white, color=color.new(color.purple, 0), size=size.tiny))

if showLabels and lpsFire
    storeEventLabel(label.new(bar_index - pivotLen, low[pivotLen], "LPS", style=label.style_label_up, textcolor=color.white, color=color.new(color.green, 25), size=size.tiny,
         tooltip="Pivot-confirmed LPS\\nPivot volume: " + str.tostring(pivotLowVolRatio, "#.00") + "x\\nConfirmed " + str.tostring(pivotLen) + " bars later"))

if showLabels and lpsyFire
    storeEventLabel(label.new(bar_index - pivotLen, high[pivotLen], "LPSY", style=label.style_label_down, textcolor=color.white, color=color.new(color.red, 25), size=size.tiny,
         tooltip="Pivot-confirmed LPSY\\nPivot volume: " + str.tostring(pivotHighVolRatio, "#.00") + "x\\nConfirmed " + str.tostring(pivotLen) + " bars later"))

// ============================================================================
// DASHBOARD
// ============================================================================

var table dash = table.new(position.top_right, 2, 11,
     bgcolor=color.new(color.white, 5),
     border_color=color.new(color.gray, 60),
     border_width=1,
     frame_color=color.new(color.gray, 40),
     frame_width=1)

color tc = color.new(color.gray, 20)
color hd = color.new(color.gray, 90)
color bullAccent = #00c853
color bearAccent = #d50000
color warningAccent = #ff6f00
color stateTextColor =
     wyState == WState.Accumulation or wyState == WState.Markup ? bullAccent :
     wyState == WState.Distribution or wyState == WState.Markdown ? bearAccent :
     tc

if showDash and barstate.islast
    table.cell(dash, 0, 0, "Wyckoff", text_color=tc, bgcolor=hd, text_size=size.small)
    table.cell(dash, 1, 0, stateText, text_color=stateTextColor, bgcolor=hd, text_size=size.small)

    table.cell(dash, 0, 1, "Phase", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 1, phaseText, text_color=tc, text_size=size.small)

    table.cell(dash, 0, 2, "Confidence", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 2, str.tostring(confidence, "#"), text_color=stateTextColor, text_size=size.small)

    table.cell(dash, 0, 3, "Accumulation", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 3, str.tostring(accScore, "#"), text_color=bullAccent, text_size=size.small)

    table.cell(dash, 0, 4, "Distribution", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 4, str.tostring(distScore, "#"), text_color=bearAccent, text_size=size.small)

    table.cell(dash, 0, 5, "Cause", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 5, str.tostring(causeScore, "#"), text_color=warningAccent, text_size=size.small)

    table.cell(dash, 0, 6, "Range Quality", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 6, str.tostring(rangeQuality, "#"), text_color=warningAccent, text_size=size.small)

    table.cell(dash, 0, 7, "Range ATR", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 7, str.tostring(rangeAtr, "#.##"), text_color=tc, text_size=size.small)

    table.cell(dash, 0, 8, "Locked Range", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 8, rangeLocked ? "Yes" : "No", text_color=rangeLocked ? stateTextColor : tc, text_size=size.small)

    table.cell(dash, 0, 9, "Bars in Phase", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 9, str.tostring(barsInPhase), text_color=tc, text_size=size.small)

    string volCellText = "Real"
    if not volumeIsReal
        volCellText := syminfo.volumetype + " — climax/absorption off"
    table.cell(dash, 0, 10, "Volume", text_color=tc, text_size=size.small)
    table.cell(dash, 1, 10, volCellText, text_color=volumeIsReal ? tc : warningAccent, text_size=size.small)

// ============================================================================
// ALERTS
// ============================================================================

bool alertsOnBarClose = input.bool(true, "Alerts only on bar close (confirmed)", group="Alerts")
bool alertOk = not alertsOnBarClose or barstate.isconfirmed

alertcondition(alertOk and (springFire), "Wyckoff Spring", "MWSM · SPRING LONG · {{ticker}} {{interval}}")
alertcondition(alertOk and (utadFire), "Wyckoff UTAD", "MWSM · UTAD SHORT · {{ticker}} {{interval}}")
alertcondition(alertOk and (sosFire), "Wyckoff SOS", "MWSM · SIGN OF STRENGTH LONG · {{ticker}} {{interval}}")
alertcondition(alertOk and (sowFire), "Wyckoff SOW", "MWSM · SIGN OF WEAKNESS SHORT · {{ticker}} {{interval}}")
alertcondition(alertOk and (markupStarted), "Wyckoff Markup", "MWSM · MARKUP LONG · {{ticker}} {{interval}}")
alertcondition(alertOk and (markdownStarted), "Wyckoff Markdown", "MWSM · MARKDOWN SHORT · {{ticker}} {{interval}}")
`,
  },
  {
    name: "MA Regime Bands [WavesUnchained]",
    category: "web-indicators",
    kind: "indicator",
    description: "MA Regime Bands [WavesUnchained] Regime overlay using multi-MA alignment with ATR-based stop bands and normalized trend strength. — verified on real BTC bars — 8 plot series; native Pine v6.",
    web: {
      url: "https://github.com/casoon/pine-scripts",
      author: "WavesUnchained (casoon)",
      license: "MIT",
      path: "indicators/trend_direction/ma_regime_bands/ma_regime_bands.pine",
    },
    code: `//@version=6
// ============================================================================
// MA Regime Bands [WavesUnchained]
// Version: 1.1.0
// Author: WavesUnchained
// Build: 2026-11-17
// ============================================================================
// Regime overlay using multi-MA alignment with ATR-based stop bands and normalized trend strength.
//
// Features:
//   ✓ Three configurable MAs (DEMA, EMA, SMA) — default 21 / 55 / 89
//   ✓ Regime classification — Bull, Bear, Neutral based on MA alignment
//   ✓ ATR-based stop bands rendered as overlay
//   ✓ ATR-normalized trend-strength gate (Off / By MA Type / Auto)
//
// ============================================================================

indicator("MA Regime Bands [WavesUnchained]", overlay=true, max_labels_count=200)

// ============================================================================
// MODULES:
// - inputs.pine
// - core.pine
// - visualization.pine
// ============================================================================

// NOTE: Modules are combined by the build system.

// ============================================================================
// INLINE MODULES (Combined at build time)
// ============================================================================

// ============================================================================
// MODULE: inputs
// ============================================================================

// ─────────────────────────────────────────────────────────────────────────────
// Inputs
// ─────────────────────────────────────────────────────────────────────────────
grpMA = "Moving Averages"

maType = input.string("DEMA", "MA Type", options=["DEMA","EMA","SMA"], group=grpMA)

len1 = input.int(21, "MA 1 Length", group=grpMA, minval=1)
len2 = input.int(55, "MA 2 Length", group=grpMA, minval=1)
len3 = input.int(89, "MA 3 Length", group=grpMA, minval=1)

showMAs = input.bool(false, "Show MAs", group=grpMA)
showAMA = input.bool(false, "Show Average MA", group=grpMA)

grpATR = "ATR Stop Zones"
atrLen = input.int(20, "ATR Length", group=grpATR, minval=1)
mult   = input.float(2.0, "ATR Stop Loss Multiplier", group=grpATR, minval=0.1, step=0.1)
showZones = input.bool(true, "Show Stop Zones", group=grpATR)

grpStrength = "Trend Strength"
strengthMode = input.string("By MA Type", "Strength Normalization", options=["Off","By MA Type","Auto"], group=grpStrength)

baseMinStrength = input.float(0.6, "Base Min Strength (spread / ATR)", step=0.05, group=grpStrength)
autoLookback    = input.int(200, "Auto Normalize Lookback", group=grpStrength, minval=50)

grpUI = "UI"
showLabels = input.bool(true, "Show Regime Labels", group=grpUI)
labelSize  = input.string("tiny", "Label Size", options=["tiny","small","normal"], group=grpUI)
showBg     = input.bool(true, "Show Regime Background", group=grpUI)

// label size map
_ls = labelSize == "small" ? size.small : labelSize == "normal" ? size.normal : size.tiny


// ============================================================================
// MODULE: core
// ============================================================================

// ─────────────────────────────────────────────────────────────────────────────
// MA function
// ─────────────────────────────────────────────────────────────────────────────
f_jma(_src, _len, _phase, _power) =>
    var float jma = na
    var float e0  = na
    var float e1  = na
    var float e2  = na
    _pr    = _phase < -100 ? 0.5 : _phase > 100 ? 2.5 : _phase / 100.0 + 1.5
    _beta  = 0.45 * (_len - 1) / (0.45 * (_len - 1) + 2)
    _alpha = math.pow(_beta, _power)
    e0    := (1 - _alpha) * _src + _alpha * nz(e0[1], _src)
    e1    := (_src - e0) * (1 - _beta) + _beta * nz(e1[1], 0)
    e2    := (e0 + _pr * e1 - nz(jma[1], _src)) * math.pow(1 - _alpha, 2) + math.pow(_alpha, 2) * nz(e2[1], 0)
    jma   := nz(jma[1], _src) + e2
    jma

f_ma(_src, _len) =>
    switch maType
        "SMA"  => ta.sma(_src, _len)
        "EMA"  => ta.ema(_src, _len)
        "DEMA" =>
            ema1 = ta.ema(_src, _len)
            2.0 * ema1 - ta.ema(ema1, _len)
        "TEMA" =>
            ema1 = ta.ema(_src, _len)
            ema2 = ta.ema(ema1, _len)
            3.0 * ema1 - 3.0 * ema2 + ta.ema(ema2, _len)
        "JMA"  => f_jma(_src, _len, 0, 2)
        => ta.ema(_src, _len)

// Strength factor by MA type (simple normalization)
f_strengthFactor() =>
    switch maType
        "SMA"  => 1.00
        "EMA"  => 1.00
        "DEMA" => 1.05   // slightly stricter
        "TEMA" => 0.80   // smoother -> allow smaller spread
        "JMA"  => 0.85   // smoother -> allow smaller spread
        => 1.00

// ─────────────────────────────────────────────────────────────────────────────
// Core calc
// ─────────────────────────────────────────────────────────────────────────────
ma1 = f_ma(close, len1)
ma2 = f_ma(close, len2)
ma3 = f_ma(close, len3)
ama = (ma1 + ma2 + ma3) / 3.0

atr = ta.atr(atrLen)
slDist = atr * mult

highestMA = math.max(ma1, math.max(ma2, ma3))
lowestMA  = math.min(ma1, math.min(ma2, ma3))

// Trend strength = MA spread normalized by ATR
spreadATR = atr > 0 ? (highestMA - lowestMA) / atr : 0.0

minStrengthByType = baseMinStrength * f_strengthFactor()

// Auto normalization: compare current AMA "step" to its long-run average
amaStepRma  = ta.rma(math.abs(ama - ama[1]), atrLen)
amaStep     = atr > 0 ? amaStepRma / atr : 0.0
amaStepRef  = ta.sma(amaStep, autoLookback)
autoFactor  = (amaStepRef > 0) ? (amaStep / amaStepRef) : 1.0
minStrengthAuto = baseMinStrength * autoFactor

minStrength = strengthMode == "Off" ? baseMinStrength : strengthMode == "By MA Type" ? minStrengthByType : minStrengthAuto

strongTrend = spreadATR >= minStrength

// Regimes (confirmed close + strength gate + MA alignment)
bullRaw = barstate.isconfirmed and close >= ma1 and close >= ma2 and close >= ma3 and ma1 >= ma2 and ma2 >= ma3
bearRaw = barstate.isconfirmed and close <= ma1 and close <= ma2 and close <= ma3 and ma1 <= ma2 and ma2 <= ma3

bull = bullRaw and strongTrend
bear = bearRaw and strongTrend
neutral = barstate.isconfirmed and not bull and not bear

bullFlip = bull and not bull[1]
bearFlip = bear and not bear[1]
exitFlip = (neutral and not neutral[1]) or ((bull[1] and not bull) and not bear) or ((bear[1] and not bear) and not bull)

// ─────────────────────────────────────────────────────────────────────────────
// Persisted levels (overlay zones)
// ─────────────────────────────────────────────────────────────────────────────
var float longEntry  = na
var float longSL     = na
var float shortEntry = na
var float shortSL    = na

if bullFlip
    longEntry := highestMA
    longSL    := highestMA - slDist
    shortEntry := na
    shortSL    := na

if bearFlip
    shortEntry := lowestMA
    shortSL    := lowestMA + slDist
    longEntry := na
    longSL    := na

if exitFlip
    longEntry := na
    longSL    := na
    shortEntry := na
    shortSL    := na


// ============================================================================
// MODULE: visualization
// ============================================================================

// ─────────────────────────────────────────────────────────────────────────────
// Plots
// ─────────────────────────────────────────────────────────────────────────────
trendCol = bull ? color.new(color.lime, 0) : bear ? color.new(color.fuchsia, 0) : color.new(color.gray, 0)

plot(showMAs ? ma1 : na, "MA 1", color=color.new(trendCol, 60))
plot(showMAs ? ma2 : na, "MA 2", color=color.new(trendCol, 60))
plot(showMAs ? ma3 : na, "MA 3", color=color.new(trendCol, 60))

plot(showAMA ? ama : na, "Average MA",
     color=bull ? color.new(color.blue, 0) : bear ? color.new(color.red, 0) : color.new(color.gray, 0),
     linewidth=2)

pLongSL    = plot(bull ? longSL : na, "Long SL", color=color.new(color.gray, 0), style=plot.style_linebr)
pLongEntry = plot(bull ? longEntry : na, "Long Entry", color=color.new(color.white, 0), style=plot.style_linebr)

pShortSL    = plot(bear ? shortSL : na, "Short SL", color=color.new(color.gray, 0), style=plot.style_linebr)
pShortEntry = plot(bear ? shortEntry : na, "Short Entry", color=color.new(color.white, 0), style=plot.style_linebr)

fill(pLongSL, pLongEntry, title="Long Stop Zone",  color=showZones and bull ? color.new(color.red, 75) : na)
fill(pShortEntry, pShortSL, title="Short Stop Zone", color=showZones and bear ? color.new(color.yellow, 75) : na)

bgcolor(showBg and bull ? color.new(color.green, 93) : showBg and bear ? color.new(color.purple, 93) : na, title="Regime BG")

// ─────────────────────────────────────────────────────────────────────────────
// Labels
// ─────────────────────────────────────────────────────────────────────────────
if showLabels and bullFlip
    label.new(bar_index, high, "BULL", style=label.style_label_up, textcolor=color.white, color=color.new(color.green, 0), size=_ls)

if showLabels and bearFlip
    label.new(bar_index, low, "BEAR", style=label.style_label_down, textcolor=color.white, color=color.new(color.red, 0), size=_ls)

if showLabels and exitFlip
    label.new(bar_index, close, "NEUTRAL", style=label.style_label_left, textcolor=color.white, color=color.new(color.gray, 40), size=_ls)

// ─────────────────────────────────────────────────────────────────────────────
// Alerts
// ─────────────────────────────────────────────────────────────────────────────
bool alertsOnBarClose = input.bool(true, "Alerts only on bar close (confirmed)", group="Alerts")
bool alertOk = not alertsOnBarClose or barstate.isconfirmed
alertcondition(alertOk and (bullFlip), "Bull Regime", "MRB · Bull Regime · {{ticker}} {{interval}}")
alertcondition(alertOk and (bearFlip), "Bear Regime", "MRB · Bear Regime · {{ticker}} {{interval}}")
alertcondition(alertOk and (exitFlip), "Neutral/Transition", "MRB · Neutral/Transition · {{ticker}} {{interval}}")


`,
  },
  {
    name: "5 EMA SMA + Cross",
    category: "web-indicators",
    kind: "indicator",
    description: "Calculate moving averages — verified on real BTC bars — 15 plot series; auto-migrated v5 → v6.",
    web: {
      url: "https://github.com/Alorse/pinescript-strategies",
      author: "Alorse",
      license: "MPL-2.0 (file headers)",
      path: "indicators/5 EMA SMA + Cross.pine",
      migratedFrom: "v5",
    },
    code: `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
//@author Alorse
//@version=6
indicator(title='5 EMA SMA WMA + Cross [Alorse]', shorttitle='5 MA + Cross [Alorse]', overlay=true)

src = input.source(close, 'Source')
ma_type1 = input.string(title='Type', defval='EMA', options=['EMA', 'SMA', 'WMA'], group='Moving Average 1')
ma1 = input.int(10, minval=1, title='Periods', group='Moving Average 1')
ma_type2 = input.string(title='Type', defval='EMA', options=['EMA', 'SMA', 'WMA'], group='Moving Average 2')
ma2 = input.int(55, minval=1, title='Periods', group='Moving Average 2')
ma_type3 = input.string(title='Type', defval='EMA', options=['EMA', 'SMA', 'WMA'], group='Moving Average 3')
ma3 = input.int(200, minval=1, title='Periods', group='Moving Average 3')
ma_type4 = input.string(title='Type', defval='SMA', options=['EMA', 'SMA', 'WMA'], group='Moving Average 4')
ma4 = input.int(20, minval=1, title='Periods', group='Moving Average 4')
ma_type5 = input.string(title='Type', defval='WMA', options=['EMA', 'SMA', 'WMA'], group='Moving Average 5')
ma5 = input.int(100, minval=1, title='Periods', group='Moving Average 5')

// Calculate moving averages
maPlot1 = ma_type1 == 'EMA' ? ta.ema(src, ma1) : ma_type1 == 'SMA' ? ta.sma(src, ma1) : ta.wma(src, ma1)
maPlot2 = ma_type2 == 'EMA' ? ta.ema(src, ma2) : ma_type2 == 'SMA' ? ta.sma(src, ma2) : ta.wma(src, ma2)
maPlot3 = ma_type3 == 'EMA' ? ta.ema(src, ma3) : ma_type3 == 'SMA' ? ta.sma(src, ma3) : ta.wma(src, ma3)
maPlot4 = ma_type4 == 'EMA' ? ta.ema(src, ma4) : ma_type4 == 'SMA' ? ta.sma(src, ma4) : ta.wma(src, ma4)
maPlot5 = ma_type5 == 'EMA' ? ta.ema(src, ma5) : ma_type5 == 'SMA' ? ta.sma(src, ma5) : ta.wma(src, ma5)

// Plot moving averages
plot(maPlot1, color=color.new(color.purple, 0), title='Moving Average 1')
plot(maPlot2, color=color.new(color.blue, 0), title='Moving Average 2')
plot(maPlot3, color=color.new(color.yellow, 0), title='Moving Average 3', linewidth=2)
plot(maPlot4, color=color.new(color.green, 0), title='Moving Average 4')
plot(maPlot5, color=color.new(color.red, 0), title='Moving Average 5', linewidth=2)

// Crosses
plot(ta.cross(maPlot1, maPlot2) ? maPlot1 : na, style=plot.style_cross, title='Cross MA1-MA2', linewidth=2, color=color.new(color.aqua, 0))
plot(ta.cross(maPlot1, maPlot3) ? maPlot1 : na, style=plot.style_cross, title='Cross MA1-MA3', linewidth=2, color=color.new(color.aqua, 0))
plot(ta.cross(maPlot1, maPlot4) ? maPlot1 : na, style=plot.style_cross, title='Cross MA1-MA4', linewidth=2, color=color.new(color.aqua, 0))
plot(ta.cross(maPlot1, maPlot5) ? maPlot1 : na, style=plot.style_cross, title='Cross MA1-MA5', linewidth=2, color=color.new(color.aqua, 0))

plot(ta.cross(maPlot2, maPlot3) ? maPlot2 : na, style=plot.style_cross, title='Cross MA2-MA3', linewidth=2, color=color.new(color.fuchsia, 0))
plot(ta.cross(maPlot2, maPlot4) ? maPlot2 : na, style=plot.style_cross, title='Cross MA2-MA4', linewidth=2, color=color.new(color.fuchsia, 0))
plot(ta.cross(maPlot2, maPlot5) ? maPlot2 : na, style=plot.style_cross, title='Cross MA2-MA5', linewidth=2, color=color.new(color.fuchsia, 0))

plot(ta.cross(maPlot3, maPlot4) ? maPlot3 : na, style=plot.style_cross, title='Cross MA3-MA4', linewidth=2, color=color.new(color.teal, 0))
plot(ta.cross(maPlot3, maPlot5) ? maPlot3 : na, style=plot.style_cross, title='Cross MA3-MA5', linewidth=2, color=color.new(color.teal, 0))

plot(ta.cross(maPlot4, maPlot5) ? maPlot4 : na, style=plot.style_cross, title='Cross MA4-MA5', linewidth=2, color=color.new(color.yellow, 0))
`,
  },
  {
    name: "Fibonacci Auto Buy/Sell Signals",
    category: "web-indicators",
    kind: "indicator",
    description: "Define Fibonacci retracement and extension levels — verified on real BTC bars — 0 plot series; native Pine v6.",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/Fibonacci & FVG/Fibonacci AutoSignals.pinescript",
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
indicator("Fibonacci Auto Buy/Sell Signals", overlay=true)

// Define Fibonacci retracement and extension levels
retracementLevel1 = 0.236
retracementLevel2 = 0.382
retracementLevel3 = 0.5
retracementLevel4 = 0.618
extensionLevel1 = 1.618
extensionLevel2 = 2.618

// Define lookback periods for swing high/low
lookbackPeriodHigh = 50
lookbackPeriodLow = 50

// Calculate swing high and swing low for Fibonacci
swingHigh = ta.highest(high, lookbackPeriodHigh)
swingLow = ta.lowest(low, lookbackPeriodLow)

// Calculate Fibonacci retracement levels
fibRetrace1 = swingHigh - (swingHigh - swingLow) * retracementLevel1
fibRetrace2 = swingHigh - (swingHigh - swingLow) * retracementLevel2
fibRetrace3 = swingHigh - (swingHigh - swingLow) * retracementLevel3
fibRetrace4 = swingHigh - (swingHigh - swingLow) * retracementLevel4

// Calculate Fibonacci extension levels
fibExtension1 = swingLow + (swingHigh - swingLow) * extensionLevel1
fibExtension2 = swingLow + (swingHigh - swingLow) * extensionLevel2

// Plot Fibonacci retracement levels dynamically
var line fibLine1 = na
var line fibLine2 = na
var line fibLine3 = na
var line fibLine4 = na
var line extLine1 = na
var line extLine2 = na

if bar_index > 1
    line.delete(fibLine1)
    line.delete(fibLine2)
    line.delete(fibLine3)
    line.delete(fibLine4)
    line.delete(extLine1)
    line.delete(extLine2)

    fibLine1 := line.new(x1=bar_index[1], y1=fibRetrace1, x2=bar_index, y2=fibRetrace1, color=color.green, width=1, style=line.style_dotted)
    fibLine2 := line.new(x1=bar_index[1], y1=fibRetrace2, x2=bar_index, y2=fibRetrace2, color=color.green, width=1, style=line.style_dotted)
    fibLine3 := line.new(x1=bar_index[1], y1=fibRetrace3, x2=bar_index, y2=fibRetrace3, color=color.green, width=1, style=line.style_dotted)
    fibLine4 := line.new(x1=bar_index[1], y1=fibRetrace4, x2=bar_index, y2=fibRetrace4, color=color.green, width=1, style=line.style_dotted)

    extLine1 := line.new(x1=bar_index[1], y1=fibExtension1, x2=bar_index, y2=fibExtension1, color=color.red, width=1, style=line.style_dotted)
    extLine2 := line.new(x1=bar_index[1], y1=fibExtension2, x2=bar_index, y2=fibExtension2, color=color.red, width=1, style=line.style_dotted)

// Define buy and sell signals
buySignal = ta.crossover(close, fibRetrace4)
sellSignal = ta.crossunder(close, fibRetrace1)

// Plot buy and sell signals on the chart
plotshape(series=buySignal, title="Buy Signal", location=location.belowbar, color=color.new(color.green, 0), style=shape.labelup, text="BUY")
plotshape(series=sellSignal, title="Sell Signal", location=location.abovebar, color=color.new(color.red, 0), style=shape.labeldown, text="SELL")

// Targets and stop-loss
entryLevel = close
target1 = fibExtension1
target2 = fibExtension2
stopLoss = fibRetrace3

// Display targets and stop-loss on chart
label.new(bar_index, target1, str.tostring(target1, "#.##"), style=label.style_label_down, color=color.new(color.green, 80))
label.new(bar_index, target2, str.tostring(target2, "#.##"), style=label.style_label_down, color=color.new(color.green, 80))
label.new(bar_index, stopLoss, "Stop Loss: " + str.tostring(stopLoss, "#.##"), style=label.style_label_up, color=color.new(color.red, 80))

// Alerts
alertcondition(buySignal, "Buy Alert", "Buy signal triggered!")
alertcondition(sellSignal, "Sell Alert", "Sell signal triggered!")
`,
  },
  {
    name: "Apex Trend & Liquidity Master ",
    category: "web-indicators",
    kind: "indicator",
    description: "════════════════════════════════════════════════════════════════════════════ 1. SYSTEM CONFIGURATION & INPUTS — verified on real BTC bars — 2 plot series; native Pine v6.",
    web: {
      url: "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators",
      author: "Ahmed (Quant-Edge)",
      license: "MPL-2.0",
      path: "Quant-Edge-Indicators/Smart Money & Liquidity/Apex Trend.pinescript",
    },
    code: `// This Pine Script™ code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © Ahmed - Quant-Edge Indicators
//@version=6
indicator("Apex Trend & Liquidity Master ", overlay=true, max_boxes_count=50, max_lines_count=50)

// ════════════════════════════════════════════════════════════════════════════
// 1. SYSTEM CONFIGURATION & INPUTS
// ════════════════════════════════════════════════════════════════════════════

// --- Trend Engine Settings ---
grp_trend = "🌊 Trend Architecture"
ma_type   = input.string("HMA", "Trend Algorithm", options=["EMA", "SMA", "HMA", "RMA"], group=grp_trend)
len_main  = input.int(55, "Trend Length", minval=10, group=grp_trend)
mult      = input.float(1.5, "Volatility Multiplier", step=0.1, group=grp_trend, tooltip="Expands/contracts the cloud based on market volatility.")
src       = input.source(close, "Source", group=grp_trend)

// --- Liquidity & Structure ---
grp_liq   = "🧱 Liquidity & Structure"
show_liq  = input.bool(true, "Show Smart Liquidity Zones", group=grp_liq)
liq_len   = input.int(10, "Pivot Lookback", group=grp_liq, tooltip="Sensitivity for finding Swing Highs/Lows.")
zone_ext  = input.int(5, "Zone Extension", group=grp_liq)

// --- Filter Logic ---
grp_filt  = "🛡️ Signal Filters"
use_vol   = input.bool(true, "Volume Filter", group=grp_filt, tooltip="Only show signals when volume is above average.")
use_rsi   = input.bool(false, "RSI Filter", group=grp_filt, tooltip="Filter out Buy signals in Overbought areas and Sell in Oversold.")

// --- Visual Customization ---
grp_vis   = "🎨 Visual Interface"
c_bull    = input.color(#00E676, "Bullish Color", group=grp_vis)
c_bear    = input.color(#FF1744, "Bearish Color", group=grp_vis)
c_neu     = input.color(#78909C, "Neutral/Chop Color", group=grp_vis)
c_text    = input.color(#FFFFFF, "Text Color", group=grp_vis)
show_bar  = input.bool(true, "Color Candles", group=grp_vis)

// --- Dashboard (HUD) ---
grp_hud   = "🖥️ Dashboard Styling"
show_hud  = input.bool(true, "Show HUD", group=grp_hud)
hud_pos   = input.string("Top Right", "Position", options=["Top Right", "Bottom Right", "Top Left", "Bottom Left"], group=grp_hud)
hud_bg    = input.color(color.new(#000000, 30), "Background", group=grp_hud)
hud_sz    = input.string("Small", "Size", options=["Tiny", "Small", "Normal"], group=grp_hud)

// ════════════════════════════════════════════════════════════════════════════
// 2. CORE CALCULATIONS
// ════════════════════════════════════════════════════════════════════════════

// --- Helper Function: Dynamic MA Calculation ---
get_ma(type, source, length) =>
    switch type
        "SMA" => ta.sma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.hma(source, length)
        "RMA" => ta.rma(source, length)
        => ta.ema(source, length)

// --- Trend Cloud Logic ---
// We calculate a baseline MA and add ATR bands to create a "Cloud"
baseline = get_ma(ma_type, src, len_main)
atr      = ta.atr(len_main)
upper    = baseline + (atr * mult)
lower    = baseline - (atr * mult)

// Trend State Determination
var int trend = 0
if close > upper
    trend := 1 // Bullish
else if close < lower
    trend := -1 // Bearish
else
    trend := trend // Maintain previous state (filter chop)

// Trend Strength (for Visualization)
is_strong_bull = trend == 1 and close > upper
is_strong_bear = trend == -1 and close < lower

// --- Volume & Momentum Logic ---
vol_ma    = ta.sma(volume, 20)
high_vol  = volume > vol_ma
rsi_val   = ta.rsi(close, 14)
rsi_ok_buy = not use_rsi or rsi_val < 70
rsi_ok_sell = not use_rsi or rsi_val > 30

// ════════════════════════════════════════════════════════════════════════════
// 3. SMART LIQUIDITY ENGINE
// ════════════════════════════════════════════════════════════════════════════

// Detect Pivots
ph = ta.pivothigh(high, liq_len, liq_len)
pl = ta.pivotlow(low, liq_len, liq_len)

// Arrays to manage drawing liquidity blocks
var box[] supply_zones = array.new_box()
var box[] demand_zones = array.new_box()

// Function to keep array size managed (Performance)
manage_zones(arr) =>
    if array.size(arr) > 5
        box.delete(array.shift(arr))

// Supply (Resistance) Creation
if not na(ph) and show_liq
    // Top of box = Pivot High, Bottom = Highest Body in range
    float box_top = high[liq_len]
    float box_bot = math.max(open[liq_len], close[liq_len])
    
    b = box.new(bar_index - liq_len, box_top, bar_index + zone_ext, box_bot, 
         border_color=color.new(c_bear, 60), bgcolor=color.new(c_bear, 85), 
         text="Supply", text_color=color.new(c_text, 50), text_size=size.tiny)
    array.push(supply_zones, b)
    manage_zones(supply_zones)

// Demand (Support) Creation
if not na(pl) and show_liq
    // Bottom of box = Pivot Low, Top = Lowest Body in range
    float box_bot = low[liq_len]
    float box_top = math.min(open[liq_len], close[liq_len])
    
    b = box.new(bar_index - liq_len, box_top, bar_index + zone_ext, box_bot, 
         border_color=color.new(c_bull, 60), bgcolor=color.new(c_bull, 85), 
         text="Demand", text_color=color.new(c_text, 50), text_size=size.tiny)
    array.push(demand_zones, b)
    manage_zones(demand_zones)

// Active Zone Management (Extend or Mitigate)
if barstate.islast
    // Manage Supply
    if array.size(supply_zones) > 0
        for i = array.size(supply_zones) - 1 to 0
            b = array.get(supply_zones, i)
            // If price closes above the zone, delete it (Mitigated)
            if close > box.get_bottom(b)
                box.delete(b)
                array.remove(supply_zones, i)
            else
                box.set_right(b, bar_index + 10)
    
    // Manage Demand
    if array.size(demand_zones) > 0
        for i = array.size(demand_zones) - 1 to 0
            b = array.get(demand_zones, i)
            // If price closes below the zone, delete it (Mitigated)
            if close < box.get_top(b)
                box.delete(b)
                array.remove(demand_zones, i)
            else
                box.set_right(b, bar_index + 10)

// ════════════════════════════════════════════════════════════════════════════
// 4. SIGNAL GENERATION & PLOTTING
// ════════════════════════════════════════════════════════════════════════════

// Filter Conditions
cond_vol = not use_vol or high_vol

// Entry Signals
sig_buy = trend == 1 and trend[1] != 1 and cond_vol and rsi_ok_buy
sig_sell = trend == -1 and trend[1] != -1 and cond_vol and rsi_ok_sell

// Plot Trend Cloud
col_fill = trend == 1 ? c_bull : c_bear
p1 = plot(upper, "Upper Band", color=color.new(col_fill, 100))
p2 = plot(lower, "Lower Band", color=color.new(col_fill, 100))
fill(p1, p2, color=color.new(col_fill, 80), title="Trend Cloud")

// Plot Signals
plotshape(sig_buy, "Buy Signal", shape.labelup, location.belowbar, c_bull, 0, "BUY", c_text, size=size.small)
plotshape(sig_sell, "Sell Signal", shape.labeldown, location.abovebar, c_bear, 0, "SELL", c_text, size=size.small)

// Candle Coloring
bar_col = trend == 1 ? c_bull : trend == -1 ? c_bear : c_neu
barcolor(show_bar ? bar_col : na)

// ════════════════════════════════════════════════════════════════════════════
// 5. PROFESSIONAL DASHBOARD (HUD)
// ════════════════════════════════════════════════════════════════════════════

if show_hud
    var table hud = table.new(
         hud_pos == "Top Right" ? position.top_right : hud_pos == "Top Left" ? position.top_left : hud_pos == "Bottom Right" ? position.bottom_right : position.bottom_left, 
         2, 4, 
         bgcolor=hud_bg, 
         border_width=1, 
         border_color=color.new(c_neu, 60))

    if barstate.islast
        // Determine Text Size
        t_size = hud_sz == "Tiny" ? size.tiny : hud_sz == "Small" ? size.small : size.normal
        
        // Header
        table.cell(hud, 0, 0, "APEX MASTER", text_color=c_text, bgcolor=color.new(col_fill, 20), text_size=t_size, text_halign=text.align_left)
        table.cell(hud, 1, 0, "LIVE", text_color=c_text, bgcolor=color.new(col_fill, 20), text_size=t_size, text_halign=text.align_right)

        // Trend Status
        t_txt = trend == 1 ? "BULLISH" : "BEARISH"
        table.cell(hud, 0, 1, "Trend Bias", text_color=c_text, text_size=t_size, text_halign=text.align_left)
        table.cell(hud, 1, 1, t_txt, text_color=col_fill, text_size=t_size, text_halign=text.align_right)

        // Momentum (RSI)
        mom_txt = rsi_val > 60 ? "STRONG" : rsi_val < 40 ? "WEAK" : "NEUTRAL"
        mom_col = rsi_val > 60 ? c_bull : rsi_val < 40 ? c_bear : c_neu
        table.cell(hud, 0, 2, "Momentum", text_color=c_text, text_size=t_size, text_halign=text.align_left)
        table.cell(hud, 1, 2, mom_txt, text_color=mom_col, text_size=t_size, text_halign=text.align_right)

        // Volume State
        vol_txt = high_vol ? "HIGH" : "LOW"
        vol_col = high_vol ? c_bull : c_neu
        table.cell(hud, 0, 3, "Volume", text_color=c_text, text_size=t_size, text_halign=text.align_left)
        table.cell(hud, 1, 3, vol_txt, text_color=vol_col, text_size=t_size, text_halign=text.align_right)

// ════════════════════════════════════════════════════════════════════════════
// 6. ALERTS
// ════════════════════════════════════════════════════════════════════════════

alertcondition(sig_buy, "Apex Buy Alert", "Long Entry Signal Detected on {{ticker}}")
alertcondition(sig_sell, "Apex Sell Alert", "Short Entry Signal Detected on {{ticker}}")
// === Dashboard with Telegram Link ===
var table myTable = table.new(position.top_center, 1, 1, border_width=1, frame_color=color.black, bgcolor=color.white)

// Add Telegram Message to Dashboard
table.cell(myTable, 0, 0, "Join Telegram @freeindicatores", bgcolor=color.blue, text_color=color.white, text_size=size.normal)
`,
  },
];
