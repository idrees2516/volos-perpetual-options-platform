#!/usr/bin/env python3
"""
Imported-strategies demo GIF — the 19 battle-tested Pine ports running the
full pipeline: backtest → walk-forward → improve (Settings Lab sweep).
Reads scripts/pinewasm-imported-results.json, renders 12 dark-theme frames
(960x540: title · pipeline · the 19 imported · 2 featured strategies x
(backtest+walk-forward, ranked sweep, default-vs-best equity) · cross-sweep
summary · verdict distribution · outro) and encodes
download/pinewasm-imported-strategies-demo.gif.
"""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
from PIL import Image

ROOT = Path('/home/z/my-project')
data = json.loads((ROOT / 'scripts/pinewasm-imported-results.json').read_text())
OUT = ROOT / 'download/pinewasm-imported-strategies-demo.gif'
TMP = Path('/tmp/imported-frames')
TMP.mkdir(parents=True, exist_ok=True)

BG = '#04060a'
PANEL = '#0d1117'
PANEL2 = '#111a2b'
FG = '#e4e4e7'
MUT = '#71717a'
TEAL = '#2dd4bf'
EMERALD = '#34d399'
AMBER = '#fbbf24'
ROSE = '#fb7185'
ZINC = '#a1a1aa'
GRIDC = '#1f2937'

VERDICT_COLOR = {'heldUp': EMERALD, 'curveFit': AMBER, 'weak': ROSE, 'missed': ZINC,
                 'noTrades': ZINC, 'error': ROSE}
VERDICT_LABEL = {'heldUp': 'HELD UP', 'curveFit': 'CURVE FIT', 'weak': 'WEAK', 'missed': 'MISSED',
                 'noTrades': 'NO TRADES', 'error': 'ERROR'}
CAT_COLOR = {'trend-following': TEAL, 'momentum': AMBER, 'mean-reversion': EMERALD,
             'volatility-breakout': ROSE, 'regime-filtered': ZINC}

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

def sweep_by(sid, ds):
    return next(s for s in data['sweeps'] if s['strategyId'] == sid and s['dataset'] == ds)

T = data['totals']

# ── frame 1: title ───────────────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.68, 'VolOS', fontsize=44, fontweight='bold', color=TEAL, ha='center')
fig.text(0.5, 0.54, 'PineWASM · Imported Strategies', fontsize=21, fontweight='bold', color=FG, ha='center')
fig.text(0.5, 0.455, 'backtest  →  walk-forward  →  improve', fontsize=13, color=FG, ha='center')
fig.text(0.5, 0.35,
         f"{T['importedStrategies']} battle-tested imported Pine v6 ports · {T['sweeps']} sweeps · {T['combos']} settings combinations\n"
         f"real BTC venue bars · every run judged in/out-of-sample by the walk-forward judge",
         fontsize=10, color=MUT, ha='center', linespacing=1.7)
fig.text(0.5, 0.12, f"@aiedge/pinewasm {data['engineVersion']} · deterministic · {data['generatedAt'][:10]}",
         fontsize=8, color=MUT, ha='center')
snap(fig, 'f01.png')

# ── frame 2: the pipeline ────────────────────────────────────────────────────
fig = plt.figure()
header(fig, 'The imported pipeline — how it works', 'the same three steps every imported strategy goes through')
steps = [
    ('1', 'import', 'Pine v6 ports verified on real bars\n(TradingView built-ins + public ports)'),
    ('2', 'backtest', 'the strategy\u2019s own default settings,\nreal venue bars · commission · stops'),
    ('3', 'walk-forward', f"split {int(data['trainPct']*100)}/{round((1-data['trainPct'])*100)} in/out-of-sample\nPF ≥ 1.4 · WR ≥ 55% · DD ≤ 10%"),
    ('4', 'improve', 'sweep its own inputs over ladders,\nevery combination judged the same way'),
    ('5', 'apply', 'defaults are always the baseline;\nthe winner applies in one click'),
    ('✓', 'honest', 'a sweep that finds nothing\nsays so — no blessing failures'),
]
for i, (n, t, d) in enumerate(steps):
    x = 0.045 + (i % 3) * 0.318
    y = 0.52 - (i // 3) * 0.33
    box = FancyBboxPatch((x, y), 0.282, 0.26, boxstyle='round,pad=0.012',
                         facecolor=PANEL, edgecolor=GRIDC, linewidth=1.2, transform=fig.transFigure)
    fig.patches.append(box)
    fig.text(x + 0.018, y + 0.19, n, fontsize=16, fontweight='bold', color=TEAL)
    fig.text(x + 0.052, y + 0.195, t, fontsize=10.5, fontweight='bold', color=FG)
    fig.text(x + 0.018, y + 0.105, d, fontsize=8.0, color=MUT, linespacing=1.5)
snap(fig, 'f02.png')

# ── frame 3: the imported catalog ────────────────────────────────────────────
fig = plt.figure()
header(fig, f"The imported catalog — {T['importedStrategies']} Pine v6 strategies",
       'every port compiled by the same engine, all of them sweepable in the Settings Lab')
cats = data['importedCatalog']
cols, rows = 4, 5
for i, s in enumerate(cats):
    x = 0.035 + (i % cols) * 0.236
    y = 0.72 - (i // cols) * 0.145
    box = FancyBboxPatch((x, y), 0.222, 0.125, boxstyle='round,pad=0.008',
                         facecolor=PANEL, edgecolor=GRIDC, linewidth=1.0, transform=fig.transFigure)
    fig.patches.append(box)
    name = s['name']
    if len(name) > 24:
        name = name[:22] + '…'
    fig.text(x + 0.012, y + 0.088, name, fontsize=7.6, fontweight='bold', color=FG, va='top')
    fig.text(x + 0.012, y + 0.038, s['category'], fontsize=6.4, color=CAT_COLOR[s['category']], va='top')
legend_items = [('trend-following', 'Trend'), ('momentum', 'Momentum'), ('mean-reversion', 'Mean-Rev'),
                ('volatility-breakout', 'Volatility'), ('regime-filtered', 'Regime')]
for i, (k, lbl) in enumerate(legend_items):
    fig.text(0.035 + i * 0.19, 0.045, '●', fontsize=8, color=CAT_COLOR[k])
    fig.text(0.062 + i * 0.19, 0.043, lbl, fontsize=7.5, color=MUT)
snap(fig, 'f03.png')

# ── frames 4-9: featured strategies ──────────────────────────────────────────
FEATURED = [
    ('supertrend', 'BTC-1h', '5 settings held up'),
    ('connors-rsi2', 'BTC-4h', 'one setting survives'),
]

def backtest_frame(sw, tagline):
    bt, wf = sw['backtest'], sw['walkforward']
    tf = sw['dataset'].split('-')[1]
    fig = plt.figure()
    header(fig, f"BACKTEST · {sw['strategyName']} — BTC {tf}",
           f"imported Pine v6 · the strategy\u2019s own defaults · {bt['stats']['trades']} trades · {bt['runtimeMs']} ms  ({tagline})")
    # stats card
    st = bt['stats']
    fig.text(0.035, 0.845,
             f"net {st['netProfitPct']:+.2f}%   ·   {st['trades']} trades   ·   WR {st['winRate']:.0f}%   ·   "
             f"PF {st['profitFactor']:.2f}   ·   DD {st['maxDrawdownPct']:.2f}%   ·   Sharpe {st['sharpe']:.2f}   ·   "
             f"avg hold {st['avgHoldBars']:.0f} bars",
             fontsize=9, color=TEAL, va='top')
    ax = fig.add_axes([0.07, 0.30, 0.88, 0.48])
    eq = bt['equity']
    e0 = eq[0] if eq else 1
    pct = [(v / e0 - 1) * 100 for v in eq]
    xs = list(range(len(pct)))
    si = wf['splitIdx']
    ax.axvspan(0, si, color='#101827', alpha=0.55, zorder=0)
    ax.plot(xs, pct, color=TEAL, linewidth=1.7, zorder=3)
    ax.axvline(si, color=AMBER, linewidth=1.2, linestyle='--', zorder=4)
    # trade entry markers on the equity curve
    for t in bt['trades']:
        ei = min(t['entryIdx'], len(pct) - 1)
        ax.plot(ei, pct[ei], marker='D', markersize=4.2,
                color=EMERALD if t['side'] == 'long' else ROSE, zorder=5)
    ymin, ymax = ax.get_ylim()
    ax.text(si * 0.5, ymin + (ymax - ymin) * 0.04, 'IN-SAMPLE 70%', color=MUT, fontsize=8,
            ha='center', va='bottom')
    ax.text(si + (len(pct) - si) * 0.5, ymin + (ymax - ymin) * 0.04, 'OUT-OF-SAMPLE 30%', color=AMBER,
            fontsize=8, ha='center', va='bottom')
    ax.set_xlabel('bar')
    ax.set_ylabel('equity (% from start)')
    ax.grid(color=GRIDC, linewidth=0.6, alpha=0.6)
    # walk-forward verdict strip
    ins, outs = wf['inStats'], wf['outStats']
    verdict = wf['verdict']
    boxes = [
        (f"in-sample:  {ins['netProfitPct']:+.2f}%  ·  {ins['trades']} trades", MUT, PANEL),
        (f"out-of-sample:  {outs['netProfitPct']:+.2f}%  ·  {outs['trades']} trades", AMBER, PANEL),
        (f"walk-forward verdict:  {VERDICT_LABEL[verdict]}", VERDICT_COLOR[verdict], '#161101' if verdict != 'heldUp' else '#052e1b'),
    ]
    for i, (txt, c, fc) in enumerate(boxes):
        x = 0.035 + i * 0.315
        box = FancyBboxPatch((x, 0.075), 0.295, 0.115, boxstyle='round,pad=0.012',
                             facecolor=fc, edgecolor=c, linewidth=1.1, transform=fig.transFigure)
        fig.patches.append(box)
        fig.text(x + 0.1475, 0.132, txt, fontsize=8.6, color=c, ha='center', va='center',
                 fontweight='bold' if i == 2 else 'normal')
    snap(fig, f"bt_{sw['strategyId']}_{sw['dataset']}.png")

def table_frame(sw, tagline):
    tf = sw['dataset'].split('-')[1]
    fig = plt.figure()
    axes_str = ' · '.join(f"{a['title']} {a['from']}–{a['to']} step {a['step']}" for a in sw['axes'])
    header(fig, f"IMPROVE · {sw['strategyName']} — BTC {tf}",
           f"{axes_str}  —  {sw['combos']} combinations, ranked ({tagline})")
    ax = fig.add_axes([0.04, 0.10, 0.92, 0.70])
    ax.set_facecolor(PANEL)
    cols = ['#', 'settings', 'verdict', 'score', 'in %', 'out %', 'out PF', 'out WR']
    rows, colors = [], []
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
                   cellLoc='center', colLoc='center', bbox=[0, 0.02, 1, 0.92])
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
    wf = sw['walkforward']
    fig.text(0.04, 0.045,
             f"default settings: OOS {wf['outStats']['netProfitPct']:+.2f}% · score {wf['score']} · "
             f"{sw['summary']['heldUp']} of {sw['combos']} combinations held up out-of-sample",
             fontsize=8.5, color=MUT)
    snap(fig, f"tb_{sw['strategyId']}_{sw['dataset']}.png")

def overlay_frame(sw):
    tf = sw['dataset'].split('-')[1]
    base, best = sw['walkforward'], sw['best']
    fig = plt.figure()
    header(fig, f"DEFAULT vs BEST · {sw['strategyName']} — BTC {tf}",
           f"best: {best['id']}   ·   OOS default {base['outStats']['netProfitPct']:+.2f}% → best "
           f"{best['outStats']['netProfitPct']:+.2f}%   ·   best verdict {VERDICT_LABEL[best['verdict']]}, score {best['score']}/100")
    ax = fig.add_axes([0.07, 0.13, 0.88, 0.64])
    eq_b = list(base['inEquity']) + list(base['outEquity'])[1:]
    eq_k = list(best['inEquity']) + list(best['outEquity'])[1:]
    b0 = eq_b[0] if eq_b else 1
    k0 = eq_k[0] if eq_k else 1
    pb = [(v / b0 - 1) * 100 for v in eq_b]
    pk = [(v / k0 - 1) * 100 for v in eq_k]
    xs = list(range(len(pb)))
    ax.plot(xs, pb, color=MUT, linewidth=1.6, label=f"default settings ({base['score']}/100)")
    ax.plot(xs, pk, color=TEAL, linewidth=1.8, label=f"best swept settings ({best['score']}/100)")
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
    snap(fig, f"ov_{sw['strategyId']}_{sw['dataset']}.png")

for sid, ds, tagline in FEATURED:
    sw = sweep_by(sid, ds)
    backtest_frame(sw, tagline)
    table_frame(sw, tagline)
    overlay_frame(sw)

# ── frame 10: cross-sweep summary ────────────────────────────────────────────
fig = plt.figure()
header(fig, 'Default vs best settings — out-of-sample net %',
       f"{T['sweeps']} sweeps · best beats default in {T['sweepsWhereBestBeatsDefaultOos']} · "
       f"held-up combinations {T['heldUpCombos']}/{T['combos']} · every bar real BTC")
ax = fig.add_axes([0.06, 0.13, 0.90, 0.62])
labels = [f"{s['strategyId']}\n{s['dataset']}" for s in data['sweeps']]
base_v = [s['walkforward']['outStats']['netProfitPct'] if s['walkforward'] else 0 for s in data['sweeps']]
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
snap(fig, 'f10.png')

# ── frame 11: verdict distribution + honest reading ──────────────────────────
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
fig.text(0.66, 0.60, f"{cnt.get('heldUp', 0) + cnt.get('curveFit', 0)} of {sum(vals)} look good in-sample",
         fontsize=9, color=MUT, va='top')
fig.text(0.66, 0.50,
         "Imported does not mean blessed.\n\n"
         "Same bars + same code + same axes\n→ the same table, every time.\n\n"
         "When no setting holds up, the lab\nsays so — that is the feature.",
         fontsize=9.5, color=FG, linespacing=1.8, va='top')
snap(fig, 'f11.png')

# ── frame 12: outro ──────────────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.70, 'backtest  ·  walk-forward  ·  improve', fontsize=24, fontweight='bold',
         color=FG, ha='center')
fig.text(0.5, 0.58, f"all working, on {T['importedStrategies']} imported strategies, on real venue bars",
         fontsize=13, color=TEAL, ha='center')
fig.text(0.5, 0.44,
         f"{T['sweeps']} sweeps · {T['combos']} combinations · {T['heldUpCombos']} held up out-of-sample\n"
         f"best beat the default in {T['sweepsWhereBestBeatsDefaultOos']}/{T['sweeps']} sweeps — and the rest were honestly refused",
         fontsize=10, color=MUT, ha='center', linespacing=1.7)
fig.text(0.5, 0.24, 'VolOS · Script Lab → Settings Lab', fontsize=10, color=FG, ha='center')
fig.text(0.5, 0.12, f"v0.3.0-pinewasm-settings-lab · {data['generatedAt'][:10]}",
         fontsize=8, color=MUT, ha='center')
snap(fig, 'f12.png')

# ── encode ───────────────────────────────────────────────────────────────────
frames[0].save(
    OUT, save_all=True, append_images=frames[1:],
    duration=2900, loop=0, optimize=True,
)
print(f'GIF → {OUT} ({OUT.stat().st_size / 1024:.0f} KB, {len(frames)} frames)')
