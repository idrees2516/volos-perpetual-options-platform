#!/usr/bin/env python3
"""
Settings-Sweep demo workbook — same strategy, different settings, on real venue bars.
Reads the frozen scripts/pinewasm-sweep-results.json and produces
download/volos-pinewasm-settings-sweep.xlsx:
  1. Overview     — the round, the judge, the honest totals
  2. Default vs Best — per sweep: baseline vs best side-by-side + OOS delta
  3. All Combos   — every swept combination, ranked per sweep
  4. Axes         — the swept ladders
"""
import json
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

ROOT = Path('/home/z/my-project')
data = json.loads((ROOT / 'scripts/pinewasm-sweep-results.json').read_text())
OUT = ROOT / 'download/volos-pinewasm-settings-sweep.xlsx'

TEAL = '0F766E'
DARK = '0B0F14'
GRID = 'D4D4D8'
GREEN = PatternFill('solid', fgColor='D1FAE5')
RED = PatternFill('solid', fgColor='FFE4E6')
AMBER = PatternFill('solid', fgColor='FEF3C7')
ZINC = PatternFill('solid', fgColor='F4F4F5')
HDR = PatternFill('solid', fgColor='134E4A')
HDR_FONT = Font(color='FFFFFF', bold=True, size=10)
BODY = Font(size=10)
BOLD = Font(size=10, bold=True)
THIN = Border(*[Side(style='thin', color=GRID)] * 4)

wb = Workbook()

# ── 1. Overview ──────────────────────────────────────────────────────────────
ws = wb.active
ws.title = 'Overview'
ws.sheet_view.showGridLines = False
ws['B2'] = 'VolOS · PineWASM Settings Lab — same strategy, different settings'
ws['B2'].font = Font(size=15, bold=True, color=DARK)
ws['B3'] = 'Deterministic settings sweeps on real venue bars, scored in/out-of-sample by the walk-forward judge'
ws['B3'].font = Font(size=10, color='71717A')

rows = [
    ('Engine', f"@aiedge/pinewasm {data['engineVersion']} (Rust compiler + CSIL VM, server-side WASM)"),
    ('Generated', data['generatedAt']),
    ('Datasets', ' · '.join(f"{k} ({v['n']} bars, {v['source']})" for k, v in data['datasets'].items())),
    ('Strategies', ' · '.join(sorted({s['strategyName'] for s in data['sweeps']}))),
    ('In/out split', f"{int(data['trainPct'] * 100)}/{round((1 - data['trainPct']) * 100)} (walk-forward, trade-close windows)"),
    ('Judge (OOS held-up)', data['criteriaNote']),
    ('Total sweeps / combinations', f"{data['totals']['sweeps']} sweeps · {data['totals']['combos']} combinations"),
    ('Combos that HELD UP out-of-sample', data['totals']['heldUpCombos']),
    ('Sweeps where best beat the default (OOS)', f"{data['totals']['sweepsWhereBestBeatsDefaultOos']} of {data['totals']['sweeps']}"),
    ('Sweeps where the DEFAULT held up', f"{data['totals']['sweepsWhereDefaultHeldUp']} of {data['totals']['sweeps']}"),
]
r = 5
for label, value in rows:
    ws.cell(r, 2, label).font = BOLD
    ws.cell(r, 2).border = THIN
    c = ws.cell(r, 3, value)
    c.font = BODY
    c.border = THIN
    c.alignment = Alignment(wrap_text=True, vertical='top')
    r += 1

ws.cell(r + 1, 2, 'The honest reading').font = Font(size=11, bold=True, color=TEAL)
ws.cell(r + 2, 2, 'A settings sweep is a microscope, not a magic wand: it found 7 combinations that kept PF ≥ 1.4, '
                  'win rate ≥ 55% and drawdown ≤ 10% OUT of sample, improved 5 of 10 sweeps over their own defaults — '
                  'and correctly refused to bless the other half, where no settings rescued the strategy on that dataset. '
                  'Every number is reproducible: same bars + same code + same axes → same table.').alignment = Alignment(wrap_text=True, vertical='top')
ws.cell(r + 2, 2).font = BODY
ws.merge_cells(start_row=r + 2, start_column=2, end_row=r + 5, end_column=6)
ws.column_dimensions['B'].width = 34
ws.column_dimensions['C'].width = 90

# ── 2. Default vs Best ──────────────────────────────────────────────────────
ws = wb.create_sheet('Default vs Best')
ws.sheet_view.showGridLines = False
ws['B2'] = 'Default settings vs the sweep winner — out-of-sample'
ws['B2'].font = Font(size=13, bold=True, color=DARK)
headers = ['Strategy', 'Dataset', 'Swept settings', 'Default OOS %', 'Best OOS %', 'Δ OOS (pp)',
           'Default score', 'Best score', 'Best verdict', 'Combos', 'Held up']
for i, h in enumerate(headers):
    c = ws.cell(4, 2 + i, h)
    c.fill = HDR
    c.font = HDR_FONT
    c.alignment = Alignment(horizontal='center', wrap_text=True)
for j, sw in enumerate(data['sweeps']):
    r = 5 + j
    base = sw['baseline']
    best = sw['best']
    vals = [
        sw['strategyName'],
        sw['dataset'],
        ' · '.join(f"{a['title']} {a['from']}–{a['to']} step {a['step']}" for a in sw['axes']),
        base['outStats']['netProfitPct'] if base else None,
        best['outStats']['netProfitPct'] if best and best.get('outStats') else None,
        (best['outStats']['netProfitPct'] - base['outStats']['netProfitPct'])
        if base and best and best.get('outStats') and base.get('outStats') else None,
        base['score'] if base else None,
        best['score'] if best else None,
        (best['verdict'] if best else '—'),
        sw['combos'],
        sw['summary']['heldUp'],
    ]
    for i, v in enumerate(vals):
        c = ws.cell(r, 2 + i, v)
        c.font = BODY
        c.border = THIN
        if i in (3, 4, 5) and v is not None:
            c.number_format = '+0.00;-0.00;0.00'
            c.fill = GREEN if v >= 0 else RED
        if i == 8 and v == 'heldUp':
            c.fill = GREEN
        elif i == 8 and v in ('curveFit',):
            c.fill = AMBER
        elif i == 8:
            c.fill = ZINC
for i, w in enumerate([22, 10, 44, 13, 13, 12, 13, 12, 13, 9, 9]):
    ws.column_dimensions[get_column_letter(2 + i)].width = w
ws.freeze_panes = 'B5'

# ── 3. All Combos ────────────────────────────────────────────────────────────
ws = wb.create_sheet('All Combos')
ws.sheet_view.showGridLines = False
ws['B2'] = 'Every swept combination, ranked per sweep (held-up first, then OOS profit, then score)'
ws['B2'].font = Font(size=13, bold=True, color=DARK)
headers = ['Strategy', 'Dataset', 'Rank', 'Settings', 'Verdict', 'Score', 'In %', 'Out %',
           'Out PF', 'Out WR %', 'Out DD %', 'Trades (full)', 'In trades', 'Out trades']
for i, h in enumerate(headers):
    c = ws.cell(4, 2 + i, h)
    c.fill = HDR
    c.font = HDR_FONT
    c.alignment = Alignment(horizontal='center')
r = 5
for sw in data['sweeps']:
    for rank, run in enumerate(sw['runs'], 1):
        ins, outs, full = run.get('inStats'), run.get('outStats'), run.get('full')
        vals = [sw['strategyName'], sw['dataset'], rank, run['id'], run['verdict'], run['score'],
                ins['netProfitPct'] if ins else None, outs['netProfitPct'] if outs else None,
                outs['profitFactor'] if outs else None, outs['winRate'] if outs else None,
                outs['maxDrawdownPct'] if outs else None, full['trades'] if full else None,
                ins['trades'] if ins else None, outs['trades'] if outs else None]
        for i, v in enumerate(vals):
            c = ws.cell(r, 2 + i, v)
            c.font = BODY
            c.border = THIN
            if i in (6, 7) and v is not None:
                c.number_format = '+0.00;-0.00;0.00'
                c.fill = GREEN if v >= 0 else RED
            if i in (8, 9, 10) and v is not None:
                c.number_format = '0.00'
        if run['verdict'] == 'heldUp':
            ws.cell(r, 6).fill = GREEN
        elif run['verdict'] == 'curveFit':
            ws.cell(r, 6).fill = AMBER
        else:
            ws.cell(r, 6).fill = ZINC
        r += 1
for i, w in enumerate([22, 10, 7, 46, 11, 8, 10, 10, 9, 10, 10, 13, 10, 10]):
    ws.column_dimensions[get_column_letter(2 + i)].width = w
ws.freeze_panes = 'B5'
ws.auto_filter.ref = f'B4:O{r - 1}'

# ── 4. Axes ──────────────────────────────────────────────────────────────────
ws = wb.create_sheet('Axes')
ws.sheet_view.showGridLines = False
ws['B2'] = 'The swept settings ladders (suggested around each strategy\'s own defaults)'
ws['B2'].font = Font(size=13, bold=True, color=DARK)
headers = ['Strategy', 'Input', 'From', 'To', 'Step', 'Values']
for i, h in enumerate(headers):
    c = ws.cell(4, 2 + i, h)
    c.fill = HDR
    c.font = HDR_FONT
r = 5
for sw in data['sweeps']:
    for a in sw['axes']:
        n = int((a['to'] - a['from']) / a['step']) + 1
        for i, v in enumerate([sw['strategyName'], a['title'], a['from'], a['to'], a['step'], n]):
            c = ws.cell(r, 2 + i, v)
            c.font = BODY
            c.border = THIN
        r += 1
for i, w in enumerate([22, 30, 9, 9, 9, 9]):
    ws.column_dimensions[get_column_letter(2 + i)].width = w

OUT.parent.mkdir(exist_ok=True)
wb.save(OUT)
print(f'workbook → {OUT} ({OUT.stat().st_size / 1024:.0f} KB)')
print(f"sheets: {wb.sheetnames}")
print(f"all-combos rows: {r}")
