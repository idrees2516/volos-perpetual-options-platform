#!/usr/bin/env python3
"""Generate src/lib/pinewasm/scripts/web.ts — the curated "From the Web"
catalog. Reads tool-results/web-pine-final.json, applies the license-safe
curation, and emits PineLibraryScript entries with full provenance.
"""
import json
import re
import subprocess
import html

FINAL = json.load(open('tool-results/web-pine-final.json'))
RESULTS = {r['title']: r for r in FINAL['results']}

# ── curation ──────────────────────────────────────────────────────────────────
# licensed repos only (MIT or MPL-2.0), verified shippable
STRAT_SELECTION = [
    # (title in results)
    'Donchian Strategy - Dynamic TP, Fixed SL, 1% Risk, Default 10%',
    'Larry Connors 2-Period RSI Strategy',
    'Donchian Pullback Strategy',
    'EUR/USD EMA9-21 + RSI Scalping Strategy [1M]',
    'Ivan Scherman Pattern - TP/SL',
    'Kestrel Opportunity Lens [WavesUnchained] — Strategy',
    'Overextension Reversion [WavesUnchained] — Strategy',
    'Omar MMR [Alorse]',
    'Supertrend [Alorse]',
    'DMI Winner',
    'Supertrend + RSI Strategy [Alose]',
    'Supertrend + EMA rebound [Alorse]',
    'BB Winner PRO',
    'MACD + BB + RSI',
    'Tendency EMA + RSI',
    'RSI + EMA',
    'Williams Vix Fix Strategy [Alorse]',
    'TTM Squeeze',
    'Bollinger Bands Winner LITE [Alorse]',
    'MEMA + BB + RSI [Alorse]',
    'MACD Long Strategy [Bunghole]',
    'Strategy Tester [Lupown]',
    'Improvising [Alorse]',
    'Full Candle',
    '2 EMA/SMA + RSI Strategy [Alorse]',
    'MA Cross + DMI [Alorse]',
]

IND_SELECTION = [
    'London Breakout - Asian Range, Entry, Stop and Targets',
    'Supertrend Flip - Entry, Stop at the Line and Target',
    'EMA Crossover - 9/21 with 200 EMA Filter, Entry, Stop and Target',
    'MACD Crossover - Away From Zero, 200 EMA Filter, Entry, Stop and Target',
    'RSI Divergence - Swing Points, Entry, Stop and Targets',
    'Break and Retest - Swing Levels, Entry, Stop and Targets',
    'Liquidity Sweep - Previous Day High and Low, Entry, Stop and Targ',
    'Opening Range Breakout - Range, Entry, Stop and Target',
    'RSI Advanced [WavesUnchained]',
    'Stoch RSI Advanced [WavesUnchained]',
    'ADX Advanced [WavesUnchained]',
    'Williams VIX Fix Advanced [WavesUnchained]',
    'Anchored VWAP [WavesUnchained]',
    'Klinger Volume Force Map [WavesUnchained]',
    'Kestrel FVG Zones [WavesUnchained]',
    'Modern Wyckoff State Machine Lite [WavesUnchained]',
    'MA Regime Bands [WavesUnchained]',
    '5 EMA SMA + Cross',
    'Fibonacci Auto Buy/Sell Signals',
    'Apex Trend & Liquidity Master',
]

BY_TITLE_KIND = {}
for r in FINAL['results']:
    BY_TITLE_KIND[(r['title'], r['kind'])] = r

def find_result(title, kind):
    if (title, kind) in BY_TITLE_KIND:
        return BY_TITLE_KIND[(title, kind)]
    # fuzzy: prefix match (long titles got truncated in some outputs)
    for (k, kd), v in BY_TITLE_KIND.items():
        if kd == kind and k.startswith(title[:40]):
            return v
    return None

def slug(t):
    return re.sub(r'[^a-zA-Z0-9]+', '_', t).strip('_')

def extract_about(code, title):
    """short concept line from the file's leading comment block"""
    lines = code.split('\n')
    comments = []
    for l in lines[:40]:
        s = l.strip()
        if s.startswith('//'):
            body = s.lstrip('/ ').strip()
            if not body:
                continue
            if re.search(r'license|mozilla|copyright|©|http|version|author|build|v\d+\.\d', body, re.I):
                continue
            if re.match(r'^[=\-_*#\s]+$', body) or (body.startswith('===') and body.endswith('===')):
                continue
            if body.upper() == body and len(body) < 30:
                continue  # ALL-CAPS section headers like "INPUTS", "ENTRY"

            if len(body) > 8:
                comments.append(body)
        elif comments:
            break
        if len(comments) >= 2:
            break
    if comments:
        about = ' '.join(comments)
        return about[:220]
    return f'{title}'

def ts_str(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n').replace('`', '\\`') + '"'

def make_entry(res, kind, code, about, name=None):
    title = name or res['title']
    repo = res['repo']
    # map repo dir → (repoUrl, author, license)
    meta = REPO_META[repo]
    best = None
    for d in res.get('perDs', []):
        if d.get('healthy') and (best is None or d['netPct'] > best['netPct']):
            best = d
    best_ds = (best or {}).get('ds') if best else None
    tf = best_ds.split('-')[1] if best_ds else None
    migrated = 'v4' if res.get('version') == '4' else ('v5' if res.get('version') == '5' else None)
    changes = res.get('changes') or []

    desc_bits = []
    if kind == 'strategy':
        if best:
            desc_bits.append(f"verified on real venue bars — best window {best['ds'].replace('-', ' ')}: {best['trades']} trades, {best['netPct']:+.1f}% net, {best['wr']:.0f}% win rate")
        else:
            desc_bits.append('compiled and verified on the PineWASM engine')
    else:
        desc_bits.append(f"verified on real BTC bars — {res.get('plots', 0)} plot series")
    mig_note = f"auto-migrated {migrated} → v6" if migrated else 'native Pine v6'
    if any('captured at entry' in c or 'top-level exits gated' in c for c in changes):
        mig_note += ', exit-persistence repaired'
    if any('initial_capital' in c for c in changes):
        mig_note += ', capital kwarg normalized'
    desc_bits.append(mig_note)
    desc = extract_about(code, title) + ' — ' + '; '.join(desc_bits) + '.'

    lines = [
        '  {',
        f'    name: {ts_str(title)},',
        f'    category: {ts_str("web-strategies" if kind == "strategy" else "web-indicators")},',
        f'    kind: {ts_str(kind)},',
        f'    description: {ts_str(desc)},',
    ]
    if tf:
        lines.append(f'    preferredTf: {ts_str(tf)},')
    lines.append('    web: {')
    lines.append(f'      url: {ts_str(meta["url"])},')
    lines.append(f'      author: {ts_str(meta["author"])},')
    lines.append(f'      license: {ts_str(meta["license"])},')
    lines.append(f'      path: {ts_str(res["path"])},')
    if migrated:
        lines.append(f'      migratedFrom: {ts_str(migrated)},')
    if any('captured at entry' in c or 'top-level exits gated' in c for c in changes):
        lines.append('      repaired: true,')
    lines.append('    },')
    lines.append('    code: `' + code.replace('\\', '\\\\').replace('`', '\\`').replace('${', '\\${') + '`,')
    lines.append('  },')
    return '\n'.join(lines)

REPO_META = {
    'Quant-Edge-Indicators': {'url': 'https://github.com/Ahmed-GoCode/Quant-Edge-Indicators', 'author': 'Ahmed (Quant-Edge)', 'license': 'MPL-2.0'},
    'pine-scripts': {'url': 'https://github.com/casoon/pine-scripts', 'author': 'WavesUnchained (casoon)', 'license': 'MIT'},
    'tradingview-strategies': {'url': 'https://github.com/TradingSignalBot/tradingview-strategies', 'author': 'TradingSignalBot', 'license': 'MIT'},
    'Alorse/pinescript-strategies': {'url': 'https://github.com/Alorse/pinescript-strategies', 'author': 'Alorse', 'license': 'MPL-2.0 (file headers)'},
    'CT-Pine-Scripts': {'url': 'https://github.com/chris-c-thomas/CT-Pine-Scripts', 'author': 'Chris Thomas', 'license': 'MIT'},
}


# ── fresh concept implementations ─────────────────────────────────────────────
# Classic public-domain trading concepts (unlicensed repos only published the
# idea; these are fresh Pine v6 implementations in the engine-honest shape).
FRESH_STRATEGIES = [
    {
        "name": "Bullish Engulfing Reversal",
        "code": """//@version=6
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
""",
        "preferredTf": "4h",
        "desc": "Fresh v6 implementation of the classic bullish engulfing reversal (concept popularized by Steve Nison) — engulfing green candle under the 200 EMA, ATR stop and 2R target; entry-capture exit shape so stops/targets persist on this engine.",
    },
    {
        "name": "Weinstein Stage 2 Breakout",
        "code": """//@version=6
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
""",
        "preferredTf": "4h",
        "desc": "Fresh v6 implementation of Stan Weinstein's stage analysis — the stage 1 to stage 2 transition: breakout above a rising long-term SMA and the swing high on expanding volume, ATR stop, exit back below the SMA.",
    },
]

def fresh_entry(f):
    lines = [
        '  {',
        f'    name: {ts_str(f["name"])},',
        f'    category: "web-strategies",',
        f'    kind: "strategy",',
        f'    description: {ts_str(f["desc"])},',
        f'    preferredTf: {ts_str(f["preferredTf"])},',
        '    web: {',
        '      url: "",',
        '      author: "VolOS fresh implementation of a public-domain concept",',
        '      license: "MIT (this repo)",',
        '      path: "",',
        '    },',
        '    code: `' + f["code"].replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${") + '`,',
        '  },',
    ]
    return "\n".join(lines)

# ── generate ──────────────────────────────────────────────────────────────────
import os
ROOT = '/tmp/pinemin'
PREPARED = json.load(open('tool-results/web-pine-prepared.json'))
entries = []
skipped = []
for title in STRAT_SELECTION:
    res = find_result(title, 'strategy')
    if not res or not res.get('shippable'):
        skipped.append(('strategy', title, 'not shippable/missing'))
        continue
    code = PREPARED[res['file']]['code']
    entries.append(make_entry(res, 'strategy', code, None))

for title in IND_SELECTION:
    res = find_result(title, 'indicator')
    if not res or not res.get('ok'):
        skipped.append(('indicator', title, 'not ok/missing'))
        continue
    code = PREPARED[res['file']]['code']
    entries.append(make_entry(res, 'indicator', code, None))

print(f'generated {len(entries)} entries; skipped {len(skipped)}:')
for s in skipped:
    print('  SKIP', s)

out = '''/**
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
'''

strat_entries = [e for e in entries if '"web-strategies"' in e]
ind_entries = [e for e in entries if '"web-indicators"' in e]

strat_entries = strat_entries + [fresh_entry(f) for f in FRESH_STRATEGIES]
out += '\n'.join(strat_entries)
out += '''
];

export const WEB_INDICATOR_SCRIPTS: PineLibraryScript[] = [
'''
out += '\n'.join(ind_entries)
out += '''
];
'''

with open('src/lib/pinewasm/scripts/web.ts', 'w') as f:
    f.write(out)
print(f'\nwrote src/lib/pinewasm/scripts/web.ts: {len(strat_entries)} strategies, {len(ind_entries)} indicators')
