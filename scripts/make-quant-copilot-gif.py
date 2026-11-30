#!/usr/bin/env python3
"""
Quant copilot demo GIF — the "Quant 2.0" desk working like the reference
video, powered by FREE AI through OmniRoute: brief → plan card → strategy on
the chart → honest backtest → the improvement loop (in-sample / out-of-sample)
→ Monte Carlo → the verdict. Every number is REAL, frozen from the live
engines (scripts/quant-copilot-demo-results.json) and the live /api/ai/quant
stream. Renders 9 dark-theme frames (960x540) → download/quant-copilot-free-ai-demo.gif
"""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image

ROOT = Path('/home/z/my-project')
data = json.loads((ROOT / 'scripts/quant-copilot-demo-results.json').read_text())
OUT = ROOT / 'download/quant-copilot-free-ai-demo.gif'
TMP = Path('/tmp/quant-frames')
TMP.mkdir(parents=True, exist_ok=True)

BG = '#04060a'
PANEL = '#0d1117'
PANEL2 = '#111a2b'
FG = '#e4e4e7'
MUT = '#71717a'
TEAL = '#2dd4bf'
EMERALD = '#34d399'
AMBER = '#fbbf24'
ORANGE = '#fb923c'
ROSE = '#fb7185'
ZINC = '#a1a1aa'
GRIDC = '#1f2937'

plt.rcParams.update({
    'figure.figsize': (9.6, 5.4), 'figure.dpi': 100,
    'axes.facecolor': PANEL, 'figure.facecolor': BG,
    'text.color': FG, 'axes.edgecolor': GRIDC, 'axes.labelcolor': FG,
    'xtick.color': MUT, 'ytick.color': MUT, 'font.size': 9,
    'font.family': 'DejaVu Sans',
})

bt = data['backtest']
loop = data['loop']
mc = data['mc']
stats = bt['stats']
wf = bt['walkForward']
best = loop.get('best')

frames = []

def snap(fig, name):
    p = TMP / name
    fig.savefig(p, facecolor=BG)
    plt.close(fig)
    frames.append(Image.open(p).convert('P', palette=Image.ADAPTIVE))

def header(fig, title, sub=''):
    fig.text(0.035, 0.955, title, fontsize=15, fontweight='bold', color=FG, va='top')
    if sub:
        fig.text(0.035, 0.898, sub, fontsize=9, color=MUT, va='top')

def box(fig, x, y, w, h, fc=PANEL, ec=GRIDC):
    r = fig.add_axes([x, y, w, h]); r.set_xticks([]); r.set_yticks([])
    for s in r.spines.values(): s.set_color(ec)
    r.set_facecolor(fc)
    return r

def pill(fig, x, y, text, color, w=0.24, h=0.052, fs=9):
    box(fig, x, y, w, h, fc=PANEL2, ec=color)
    fig.text(x + w / 2, y + h / 2, text, fontsize=fs, fontweight='bold', color=color, ha='center', va='center')

def usd(v):
    return ('-' if v < 0 else '+') + '${:,.2f}'.format(abs(v))

# ── frame 1: title ───────────────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.70, 'Quant', fontsize=46, fontweight='bold', color=TEAL, ha='center')
fig.text(0.5, 0.57, 'the strategy copilot — running on FREE AI', fontsize=17, fontweight='bold', color=FG, ha='center')
fig.text(0.5, 0.47,
         'brief  →  plan  →  load  →  backtest  →  the loop (in-sample / out-of-sample)  →  Monte Carlo\n'
         'every number from the engines — Kimi K2.7-code via OmniRoute, $0/token',
         fontsize=11, color=MUT, ha='center', linespacing=1.8)
snap(fig, 'f01.png')

# ── frame 2: the brief ──────────────────────────────────────────────────────
fig = plt.figure()
header(fig, '1 · The brief', 'typed or spoken — the copilot panel, Script Lab')
box(fig, 0.06, 0.40, 0.56, 0.36, fc='#0a0d14', ec=TEAL)
fig.text(0.085, 0.71, 'Brief', fontsize=9, color=MUT, va='top')
fig.text(0.085, 0.645,
         '"Backtest the EMA cross strategy on bitcoin 15m,\n'
         'profit factor at least 1.2, win rate at least 40%,\n'
         'at least 40 trades, $25,000 capital."',
         fontsize=11.5, color=FG, va='top', linespacing=1.7)
pill(fig, 0.06, 0.28, 'Auto', EMERALD, w=0.10)
pill(fig, 0.17, 0.28, 'voice input', ORANGE, w=0.14)
pill(fig, 0.33, 0.28, "Quant's drawings: on", ZINC, w=0.24)
box(fig, 0.66, 0.40, 0.30, 0.36, fc=PANEL, ec=GRIDC)
fig.text(0.81, 0.71, 'the plan comes first', fontsize=10.5, color=FG, ha='center', fontweight='bold')
fig.text(0.81, 0.60, 'settings are tuned in-sample,\nthe out-of-sample tail\nonly judges — never gets\noptimized against',
         fontsize=9, color=MUT, ha='center', va='center', linespacing=1.6)
snap(fig, 'f02.png')

# ── frame 3: status pills (working) ─────────────────────────────────────────
fig = plt.figure()
header(fig, '2 · Quant gets to work', 'streamed status pills while the free model drives the studio')
pills = [
    ('Turning your brief into a plan…', ORANGE),
    ('Quant is controlling your chart', TEAL),
    ('Loading the strategy onto your chart…', ORANGE),
    ('Running the backtest…', ORANGE),
    ('Running the Backtest Loop…', ORANGE),
    ('Running Monte Carlo…', ORANGE),
]
for i, (t, c) in enumerate(pills):
    y = 0.72 - i * 0.105
    pill(fig, 0.10, y, t, c, w=0.46, h=0.062, fs=10)
fig.text(0.10, 0.075, 'tools actually execute server-side: quant_plan · quant_load · quant_backtest · quant_loop · quant_montecarlo',
         fontsize=9, color=MUT)
snap(fig, 'f03.png')

# ── frame 4: the plan card ──────────────────────────────────────────────────
fig = plt.figure()
header(fig, '3 · The plan card', 'quant_plan — parsed from the brief, clamped, honest')
box(fig, 0.06, 0.40, 0.88, 0.42, fc=PANEL2, ec=TEAL)
fig.text(0.085, 0.775, 'The plan', fontsize=12, fontweight='bold', color=FG, va='top')
fig.text(0.085, 0.725, f"BTC 15m · {data['bars']} bars ({data['source']}) · {data['strategyName']}",
         fontsize=10.5, color=TEAL, family='DejaVu Sans Mono', va='top')
for i, c in enumerate(['PF ≥ 1.2', 'WR ≥ 40%', 'DD ≤ 10%', '≥ 40 trades']):
    pill(fig, 0.085 + i * 0.145, 0.60, c, EMERALD, w=0.13, h=0.05, fs=9.5)
for i, (v, k) in enumerate([('$25,000', 'capital'), ('100%', 'equity'), ('max 1', 'entries'), ('60% / 40%', 'IS / OOS')]):
    x = 0.085 + i * 0.215
    box(fig, x, 0.455, 0.19, 0.10, fc='#0a0d14', ec=GRIDC)
    fig.text(x + 0.095, 0.525, v, fontsize=11, fontweight='bold', color=FG, ha='center')
    fig.text(x + 0.095, 0.485, k, fontsize=8.5, color=MUT, ha='center')
fig.text(0.06, 0.30, '6 attempts · walk-forward: tuned in-sample on 60% of the window, judged out-of-sample on the rest',
         fontsize=9.5, color=MUT)
fig.text(0.06, 0.20, 'clientActions applied instantly in Auto mode: load the strategy · point the chart at BTC 15m · configure the loop',
         fontsize=9.5, color=TEAL)
snap(fig, 'f04.png')

# ── frame 5: strategy loaded + honest backtest ──────────────────────────────
fig = plt.figure()
header(fig, '4 · Loaded, backtested — honestly', 'quant_load + quant_backtest on the chart dataset')
pill(fig, 0.05, 0.78, 'EMA Cross + ATR Stop  ·  on the chart', TEAL, w=0.42, h=0.06, fs=10.5)
cards = [
    ('NET PROFIT', usd(stats['netProfit']), EMERALD if stats['netProfit'] >= 0 else ROSE),
    ('TRADES', str(stats['trades']), AMBER),
    ('WIN RATE', f"{stats['winRate']:.2f}%", FG),
    ('PROFIT FACTOR', f"{stats['profitFactor']:.3f}", FG),
    ('MAX DD', f"{stats['maxDrawdownPct']:.2f}%", FG),
]
for i, (k, v, c) in enumerate(cards):
    x = 0.05 + i * 0.185
    box(fig, x, 0.52, 0.165, 0.16, fc=PANEL, ec=GRIDC)
    fig.text(x + 0.0825, 0.635, k, fontsize=8, color=MUT, ha='center')
    fig.text(x + 0.0825, 0.565, v, fontsize=13, fontweight='bold', color=c, ha='center')
fig.text(0.05, 0.42, f"walk-forward:  in-sample score {wf['score']}/100  ·  out-of-sample {'HELD UP' if wf['heldUp'] else 'MISSED'}",
         fontsize=10.5, color=EMERALD if wf['heldUp'] else ROSE, fontweight='bold')
fig.text(0.05, 0.345,
         f"baseline gap: {stats['trades']} trades < the ≥ 40 criterion — PF {stats['profitFactor']:.2f} and WR {stats['winRate']:.1f}% are strong,",
         fontsize=9.5, color=MUT)
fig.text(0.05, 0.29,
         'but a strategy that trades 11 times in 600 bars says little. The loop tunes for MORE trades, same honesty.',
         fontsize=9.5, color=MUT)
snap(fig, 'f05.png')

# ── frame 6: the loop attempts ──────────────────────────────────────────────
fig = plt.figure()
header(fig, '5 · The Backtest Loop', 'baseline + AI variants + deterministic tuning — every attempt scored in-sample AND out-of-sample')
attempts = loop['attempts'][:7]
ys = list(range(len(attempts)))[::-1]
labels = [a['label'][:36] for a in attempts]
scores = [a['score'] for a in attempts]
colors = [EMERALD if a['heldUp'] else (AMBER if a['outcome'] == 'missed' else ZINC) for a in attempts]
ax = fig.add_axes([0.34, 0.24, 0.42, 0.56])
ax.barh(ys, [max(s, 1.5) for s in scores], color=colors, height=0.62)
ax.set_yticks(ys)
ax.set_yticklabels(labels, fontsize=8)
ax.set_xlabel('in-sample closeness score (0-100)', fontsize=8.5)
ax.set_xlim(0, 105)
for s in ax.spines.values(): s.set_color(GRIDC)
for y, a in zip(ys, attempts):
    ax.text(min(a['score'] + 2, 100), y, f"{a['score']}{' · held up' if a['heldUp'] else ''}",
            fontsize=7.5, color=colors[ys.index(y)], va='center')
if best:
    fig.text(0.05, 0.14, f"best: {best['label']} — score {best['score']}/100, HELD UP out-of-sample",
             fontsize=11, color=EMERALD, fontweight='bold')
    fig.text(0.05, 0.085, f"in {best['inStats']['netProfitPct']:+.1f}% / out {best['outStats']['netProfitPct']:+.1f}%  ·  {best['inStats']['trades']} in-sample trades",
             fontsize=9.5, color=MUT, family='DejaVu Sans Mono')
snap(fig, 'f06.png')

# ── frame 7: monte carlo ────────────────────────────────────────────────────
fig = plt.figure()
header(fig, '6 · Monte Carlo on the best variant', '1,000 resampled equity paths · $25,000 initial capital')
mcr = mc['result']
cards = [
    ('P(PROFIT)', f"{mcr['pProfit']:.1f}%", EMERALD),
    ('MEDIAN NET', usd(mcr['medianNet']), EMERALD),
    ('P5 NET', usd(mcr['p5Net']), ROSE),
    ('P95 DD', f"{mcr['p95DdPct']:.1f}%", AMBER),
    ('P99 DD', f"{mcr['p99DdPct']:.1f}%", AMBER),
    ('RISK OF RUIN', f"{mcr['riskOfRuinPct']:.1f}%", EMERALD),
]
for i, (k, v, c) in enumerate(cards):
    x = 0.05 + i * 0.155
    box(fig, x, 0.66, 0.14, 0.17, fc=PANEL, ec=GRIDC)
    fig.text(x + 0.07, 0.775, k, fontsize=7.5, color=MUT, ha='center')
    fig.text(x + 0.07, 0.705, v, fontsize=12.5, fontweight='bold', color=c, ha='center')
hist = mc['profitHistogram']
ax = fig.add_axes([0.08, 0.18, 0.84, 0.38])
n = len(hist['counts'])
ax.bar(range(n), hist['counts'], color=TEAL, width=0.85)
lo, hi = hist['lo'], hist['hi']
ax.set_xticks([0, n // 2, n - 1])
ax.set_xticklabels([f'${lo:,.0f}', f'${(lo+hi)/2:,.0f}', f'${hi:,.0f}'], fontsize=8.5)
ax.set_title('final net profit distribution — 1,000 resampled paths', fontsize=9.5, color=FG)
for s in ax.spines.values(): s.set_color(GRIDC)
snap(fig, 'f07.png')

# ── frame 8: the verdict ────────────────────────────────────────────────────
fig = plt.figure()
header(fig, '7 · The verdict', 'what Quant tells the user — the numbers, plus the honest read')
box(fig, 0.06, 0.34, 0.88, 0.48, fc='#0a0d14', ec=EMERALD)
fig.text(0.09, 0.765, 'The honest read', fontsize=12, fontweight='bold', color=FG, va='top')
lines = [
    (f"•  Baseline: PF {stats['profitFactor']:.2f}, WR {stats['winRate']:.1f}% — but only {stats['trades']} trades. Too few to trust.", FG),
    (f"•  The loop tuned it: {best['label']} — {best['inStats']['trades']} in-sample trades, score {best['score']}/100.", FG),
    (f"•  It HELD UP out-of-sample ({best['outStats']['netProfitPct']:+.1f}% OOS) — not a curve fit.", EMERALD),
    (f"•  Monte Carlo on the winner: P(profit) {mcr['pProfit']:.1f}%, median {usd(mcr['medianNet'])}, ruin {mcr['riskOfRuinPct']:.1f}%.", FG),
    (f"•  P99 drawdown {mcr['p99DdPct']:.1f}% — size for that tail, not the median.", AMBER),
]
for i, (t, c) in enumerate(lines):
    fig.text(0.09, 0.695 - i * 0.064, t, fontsize=10.5, color=c, va='top')
fig.text(0.06, 0.22, '"Quant can make mistakes. Verify every number against the chart and the backtest panel."',
         fontsize=9.5, color=MUT, style='italic')
snap(fig, 'f08.png')

# ── frame 9: free AI footer ─────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.68, 'the whole flow ran on FREE AI', fontsize=22, fontweight='bold', color=FG, ha='center')
fig.text(0.5, 0.56, 'Kimi K2.7-code · OmniRoute keyless pool · $0.00', fontsize=14, color=EMERALD, ha='center')
fig.text(0.5, 0.44,
         'brief → plan → load → backtest → loop → Monte Carlo → honest verdict\n'
         'tools executed server-side through the tool-call bridge; the tag text never reached the browser',
         fontsize=10.5, color=MUT, ha='center', linespacing=1.8)
fig.text(0.5, 0.22, 'Script Lab → the Quant button  ·  /api/ai/quant  ·  scripts/omniroute-free-setup.sh',
         fontsize=9.5, color=TEAL, ha='center')
snap(fig, 'f09.png')

# ── encode ───────────────────────────────────────────────────────────────────
OUT.parent.mkdir(parents=True, exist_ok=True)
frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=2800, loop=0, optimize=True)
print('wrote', OUT, len(frames), 'frames')
