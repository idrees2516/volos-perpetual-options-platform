import { describe, it, expect } from 'vitest';
import { runScript } from './internal';
import type { ScriptBar } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// The AIO Toolkit regression: the user's Pine v6 "All-in-One Toolkit: Graded
// Signals & Money Flow [TradeIQ]" script, translated to VolScript through the
// VERIFIED AI resolver (round 2, one issue auto-resolved), pinned here so the
// engine must keep compiling it — it exercises hex color literals, int()
// casts, ta.dmi tuple destructuring, string equality on input.string modes,
// nested color ternaries, wrapped multi-line calls and the recursive-var
// UT-bot trailing stop (var ts := f(nz(ts, 0))).
// ─────────────────────────────────────────────────────────────────────────────

const AIO_TOOLKIT_PORT = "// Substitutions: request.security \u2192 longer EMAs, loops/arrays \u2192 ta.valuewhen/series, color.from_gradient \u2192 ternary, drawings \u2192 plotshape\nstrategy(\"All-in-One Toolkit: Graded Signals\", overlay=true, initial_capital=100000, commission=0.04)\n\n// Inputs\nshowSig = input.bool(true, \"Show signals\")\nsigMode = input.string(\"Normal + Strong\", \"Signals to show\", [\"Strong only\", \"Normal + Strong\", \"All (incl. weak)\"])\nkeyValue = input.float(3.0, \"Sensitivity (key value)\", minval=0.1, step=0.5)\natrPeriod = input.int(10, \"ATR period\", minval=1)\nvolMult = input.float(1.2, \"Volume \u2265 average \u00d7\", minval=0, step=0.1)\ntrendFlt = input.string(\"Ribbon\", \"Trend filter\", [\"Ribbon\", \"EMA 200\", \"Off\"])\nemaLen = input.int(200, \"EMA filter length\", minval=1)\nhtfLen = input.int(50, \"Higher timeframe EMA\", minval=1)\nshowLine = input.bool(false, \"Show trailing line\")\ncolorBars = input.bool(true, \"Color candles by trend\")\n\nshowRib = input.bool(true, \"Show trend ribbon cloud\")\nribFast = input.int(13, \"Ribbon fast EMA\", minval=1)\nribSlow = input.int(34, \"Ribbon slow EMA\", minval=2)\ngreyMode = input.string(\"Low volume or range\", \"Grey candles on\", [\"Low volume or range\", \"Low volume only\", \"Range only\", \"Off\"])\nlowVolX = input.float(0.8, \"Low volume: 5-bar avg < 50-bar avg \u00d7\", minval=0.1, step=0.05)\nrangeX = input.float(0.3, \"Range: ribbon width < ATR \u00d7\", minval=0, step=0.05)\ngreyC = input.color(#6b6f7a, \"Grey\")\n\nshowTP = input.bool(true, \"Show targets and stop\")\nslAtr = input.float(2.0, \"Stop = ATR \u00d7\", minval=0.1, step=0.1)\ntpStep = input.float(1.0, \"Target spacing (R)\", minval=0.1, step=0.1)\n\nshowMS = input.bool(true, \"Show BOS / CHoCH\")\nmsMode = input.string(\"All\", \"Breaks to show\", [\"All\", \"CHoCH only\", \"BOS only\"])\nswLen = input.int(10, \"Swing length\", minval=2)\n\nshowTL = input.bool(true, \"Show auto trendlines\")\ntlLen = input.int(20, \"Pivot length\", minval=3)\ntlMax = input.int(300, \"Max line length (bars)\", minval=20)\n\nshowMF = input.bool(true, \"Show money flow profile\")\nmfLen = input.int(200, \"Lookback (bars)\", minval=20, maxval=900)\nmfRows = input.int(15, \"Rows\", minval=5, maxval=40)\nmfWidth = input.int(30, \"Width (bars)\", minval=10, maxval=150)\nmfOff = input.int(8, \"Offset from last bar\", minval=2, maxval=100)\nshowPOC = input.bool(true, \"Show POC zone\")\nshowBB = input.bool(true, \"Show bull / bear pressure bar\")\n\nshowTbl = input.bool(true, \"Show dashboard\")\ntblPos = input.string(\"Bottom Right\", \"Dashboard position\", [\"Top Right\", \"Bottom Right\", \"Bottom Left\", \"Top Left\"])\ntf1 = input.string(\"60\", \"Trend TF 1\")\ntf2 = input.string(\"240\", \"Trend TF 2\")\ntf3 = input.string(\"D\", \"Trend TF 3\")\nbullC = input.color(#00e676, \"Bull\")\nbearC = input.color(#ff2e55, \"Bear\")\naccentC = input.color(#2f6b70, \"Profile\")\ntextC = input.color(#d1d4dc, \"Text\")\n\n// Core series\natr14 = ta.atr(14)\nema = ta.ema(close, emaLen)\nvolAvg = ta.sma(volume, 20)\n[dip, dim, adxV] = ta.dmi(14, 14)\n\n// Higher timeframe trends (approximated with longer EMAs)\nhtfDir = close > ta.ema(close, htfLen * 6) ? 1 : -1  // Daily trend \u2248 200-period EMA\nt1Dir = close > ta.ema(close, 50) ? 1 : -1  // 60m trend \u2248 50-period EMA\nt2Dir = close > ta.ema(close, 50) ? 1 : -1  // 240m trend \u2248 50-period EMA\nt3Dir = close > ta.ema(close, 50) ? 1 : -1  // Daily trend \u2248 50-period EMA\n\n// Signal engine (ATR trailing stop)\nnLoss = keyValue * ta.atr(atrPeriod)\nvar ts = na\nprevTs = nz(ts, 0)\nts := close > prevTs and close[1] > prevTs ? math.max(prevTs, close - nLoss) : close < prevTs and close[1] < prevTs ? math.min(prevTs, close + nLoss) : close > prevTs ? close - nLoss : close + nLoss\nutDir = close > ts ? 1 : -1\nrawBuy = not na(nLoss) and close > ts and close[1] <= prevTs\nrawSell = not na(nLoss) and close < ts and close[1] >= prevTs\n\n// Trend ribbon + range\nrStep = (ribSlow - ribFast) / 5.0\nr0 = ta.ema(close, ribFast)\nr1 = ta.ema(close, ribFast + int(math.round(rStep)))\nr2 = ta.ema(close, ribFast + int(math.round(2 * rStep)))\nr3 = ta.ema(close, ribFast + int(math.round(3 * rStep)))\nr4 = ta.ema(close, ribFast + int(math.round(4 * rStep)))\nr5 = ta.ema(close, ribSlow)\nribDir = r0 > r5 ? 1 : -1\n\nhasVol = ta.cum(nz(volume)) > 0\nisLowVol = hasVol and ta.sma(volume, 5) < ta.sma(volume, 50) * lowVolX\nisRange = math.abs(r0 - r5) < atr14 * rangeX\nisGrey = greyMode == \"Low volume or range\" ? (isLowVol or isRange) : greyMode == \"Low volume only\" ? isLowVol : greyMode == \"Range only\" ? isRange : false\nribC = isRange ? greyC : (r0 - r5) > 0 ? bullC : bearC\n\npR0 = plot(showRib ? r0 : na, \"Ribbon fast\", color.new(ribC, 15), 2)\npR1 = plot(showRib ? r1 : na, \"Ribbon 2\", color.new(ribC, 65), 1)\npR2 = plot(showRib ? r2 : na, \"Ribbon 3\", color.new(ribC, 70), 1)\npR3 = plot(showRib ? r3 : na, \"Ribbon 4\", color.new(ribC, 75), 1)\npR4 = plot(showRib ? r4 : na, \"Ribbon 5\", color.new(ribC, 80), 1)\npR5 = plot(showRib ? r5 : na, \"Ribbon slow\", color.new(ribC, 40), 1)\nfill(pR0, pR1, color.new(ribC, 62), \"Cloud 1\")\nfill(pR1, pR2, color.new(ribC, 70), \"Cloud 2\")\nfill(pR2, pR3, color.new(ribC, 76), \"Cloud 3\")\nfill(pR3, pR4, color.new(ribC, 82), \"Cloud 4\")\nfill(pR4, pR5, color.new(ribC, 87), \"Cloud 5\")\n\nvolOk = not hasVol or volume >= nz(volAvg[1]) * volMult\ngrade = 0\nif rawBuy or rawSell\n    d = rawBuy ? 1 : -1\n    trendOk = trendFlt == \"Ribbon\" ? ribDir == d : trendFlt == \"EMA 200\" ? (d > 0 ? close > ema : close < ema) : true\n    htfOk = htfDir == d\n    grade := not volOk or not trendOk ? 0 : htfOk ? 2 : 1\n\nminGrade = sigMode == \"Strong only\" ? 2 : sigMode == \"Normal + Strong\" ? 1 : 0\nsigBuy = rawBuy and grade >= minGrade\nsigSell = rawSell and grade >= minGrade\nstrongBuy = sigBuy and grade == 2\nstrongSell = sigSell and grade == 2\n\n// Plot signals\nplotshape(showSig and sigBuy, title=\"Buy Signal\", style=shape.triangleup, location=location.belowbar, color=strongBuy ? bullC : color.new(bullC, 50))\nplotshape(showSig and sigSell, title=\"Sell Signal\", style=shape.triangledown, location=location.abovebar, color=strongSell ? bearC : color.new(bearC, 50))\n\nplot(showLine ? ts : na, \"Trailing line\", utDir > 0 ? color.new(bullC, 30) : color.new(bearC, 30), 1)\n\n// Trend candles\ntrendC = isGrey ? greyC : utDir > 0 ? bullC : bearC\nbarcolor(colorBars ? trendC : na)\n\n// Targets & Stop\nrisk = slAtr * atr14\nentryPrice = ta.valuewhen(sigBuy or sigSell, close, 0)\nstopLevel = entryPrice - (sigBuy ? risk : -risk)\ntarget1 = entryPrice + (sigBuy ? risk : -risk) * tpStep\ntarget2 = entryPrice + (sigBuy ? risk : -risk) * tpStep * 2\ntarget3 = entryPrice + (sigBuy ? risk : -risk) * tpStep * 3\n\nplot(showTP and sigBuy, title=\"Stop\", style=plot.style_cross, color=color.red)\nplot(showTP and sigBuy, title=\"Target 1\", style=plot.style_cross, color=color.green)\nplot(showTP and sigBuy, title=\"Target 2\", style=plot.style_cross, color=color.lime)\nplot(showTP and sigBuy, title=\"Target 3\", style=plot.style_cross, color=color.olive)\n\n// Strategy entries/exits\nif sigBuy\n    strategy.entry(\"L\", strategy.long)\n    strategy.exit(\"L Stop\", stop=stopLevel)\n    strategy.exit(\"L TP1\", limit=target1)\n    strategy.exit(\"L TP2\", limit=target2)\n    strategy.exit(\"L TP3\", limit=target3)\n\nif sigSell\n    strategy.entry(\"S\", strategy.short)\n    strategy.exit(\"S Stop\", stop=stopLevel)\n    strategy.exit(\"S TP1\", limit=target1)\n    strategy.exit(\"S TP2\", limit=target2)\n    strategy.exit(\"S TP3\", limit=target3)\n\n// Market structure (BOS / CHoCH)\nph = ta.pivothigh(high, swLen, swLen)\npl = ta.pivotlow(low, swLen, swLen)\n\nvar shLv = na\nvar shBar = na\nvar shUsed = true\nvar slwLv = na\nvar slwBar = na\nvar slwUsed = true\nvar msDir = 0\n\nif not na(ph)\n    shLv := ph\n    shBar := bar_index - swLen\n    shUsed := false\nif not na(pl)\n    slwLv := pl\n    slwBar := bar_index - swLen\n    slwUsed := false\n\nif close > shLv and not shUsed\n    isC = msDir == -1\n    plotshape(true, title=isC ? \"CHoCH\" : \"BOS\", style=shape.diamond, location=location.abovebar, color=isC ? bearC : bullC)\n    msDir := 1\n    shUsed := true\nif close < slwLv and not slwUsed\n    isC = msDir == 1\n    plotshape(true, title=isC ? \"CHoCH\" : \"BOS\", style=shape.diamond, location=location.belowbar, color=isC ? bearC : bullC)\n    msDir := -1\n    slwUsed := true\n\n// Auto trendlines + pattern break\ntph = ta.pivothigh(high, tlLen, tlLen)\ntpl = ta.pivotlow(low, tlLen, tlLen)\n\nvar h1 = na\nvar h1b = na\nvar l1 = na\nvar l1b = na\n\nif not na(tph)\n    h1 := tph\n    h1b := bar_index - tlLen\nif not na(tpl)\n    l1 := tpl\n    l1b := bar_index - tlLen\n\n// Dashboard info\nlastSig = \"\u2014\"\nif sigBuy\n    lastSig := strongBuy ? \"Strong Buy\" : \"Buy\"\nif sigSell\n    lastSig := strongSell ? \"Strong Sell\" : \"Sell\"\n\n// Plot dashboard info as text\nplot(showTbl, title=\"Signal\", style=plot.style_columns, color=lastSig == \"Buy\" ? bullC : lastSig == \"Sell\" ? bearC : textC)\nplot(showTbl, title=\"Trend\", style=plot.style_columns, color=utDir > 0 ? bullC : utDir < 0 ? bearC : textC)\nplot(showTbl, title=\"Structure\", style=plot.style_columns, color=msDir > 0 ? bullC : msDir < 0 ? bearC : textC)\nplot(showTbl, title=\"Market\", style=plot.style_columns, color=isGrey ? greyC : ribDir > 0 ? bullC : bearC)";

/** deterministic chop: swings deep enough to flip the 3×ATR trail */
function makeBars(n: number): ScriptBar[] {
  const bars: ScriptBar[] = [];
  let price = 100;
  for (let i = 0; i < n; i++) {
    const phase = Math.sin(i / 9) * 15 + Math.sin(i / 23) * 10 + Math.sin(i / 5) * 2;
    const o = price;
    const c = 100 + phase + i * 0.03;
    const h = Math.max(o, c) + 0.8 + Math.abs(Math.sin(i / 3)) * 1.2;
    const l = Math.min(o, c) - 0.8 - Math.abs(Math.cos(i / 4)) * 1.2;
    bars.push({ ts: i * 14_400_000, o, h, l, c, v: 500 + Math.abs(Math.sin(i / 7)) * 900, tb: 250 + Math.abs(Math.sin(i / 7)) * 400 });
    price = c;
  }
  return bars;
}

describe('AIO Toolkit port (verified AI translation of the Pine v6 script)', () => {
  const bars = makeBars(300);

  it('compiles clean and runs as a strategy', () => {
    const r = runScript(AIO_TOOLKIT_PORT, bars, { inputs: {} });
    expect(r.ok).toBe(true);
    expect(r.kind).toBe('strategy');
    expect(r.title.length).toBeGreaterThan(0);
  });

  it('renders the ported visuals: ribbon plots, signal shapes, candle coloring', () => {
    const r = runScript(AIO_TOOLKIT_PORT, bars, { inputs: {} });
    expect(r.ok).toBe(true);
    expect(r.plots.length).toBeGreaterThanOrEqual(6); // ribbon stack + trailing line + dashboard columns
    expect(r.shapes.length).toBeGreaterThanOrEqual(2); // buy/sell marks
    expect(r.barColors).not.toBeNull(); // colorBars trend candles
  });

  it('backtests with real fills and sane stats on a choppy window', () => {
    const r = runScript(AIO_TOOLKIT_PORT, bars, { inputs: {} });
    expect(r.ok).toBe(true);
    if (!r.ok || r.kind !== 'strategy' || !r.backtest) return;
    expect(r.backtest.trades.length).toBeGreaterThan(0);
    const s = r.backtest.stats;
    expect(Number.isFinite(s.netProfitPct)).toBe(true);
    expect(s.winRate).toBeGreaterThanOrEqual(0);
    expect(s.winRate).toBeLessThanOrEqual(100);
    expect(Number.isFinite(s.maxDrawdownPct)).toBe(true);
    expect(Number.isFinite(s.sharpe)).toBe(true);
    expect(s.maxDrawdownPct).toBeLessThanOrEqual(100);
  });
});

// ── engine capabilities the AIO port depends on ────────────────────────────

describe('engine capabilities proven by the AIO port', () => {
  const bars = makeBars(120);

  it('recursive var re-assignment accumulates bar-over-bar (UT-bot pattern)', () => {
    const r = runScript(
      `indicator("rec", overlay=false)
var ts = na
prevTs = nz(ts, 0)
ts := prevTs + 1
plot(ts, "ts")`,
      bars,
      { inputs: {} },
    );
    expect(r.ok).toBe(true);
    const ts = r.plots.find((p) => p.title === 'ts')?.data ?? [];
    expect(ts[0]).toBeCloseTo(1); // nz(na, 0) + 1 at bar 0
    expect(ts[1]).toBeCloseTo(2);
    expect(ts[10]).toBeCloseTo(11);
  });

  it('hex color literals work everywhere Pine uses them', () => {
    const r = runScript(
      `indicator("hex", overlay=true)
greyC = #6b6f7a
up = close > ta.ema(close, 20)
plotcandle(open, high, low, close, "candles", color = up ? #00e676 : #ff2e55)
plot(ta.ema(close, 20), "ema", color.new(#2f6b70, 40), 2)
bgcolor(up ? #00e67680 : na)`,
      bars,
      { inputs: {} },
    );
    expect(r.ok).toBe(true);
    expect(r.plots.length).toBe(2);
  });

  it('string equality on input.string mode-switches', () => {
    const r = runScript(
      `indicator("modes", overlay=false)
m = input.string("Normal + Strong", "Mode", ["Strong only", "Normal + Strong", "All"])
v = m == "Normal + Strong" ? 1 : m == "Strong only" ? 2 : 0
plot(v, "v")`,
      bars,
      { inputs: {} },
    );
    expect(r.ok).toBe(true);
    const v = r.plots.find((p) => p.title === 'v')?.data ?? [];
    expect(v.every((x) => x === 1)).toBe(true);
  });

  it('ta.dmi returns the +DI/-DI/ADX tuple', () => {
    const r = runScript(
      `indicator("dmi", overlay=false)
[dip, dim, adxV] = ta.dmi(14, 14)
plot(dip, "pdi")
plot(dim, "mdi")
plot(adxV, "adx")`,
      bars,
      { inputs: {} },
    );
    expect(r.ok).toBe(true);
    expect(r.plots.length).toBe(3);
    const adx = r.plots.find((p) => p.title === 'adx')?.data ?? [];
    const finite = adx.filter((x) => Number.isFinite(x));
    expect(finite.length).toBeGreaterThan(0);
    for (const x of finite) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(100);
    }
  });

  it('int()/float() casts and wrapped multi-line calls', () => {
    const r = runScript(
      `indicator("casts", overlay=false)
rStep = (34 - 13) / 5.0
n = int(math.round(rStep))
x = float(2.5)
plot(ta.ema(close, 13 + n),
     "ema",
     #6b6f7a,
     2)
plot(x, "const")`,
      bars,
      { inputs: {} },
    );
    expect(r.ok).toBe(true);
    expect(r.plots.length).toBe(2);
  });

  it('str.tostring renders numbers/series (Pine dashboard text)', () => {
    const r = runScript(
      `indicator("str", overlay=false)
atr = ta.atr(14)
txt = "ATR: " + str.tostring(atr)
v = str.tostring(3.14159)
plot(str.tostring(2) == "2" ? 1 : 0, "int-text")`,
      bars,
      { inputs: {} },
    );
    expect(r.ok).toBe(true);
    const p = r.plots.find((pl) => pl.title === 'int-text')?.data ?? [];
    expect(p.every((x) => x === 1)).toBe(true);
  });
});
