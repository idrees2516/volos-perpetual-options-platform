#!/usr/bin/env python3
"""
Settings-Lab demo GIF — same strategy, different settings, visualized.
Reads scripts/pinewasm-sweep-results.json, renders ~14 dark-theme frames
(title · method · 4 highlighted sweeps: ranked table + equity default-vs-best ·
cross-sweep summary · verdict distribution) and encodes
download/pinewasm-settings-lab-demo.gif.
"""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
from PIL import Image

ROOT = Path('/home/z/my-project')
data = json.loads((ROOT / 'scripts/pinewasm-sweep-results.json').read_text())
OUT = ROOT / 'download/pinewasm-settings-lab-demo.gif'
TMP = Path('/tmp/sweep-frames')
TMP.mkdir(parents=True, exist_ok=True)

BG = '#04060a'
PANEL = '#0d1117'
FG = '#e4e4e7'
MUT = '#71717a'
TEAL = '#2dd4bf'
EMERALD = '#34d399'
AMBER = '#fbbf24'
ROSE = '#fb7185'
ZINC = '#a1a1aa'
GRIDC = '#1f2937'

VERDICT_COLOR = {'heldUp': EMERALD, 'curveFit': AMBER, 'weak': ROSE, 'missed': ZINC, 'noTrades': ZINC, 'error': ROSE}
VERDICT_LABEL = {'heldUp': 'HELD UP', 'curveFit': 'CURVE FIT', 'weak': 'WEAK', 'missed': 'MISSED',
                 'noTrades': 'NO TRADES', 'error': 'ERROR'}

plt.rcParams.update({
    'figure.figsize': (9.6, 5.4), 'figure.dpi': 100,
    'axes.facecolor': PANEL, 'figure.facecolor': BG,
    'text.color': FG, 'axes.edgecolor': GRIDC, 'axes.labelcolor': FG,
    'xtick.color': MUT, 'ytick.color': MUT, 'font.size': 9,
    'font.family': 'DejaVu Sans',
})

frames = []

def snap(fig, name):
    p = TMP / name
    fig.savefig(p, facecolor=BG)
    plt.close(fig)
    frames.append(Image.open(p).convert('P', palette=Image.ADAPTIVE))

def header(fig, title, sub):
    fig.text(0.035, 0.955, title, fontsize=15, fontweight='bold', color=FG, va='top')
    fig.text(0.035, 0.895, sub, fontsize=9, color=MUT, va='top')

# ── frame 1: title ───────────────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.66, 'VolOS', fontsize=44, fontweight='bold', color=TEAL, ha='center')
fig.text(0.5, 0.52, 'PineWASM · Settings Lab', fontsize=22, fontweight='bold', color=FG, ha='center')
fig.text(0.5, 0.42, 'same strategy  ·  different settings', fontsize=13, color=FG, ha='center')
fig.text(0.5, 0.33,
         f"{data['totals']['sweeps']} sweeps · {data['totals']['combos']} combinations · real BTC venue bars\n"
         f"every combination scored in/out-of-sample by the walk-forward judge",
         fontsize=10, color=MUT, ha='center', linespacing=1.7)
fig.text(0.5, 0.12, f"@aiedge/pinewasm {data['engineVersion']} · deterministic · {data['generatedAt'][:10]}",
         fontsize=8, color=MUT, ha='center')
snap(fig, 'f01.png')

# ── frame 2: method ──────────────────────────────────────────────────────────
fig = plt.figure()
header(fig, 'How a settings sweep works', 'one strategy, up to 3 inputs swept over ladders — the logic never changes')
steps = [
    ('1', 'pick the strategy', '20 engine-tested Pine v6 classics\n(Library → Pine v6 · PineWASM)'),
    ('2', 'pick the settings', 'the strategy\u2019s own numeric inputs,\nladders suggested around its defaults'),
    ('3', 'backtest every combo', f"{data['totals']['combos']} runs on the same real bars,\nsplit {int(data['trainPct']*100)}/{round((1-data['trainPct'])*100)} in/out-of-sample"),
    ('4', 'judge out-of-sample', 'PF ≥ 1.4 · win rate ≥ 55% · DD ≤ 10%\nheld-up / curve-fit / weak verdicts'),
    ('5', 'rank + apply', 'defaults are the baseline;\nthe winner applies in one click'),
]
for i, (n, t, d) in enumerate(steps):
    x = 0.05 + (i % 3) * 0.325
    y = 0.52 - (i // 3) * 0.33
    box = FancyBboxPatch((x, y), 0.29, 0.26, boxstyle='round,pad=0.015',
                         facecolor=PANEL, edgecolor=GRIDC, linewidth=1.2, transform=fig.transFigure)
    fig.patches.append(box)
    fig.text(x + 0.02, y + 0.19, n, fontsize=17, fontweight='bold', color=TEAL)
    fig.text(x + 0.055, y + 0.195, t, fontsize=11, fontweight='bold', color=FG)
    fig.text(x + 0.02, y + 0.105, d, fontsize=8.2, color=MUT, linespacing=1.5)
snap(fig, 'f02.png')

# ── frames 3-10: highlighted sweeps (table + equity) ────────────────────────
HIGHLIGHT = [
    ('supertrend', 'BTC-1h', 'the sweep finds a robust pocket — 5 settings held up'),
    ('supertrend', 'BTC-4h', 'settings rescue the strategy out-of-sample'),
    ('connors-rsi2', 'BTC-4h', 'one combination survives the judge'),
    ('ema-cross', 'BTC-1h', 'honest negative: no settings rescue it here'),
]

def axes_str(sw):
    return '  ·  '.join(f"{a['title']} {a['from']}\u2013{a['to']} step {a['step']}" for a in sw['axes'])

for sid, ds, tagline in HIGHLIGHT:
    sw = next(s for s in data['sweeps'] if s['strategyId'] == sid and s['dataset'] == ds)
    base, best = sw['baseline'], sw['best']

    # (a) ranked table
    fig = plt.figure()
    header(fig, f"{sw['strategyName']}  ·  BTC {ds.split('-')[1]}",
           f"{axes_str(sw)}   —   {sw['combos']} combinations, ranked ({tagline})")
    ax = fig.add_axes([0.04, 0.10, 0.92, 0.70])
    ax.set_facecolor(PANEL)
    cols = ['#', 'settings', 'verdict', 'score', 'in %', 'out %', 'out PF', 'out WR']
    rows = []
    colors = []
    for rank, r in enumerate(sw['runs'][:7], 1):
        ins, outs = r.get('inStats') or {}, r.get('outStats') or {}
        rows.append([
            str(rank), r['id'].replace(' · ', '\n'),
            VERDICT_LABEL[r['verdict']], f"{r['score']}",
            f"{ins.get('netProfitPct', 0):+.2f}" if ins else '—',
            f"{outs.get('netProfitPct', 0):+.2f}" if outs else '—',
            f"{outs.get('profitFactor', 0):.2f}" if outs.get('profitFactor') else '—',
            f"{outs.get('winRate', 0):.0f}%" if outs else '—',
        ])
        colors.append(VERDICT_COLOR[r['verdict']])
    tab = ax.table(cellText=rows, colLabels=cols, loc='upper left',
                   cellLoc='center', colLoc='center',
                   bbox=[0, 0.02, 1, 0.92])
    tab.auto_set_font_size(False)
    tab.set_fontsize(8.6)
    colw = [0.055, 0.345, 0.115, 0.075, 0.10, 0.10, 0.105, 0.105]
    for (ri, ci), cell in tab.get_celld().items():
        cell.set_width(colw[ci])
    for (ri, ci), cell in tab.get_celld().items():
        cell.set_edgecolor(GRIDC)
        if ri == 0:
            cell.set_facecolor('#134e4a')
            cell.set_text_props(color='white', fontweight='bold')
            cell.set_height(0.075)
        else:
            cell.set_facecolor('#0b1220' if ri % 2 else PANEL)
            if ci == 2:
                cell.set_text_props(color=colors[ri - 1], fontweight='bold')
            elif ci in (4, 5):
                v = rows[ri - 1][ci]
                if v != '—':
                    cell.set_text_props(color=EMERALD if float(v) >= 0 else ROSE)
            cell.set_height(0.12)
    ax.axis('off')
    if base and base.get('outStats'):
        fig.text(0.04, 0.045,
                 f"default settings: OOS {base['outStats']['netProfitPct']:+.2f}% · score {base['score']} · {base['full']['trades']} trades",
                 fontsize=8.5, color=MUT)
    snap(fig, f't_{sid}_{ds}.png')

    # (b) equity default vs best (as % gain from the run's start)
    fig = plt.figure()
    if best and base:
        header(fig, f"{sw['strategyName']}  ·  BTC {ds.split('-')[1]} — equity: default vs best settings",
               f"best: {best['id']}   ·   OOS default {base['outStats']['netProfitPct']:+.2f}% → best {best['outStats']['netProfitPct']:+.2f}%")
        ax = fig.add_axes([0.07, 0.13, 0.88, 0.64])
        eq_b = list(base['inEquity']) + list(base['outEquity'])[1:]
        eq_k = list(best['inEquity']) + list(best['outEquity'])[1:]
        b0 = eq_b[0] if eq_b else 1
        k0 = eq_k[0] if eq_k else 1
        pb = [(v / b0 - 1) * 100 for v in eq_b]
        pk = [(v / k0 - 1) * 100 for v in eq_k]
        xs = list(range(len(pb)))
        ax.plot(xs, pb, color=MUT, linewidth=1.6, label=f"default ({base['score']}/100)")
        ax.plot(xs, pk, color=TEAL, linewidth=1.8, label=f"best ({best['score']}/100)")
        ax.axvline(len(base['inEquity']) - 1, color=AMBER, linewidth=1.2, linestyle='--')
        ymin, ymax = ax.get_ylim()
        ax.text(len(base['inEquity']) + 12, ymin + (ymax - ymin) * 0.05, 'out-of-sample →',
                color=AMBER, fontsize=8, va='bottom')
        ax.set_xlabel('bar')
        ax.set_ylabel('equity (% from start)')
        ax.grid(color=GRIDC, linewidth=0.6, alpha=0.6)
        leg = ax.legend(loc='upper left', facecolor=PANEL, edgecolor=GRIDC, labelcolor=FG, fontsize=8.5, framealpha=0.95)
        for t in leg.get_texts():
            t.set_color(FG)
    snap(fig, f'e_{sid}_{ds}.png')

# ── frame 11: cross-sweep summary ────────────────────────────────────────────
fig = plt.figure()
header(fig, 'Default vs best settings — out-of-sample net %',
       f"{data['totals']['sweeps']} sweeps · best beats default in {data['totals']['sweepsWhereBestBeatsDefaultOos']} · held-up combos {data['totals']['heldUpCombos']}/{data['totals']['combos']}")
ax = fig.add_axes([0.06, 0.13, 0.90, 0.62])
labels = [f"{s['strategyId']}\n{s['dataset']}" for s in data['sweeps']]
base_v = [s['baseline']['outStats']['netProfitPct'] if s['baseline'] and s['baseline'].get('outStats') else 0
          for s in data['sweeps']]
best_v = [s['best']['outStats']['netProfitPct'] if s['best'] and s['best'].get('outStats') else 0
          for s in data['sweeps']]
x = range(len(labels))
w = 0.38
b1 = ax.bar([i - w / 2 for i in x], base_v, w, color='#3f3f46', label='default settings')
b2 = ax.bar([i + w / 2 for i in x], best_v, w, color=TEAL, label='best swept settings')
ax.axhline(0, color=FG, linewidth=0.8)
ax.set_xticks(list(x))
ax.set_xticklabels(labels, fontsize=7.5)
ax.grid(axis='y', color=GRIDC, linewidth=0.6, alpha=0.6)
ax.legend(facecolor=PANEL, edgecolor=GRIDC, labelcolor=FG, fontsize=9, loc='upper right')
for rect, v in list(zip(b1, base_v)) + list(zip(b2, best_v)):
    ax.text(rect.get_x() + rect.get_width() / 2, v + (0.12 if v >= 0 else -0.28),
            f'{v:+.1f}', ha='center', fontsize=6.8, color=MUT)
snap(fig, 'f11.png')

# ── frame 12: verdict distribution + the honest reading ─────────────────────
fig = plt.figure()
header(fig, 'Every combination, judged out-of-sample', 'the sweep is a microscope, not a magic wand')
from collections import Counter
cnt = Counter(r['verdict'] for s in data['sweeps'] for r in s['runs'])
order = ['heldUp', 'curveFit', 'weak', 'missed', 'noTrades', 'error']
vals = [cnt.get(k, 0) for k in order]
ax = fig.add_axes([0.17, 0.14, 0.44, 0.60])
bars = ax.barh([VERDICT_LABEL[k] for k in order][::-1], vals[::-1],
               color=[VERDICT_COLOR[k] for k in order][::-1], height=0.62)
for rect, v in zip(bars, vals[::-1]):
    ax.text(rect.get_width() + max(vals) * 0.015, rect.get_y() + rect.get_height() / 2,
            str(v), va='center', fontsize=10, color=FG, fontweight='bold')
ax.set_xlim(0, max(vals) * 1.14)
ax.grid(axis='x', color=GRIDC, linewidth=0.6, alpha=0.6)
fig.text(0.66, 0.74, f"{cnt.get('heldUp', 0)} held up", fontsize=13, color=EMERALD, fontweight='bold', va='top')
fig.text(0.66, 0.67, f"{cnt.get('curveFit', 0)} curve fit", fontsize=13, color=AMBER, fontweight='bold', va='top')
fig.text(0.66, 0.60, f"{cnt.get('heldUp', 0) + cnt.get('curveFit', 0)} of {sum(vals)} look good in-sample", fontsize=9, color=MUT, va='top')
fig.text(0.66, 0.50,
         "Settings sweeps find the robust pocket —\n"
         "and correctly refuse to bless the rest.\n\n"
         "Same bars + same code + same axes\n"
         "→ the same table, every time.",
         fontsize=9.5, color=FG, linespacing=1.8, va='top')
snap(fig, 'f12.png')

# ── encode ───────────────────────────────────────────────────────────────────
frames[0].save(
    OUT, save_all=True, append_images=frames[1:],
    duration=2900, loop=0, optimize=True,
)
print(f'GIF → {OUT} ({OUT.stat().st_size / 1024:.0f} KB, {len(frames)} frames)')
