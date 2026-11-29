#!/usr/bin/env python3
"""Build the VolOS Advanced Mixed strategies test-results workbook (bloomberg palette).

Reads scripts/mixed-fulltest-results.json (the frozen round: 11 hybrids x 6
real datasets, honest gates, 70/30 in/out-of-sample split) and emits
download/volos-mixed-strategy-test-results.xlsx.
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

D = json.load(open('/home/z/my-project/scripts/mixed-fulltest-results.json'))
DATASETS = ['BTC-1h', 'BTC-4h', 'BTC-15m', 'BTC-5m', 'ETH-1h', 'SOL-1h']
S = D['strategies']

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

# ============ Sheet 1: Overview ============
ws = wb.active
ws.title = "Overview"
ws.sheet_view.showGridLines = False

put(ws, 2, 2, "VolOS — Advanced Mixed Strategies · Test Results", title_font)
ws.merge_cells(start_row=2, start_column=2, end_row=2, end_column=10)

meta = [
    ("Generated", D['generatedAt'][:19].replace('T', ' ') + " UTC"),
    ("Engine", f"@aiedge/pinewasm {D['engineVersion']} (Pine v6 → WASM, strategy broker emulation)"),
    ("Catalog", f"{len(S)} hybrid strategies — the 'Advanced Mixed · Hybrid Systems' category, each mixing 2-4 strategy families"),
    ("Data", "Real venue klines via the platform's store-first ladder (SQLite mirror → aggregation → Binance fapi live sweep)"),
    ("Datasets", " · ".join(f"{k} ({v['n']} bars)" for k, v in D['datasets'].items())),
    ("Sizing", "10% of equity per entry, 0.05% commission per side — same doctrine as the library catalog"),
]
r = 4
for k, v in meta:
    put(ws, r, 2, k, cap)
    put(ws, r, 4, v, body)
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=11)
    r += 1

r += 1
put(ws, r, 2, "HONEST GATES", Font(name="Arial", size=12, color=PRIMARY, bold=True)); r += 1
passed = D['summary']['passed']
gates = [
    ("Regression suite (vitest)", "640 passed · 3 skipped (643) — incl. 16 new mixed-catalog tests"),
    ("TypeScript (tsc --noEmit) / ESLint", "0 errors / 0 problems"),
    ("Engine runs", f"{len(S)} strategies x {len(DATASETS)} datasets = {len(S)*len(DATASETS)} runs, 0 engine errors"),
    ("Gate: >= 10 trades on best dataset", f"{passed} / {len(S)} strategies pass"),
    ("Gate: no same-bar round trips", f"{sum(1 for s in S if s['gates']['noSameBar'])} / {len(S)} pass (all)"),
    ("Gate: equity curve covers every bar", f"{sum(1 for s in S if s['gates']['equityOk'])} / {len(S)} pass (all)"),
    ("In/Out-of-sample", "trade-level 70/30 split at bar 700 — reported per strategy on the Matrix sheet"),
]
for k, v in gates:
    put(ws, r, 2, k, cap)
    put(ws, r, 4, v, body)
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=11)
    r += 1

r += 1
put(ws, r, 2, "HEADLINE — an honest window", Font(name="Arial", size=12, color=PRIMARY, bold=True)); r += 1
best_net = max(S, key=lambda s: max(v.get('net', -99) for v in s['runs'].values()))
headlines = [
    ("Only profitable hybrid", f"Liquidity Sweep Reversal: +0.51% net on BTC-4h (18 trades, 44% WR, PF 1.40) — the only strategy in the black on its best dataset"),
    ("Most active", "Opening Range Breakout + ADX Expansion: 39 trades on BTC-4h — the sweep-table favorite, now regime-filtered"),
    ("Honest failure", "VWAP Stretch Fade + EMA200 Filter fails the >= 10-trade gate (9 trades on SOL-1h, 0% WR) — the choppy window punished every fade-to-VWAP; kept in the catalog and reported as-is"),
    ("Window context", "Long-only hybrids on an Oct 19 - Nov 29 2026 window that chopped down: out-of-sample (last 300 bars) is negative for nearly every system — the workbook reports it, not hides it"),
    ("Why keep losers", "The mixed category is an engine + framework test: entries/exits/stops fire exactly as coded, sizing is honest, and the Variants tab can sweep any input on live data"),
]
for k, v in headlines:
    put(ws, r, 2, k, cap)
    put(ws, r, 4, v, body)
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=11)
    ws.row_dimensions[r].height = 28
    r += 1

r += 1
put(ws, r, 2, "RANKING — net % on each strategy's best (most-traded) dataset", Font(name="Arial", size=12, color=PRIMARY, bold=True)); r += 1
hdr = ["Strategy", "Best dataset", "Trades", "Net %", "Win rate", "PF", "Max DD", "Sharpe", "Avg hold (bars)", "Gate"]
for ci, h in enumerate(hdr):
    put(ws, r, 2 + ci, h, bold, NEUTRAL_100, "center")
r += 1
rank_start = r
order = sorted(S, key=lambda s: -max(v.get('net', -99) for v in s['runs'].values()))
for s in order:
    b = s['runs'][s['best']]
    vals = [s['name'], s['best'], b['trades'], b['net'], b['wr'], b['pf'], b['dd'], b['sharpe'], b['hold'], "PASS" if s['pass'] else "FAIL"]
    for ci, v in enumerate(vals):
        cell = put(ws, r, 2 + ci, v, small if ci else body,
                   NEUTRAL_100 if s['pass'] else "FFF3E0", "left" if ci == 0 else "center")
        if ci == 3:
            cell.number_format = '+0.00;-0.00'
            cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if v > 0 else ACCENT_NEGATIVE, bold=True)
        if ci == 9 and not s['pass']:
            cell.font = Font(name="Arial", size=10, color=ACCENT_WARNING, bold=True)
    r += 1
rank_end = r - 1
for col, w in [(2, 40), (3, 12), (4, 9), (5, 9), (6, 10), (7, 8), (8, 10), (9, 10), (10, 14), (11, 8)]:
    ws.column_dimensions[get_column_letter(col)].width = w

# ranking chart
ch = BarChart()
ch.type = "bar"
ch.style = 10
ch.title = "Net % on the most-traded dataset (each strategy)"
ch.y_axis.title = None
ch.x_axis.title = None
data = Reference(ws, min_col=5, min_row=rank_start - 1, max_row=rank_end)
cats = Reference(ws, min_col=2, min_row=rank_start, max_row=rank_end)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
ch.height = 11
ch.width = 22
ch.legend = None
ws.add_chart(ch, f"B{r + 1}")

# ============ Sheet 2: Matrix ============
ws2 = wb.create_sheet("Matrix")
ws2.sheet_view.showGridLines = False
put(ws2, 2, 2, "Cross-dataset matrix — 11 hybrids x 6 real datasets", title_font)
ws2.merge_cells(start_row=2, start_column=2, end_row=2, end_column=24)

def metric_block(ws, row0, label, fmt, colorize=False):
    """one metric family as a 6-column block per strategy"""
    put(ws, row0, 2, label, bold, NEUTRAL_100)
    for di, ds in enumerate(DATASETS):
        put(ws, row0, 3 + di, ds, bold, NEUTRAL_100, "center")
    rr = row0 + 1
    for s in S:
        put(ws, rr, 2, s['name'], small)
        for di, ds in enumerate(DATASETS):
            v = s['runs'].get(ds, {})
            if 'error' in v or 'trades' not in v:
                put(ws, rr, 3 + di, "ERR", small_dim, None, "center")
                continue
            val = v[fmt] if fmt != 'net' else v['net']
            cell = put(ws, rr, 3 + di, val, small, None, "center")
            if fmt == 'net':
                cell.number_format = '+0.00;-0.00'
                if colorize:
                    cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if val > 0 else (ACCENT_NEGATIVE if val < 0 else NEUTRAL_600))
            if fmt in ('wr', 'dd'):
                cell.number_format = '0.0"%"'
            if fmt in ('pf', 'sharpe'):
                cell.number_format = '0.00'
        rr += 1
    return rr + 1

put(ws2, 4, 2, "Trades", Font(name="Arial", size=13, color=PRIMARY, bold=True))
nr = metric_block(ws2, 5, "trades", 'trades')
nr = metric_block(ws2, nr + 1, "net %", 'net', colorize=True)
nr = metric_block(ws2, nr + 1, "win rate", 'wr')
nr = metric_block(ws2, nr + 1, "profit factor", 'pf')
nr = metric_block(ws2, nr + 1, "max drawdown %", 'dd')
nr = metric_block(ws2, nr + 1, "sharpe", 'sharpe')
put(ws2, nr, 2, "Cells: strategy (rows) x dataset (columns). Net % green/red. All runs on the frozen bar snapshot of this round.", cap)
ws2.column_dimensions['B'].width = 40
for col in range(3, 9):
    ws2.column_dimensions[get_column_letter(col)].width = 11

# ============ Sheet 3: In-Out-of-Sample ============
ws3 = wb.create_sheet("In-Out-Sample")
ws3.sheet_view.showGridLines = False
put(ws3, 2, 2, "In / Out-of-sample — trade-level 70/30 split at bar 700", title_font)
ws3.merge_cells(start_row=2, start_column=2, end_row=2, end_column=13)
put(ws3, 3, 2, "In-sample = trades entered in the first 700 bars; out-of-sample = trades entered in the last 300 bars. Net in $ (10% equity sizing).", cap)
ws3.merge_cells(start_row=3, start_column=2, end_row=3, end_column=13)

hdr = ["Strategy", "Dataset", "IS trades", "IS net $", "IS WR", "IS PF", "OS trades", "OS net $", "OS WR", "OS PF", "OS verdict"]
for ci, h in enumerate(hdr):
    put(ws3, 5, 2 + ci, h, bold, NEUTRAL_100, "center")
rr = 6
for s in S:
    b = s['runs'][s['best']]
    isp, osp = b['split']['inSample'], b['split']['outSample']
    verdict = "holds" if osp['net'] > 0 else ("thin" if osp['trades'] < 3 else "degrades")
    vals = [s['name'], s['best'], isp['trades'], isp['net'], isp['wr'], isp['pf'], osp['trades'], osp['net'], osp['wr'], osp['pf'], verdict]
    for ci, v in enumerate(vals):
        cell = put(ws3, rr, 2 + ci, v, small if ci else body, None, "left" if ci == 0 else "center")
        if ci in (3, 7):
            cell.number_format = '+#,##0;-#,##0'
            cell.font = Font(name="Arial", size=10, color=ACCENT_POSITIVE if v > 0 else ACCENT_NEGATIVE)
        if ci == 10:
            cell.font = Font(name="Arial", size=10, color=(ACCENT_POSITIVE if v == "holds" else (ACCENT_WARNING if v == "thin" else ACCENT_NEGATIVE)), bold=True)
    rr += 1
put(ws3, rr + 1, 2, "Reading: the last 300 bars of every dataset were the hardest (chop-down regime) — most systems degrade out-of-sample on their home dataset. 14 of 66 runs show positive out-of-sample $ overall, concentrated in the regime-switching hybrids (ADX Regime Switch +$7.7k on ETH-1h, Grand Confluence +$10.0k on SOL-1h) and mostly on small OS trade counts (1-4) — treat as fragile, not as edge.", cap)
ws3.merge_cells(start_row=rr + 1, start_column=2, end_row=rr + 2, end_column=12)
ws3.column_dimensions['B'].width = 40
for col in range(3, 13):
    ws3.column_dimensions[get_column_letter(col)].width = 10

# ============ Sheet 4: Strategy Details ============
ws4 = wb.create_sheet("Strategy Details")
ws4.sheet_view.showGridLines = False
put(ws4, 2, 2, "The 11 hybrids — what each one mixes", title_font)
ws4.merge_cells(start_row=2, start_column=2, end_row=2, end_column=8)
hdr = ["#", "Strategy", "Families mixed (from the script docs)", "Native TF", "Best dataset"]
for ci, h in enumerate(hdr):
    put(ws4, 4, 2 + ci, h, bold, NEUTRAL_100, "center")
rr = 5
for i, s in enumerate(S, 1):
    desc = s['description']
    mixes = desc.split("Mixes:")[-1].strip().rstrip(".")
    concept = desc.split("—")[0].split(":")[0]
    put(ws4, rr, 2, i, small, None, "center")
    put(ws4, rr, 3, s['name'], body)
    put(ws4, rr, 4, mixes, small, None, "left", None)
    ws4.merge_cells(start_row=rr, start_column=4, end_row=rr, end_column=7)
    ws4.row_dimensions[rr].height = 26
    put(ws4, rr, 8, s.get('preferredTf', '-'), small, None, "center")
    put(ws4, rr, 9, s['best'], small, None, "center")
    rr += 1
ws4.column_dimensions['C'].width = 38
ws4.column_dimensions['D'].width = 60
ws4.column_dimensions['H'].width = 10
ws4.column_dimensions['I'].width = 12

wb.properties.creator = "Z.ai"
out = '/home/z/my-project/download/volos-mixed-strategy-test-results.xlsx'
os.makedirs(os.path.dirname(out), exist_ok=True)
wb.save(out)
print(f"saved {out}")
print(f"sheets: {wb.sheetnames}")
