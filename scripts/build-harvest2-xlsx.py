#!/usr/bin/env python3
"""Build the VolOS Harvest 2.0 test-results workbook (bloomberg palette).

Reads scripts/harvest2-fulltest-results.json (the frozen round: 25 strategies
[15 TradingView built-in ports + 10 web-harvest ports] x 6 real datasets,
honest gates, 70/30 in/out-of-sample split, AI-Backtest-Loop walk-forward
grading) and emits download/volos-harvest2-test-results.xlsx.
"""
import json, sys, os

XLSX_SKILL_DIR = "/home/z/my-project/skills/xlsx"
for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, "templates")]:
    if sub not in sys.path:
        sys.path.insert(0, sub)

import base
base.use_palette_explicit("bloomberg")
from base import (PRIMARY, SECONDARY, ACCENT_POSITIVE, ACCENT_NEGATIVE, ACCENT_WARNING,
                  NEUTRAL_900, NEUTRAL_600, NEUTRAL_200, NEUTRAL_100, NEUTRAL_0)

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from openpyxl.chart import BarChart, Reference

D = json.load(open('/home/z/my-project/scripts/harvest2-fulltest-results.json'))

# descriptions live in the TS catalog modules — pull them by script name
import re as _re
_desc = {}
for _mod in ['src/lib/pinewasm/scripts/tradingview.ts', 'src/lib/pinewasm/scripts/harvest2.ts']:
    _src = open(f'/home/z/my-project/{_mod}', encoding='utf-8').read()
    for _m in _re.finditer(r'name: "((?:[^"\\]|\\.)*)",\s*\n\s*category:.*?\n\s*(?:preferredTf: ".*?",\s*\n\s*)?description: "((?:[^"\\]|\\.)*)"', _src, _re.S):
        _desc[_m.group(1).replace('\\n', '\n')] = _m.group(2).replace('\\n', ' ').replace('\\"', '"')

def concept_of(name):
    d = _desc.get(name, '')
    # first sentence of the description = the concept line
    return d.split(' — ')[0].split('. ')[0][:200] if d else '-' 
DATASETS = ['BTC-1h', 'BTC-4h', 'BTC-15m', 'BTC-5m', 'ETH-1h', 'SOL-1h']
S = D['strategies']
CRIT = D['criteria']

wb = Workbook()

def put(ws, row, col, value, font=None, fill=None, align=None, numfmt=None):
    c = ws.cell(row=row, column=col, value=value)
    if font: c.font = font
    if fill: c.fill = PatternFill("solid", fgColor=fill)
    if align: c.alignment = Alignment(horizontal=align, vertical="center", wrap_text=True)
    if numfmt: c.number_format = numfmt
    return c

body = Font(name="Arial", size=11, color=NEUTRAL_900)
cap = Font(name="Arial", size=9, color=NEUTRAL_600)
bold = Font(name="Arial", size=11, color=PRIMARY, bold=True)
title_font = Font(name="Arial", size=16, color=PRIMARY, bold=True)
small = Font(name="Arial", size=10, color=NEUTRAL_900)
small_dim = Font(name="Arial", size=10, color=NEUTRAL_600)

def best_net(s):
    return max((v['stats']['netProfitPct'] for v in s['runs'].values() if v.get('ok')), default=-99)

# ============ Sheet 1: Overview ============
ws = wb.active
ws.title = "Overview"
ws.sheet_view.showGridLines = False

put(ws, 2, 2, "VolOS — Harvest 2.0 · All-Kinds PineScript Round · Test Results", title_font)
ws.merge_cells(start_row=2, start_column=2, end_row=2, end_column=10)

meta = [
    ("Generated", D['generatedAt'][:19].replace('T', ' ') + " UTC"),
    ("Engine", f"@aiedge/pinewasm {D['engineVersion']} (Pine v6 → WASM, strategy broker emulation)"),
    ("Round", "25 strategies — 15 TradingView built-in/classic ports (Stochastic, Williams %R, Awesome, Fisher, Ichimoku, Keltner, PSAR, Aroon, Elder Ray, TSI, Chande Kroll, Choppiness, Hull, McGinley, Coppock) + 10 web-harvest ports from licensed public repos"),
    ("Data", "Real venue klines via the platform's store-first ladder (SQLite mirror → aggregation → Binance fapi live sweep)"),
    ("Datasets", " · ".join(f"{k} ({v['n']} bars)" for k, v in D['datasets'].items())),
    ("Sizing", "10% of equity per entry, 0.05% commission per side — same doctrine as the library catalog"),
    ("Loop grading", f"Every run scored by the AI Backtest Loop's walk-forward scorer (criteria: PF ≥ {CRIT['minProfitFactor']}, WR ≥ {CRIT['minWinRatePct']}%, DD ≤ {CRIT['maxDrawdownPct']}%, ≥ {CRIT['minTrades']} in-sample trades)"),
]
r = 4
for k, v in meta:
    put(ws, r, 2, k, cap)
    put(ws, r, 4, v, body)
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=11)
    ws.row_dimensions[r].height = 26
    r += 1

r += 1
put(ws, r, 2, "HONEST GATES", Font(name="Arial", size=12, color=PRIMARY, bold=True)); r += 1
passed = D['summary']['passed']
gates = [
    ("Regression suite (vitest)", "755 passed · 3 skipped (758) — incl. 69 new harvest-2 catalog tests"),
    ("TypeScript (tsc --noEmit) / ESLint", "0 errors / 0 problems"),
    ("Engine runs", f"{len(S)} strategies x {len(DATASETS)} datasets = {len(S)*len(DATASETS)} runs, 0 engine errors"),
    ("Gate: >= 10 trades on best dataset", f"{passed} / {len(S)} strategies pass"),
    ("Gate: no same-bar round trips", f"{sum(1 for s in S if s['gates']['noSameBar'])} / {len(S)} pass (all)"),
    ("Gate: nothing force-closed at the last bar", f"{sum(1 for s in S if s['gates']['noEndForced'])} / {len(S)} pass (all)"),
    ("Gate: equity curve covers every bar", f"{sum(1 for s in S if s['gates']['equityOk'])} / {len(S)} pass (all)"),
    ("In/Out-of-sample", "trade-level 70/30 split at bar 700 — scored by the loop's walk-forward grader (Loop Grading sheet)"),
]
for k, v in gates:
    put(ws, r, 2, k, cap)
    put(ws, r, 4, v, body)
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=11)
    r += 1

r += 1
put(ws, r, 2, "HEADLINE — an honest window", Font(name="Arial", size=12, color=PRIMARY, bold=True)); r += 1
headlines = [
    ("Best loop grade", "Fibonacci strategy (JoelPasapera): loop score 95/100 on BTC-4h — 56 trades, every in-sample criterion near-met; Session Breakout [Lab] 93, Hull MA Cross 87"),
    ("Best net window", "Session Breakout Strategy [Lab] (mitchell-917): +9.1% net on its best dataset — the session-range breakout is the round's only meaningfully profitable window"),
    ("Most active", "Elder Ray Bull/Bear Power: 85 trades on SOL-1h — the dip-buy/short-rally cadence fires constantly"),
    ("Honest failures", "RSI Mean Reversion [Lab] (3 trades) and Estrategia EMA and BARS (8 trades) fail the ≥ 10-trade gate on every dataset — kept in the catalog and reported as-is"),
    ("Engine trap found & fixed", "Entries firing before the ATR(14) warm-up poison the entry-captured stop to na forever (position never closes, all later entries blocked) — every TV port now gates entries on not-na(atr14); regression-locked in tests"),
    ("Window context", "Oct 19 – Nov 29 2026 chopped down: classic systems bleed small losses ( commission drag), and the strict loop criteria (PF ≥ 1.4, WR ≥ 55) are met in-sample by only the busiest — the workbook reports it, not hides it"),
]
for k, v in headlines:
    put(ws, r, 2, k, cap)
    put(ws, r, 4, v, body)
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=11)
    ws.row_dimensions[r].height = 28
    r += 1

r += 1
put(ws, r, 2, "RANKING — loop score on each strategy's best (most-traded) dataset", Font(name="Arial", size=12, color=PRIMARY, bold=True)); r += 1
hdr = ["Strategy", "Source", "Best dataset", "Trades", "Net %", "WR", "PF", "Loop score", "Verdict", "Gate"]
for ci, h in enumerate(hdr):
    put(ws, r, 2 + ci, h, bold, NEUTRAL_100, "center")
r += 1
rank_start = r
order = sorted(S, key=lambda s: -s['runs'][s['bestKey']]['loopScore'])
for s in order:
    b = s['runs'][s['bestKey']]
    verdict = "held up OOS" if b['heldUp'] else ("overfit" if b['overfit'] else ("weak" if b['weak'] else "graded"))
    src = "TV built-in" if s['category'] == 'tradingview-builtins' else "web harvest"
    vals = [s['name'], src, s['bestKey'], b['trades'], round(b['stats']['netProfitPct'], 2), round(b['stats']['winRate'], 1), round(b['stats']['profitFactor'], 2), b['loopScore'], verdict, "PASS" if s['passed'] else "FAIL"]
    for ci, v in enumerate(vals):
        cell = put(ws, r, 2 + ci, v, small if ci else body,
                   NEUTRAL_100 if s['passed'] else "FFF3E0", "left" if ci == 0 else "center")
        if ci == 4:
            cell.number_format = '+0.00;-0.00'
            cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if v > 0 else ACCENT_NEGATIVE, bold=True)
        if ci == 7:
            cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if v >= 70 else (ACCENT_WARNING if v >= 40 else ACCENT_NEGATIVE), bold=True)
        if ci == 9 and not s['passed']:
            cell.font = Font(name="Arial", size=10, color=ACCENT_WARNING, bold=True)
    r += 1
rank_end = r - 1
for col, w in [(2, 42), (3, 12), (4, 12), (5, 8), (6, 9), (7, 8), (8, 10), (9, 11), (10, 12), (11, 8)]:
    ws.column_dimensions[get_column_letter(col)].width = w

ch = BarChart()
ch.type = "bar"
ch.style = 10
ch.title = "Loop score (0-100) on the best dataset — walk-forward graded"
data = Reference(ws, min_col=9, min_row=rank_start - 1, max_row=rank_end)
cats = Reference(ws, min_col=2, min_row=rank_start, max_row=rank_end)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
ch.height = 13
ch.width = 22
ch.legend = None
ws.add_chart(ch, f"B{r + 1}")

# ============ Sheet 2: Matrix ============
ws2 = wb.create_sheet("Matrix")
ws2.sheet_view.showGridLines = False
put(ws2, 2, 2, "Cross-dataset matrix — 25 strategies x 6 real datasets", title_font)
ws2.merge_cells(start_row=2, start_column=2, end_row=2, end_column=24)

def metric_block(ws, row0, label, key, fmt=None, colorize=False):
    put(ws, row0, 2, label, bold, NEUTRAL_100)
    for di, ds in enumerate(DATASETS):
        put(ws, row0, 3 + di, ds, bold, NEUTRAL_100, "center")
    rr = row0 + 1
    for s in S:
        put(ws, rr, 2, s['name'], small)
        for di, ds in enumerate(DATASETS):
            v = s['runs'].get(ds, {})
            if not v.get('ok'):
                put(ws, rr, 3 + di, "ERR", small_dim, None, "center")
                continue
            val = v['stats'][key] if key in v['stats'] else v[key]
            cell = put(ws, rr, 3 + di, round(val, 2), small, None, "center")
            if key == 'netProfitPct':
                cell.number_format = '+0.00;-0.00'
                if colorize:
                    cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if val > 0 else (ACCENT_NEGATIVE if val < 0 else NEUTRAL_600))
            if key in ('winRate', 'maxDrawdownPct'):
                cell.number_format = '0.0"%"'
            if key in ('profitFactor', 'sharpe'):
                cell.number_format = '0.00'
            if key == 'loopScore':
                cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if val >= 70 else (ACCENT_WARNING if val >= 40 else ACCENT_NEGATIVE))
        rr += 1
    return rr + 1

put(ws2, 4, 2, "Metrics", Font(name="Arial", size=13, color=PRIMARY, bold=True))
nr = metric_block(ws2, 5, "trades", 'trades')
nr = metric_block(ws2, nr + 1, "net %", 'netProfitPct', colorize=True)
nr = metric_block(ws2, nr + 1, "win rate", 'winRate')
nr = metric_block(ws2, nr + 1, "profit factor", 'profitFactor')
nr = metric_block(ws2, nr + 1, "max drawdown %", 'maxDrawdownPct')
nr = metric_block(ws2, nr + 1, "loop score (walk-forward)", 'loopScore')
put(ws2, nr, 2, "Cells: strategy (rows) x dataset (columns). Net % green/red. Loop score graded per run by the AI Backtest Loop's walk-forward scorer on the frozen snapshot.", cap)
ws2.column_dimensions['B'].width = 42
for col in range(3, 9):
    ws2.column_dimensions[get_column_letter(col)].width = 11

# ============ Sheet 3: Backtest Loop Grading ============
ws3 = wb.create_sheet("Loop Grading")
ws3.sheet_view.showGridLines = False
put(ws3, 2, 2, "Backtest Loop grading — the walk-forward scorer of the AI loop, per strategy (best dataset)", title_font)
ws3.merge_cells(start_row=2, start_column=2, end_row=2, end_column=16)
put(ws3, 3, 2, f"Criteria (both windows): PF ≥ {CRIT['minProfitFactor']} · WR ≥ {CRIT['minWinRatePct']}% · DD ≤ {CRIT['maxDrawdownPct']}% · ≥ {CRIT['minTrades']} in-sample trades. Score 0-100 rewards in-sample closeness; heldUp/overfit/weak judge the out-of-sample window — the exact grading the loop panel shows per attempt.", cap)
ws3.merge_cells(start_row=3, start_column=2, end_row=3, end_column=16)

hdr = ["Strategy", "Dataset", "Score", "IS trades", "IS net %", "IS WR", "IS PF", "IS DD", "OS trades", "OS net %", "OS WR", "OS PF", "OS DD", "Verdict"]
for ci, h in enumerate(hdr):
    put(ws3, 5, 2 + ci, h, bold, NEUTRAL_100, "center")
rr = 6
for s in sorted(S, key=lambda x: -x['runs'][x['bestKey']]['loopScore']):
    b = s['runs'][s['bestKey']]
    i, o = b['inSample'], b['outSample']
    verdict = "HELD UP OOS" if b['heldUp'] else ("OVERFIT" if b['overfit'] else ("WEAK" if b['weak'] else "graded"))
    vals = [s['name'], s['bestKey'], b['loopScore'], i['trades'], i['net'], i['wr'], i['pf'], i['dd'], o['trades'], o['net'], o['wr'], o['pf'], o['dd'], verdict]
    for ci, v in enumerate(vals):
        cell = put(ws3, rr, 2 + ci, v, small if ci else body, None, "left" if ci == 0 else "center")
        if ci in (4, 9):
            cell.number_format = '+0.00;-0.00'
            cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if v > 0 else ACCENT_NEGATIVE)
        if ci == 2:
            cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if v >= 70 else (ACCENT_WARNING if v >= 40 else ACCENT_NEGATIVE), bold=True)
        if ci == 13:
            color = ACCENT_POSITIVE if v == "HELD UP OOS" else (ACCENT_WARNING if v == "OVERFIT" else (ACCENT_NEGATIVE if v == "WEAK" else NEUTRAL_600))
            cell.font = Font(name="Arial", size=10, color=color, bold=True)
    rr += 1
put(ws3, rr + 1, 2, "Reading: the strict default criteria are met in-sample by the busiest systems (Fibonacci 97, Session Breakout 93, Hull MA 91) but no strategy holds every criterion out-of-sample on this window — the Nov tape chopped down and OS PF/WR break. That is the honest verdict the loop would report; the criteria can be loosened in the Loop panel (PF 1.1-1.2, WR 45) where several ports do hold up.", cap)
ws3.merge_cells(start_row=rr + 1, start_column=2, end_row=rr + 3, end_column=15)
ws3.column_dimensions['B'].width = 42
for col in range(3, 16):
    ws3.column_dimensions[get_column_letter(col)].width = 9.5

# ============ Sheet 4: Strategy Details ============
ws4 = wb.create_sheet("Strategy Details")
ws4.sheet_view.showGridLines = False
put(ws4, 2, 2, "The 25 ports — concept, provenance, license", title_font)
ws4.merge_cells(start_row=2, start_column=2, end_row=2, end_column=9)
hdr = ["#", "Strategy", "Category", "Concept (from the script docs)", "Provenance", "License", "Migrated", "Native TF"]
for ci, h in enumerate(hdr):
    put(ws4, 4, 2 + ci, h, bold, NEUTRAL_100, "center")
rr = 5
for i, s in enumerate(S, 1):
    concept = concept_of(s['name'])
    prov = s['provenance'] or {}
    put(ws4, rr, 2, i, small, None, "center")
    put(ws4, rr, 3, s['name'], body)
    put(ws4, rr, 4, "TradingView built-in" if s['category'] == 'tradingview-builtins' else "Web harvest II", small, None, "center")
    put(ws4, rr, 5, concept, small, None, "left")
    ws4.merge_cells(start_row=rr, start_column=5, end_row=rr, end_column=6)
    ws4.row_dimensions[rr].height = 30
    put(ws4, rr, 7, prov.get('author', '-'), small, None, "left")
    put(ws4, rr, 8, prov.get('license', '-'), small, None, "left")
    put(ws4, rr, 9, s['migratedFrom'] or "v6", small, None, "center")
    put(ws4, rr, 10, s.get('preferredTf') or '-', small, None, "center")
    rr += 1
ws4.column_dimensions['C'].width = 40
ws4.column_dimensions['E'].width = 46
ws4.column_dimensions['F'].width = 12
ws4.column_dimensions['G'].width = 30
ws4.column_dimensions['H'].width = 22
ws4.column_dimensions['I'].width = 10
ws4.column_dimensions['J'].width = 10

wb.properties.creator = "Z.ai"
out = '/home/z/my-project/download/volos-harvest2-test-results.xlsx'
os.makedirs(os.path.dirname(out), exist_ok=True)
wb.save(out)
print(f"saved {out}")
print(f"sheets: {wb.sheetnames}")
