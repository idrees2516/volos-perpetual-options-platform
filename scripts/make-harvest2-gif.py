#!/usr/bin/env python3
"""
Build the 'Harvest 2.0 — all-kinds PineScript round' GIFs, Backtest-Loop style.

Per strategy (≈6s @ 6fps):
  title card (concept + provenance) → candles reveal → trades pop in
  (▲ entry, ▼ exit, PnL-colored lines) → the BACKTEST LOOP panel: metric
  chips (PF / WR / DD / Trades / Score / Net) + criteria checks (IN vs OS,
  ✓/✗ per criterion) + verdict badge + in/out-of-sample split bars →
  equity curve + stats strip → hold.
Master GIF: intro (round card) → shortened per-strategy segments → ranking
outro (loop scores). 25 per-strategy GIFs at full length.
Dark VolOS-terminal theme, English labels, ffmpeg two-pass palette GIF.
Deterministic input: the frozen bar snapshot of the harvest2-fulltest round.
"""
import json, os, subprocess, shutil

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, FancyBboxPatch
from matplotlib.collections import PatchCollection, LineCollection
import numpy as np

# ---- theme ----
BG = "#05070a"
PANEL = "#0b0f14"
GRID = "#1c2430"
UP = "#26c281"
DOWN = "#ef5350"
ACC = "#4dd0e1"
TXT = "#c9d1d9"
DIM = "#6e7681"
GOLD = "#ffd54f"
VIOLET = "#b18cff"

plt.rcParams.update({
    "figure.facecolor": BG, "axes.facecolor": PANEL,
    "text.color": TXT, "axes.edgecolor": GRID,
    "xtick.color": DIM, "ytick.color": DIM,
    "font.size": 10, "font.family": "DejaVu Sans",
})

D = json.load(open("/home/z/my-project/scripts/harvest2-fulltest-results.json"))
CRIT = D["criteria"]
FRAMES = "/tmp/harvest2-gif-frames"
if os.path.exists(FRAMES):
    shutil.rmtree(FRAMES)
os.makedirs(FRAMES)

W, H = 9.6, 5.4
FPS = 6
frame_idx = 0

def save(fig):
    global frame_idx
    frame_idx += 1
    fig.savefig(f"{FRAMES}/f{frame_idx:05d}.png", dpi=100, facecolor=BG)
    plt.close(fig)

def fmt_date(ts):
    import datetime
    return datetime.datetime.fromtimestamp(ts / 1000, datetime.timezone.utc).strftime("%Y-%m-%d")

DESC_CACHE = {}
try:
    DESC_CACHE = json.load(open("/home/z/my-project/tool-results/harvest2-descriptions.json"))
except Exception:
    pass

def concept_of(name):
    d = DESC_CACHE.get(name, "")
    if d:
        return d.split(' — ')[0][:170]
    import re
    for mod in ['src/lib/pinewasm/scripts/tradingview.ts', 'src/lib/pinewasm/scripts/harvest2.ts']:
        try:
            src = open(f'/home/z/my-project/{mod}', encoding='utf-8').read()
        except OSError:
            continue
        m = re.search(r'name: "' + re.escape(name).replace('"', '\\"') + r'",', src)
        if m:
            dm = re.search(r'description: "((?:[^"\\]|\\.)*)"', src[m.end():m.end() + 3000])
            if dm:
                d = dm.group(1).replace('\\n', ' ').replace('\\"', '"')
                return d.split(' — ')[0][:170]
    return ''

# ---------- strategy frame data (best dataset) ----------
def pick(s):
    key = s["bestKey"]
    r = s["runs"][key]
    bars = D["barsSnapshot"][key]
    return {
        "name": s["name"],
        "category": s["category"],
        "provenance": s.get("provenance") or {},
        "migrated": s.get("migratedFrom"),
        "dataset": key,
        "bars": bars,
        "trades": r["tradeList"],
        "equity": r["equity"],
        "stats": r["stats"],
        "loop": {
            "score": r["loopScore"], "heldUp": r["heldUp"], "overfit": r["overfit"], "weak": r["weak"],
            "inSample": r["inSample"], "outSample": r["outSample"],
        },
        "passed": s["passed"],
    }

PICKS = [pick(s) for s in D["strategies"]]

def badge_text(p):
    if p["loop"]["heldUp"]:
        return "HELD UP OUT-OF-SAMPLE", UP
    if p["loop"]["overfit"]:
        return "CURVE-FIT — FAILED OUT-OF-SAMPLE", GOLD
    if p["loop"]["weak"]:
        return "WEAK — FAILS BOTH WINDOWS", DOWN
    return "GRADED — BELOW THE BAR", DIM

# ---------- intro card ----------
def intro():
    lines = [
        f"25 strategies pulled from TradingView built-ins + licensed public repos",
        f"engine: @aiedge/pinewasm {D['engineVersion']} — Pine v6 → WASM, broker emulation",
        "150 runs on frozen real-venue snapshots · 1,000 bars per dataset",
        f"loop grading: PF ≥ {CRIT['minProfitFactor']} · WR ≥ {CRIT['minWinRatePct']}% · DD ≤ {CRIT['maxDrawdownPct']}% · ≥ {CRIT['minTrades']} IS trades",
        f"honest gates: {D['summary']['passed']}/{D['summary']['total']} strategies pass (≥10 trades, no same-bar trips, all closed)",
        "each segment: candles → trades → BACKTEST LOOP panel → equity",
    ]
    for _ in range(14):
        fig = plt.figure(figsize=(W, H), facecolor=BG)
        fig.text(0.5, 0.84, "VolOS · Harvest 2.0 · All-Kinds PineScript Round", ha="center",
                 fontsize=20, fontweight="bold", color=TXT)
        fig.text(0.5, 0.745, "AI Toolkit: Graded Signals — every port scored by the Backtest Loop", ha="center",
                 fontsize=12.5, color=ACC)
        for i, ln in enumerate(lines):
            fig.text(0.5, 0.60 - i * 0.062, ln, ha="center", fontsize=10, color=DIM)
        fig.text(0.5, 0.055, "companion to volos-harvest2-test-results.xlsx · not uploaded to the repo",
                 ha="center", fontsize=8.5, color="#494f58")
        save(fig)

# ---------- title card ----------
def title_card(p, idx, total, frames=10):
    for _ in range(frames):
        fig = plt.figure(figsize=(W, H), facecolor=BG)
        fig.text(0.08, 0.88, f"{idx:02d} / {total:02d}", fontsize=13, color=GOLD, fontweight="bold")
        fig.text(0.08, 0.78, p["name"], fontsize=20, fontweight="bold", color=TXT)
        tag = "TRADINGVIEW BUILT-IN · CLASSIC SYSTEM" if p["category"] == "tradingview-builtins" else "WEB HARVEST II · LICENSED REPO PORT"
        fig.text(0.08, 0.695, tag, fontsize=10.5, color=ACC)
        c = concept_of(p["name"])
        if c:
            fig.text(0.08, 0.60, c[:105], fontsize=11, color=VIOLET)
            if len(c) > 105:
                fig.text(0.08, 0.545, c[105:210], fontsize=11, color=VIOLET)
        prov = p["provenance"]
        fig.text(0.08, 0.44, f"source: {prov.get('author', '-')} · {prov.get('license', '-')}", fontsize=10.5, color=TXT)
        if p["migrated"]:
            fig.text(0.08, 0.385, f"auto-migrated Pine {p['migrated']} → v6 by the import pipeline", fontsize=10.5, color=GOLD)
        n = len(p["bars"])
        rng = f"{fmt_date(p['bars'][0]['ts'])} → {fmt_date(p['bars'][-1]['ts'])}"
        fig.text(0.08, 0.29, f"dataset: {p['dataset']} · {n} real bars (frozen snapshot) · {rng}", fontsize=10.5, color=TXT)
        fig.text(0.08, 0.225, f"{len(p['trades'])} closed trades on this dataset · 10% equity sizing · 0.05% commission", fontsize=10.5, color=TXT)
        save(fig)

# ---------- backtest loop panel ----------
def loop_panel(fig, p, x0=0.055, y0=0.035, w=0.93, h=0.30, reveal=1.0):
    """the demo GIF's Backtest Loop panel: metric chips + criteria + verdict"""
    loop = p["loop"]
    st = p["stats"]
    box = FancyBboxPatch((x0, y0), w, h, boxstyle="round,pad=0.012",
                         facecolor="#0d1420", edgecolor=GRID, lw=1.0, transform=fig.transFigure)
    fig.patches.append(box)
    # panel title
    fig.text(x0 + 0.012, y0 + h - 0.033, "BACKTEST LOOP", fontsize=10.5, color=GOLD, fontweight="bold")
    fig.text(x0 + 0.185, y0 + h - 0.033, f"walk-forward grade on {p['dataset']} · 70/30 split at bar 700",
             fontsize=8, color=DIM)
    # metric chips (row 1) — like the demo's PF / WR / DD / Trades chips
    chips = [
        ("PF", f"{st['profitFactor']:.2f}", st['profitFactor'] >= CRIT['minProfitFactor']),
        ("WR", f"{st['winRate']:.0f}%", st['winRate'] >= CRIT['minWinRatePct']),
        ("DD", f"{st['maxDrawdownPct']:.1f}%", st['maxDrawdownPct'] <= CRIT['maxDrawdownPct']),
        ("TRADES", f"{st['trades']}", st['trades'] >= CRIT['minTrades']),
        ("SCORE", f"{loop['score']}/100", loop['score'] >= 70),
    ]
    net = st['netProfitPct']
    chips.append(("RETURN", f"{net:+.1f}%", net > 0))
    cw = (w - 0.03) / len(chips)
    nvis = max(1, int(len(chips) * reveal))
    for i, (lab, val, ok) in enumerate(chips[:nvis]):
        cx = x0 + 0.015 + i * cw
        chip = FancyBboxPatch((cx, y0 + h - 0.105), cw - 0.008, 0.062,
                              boxstyle="round,pad=0.006",
                              facecolor="#101a26", edgecolor=UP if ok else DOWN, lw=0.9,
                              transform=fig.transFigure)
        fig.patches.append(chip)
        fig.text(cx + (cw - 0.008) / 2, y0 + h - 0.055, lab, fontsize=7.5, color=DIM, ha="center")
        col = UP if ok else (DOWN if not ok else TXT)
        fig.text(cx + (cw - 0.008) / 2, y0 + h - 0.088, val, fontsize=11.5, color=col,
                 ha="center", fontweight="bold")
    # criteria table (row 2): criterion | want | IN | OS
    i_, o_ = loop["inSample"], loop["outSample"]
    rows = [
        ("profit factor", f"≥ {CRIT['minProfitFactor']}", f"{i_['pf']:.2f}", i_['pf'] >= CRIT['minProfitFactor'], f"{o_['pf']:.2f}", o_['pf'] >= CRIT['minProfitFactor']),
        ("win rate", f"≥ {CRIT['minWinRatePct']}%", f"{i_['wr']:.0f}%", i_['wr'] >= CRIT['minWinRatePct'], f"{o_['wr']:.0f}%", o_['wr'] >= CRIT['minWinRatePct']),
        ("max drawdown", f"≤ {CRIT['maxDrawdownPct']}%", f"{i_['dd']:.1f}%", i_['dd'] <= CRIT['maxDrawdownPct'], f"{o_['dd']:.1f}%", o_['dd'] <= CRIT['maxDrawdownPct']),
        ("trades", f"≥ {CRIT['minTrades']}", f"{i_['trades']}", i_['trades'] >= CRIT['minTrades'], f"{o_['trades']}", False),
    ]
    ty = y0 + 0.128
    fig.text(x0 + 0.018, ty + 0.028, "criterion", fontsize=7.5, color=DIM)
    fig.text(x0 + 0.135, ty + 0.028, "want", fontsize=7.5, color=DIM)
    fig.text(x0 + 0.185, ty + 0.028, "IN-SAMPLE (700 bars)", fontsize=7.5, color=ACC)
    fig.text(x0 + 0.345, ty + 0.028, "OUT-OF-SAMPLE (300 bars)", fontsize=7.5, color=GOLD)
    for ri, (lab, want, iv, iok, ov, ook) in enumerate(rows):
        yy = ty + 0.002 - ri * 0.0265
        fig.text(x0 + 0.018, yy, lab, fontsize=8, color=TXT)
        fig.text(x0 + 0.135, yy, want, fontsize=8, color=DIM)
        fig.text(x0 + 0.205, yy, f"{iv}  {'✓' if iok else '✗'}", fontsize=8.5,
                 color=UP if iok else DOWN, fontweight="bold")
        fig.text(x0 + 0.365, yy, f"{ov}  {'✓' if ook else '✗'}", fontsize=8.5,
                 color=UP if ook else DOWN, fontweight="bold")
    # verdict badge + IS/OS net bars
    vtxt, vcol = badge_text(p)
    vb = FancyBboxPatch((x0 + 0.56, ty - 0.078), w - 0.585, 0.115,
                        boxstyle="round,pad=0.008", facecolor="#0a1018",
                        edgecolor=vcol, lw=1.2, transform=fig.transFigure)
    fig.patches.append(vb)
    fig.text(x0 + 0.572, ty + 0.012, "VERDICT", fontsize=7.5, color=DIM)
    fig.text(x0 + 0.572, ty - 0.018, vtxt, fontsize=9.5, color=vcol, fontweight="bold")
    fig.text(x0 + 0.572, ty - 0.050, f"IS net {i_['net']:+.2f}%  →  OS net {o_['net']:+.2f}%", fontsize=9, color=TXT)
    fig.text(x0 + 0.572, ty - 0.072, f"score {loop['score']}/100 · best window {p['dataset']}", fontsize=8, color=DIM)

# ---------- strategy frames ----------
def strategy_frames(p, short=False):
    bars = p["bars"]
    trades = p["trades"]
    eq = p["equity"]
    n = len(bars)

    VIS = min(n, 380)
    off = n - VIS
    o = np.array([b["o"] for b in bars])
    h = np.array([b["h"] for b in bars])
    l = np.array([b["l"] for b in bars])
    c = np.array([b["c"] for b in bars])
    ts = [b["ts"] for b in bars]

    ov, hv, lv, cv = o[off:], h[off:], l[off:], c[off:]
    ymin, ymax = lv.min(), hv.max()
    pad = (ymax - ymin) * 0.06
    ymin -= pad; ymax += pad
    eqv = np.array(eq[off:])
    eq_pct = eqv / eq[0] * 100.0 if eq[0] else eqv

    REVEAL = 6 if short else 10
    TRADES = 4 if short else 6
    LOOPF = 5 if short else 8
    FINAL = 4 if short else 6

    def base_fig(panel_on):
        fig = plt.figure(figsize=(W, H), facecolor=BG, constrained_layout=False)
        if panel_on:
            gs = fig.add_gridspec(2, 1, height_ratios=[2.6, 0.0001],
                                  left=0.055, right=0.985, top=0.90, bottom=0.375)
        else:
            gs = fig.add_gridspec(2, 1, height_ratios=[4.1, 0.0001],
                                  left=0.055, right=0.985, top=0.90, bottom=0.075)
        ax = fig.add_subplot(gs[0])
        ax.set_facecolor(PANEL)
        for s in ax.spines.values():
            s.set_color(GRID)
        return fig, ax

    def decorate(ax):
        ax.set_xlim(-2, VIS + 1)
        ax.set_ylim(ymin, ymax)
        ax.grid(axis="y", color=GRID, lw=0.4, alpha=0.6)
        ax.tick_params(labelsize=8)
        tick_pos = list(range(0, VIS, VIS // 5))
        ax.set_xticks(tick_pos)
        ax.set_xticklabels([fmt_date(ts[off + t]) for t in tick_pos], fontsize=8)
        kind = "TV built-in" if p["category"] == "tradingview-builtins" else "web harvest"
        gate = "PASS" if p["passed"] else "FAIL (honest)"
        ax.set_title(f"{p['name']}  ·  {p['dataset']}  ·  {kind}  ·  gates: {gate}  ·  last {VIS} of {len(bars)} bars",
                     fontsize=10.5, color=TXT, loc="left", pad=6)

    def draw_candles(ax, upto):
        # vectorized: one vlines + one PatchCollection instead of ~760 artists
        if upto <= 0:
            return
        uu = min(upto, VIS)
        idx = np.arange(uu)
        cols = np.where(cv[:uu] >= ov[:uu], UP, DOWN)
        ax.vlines(idx, lv[:uu], hv[:uu], colors=cols, lw=0.7)
        lo = np.minimum(ov[:uu], cv[:uu])
        hi = np.maximum(ov[:uu], cv[:uu])
        minh = (ymax - ymin) * 0.0008
        hi = np.maximum(hi, lo + minh)
        rects = [Rectangle((i - 0.38, lo[i]), 0.76, hi[i] - lo[i]) for i in range(uu)]
        pc = PatchCollection(rects, facecolor=cols, edgecolor=cols, lw=0.4)
        ax.add_collection(pc)

    def draw_trades(ax, upto):
        vis = []
        for t in trades:
            ei, xi = t["e"] - off, t["x"] - off
            if ei < 0 or xi < 0:
                continue
            if len(vis) >= upto:
                break
            vis.append((ei, xi, t))
        if not vis:
            return
        segs_up = [[(ei, xi_t["ep"]), (xi, xi_t["xp"])] for ei, xi, xi_t in vis if xi_t["pnl"] > 0]
        segs_dn = [[(ei, xi_t["ep"]), (xi, xi_t["xp"])] for ei, xi, xi_t in vis if xi_t["pnl"] <= 0]
        if segs_up:
            ax.add_collection(LineCollection(segs_up, colors=UP, lw=1.0, alpha=0.75, zorder=3))
        if segs_dn:
            ax.add_collection(LineCollection(segs_dn, colors=DOWN, lw=1.0, alpha=0.75, zorder=3))
        ax.scatter([v[0] for v in vis], [v[2]["ep"] for v in vis], marker="^", s=36, color=UP,
                   edgecolors="#ffffff", linewidths=0.35, zorder=4)
        ax.scatter([v[1] for v in vis], [v[2]["xp"] for v in vis], marker="v", s=36, color=DOWN,
                   edgecolors="#ffffff", linewidths=0.35, zorder=4)

    vis_trades = [t for t in trades if t["e"] >= off and t["x"] >= off]

    # 1) candles reveal (no loop panel yet)
    for f in range(REVEAL):
        upto = int(VIS * (f + 1) / REVEAL)
        fig, ax = base_fig(panel_on=False)
        draw_candles(ax, upto)
        decorate(ax)
        save(fig)

    # 2) trades pop in
    for f in range(TRADES):
        k = int(len(vis_trades) * (f + 1) / TRADES) if vis_trades else 0
        fig, ax = base_fig(panel_on=False)
        draw_candles(ax, VIS)
        draw_trades(ax, k)
        decorate(ax)
        if vis_trades:
            fig.text(0.055, 0.035, f"trades {min(k, len(vis_trades))}/{len(vis_trades)}  ·  ▲ entry   ▼ exit   line = win/loss",
                     fontsize=8.5, color=DIM)
        save(fig)

    # 3) loop panel reveal (chips fill left→right, then criteria rows)
    for f in range(LOOPF):
        reveal = (f + 1) / LOOPF
        fig, ax = base_fig(panel_on=True)
        draw_candles(ax, VIS)
        draw_trades(ax, len(vis_trades))
        decorate(ax)
        loop_panel(fig, p, reveal=min(1.0, reveal * 1.6))
        if f >= LOOPF - 3:
            pass  # full panel hold
        save(fig)

    # 4) equity strip replacing loop panel + stats
    for f in range(FINAL):
        fig, ax = base_fig(panel_on=False)
        draw_candles(ax, VIS)
        draw_trades(ax, len(vis_trades))
        decorate(ax)
        # equity mini-chart drawn on the figure bottom area
        axp = fig.add_axes([0.055, 0.075, 0.63, 0.24])
        axp.set_facecolor(PANEL)
        for s in axp.spines.values():
            s.set_color(GRID)
        m = max(2, int(len(eq_pct) * (f + 1) / FINAL))
        axp.plot(range(m), eq_pct[:m], color=ACC, lw=1.2)
        axp.set_xlim(0, len(eq_pct))
        eqmin, eqmax = eq_pct.min(), eq_pct.max()
        if eqmax - eqmin < 1e-9:
            eqmax = eqmin + 1
        axp.set_ylim(eqmin - (eqmax - eqmin) * 0.12, eqmax + (eqmax - eqmin) * 0.12)
        axp.axhline(100, color=DIM, lw=0.6, ls="--")
        axp.grid(axis="y", color=GRID, lw=0.4, alpha=0.6)
        axp.tick_params(labelsize=7.5)
        tp = list(range(0, len(eq_pct), max(1, len(eq_pct) // 4)))
        axp.set_xticks(tp)
        axp.set_xticklabels([fmt_date(ts[off + t]) if off + t < len(ts) else "" for t in tp], fontsize=7)
        fin = eq_pct[-1]
        axp.set_title(f"equity (start = 100) → {fin:.2f}", fontsize=8.5, color=TXT, loc="left", pad=3)
        if f == FINAL - 1:
            axp.scatter([len(eq_pct) - 1], [fin], s=16, color=ACC, zorder=5)
        # stats block right of equity
        st = p["stats"]
        net = st["netProfitPct"]
        if abs(net) < 0.005:
            net = 0.0
        ncol = UP if net > 0 else (DOWN if net < 0 else DIM)
        fig.text(0.71, 0.30, f"net {net:+.2f}%", fontsize=13, fontweight="bold", color=ncol)
        labels = [
            ("trades", f"{st['trades']}"),
            ("win rate", f"{st['winRate']:.0f}%"),
            ("profit factor", f"{st['profitFactor']:.2f}"),
            ("max dd", f"{st['maxDrawdownPct']:.2f}%"),
            ("sharpe", f"{st['sharpe']:.2f}"),
            ("avg hold", f"{st['avgHoldBars']:.0f} bars"),
            ("loop score", f"{p['loop']['score']}/100"),
        ]
        for i, (lab, val) in enumerate(labels):
            yy = 0.255 - i * 0.031
            fig.text(0.71, yy, lab, fontsize=7.5, color=DIM)
            fig.text(0.82, yy, val, fontsize=9, color=TXT, fontweight="bold")
        save(fig)

# ---------- outro ranking ----------
def outro():
    names = [p["name"] for p in PICKS]
    scores = [p["loop"]["score"] for p in PICKS]
    order = np.argsort(scores)[::-1]
    names = [names[i] for i in order]
    scores = [scores[i] for i in order]
    trades = {p["name"]: p["stats"]["trades"] for p in PICKS}
    kind = {p["name"]: ("TV" if p["category"] == "tradingview-builtins" else "web") for p in PICKS}
    for _ in range(14):
        fig = plt.figure(figsize=(W, H), facecolor=BG)
        fig.text(0.5, 0.955, "Harvest 2.0 — Backtest Loop score on each strategy's best dataset", ha="center",
                 fontsize=12.5, color=TXT, fontweight="bold")
        ax = fig.add_axes([0.30, 0.085, 0.62, 0.845])
        ax.set_facecolor(PANEL)
        for s in ax.spines.values():
            s.set_color(GRID)
        cols = [UP if v >= 70 else (GOLD if v >= 40 else DOWN) for v in scores]
        ax.barh(range(len(names)), scores, color=cols, height=0.62)
        ax.set_yticks(range(len(names)))
        ax.set_yticklabels([f"{n}  [{kind[n]}]" for n in names], fontsize=7.6, color=TXT)
        ax.invert_yaxis()
        ax.tick_params(axis="x", labelsize=8)
        ax.grid(axis="x", color=GRID, lw=0.4, alpha=0.6)
        ax.set_xlim(0, 100)
        for i, v in enumerate(scores):
            ax.text(v + 1, i, f"{v}  ({trades[names[i]]}t)", va="center", fontsize=7.4, color=TXT)
        fig.text(0.055, 0.015, "loop criteria: PF ≥ 1.4 · WR ≥ 55% · DD ≤ 10% · ≥ 40 IS trades · full tables in volos-harvest2-test-results.xlsx",
                 fontsize=8, color=DIM)
        save(fig)

# ---------- render master (short segments) ----------
def render(outgif, short, subset=None, with_intro_outro=True):
    global frame_idx
    frame_idx = 0
    if os.path.exists(FRAMES):
        shutil.rmtree(FRAMES)
    os.makedirs(FRAMES)
    picks = PICKS if subset is None else [PICKS[i] for i in subset]
    if with_intro_outro:
        intro()
    total = len(PICKS)
    for i, p in enumerate(picks, 1):
        gi = PICKS.index(p) + 1
        print(f"  segment {gi:02d}/{total}: {p['name']} ({p['dataset']})")
        title_card(p, gi, total, frames=6 if short else 10)
        strategy_frames(p, short=short)
    if with_intro_outro:
        outro()
    palette = "/tmp/harvest2-gif-palette.png"
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", f"{FRAMES}/f%05d.png",
                    "-vf", "palettegen=stats_mode=diff", palette], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", f"{FRAMES}/f%05d.png",
                    "-i", palette, "-lavfi", "paletteuse=dither=bayer:bayer_scale=5",
                    outgif], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    size = os.path.getsize(outgif) / 1e6
    print(f"saved {outgif} ({size:.1f} MB, {frame_idx} frames)")

if __name__ == "__main__":
    import sys
    mode = sys.argv[1] if len(sys.argv) > 1 else "master"
    if mode == "master":
        print("rendering MASTER gif (short segments)...")
        render("/home/z/my-project/download/harvest2-backtest-loop.gif", short=True)
    elif mode == "all":
        print("rendering MASTER gif...")
        render("/home/z/my-project/download/harvest2-backtest-loop.gif", short=True)
        print("rendering per-strategy gifs...")
        outdir = "/home/z/my-project/download/harvest2-strategy-gifs"
        os.makedirs(outdir, exist_ok=True)
        for i, p in enumerate(PICKS, 1):
            slug = "".join(ch if ch.isalnum() else "-" for ch in p["name"])[:60].strip("-").lower()
            outp = f"{outdir}/{i:02d}-{slug}.gif"
            if os.path.exists(outp) and os.path.getsize(outp) > 50000:
                print(f"  skip {i:02d} (exists)")
                continue
            render(outp, short=False, subset=[i - 1], with_intro_outro=False)
    elif mode == "one":
        idx = int(sys.argv[2])
        p = PICKS[idx]
        slug = "".join(ch if ch.isalnum() else "-" for ch in p["name"])[:60].strip("-").lower()
        render(f"/tmp/one-{slug}.gif", short=False, subset=[idx], with_intro_outro=False)
