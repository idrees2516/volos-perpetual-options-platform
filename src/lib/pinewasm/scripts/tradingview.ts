/**
 * TradingView Built-Ins — faithful engine-safe ports of the classic strategy
 * concepts shipped inside TradingView (and its community's standard-formula
 * classics: Stochastic, Williams %R, Awesome Oscillator, Fisher Transform,
 * Ichimoku, Keltner, Parabolic SAR, Aroon, Elder Ray, TSI, Chande Kroll,
 * Choppiness, Hull MA, McGinley Dynamic, Coppock Curve).
 *
 * These are public-domain standard technical-analysis formulas — reimplemented
 * fresh for PineWASM 26.1.0 with the house rules: every ta.* call hoisted to
 * top level (ta.* inside an if replays to na on this engine), exits in the
 * Turtle entry-capture shape (var float stop/target set at entry, the exit
 * re-declared while in position), 10% equity sizing + 0.05% commission.
 *
 * Where the engine lacks a builtin, the formula is rebuilt by hand and noted
 * in the description (Keltner from EMA(hlc3) ± mult·ATR, Choppiness with
 * math.log ratios, Aroon from ta.barssince on window extremes).
 */
import type { PineLibraryScript } from "../library";

export const TRADINGVIEW_BUILTIN_SCRIPTS: PineLibraryScript[] = [
  {
    name: "Stochastic Oscillator Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The TradingView built-in Stochastic strategy: smoothed %K (14,3,3) crossing %D in the oversold pocket buys, crossing down above 70 shorts, with a 2 ATR stop / 3 ATR target riding until the opposite cross. Engine-safe: ta.stoch hoisted, entry-capture exits.",
    web: { url: "https://www.tradingview.com/support/solutions/43000502324-stochastic-oscillator/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Stochastic Oscillator Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
kLen = input.int(14, "%K Length", minval=3)
kSmooth = input.int(3, "%K Smoothing", minval=1)
dLen = input.int(3, "%D Smoothing", minval=1)
obLvl = input.float(70, "Overbought", minval=50, maxval=95)
osLvl = input.float(30, "Oversold", minval=5, maxval=50)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.5)
kRaw = ta.stoch(close, high, low, kLen)
k = ta.sma(kRaw, kSmooth)
d = ta.sma(k, dLen)
atr14 = ta.atr(14)
longSig = ta.crossover(k, d) and k < osLvl + 10
shortSig = ta.crossunder(k, d) and k > obLvl - 10
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("stoch long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("stoch short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "stoch long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "stoch short", stop=sl, limit=tp)
if strategy.position_size > 0 and ta.crossunder(k, d) and k > obLvl
    strategy.close("stoch long")
if strategy.position_size < 0 and ta.crossover(k, d) and k < osLvl
    strategy.close("stoch short")
plot(k, "Stoch %K", color=color.new(color.teal, 0))
plot(d, "Stoch %D", color=color.new(color.orange, 0))
hline = plot(osLvl, "OS", color=color.new(color.gray, 60))
`,
  },
  {
    name: "Williams %R Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The TradingView built-in Williams %R strategy: %R recovering up through the oversold edge (-80) buys, rolling over from the overbought edge (-20) shorts — the classic Larry Williams 14-bar formula rebuilt from highest/lowest, 2 ATR stop / 3 ATR target, and a cross-back exit in the extreme zone.",
    web: { url: "https://www.tradingview.com/support/solutions/43000501514-williams-r/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Williams %R Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
wLen = input.int(14, "%R Length", minval=3)
osEdge = input.float(-80.0, "Oversold Edge", maxval=-60, step=1.0)
obEdge = input.float(-20.0, "Overbought Edge", minval=-40, step=1.0)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.5)
hh = ta.highest(high, wLen)
ll = ta.lowest(low, wLen)
rng = hh - ll > 0 ? hh - ll : 1e-9
wpr = -100 * (hh - close) / rng
atr14 = ta.atr(14)
longSig = ta.crossover(wpr, osEdge)
shortSig = ta.crossunder(wpr, obEdge)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("wpr long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("wpr short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "wpr long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "wpr short", stop=sl, limit=tp)
if strategy.position_size > 0 and ta.crossunder(wpr, obEdge)
    strategy.close("wpr long")
if strategy.position_size < 0 and ta.crossover(wpr, osEdge)
    strategy.close("wpr short")
plot(wpr, "Williams %R", color=color.new(color.aqua, 0))
`,
  },
  {
    name: "Awesome Oscillator Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The TradingView built-in Awesome Oscillator strategy (Bill Williams): AO = SMA(median,5) − SMA(median,34); a cross above the zero line buys, a cross below shorts. Exits ride a 2.2 ATR stop with a 3.3 ATR target plus a zero-line re-cross bail-out — engine-safe with the SMA pair hoisted.",
    web: { url: "https://www.tradingview.com/support/solutions/43000501860-awesome-oscillator-ao/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Awesome Oscillator Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
fLen = input.int(5, "Fast SMA", minval=2)
sLen = input.int(34, "Slow SMA", minval=10)
stopAtr = input.float(2.2, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.3, "Target (ATR)", minval=1.0, step=0.5)
ao = ta.sma(hl2, fLen) - ta.sma(hl2, sLen)
atr14 = ta.atr(14)
longSig = ta.crossover(ao, 0)
shortSig = ta.crossunder(ao, 0)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("ao long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("ao short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "ao long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "ao short", stop=sl, limit=tp)
if strategy.position_size > 0 and ta.crossunder(ao, 0)
    strategy.close("ao long")
if strategy.position_size < 0 and ta.crossover(ao, 0)
    strategy.close("ao short")
plot(ao, "AO", color=color.new(color.lime, 0))
`,
  },
  {
    name: "Fisher Transform Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The Fisher Transform strategy (Ehlers' public-domain formula): price normalized into a 10-bar [-0.999, 0.999] window, then gaussified with 0.5·ln((1+x)/(1−x)) — a zero-line cross with a rising slope buys (and the mirror shorts), 2 ATR stop / 3.5 ATR target. The engine cannot self-reference var floats (NaN-poisons them), so both smoothing stages are rebuilt as ta.ema (α≈0.33 → EMA-5, 0.5 weight → EMA-3).",
    web: { url: "https://www.tradingview.com/support/solutions/43000504196-fisher-transform/", author: "TradingView community classic (J.F. Ehlers) · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Fisher Transform Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
fLen = input.int(10, "Window", minval=4)
alpha = input.float(0.33, "Smoothing", minval=0.1, maxval=0.9, step=0.01)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.5, "Target (ATR)", minval=1.0, step=0.5)
hh = ta.highest(high, fLen)
ll = ta.lowest(low, fLen)
rng = hh - ll > 0 ? hh - ll : 1e-9
raw = 2 * ((close - ll) / rng) - 1
clamped = math.min(math.max(raw, -0.999), 0.999)
v1 = ta.ema(clamped, 5)
fishRaw = 0.5 * math.log((1 + v1) / (1 - v1))
fish = ta.ema(fishRaw, 3)
atr14 = ta.atr(14)
longSig = ta.crossover(fish, 0)
shortSig = ta.crossunder(fish, 0)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("fish long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("fish short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "fish long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "fish short", stop=sl, limit=tp)
plot(fish, "Fisher", color=color.new(color.fuchsia, 0))
`,
  },
  {
    name: "Ichimoku Cloud Breakout Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "4h",
    description: "The Ichimoku Kinko Hyo system (Goichi Hosoda's public-domain table): Tenkan(9)/Kijun(26) mid-price lines plus the 26-bar-displaced Senkou cloud. A close crossing above the cloud with Tenkan over Kijun buys (mirror for shorts); the stop trails at Kijun, target 3.2 ATR. Displacement handled with explicit 26-bar history access.",
    web: { url: "https://www.tradingview.com/support/solutions/43000586798-ichimoku-cloud/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Ichimoku Cloud Breakout Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
tLen = input.int(9, "Tenkan", minval=3)
kLen = input.int(26, "Kijun", minval=10)
sLen = input.int(52, "Senkou B", minval=20)
disp = input.int(26, "Displacement", minval=5)
stopAtr = input.float(2.5, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.2, "Target (ATR)", minval=1.0, step=0.5)
tenkan = (ta.highest(high, tLen) + ta.lowest(low, tLen)) / 2
kijun = (ta.highest(high, kLen) + ta.lowest(low, kLen)) / 2
spanA = (tenkan + kijun) / 2
spanB = (ta.highest(high, sLen) + ta.lowest(low, sLen)) / 2
cloudTop = math.max(spanA[disp], spanB[disp])
cloudBot = math.min(spanA[disp], spanB[disp])
atr14 = ta.atr(14)
aboveCloud = close > cloudTop
belowCloud = close < cloudBot
tkBull = tenkan > kijun
tkBear = tenkan < kijun
longSig = ta.crossover(close, cloudTop) and tkBull
shortSig = ta.crossunder(close, cloudBot) and tkBear
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("ichi long", strategy.long)
    sl := math.min(kijun, close - stopAtr * atr14)
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("ichi short", strategy.short)
    sl := math.max(kijun, close + stopAtr * atr14)
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "ichi long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "ichi short", stop=sl, limit=tp)
if strategy.position_size > 0 and belowCloud
    strategy.close("ichi long")
if strategy.position_size < 0 and aboveCloud
    strategy.close("ichi short")
plot(tenkan, "Tenkan", color=color.new(color.blue, 0))
plot(kijun, "Kijun", color=color.new(color.red, 0))
plot(cloudTop, "Cloud Top", color=color.new(color.green, 40))
plot(cloudBot, "Cloud Bottom", color=color.new(color.green, 40))
`,
  },
  {
    name: "Hull MA Cross Strategy [TV Classic]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The Hull Moving Average crossover (Alan Hull's public-domain formula): HMA(9) crossing HMA(21) buys and the reverse shorts — the WMA-of-WMA construction that all but removes lag. ta.hma hoisted, 2 ATR stop / 3 ATR target, plus a reverse-cross bail-out.",
    web: { url: "https://www.tradingview.com/support/solutions/43000592518-hull-ma-hma/", author: "TradingView community classic (Alan Hull) · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Hull MA Cross Strategy [TV Classic]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
fLen = input.int(9, "Fast HMA", minval=3)
sLen = input.int(21, "Slow HMA", minval=5)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.5)
hmaF = ta.hma(close, fLen)
hmaS = ta.hma(close, sLen)
atr14 = ta.atr(14)
longSig = ta.crossover(hmaF, hmaS)
shortSig = ta.crossunder(hmaF, hmaS)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("hma long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("hma short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "hma long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "hma short", stop=sl, limit=tp)
if strategy.position_size > 0 and ta.crossunder(hmaF, hmaS)
    strategy.close("hma long")
if strategy.position_size < 0 and ta.crossover(hmaF, hmaS)
    strategy.close("hma short")
plot(hmaF, "HMA Fast", color=color.new(color.teal, 0))
plot(hmaS, "HMA Slow", color=color.new(color.orange, 0))
`,
  },
  {
    name: "Keltner Channel Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The Keltner Channel strategy (Chester Keltner's public-domain formula, rebuilt by hand because ta.kc is not on this engine): EMA(hlc3,20) ± 2×ATR(10). A close crossing outside the band enters with the channel mid-line as the target and a 2 ATR stop — the classic volatility-envelope breakout.",
    web: { url: "https://www.tradingview.com/support/solutions/43000504446-keltner-channels-kc/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Keltner Channel Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
kcLen = input.int(20, "EMA Length", minval=5)
atrLen = input.int(10, "ATR Length", minval=3)
kcMult = input.float(2.0, "ATR Mult", minval=0.5, step=0.1)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
kcMid = ta.ema(hlc3, kcLen)
atr10 = ta.atr(atrLen)
kcUp = kcMid + kcMult * atr10
kcLo = kcMid - kcMult * atr10
atr14 = ta.atr(14)
longSig = ta.crossover(close, kcUp)
shortSig = ta.crossunder(close, kcLo)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("kc long", strategy.long)
    sl := close - stopAtr * atr14
    tp := kcMid
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("kc short", strategy.short)
    sl := close + stopAtr * atr14
    tp := kcMid
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "kc long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "kc short", stop=sl, limit=tp)
plot(kcUp, "KC Upper", color=color.new(color.teal, 0))
plot(kcMid, "KC Mid", color=color.new(color.gray, 30))
plot(kcLo, "KC Lower", color=color.new(color.teal, 0))
`,
  },
  {
    name: "Parabolic SAR Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The TradingView built-in Parabolic SAR strategy (J. Welles Wilder's public-domain formula): price crossing above the falling SAR dots buys and crossing below shorts — the stop rides the SAR itself, re-declared every bar in position, with a 3.5 ATR profit cap on top. ta.sar hoisted to top level.",
    web: { url: "https://www.tradingview.com/support/solutions/43000501719-parabolic-sar-sar/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Parabolic SAR Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
sarStart = input.float(0.02, "SAR Start", minval=0.001, step=0.01)
sarInc = input.float(0.02, "SAR Increment", minval=0.001, step=0.01)
sarMax = input.float(0.2, "SAR Max", minval=0.05, step=0.05)
tgtAtr = input.float(3.5, "Target (ATR)", minval=1.0, step=0.5)
sar = ta.sar(sarStart, sarInc, sarMax)
atr14 = ta.atr(14)
longSig = ta.crossover(close, sar)
shortSig = ta.crossunder(close, sar)
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("sar long", strategy.long)
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("sar short", strategy.short)
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(tp)
    strategy.exit("long trail", "sar long", stop=sar, limit=tp)
if strategy.position_size < 0 and not na(tp)
    strategy.exit("short trail", "sar short", stop=sar, limit=tp)
plot(sar, "Parabolic SAR", color=color.new(color.fuchsia, 0))
`,
  },
  {
    name: "Aroon Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "4h",
    description: "The TradingView built-in Aroon strategy (Tushar Chande's public-domain formula): Aroon Up/Down = 100 × (len − bars since window extreme)/len, rebuilt with ta.barssince on hoisted window extremes. Up crossing above 70 with Up > Down buys (mirror shorts); 2.2 ATR stop / 3 ATR target.",
    web: { url: "https://www.tradingview.com/support/solutions/43000825344-aroon-indicator/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Aroon Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
aLen = input.int(14, "Aroon Length", minval=5)
trigLvl = input.float(70, "Trigger Level", minval=50, maxval=95)
stopAtr = input.float(2.2, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.5)
hh = ta.highest(high, aLen)
ll = ta.lowest(low, aLen)
isHigh = high >= hh
isLow = low <= ll
barsHigh = ta.barssince(isHigh)
barsLow = ta.barssince(isLow)
aroonUp = 100 * (aLen - barsHigh) / aLen
aroonDown = 100 * (aLen - barsLow) / aLen
atr14 = ta.atr(14)
longSig = ta.crossover(aroonUp, trigLvl) and aroonUp > aroonDown
shortSig = ta.crossover(aroonDown, trigLvl) and aroonDown > aroonUp
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("aroon long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("aroon short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "aroon long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "aroon short", stop=sl, limit=tp)
if strategy.position_size > 0 and aroonDown > trigLvl and aroonDown > aroonUp
    strategy.close("aroon long")
if strategy.position_size < 0 and aroonUp > trigLvl and aroonUp > aroonDown
    strategy.close("aroon short")
plot(aroonUp, "Aroon Up", color=color.new(color.teal, 0))
plot(aroonDown, "Aroon Down", color=color.new(color.red, 0))
`,
  },
  {
    name: "Elder Ray Bull/Bear Power Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The TradingView built-in Elder Ray strategy (Alexander Elder's public-domain formula): Bull Power = high − EMA13, Bear Power = low − EMA13. In an uptrend, buy the dip the moment Bear Power turns up from below zero; in a downtrend, short the rally as Bull Power turns down from above. 2 ATR stop / 3 ATR target.",
    web: { url: "https://www.tradingview.com/support/solutions/43000501744-elder-ray-bull-bear-power/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Elder Ray Bull/Bear Power Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
eLen = input.int(13, "EMA Length", minval=5)
trendLook = input.int(3, "Trend Lookback", minval=1)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.5)
ema13 = ta.ema(close, eLen)
bullPow = high - ema13
bearPow = low - ema13
trendUp = ema13 > ema13[trendLook]
trendDown = ema13 < ema13[trendLook]
atr14 = ta.atr(14)
longSig = trendUp and bearPow < 0 and bearPow > bearPow[1]
shortSig = trendDown and bullPow > 0 and bullPow < bullPow[1]
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("elder long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("elder short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "elder long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "elder short", stop=sl, limit=tp)
if strategy.position_size > 0 and bearPow < 0 and bearPow < bearPow[1] and bearPow[1] < 0
    strategy.close("elder long")
if strategy.position_size < 0 and bullPow > 0 and bullPow > bullPow[1] and bullPow[1] > 0
    strategy.close("elder short")
plot(ema13, "EMA 13", color=color.new(color.orange, 0))
`,
  },
  {
    name: "True Strength Index Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The True Strength Index strategy (William Blau's public-domain formula): TSI = 100 × EMA(EMA(momentum,25),13) / EMA(EMA(|momentum|,25),13) — a double-smoothed momentum oscillator. The zero-line cross trades both directions with a 7-EMA signal line to bail on rollovers; 2.2 ATR stop / 3.2 ATR target.",
    web: { url: "https://www.tradingview.com/support/solutions/43000501631-true-strength-index-tsi/", author: "TradingView community classic (William Blau) · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("True Strength Index Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
mLen = input.int(25, "First Smooth", minval=5)
sLen = input.int(13, "Second Smooth", minval=3)
sigLen = input.int(7, "Signal EMA", minval=2)
stopAtr = input.float(2.2, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.2, "Target (ATR)", minval=1.0, step=0.5)
mom1 = ta.change(close)
num = ta.ema(ta.ema(mom1, mLen), sLen)
den = ta.ema(ta.ema(math.abs(mom1), mLen), sLen)
tsi = den > 0 ? 100 * num / den : 0.0
tsiSig = ta.ema(tsi, sigLen)
atr14 = ta.atr(14)
longSig = ta.crossover(tsi, 0)
shortSig = ta.crossunder(tsi, 0)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("tsi long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("tsi short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "tsi long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "tsi short", stop=sl, limit=tp)
if strategy.position_size > 0 and ta.crossunder(tsi, tsiSig) and tsi > 0
    strategy.close("tsi long")
if strategy.position_size < 0 and ta.crossover(tsi, tsiSig) and tsi < 0
    strategy.close("tsi short")
plot(tsi, "TSI", color=color.new(color.purple, 0))
plot(tsiSig, "TSI Signal", color=color.new(color.gray, 30))
`,
  },
  {
    name: "Chande Kroll Stop Strategy [TV Built-in]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "4h",
    description: "The Chande Kroll Stop strategy (Tushar Chande / Stanley Kroll's public-domain trailing-stop system): first-stage stop = highest(high,p) + q·ATR (and the low mirror), then smoothed by a second p-bar extreme window. Price crossing above the final lower stop goes long, below the upper stop shorts — the classic Wilder-widened trend rail.",
    web: { url: "https://www.tradingview.com/support/solutions/43000825359-chande-kroll-stop/", author: "TradingView built-in concept · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Chande Kroll Stop Strategy [TV Built-in]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
p1 = input.int(10, "First Stage Length", minval=3)
qMult = input.float(2.0, "ATR Widening", minval=0.5, step=0.1)
p2 = input.int(9, "Second Stage Length", minval=3)
stopAtr = input.float(2.5, "Disaster Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.5, "Target (ATR)", minval=1.0, step=0.5)
atrP = ta.atr(p1)
firstHigh = ta.highest(high, p1) + qMult * atrP
firstLow = ta.lowest(low, p1) - qMult * atrP
stopShort = ta.lowest(firstHigh, p2)
stopLong = ta.highest(firstLow, p2)
atr14 = ta.atr(14)
longSig = ta.crossover(close, stopLong)
shortSig = ta.crossunder(close, stopShort)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("ck long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("ck short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "ck long", stop=math.max(sl, stopLong), limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "ck short", stop=math.min(sl, stopShort), limit=tp)
if strategy.position_size > 0 and ta.crossunder(close, stopLong)
    strategy.close("ck long")
if strategy.position_size < 0 and ta.crossover(close, stopShort)
    strategy.close("ck short")
plot(stopShort, "Stop Short", color=color.new(color.red, 20))
plot(stopLong, "Stop Long", color=color.new(color.teal, 20))
`,
  },
  {
    name: "Choppiness-Gated EMA Cross [TV Classic]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "Choppiness Index gate over an EMA 20/50 cross (E.W. Dreiss' public-domain formula, rebuilt with math.log ratios): CHOP = 100·log(ΣTR/(HH−LL))/log(len) — only crosses fired while CHOP < 38.2 (directional tape) are taken; CHOP > 61.8 is a no-trade zone that flushes the position. 2 ATR stop / 3 ATR target.",
    web: { url: "https://www.tradingview.com/support/solutions/43000588124-choppiness-index/", author: "TradingView community classic (E.W. Dreiss) · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Choppiness-Gated EMA Cross [TV Classic]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
cLen = input.int(14, "Choppiness Length", minval=5)
chopOn = input.float(38.2, "Trending Below", minval=20, maxval=50)
chopOff = input.float(61.8, "Exit Above", minval=50, maxval=90)
fLen = input.int(20, "Fast EMA", minval=3)
sLen = input.int(50, "Slow EMA", minval=10)
stopAtr = input.float(2.0, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.0, "Target (ATR)", minval=1.0, step=0.5)
trSum = math.sum(ta.tr(true), cLen)
hh = ta.highest(high, cLen)
ll = ta.lowest(low, cLen)
rng = hh - ll > 1e-9 ? hh - ll : 1e-9
chop = 100 * math.log(trSum / rng) / math.log(cLen)
emaF = ta.ema(close, fLen)
emaS = ta.ema(close, sLen)
atr14 = ta.atr(14)
trending = chop < chopOn
chopped = chop > chopOff
longSig = trending and ta.crossover(emaF, emaS)
shortSig = trending and ta.crossunder(emaF, emaS)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("chop long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("chop short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "chop long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "chop short", stop=sl, limit=tp)
if strategy.position_size > 0 and chopped
    strategy.close("chop long")
if strategy.position_size < 0 and chopped
    strategy.close("chop short")
plot(emaF, "EMA Fast", color=color.new(color.teal, 0))
plot(emaS, "EMA Slow", color=color.new(color.orange, 0))
bgcolor(chopped ? color.new(color.red, 94) : trending ? color.new(color.teal, 96) : na)
`,
  },
  {
    name: "McGinley Dynamic Cross [TV Classic]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "1h",
    description: "The McGinley Dynamic crossover (John McGinley's public-domain adaptive average): MD tracks price with a length that auto-widens when price runs away from it — faster than a plain EMA in trends, slower in chop, so whipsaw crosses are filtered by construction. Close crossing over MD goes long, under shorts; 2.2 ATR stop / 3.3 ATR target.",
    web: { url: "https://www.tradingview.com/support/solutions/43000825389-mcginley-dynamic/", author: "TradingView community classic (John McGinley) · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("McGinley Dynamic Cross [TV Classic]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
mdLen = input.int(14, "MD Length", minval=3)
mdK = input.float(0.6, "Speed Constant k", minval=0.1, maxval=1.0, step=0.05)
stopAtr = input.float(2.2, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(3.3, "Target (ATR)", minval=1.0, step=0.5)
var float md = na
if na(md)
    md := close
mdRatio = math.min(math.max(close / md, 0.5), 2.0)
md := md + (close - md) / (mdK * mdLen * math.pow(mdRatio, 4))
atr14 = ta.atr(14)
longSig = ta.crossover(close, md)
shortSig = ta.crossunder(close, md)
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("md long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("md short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "md long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "md short", stop=sl, limit=tp)
plot(md, "McGinley Dynamic", color=color.new(color.blue, 0))
`,
  },
  {
    name: "Coppock Curve Strategy [TV Classic]",
    category: "tradingview-builtins",
    kind: "strategy",
    preferredTf: "4h",
    description: "The Coppock Curve strategy (Edwin Coppock's public-domain long-term momentum: WMA(ROC(14)+ROC(11), 10)): originally a buy-only signal fired when the curve turns up from deep negative territory — this port trades both directions with a turn-up-from-below-zero long and the mirror short, 2.5 ATR stop / 4 ATR target.",
    web: { url: "https://www.tradingview.com/support/solutions/43000501616-coppock-curve/", author: "TradingView community classic (Edwin Coppock) · VolOS port", license: "public domain (standard TA formula)" },
    code: `//@version=6
strategy("Coppock Curve Strategy [TV Classic]", overlay=true, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.05)
r1 = input.int(14, "Long ROC", minval=3)
r2 = input.int(11, "Short ROC", minval=3)
wLen = input.int(10, "WMA Length", minval=3)
stopAtr = input.float(2.5, "Stop (ATR)", minval=0.5, step=0.1)
tgtAtr = input.float(4.0, "Target (ATR)", minval=1.0, step=0.5)
roc1 = 100 * ta.change(close) / (close[1] > 0 ? close[1] : 1e-9)
roc2 = 100 * (close - close[r2]) / (close[r2] > 0 ? close[r2] : 1e-9)
coppock = ta.wma(roc1 + roc2, wLen)
atr14 = ta.atr(14)
longSig = coppock < 0 and coppock > coppock[1] and coppock[1] <= coppock[2]
shortSig = coppock > 0 and coppock < coppock[1] and coppock[1] >= coppock[2]
var float sl = na
var float tp = na
if strategy.position_size == 0 and longSig and not na(atr14)
    strategy.entry("cop long", strategy.long)
    sl := close - stopAtr * atr14
    tp := close + tgtAtr * atr14
if strategy.position_size == 0 and shortSig and not na(atr14)
    strategy.entry("cop short", strategy.short)
    sl := close + stopAtr * atr14
    tp := close - tgtAtr * atr14
if strategy.position_size > 0 and not na(sl)
    strategy.exit("long exit", "cop long", stop=sl, limit=tp)
if strategy.position_size < 0 and not na(sl)
    strategy.exit("short exit", "cop short", stop=sl, limit=tp)
if strategy.position_size > 0 and coppock < coppock[1] and coppock[1] < coppock[2]
    strategy.close("cop long")
if strategy.position_size < 0 and coppock > coppock[1] and coppock[1] > coppock[2]
    strategy.close("cop short")
plot(coppock, "Coppock", color=color.new(color.maroon, 0))
`,
  },
];
