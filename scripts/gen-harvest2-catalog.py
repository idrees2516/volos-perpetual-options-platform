#!/usr/bin/env python3
"""Generate src/lib/pinewasm/scripts/harvest2.ts — the Harvest 2.0 catalog.

Reads tool-results/harvest2-verify.json + the raw files under /tmp/pinemin2,
applies the curation (licensed repos, verified shippable), and emits
PineLibraryScript entries with full provenance — same conventions as round 1's
gen-web-catalog.py (best-window stats in the description, migrated flag,
concept line from the file's leading comment block).
"""
import json
import re

FINAL = json.load(open('tool-results/harvest2-verify.json'))
RESULTS = {(r['title'], r['kind']): r for r in FINAL['results']}
PREPARED = json.load(open('tool-results/harvest2-prepared.json'))
ROOT = '/tmp/pinemin2'

REPO_META = {
    'casoon-pine-scripts': {'url': 'https://github.com/casoon/pine-scripts', 'author': 'WavesUnchained / casoon', 'license': 'MIT'},
    'pinescript-strategies': {'url': 'https://github.com/Alorse/pinescript-strategies', 'author': 'Alorse', 'license': 'MPL-2.0 (file headers)'},
    'thestrat-suite': {'url': 'https://github.com/345-strategies/thestrat-suite', 'author': '345 Strategies', 'license': 'MPL-2.0'},
    'tradingview-pinescript-lab': {'url': 'https://github.com/mitchell-917/tradingview-pinescript-lab', 'author': 'mitchell-917', 'license': 'MIT'},
    'tradingview-pine-scripts': {'url': 'https://github.com/piecioshka/tradingview-pine-scripts', 'author': 'Piotr Kowalski', 'license': 'MIT'},
    'Quant-Edge-Indicators': {'url': 'https://github.com/Ahmed-GoCode/Quant-Edge-Indicators', 'author': 'Ahmed (Quant-Edge)', 'license': 'MPL-2.0'},
    'CT-Pine-Scripts': {'url': 'https://github.com/chris-c-thomas/CT-Pine-Scripts', 'author': 'Chris Thomas', 'license': 'MIT'},
    'tsb-strategies': {'url': 'https://github.com/TradingSignalBot/tradingview-strategies', 'author': 'TradingSignalBot', 'license': 'MIT'},
    'Strategies-in-Pine-Script-v6': {'url': 'https://github.com/JoelPasapera/Strategies-in-Pine-Script-v6', 'author': 'Joel Pasapera', 'license': 'Apache-2.0'},
    'quant-pine': {'url': 'https://github.com/LouisLetcher/quant-pine', 'author': 'Louis Letcher', 'license': 'MIT'},
    'pinescript-contra-pivot-supertrend-fade-strategy': {'url': 'https://github.com/jayadevrana/pinescript-contra-pivot-supertrend-fade-strategy', 'author': 'Jayadev Rana', 'license': 'MIT'},
}

STRAT_SELECTION = [
    'RSI Mean Reversion Strategy [Lab]',
    'Session Breakout Strategy [Lab]',
    'Daily Loss Limit [Lab]',
    'Fixed-Fraction Sizing Example [Lab]',
    'Time and schedule',
    'Fibonacci strategy',
    'Swing strategy',
    'Estrategia EMA and BARS',
    'Breakout Strategy',
    'Stocks - Inside Day Strategy',
]

IND_SELECTION = [
    'Momentum Trajectory [WavesUnchained]',
    'Vein: Trend [WavesUnchained]',
    'Vein: Exhaustion [WavesUnchained]',
    'Market Pressure Scale [WavesUnchained]',
    'Elder Ray Pressure Engine [WavesUnchained]',
    'Williams %R Advanced [WavesUnchained]',
    'Commodity FlowTrend [WavesUnchained]',
    'Relative Strength Line [WavesUnchained]',
    'Structure Break Risk [WavesUnchained]',
    'Kestrel Swing Structure [WavesUnchained]',
    'Fib Reaction Memory [WavesUnchained]',
    'Trend Persistence Score [WavesUnchained]',
    'Markov State Engine [WavesUnchained]',
    'Adaptive Arithmetic Candles [WavesUnchained]',
    'session-open-line',
    'envelopes',
    '3x-ma',
    'Session High/Low Indicator [Lab]',
    'trend-compass-daily',
    'Candle Percent Volatility [Alorse]',
    'RSI Multilayer Entry',
]


def find_result(title, kind):
    if (title, kind) in RESULTS:
        return RESULTS[(title, kind)]
    for (k, kd), v in RESULTS.items():
        if kd == kind and k.startswith(title[:40]):
            return v
    return None


def extract_about(code):
    lines = code.split('\n')
    comments = []
    for l in lines[:40]:
        s = l.strip()
        if s.startswith('//'):
            body = s.lstrip('/ ').strip()
            if not body:
                continue
            if re.search(r'license|mozilla|apache|copyright|©|http|version|author|build|v\d+\.\d|copy this file|note:', body, re.I):
                continue
            if re.match(r'^[-–—]{2,}|.*\b(input|constants|cálculo|function)\b.*', body, re.I) and len(body) < 70:
                continue
            if re.match(r'^\d+\.\s', body):
                continue
            if re.match(r'^[=\-_*#\s]+$', body):
                continue
            if body.upper() == body and len(body) < 30:
                continue
            if len(body) >= 30 and len(body.split()) >= 6 and not body.endswith(':'):
                comments.append(body)
        elif comments:
            break
        if len(comments) >= 2:
            break
    if comments:
        return ' '.join(comments).replace(' - ', ' — ').lstrip('-— ').strip()[:220]
    return None


def ts_str(s):
    # normalize CRLF/CR → LF first (raw \r inside a TS string literal is a syntax error)
    s = s.replace('\r\n', '\n').replace('\r', '\n')
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n').replace('`', '\\`') + '"'


def make_entry(res, kind):
    title = res['title']
    repo = res['repo']
    meta = REPO_META[repo]
    prep_entry = PREPARED.get(res['file'])
    raw = prep_entry['code'] if prep_entry else open(f"{ROOT}/{res['file']}", encoding='utf-8', errors='replace').read()
    if prep_entry and prep_entry.get('fromVersion') and prep_entry['fromVersion'] < 6:
        migrated = f"v{prep_entry['fromVersion']}"
    about_src = prep_entry['code'] if prep_entry else raw

    migrated = 'v4' if res.get('version') == 4 else ('v5' if res.get('version') == 5 else None)
    about = extract_about(about_src)

    if kind == 'strategy':
        runs = res.get('runs', {})
        ok_runs = [(k, v) for k, v in runs.items() if v.get('ok')]
        best_k, best = sorted(ok_runs, key=lambda kv: -kv[1]['trades'])[0]
        tf = best_k.split('-')[1]
        wr = best.get('wr')
        wr_s = f", {wr:.0f}% win rate" if wr is not None else ""
        stats = (f"best window {best_k.replace('-', ' ')}: {best['trades']} trades, "
                 f"{best['net']:+.1f}% net{wr_s}")
        desc = f"{title} — pulled from the public web harvest (round 2), auto-migrated to Pine v6 and verified on real venue bars — {stats}."
        if about:
            desc = f"{title} — {about} — verified on real venue bars: {stats}."
    else:
        tf = '1h'
        desc = f"{title} — signal indicator from the public web harvest (round 2), compile- and plot-verified on real venue bars."
        if about:
            desc = f"{title} — {about} — compile- and plot-verified on real venue bars."

    web = {
        'url': meta['url'],
        'author': meta['author'],
        'license': meta['license'],
        'path': res['path'],
    }
    if migrated:
        web['migratedFrom'] = migrated

    web_s = ', '.join(f'{k}: {ts_str(v)}' for k, v in web.items())
    code_s = ts_str(raw)
    pref = f'\n    preferredTf: "{tf}",' if tf else ''
    return f'''  {{
    name: {ts_str(title)},
    category: "{'web-strategies-2' if kind == 'strategy' else 'web-indicators-2'}",
    kind: {ts_str(kind)},
{pref}
    description: {ts_str(desc)},
    web: {{ {web_s} }},
    code: {code_s},
  }},'''


out = ['''/**
 * From the Web, round 2 — the second internet-mined Pine catalog batch.
 *
 * Harvested from NEW public sources (the casoon/WavesUnchained v6 refresh,
 * JoelPasapera's v6 strategies, mitchell-917's pine lab, Louis Letcher's
 * quant-pine plus fresh drops from the round-1 repos) — every entry from a
 * LICENSED repo (MIT / MPL-2.0 / Apache-2.0; GPL and CC-NC sources excluded),
 * pulled through the import pipeline (auto-migration v4/v5 → v6,
 * exit-persistence repair, engine normalization) and VERIFIED on real venue
 * bars before shipping. Strategies only made the cut when they compiled,
 * traded, and closed positions honestly on at least one dataset — no
 * same-bar round trips, no positions held to the last bar.
 *
 * Provenance + license travel with every script (the `web` field); the
 * harvest/verify pipeline lives in scripts/ (harvest2-inventory.py →
 * harvest2-verify.mjs → gen-harvest2-catalog.py) so the batch regenerates.
 */
import type { PineLibraryScript } from "../library";

export const HARVEST2_STRATEGY_SCRIPTS: PineLibraryScript[] = [''']

for t in STRAT_SELECTION:
    res = find_result(t, 'strategy')
    if not res:
        raise SystemExit(f'MISSING strategy: {t}')
    out.append(make_entry(res, 'strategy'))

out.append('''];

export const HARVEST2_INDICATOR_SCRIPTS: PineLibraryScript[] = [''')

for t in IND_SELECTION:
    res = find_result(t, 'indicator')
    if not res:
        raise SystemExit(f'MISSING indicator: {t}')
    out.append(make_entry(res, 'indicator'))

out.append('];\n')

open('src/lib/pinewasm/scripts/harvest2.ts', 'w').write('\n'.join(out))
print(f'harvest2.ts written: {len(STRAT_SELECTION)} strategies + {len(IND_SELECTION)} indicators')
